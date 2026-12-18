import { describe, expect, it } from 'vitest'

import { ACCESS_KEY, CERTIFICATE_PASSWORD, issuedAnswer, pfxFixture, scriptedGateway } from '../../test/fixtures.ts'
import type { SefinGateway } from '../engine/sefin/SefinGateway.ts'
import { createApp } from './app.ts'

const NOW = new Date('2026-12-18T15:00:00Z')

const validNota = {
  regime: 'meEpp',
  simplesTaxPercent: '6,5',
  cityCode: '4205407',
  municipalRegistration: '',
  taker: { taxId: '11.222.333/0001-81', name: 'Cliente Ltda', email: '' },
  serviceCode: '010101',
  description: 'Desenvolvimento de software sob encomenda',
  competence: '2026-12-18',
  valueCents: 1_200_000,
}

const appWith = (gateway: SefinGateway = scriptedGateway({}), rateLimitPerWindow = 30) =>
  createApp({
    environment: 'restricted',
    gatewayFor: () => gateway,
    clientOf: () => 'test-client',
    now: () => NOW,
    rateLimitPerWindow,
  })

const certificateForm = (password = CERTIFICATE_PASSWORD, nota?: unknown): FormData => {
  const form = new FormData()

  form.set('certificate', new File([new Uint8Array(pfxFixture('modern'))], 'empresa.pfx'))
  form.set('password', password)
  if (nota !== undefined) form.set('nota', JSON.stringify(nota))

  return form
}

describe('POST /api/certificate', () => {
  it('answers the CNPJ, the company and the validity, and nothing that could sign', async () => {
    const response = await appWith().request('/api/certificate', { method: 'POST', body: certificateForm() })
    const text = await response.text()

    expect(response.status).toBe(200)
    expect(JSON.parse(text)).toMatchObject({ cnpj: '12345678000195', companyName: 'EMPRESA TESTE LTDA' })
    expect(text).not.toMatch(/PRIVATE KEY|BEGIN CERTIFICATE|segredo/)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('says why a certificate cannot be used', async () => {
    const response = await appWith().request('/api/certificate', { method: 'POST', body: certificateForm('errada') })

    expect(response.status).toBe(422)
    expect(await response.json()).toEqual({ reason: 'wrongPassword' })
  })
})

describe('POST /api/nfse', () => {
  it('issues the nota with the CNPJ of the certificate and the rate the person typed', async () => {
    const gateway = scriptedGateway({ sendDps: [issuedAnswer()] })

    const response = await appWith(gateway).request('/api/nfse', {
      method: 'POST',
      body: certificateForm(CERTIFICATE_PASSWORD, validNota),
    })
    const answer = await response.json()

    expect(answer).toMatchObject({ status: 'issued', accessKey: ACCESS_KEY, dpsNumber: NOW.getTime() })
    expect(answer.danfseBase64.length).toBeGreaterThan(1000)
    expect(gateway.sentDps[0]).toContain('<prest><CNPJ>12345678000195</CNPJ>')
    expect(gateway.sentDps[0]).toContain('<pTotTribSN>6.50</pTotTribSN>')
  })

  it('refuses an invalid nota field by field, before anything reaches the Sefin', async () => {
    const gateway = scriptedGateway({})
    const nota = { ...validNota, simplesTaxPercent: '', taker: { ...validNota.taker, taxId: '11.222.333/0001-82' } }

    const response = await appWith(gateway).request('/api/nfse', {
      method: 'POST',
      body: certificateForm(CERTIFICATE_PASSWORD, nota),
    })
    const answer = await response.json()

    expect(response.status).toBe(422)
    expect(answer.issues.map((issue: { path: string }) => issue.path)).toEqual(
      expect.arrayContaining(['taker.taxId', 'simplesTaxPercent'])
    )
    expect(gateway.sentDps).toHaveLength(0)
  })
})

describe('the API', () => {
  it('lists the municípios of a UF', async () => {
    const response = await appWith().request('/api/municipalities/SC')

    expect(await response.json()).toEqual(expect.arrayContaining([{ code: '4205407', name: 'Florianópolis' }]))
  })

  it('refuses a body over 128 KB and limits how often one client posts', async () => {
    const app = appWith(scriptedGateway({}), 1)
    const tooLarge = new FormData()

    tooLarge.set('certificate', new File([new Uint8Array(200 * 1024)], 'grande.pfx'))

    expect((await app.request('/api/certificate', { method: 'POST', body: tooLarge })).status).toBe(413)
    expect((await app.request('/api/certificate', { method: 'POST', body: certificateForm() })).status).toBe(429)
  })

  it('sends a strict content security policy', async () => {
    const response = await appWith().request('/api/municipalities/SC')

    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
  })
})
