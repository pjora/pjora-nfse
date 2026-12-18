import { describe, expect, it } from 'vitest'

import {
  ACCESS_KEY,
  authorizedNfseXml,
  certificate,
  issuedAnswer,
  notaRequest,
  scriptedGateway,
} from '../../../test/fixtures.ts'
import type { SefinGateway } from '../sefin/SefinGateway.ts'
import { issueNfse } from './issueNfse.ts'

const NOW = new Date('2026-12-18T15:00:00Z')

const contextWith = (gateway: SefinGateway) => ({ certificate, gateway, now: () => NOW })

const duplicateAnswer = {
  reached: true as const,
  status: 400,
  json: { erros: [{ Codigo: 'E0014', Descricao: 'DPS já existe' }] },
}

describe('issueNfse', () => {
  it('numbers the DPS with the current time in série 49999 and returns the nota with its DANFSe', async () => {
    const gateway = scriptedGateway({ sendDps: [issuedAnswer()] })

    const outcome = await issueNfse(notaRequest, contextWith(gateway))

    expect(gateway.sentDps[0]).toContain(`<serie>49999</serie><nDPS>${NOW.getTime()}</nDPS>`)
    expect(outcome).toMatchObject({
      status: 'issued',
      accessKey: ACCESS_KEY,
      nfseNumber: '129',
      dpsNumber: NOW.getTime(),
    })
    expect(outcome.status === 'issued' && outcome.danfse?.length).toBeGreaterThan(1000)
  })

  it('returns the government errors when the nota is rejected', async () => {
    const gateway = scriptedGateway({
      sendDps: [{ reached: true, status: 400, json: { erros: [{ Codigo: 'E0312', Descricao: 'Código inválido' }] } }],
    })

    expect(await issueNfse(notaRequest, contextWith(gateway))).toMatchObject({
      status: 'rejected',
      errors: [{ code: 'E0312', message: 'Código inválido' }],
    })
  })

  it('says the outcome is unknown when the Sefin does not answer or fails', async () => {
    const silent = scriptedGateway({ sendDps: [{ reached: false }] })
    const failing = scriptedGateway({ sendDps: [{ reached: true, status: 502, json: {} }] })

    expect(await issueNfse(notaRequest, contextWith(silent))).toMatchObject({ status: 'noAnswer' })
    expect(await issueNfse(notaRequest, contextWith(failing))).toMatchObject({ status: 'noAnswer' })
  })

  it('on a retry, finds the nota the first attempt created instead of sending it again', async () => {
    const gateway = scriptedGateway({
      findDps: { reached: true, status: 200, json: { chaveAcesso: ACCESS_KEY } },
      findNfse: { reached: true, status: 200, json: { nfseXml: authorizedNfseXml() } },
    })

    const outcome = await issueNfse({ ...notaRequest, dpsNumber: 123 }, contextWith(gateway))

    expect(outcome).toMatchObject({ status: 'issued', accessKey: ACCESS_KEY, dpsNumber: 123 })
    expect(gateway.sentDps).toHaveLength(0)
  })

  it('on a retry, sends the same number when the Sefin has no nota for it', async () => {
    const gateway = scriptedGateway({ findDps: { reached: true, status: 404, json: {} }, sendDps: [issuedAnswer()] })

    await issueNfse({ ...notaRequest, dpsNumber: 123 }, contextWith(gateway))

    expect(gateway.sentDps[0]).toContain('<nDPS>123</nDPS>')
  })

  it('treats E0014 as issued only when the existing nota has the same value and taker', async () => {
    const ours = scriptedGateway({
      sendDps: [duplicateAnswer],
      findDps: { reached: true, status: 200, json: { chaveAcesso: ACCESS_KEY } },
      findNfse: { reached: true, status: 200, json: { nfseXml: authorizedNfseXml() } },
    })
    const someoneElses = scriptedGateway({
      sendDps: [duplicateAnswer],
      findDps: { reached: true, status: 200, json: { chaveAcesso: ACCESS_KEY } },
      findNfse: { reached: true, status: 200, json: { nfseXml: authorizedNfseXml('99.00') } },
    })

    expect(await issueNfse(notaRequest, contextWith(ours))).toMatchObject({ status: 'issued' })
    expect(await issueNfse(notaRequest, contextWith(someoneElses))).toMatchObject({ status: 'rejected' })
  })
})
