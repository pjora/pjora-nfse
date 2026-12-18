import { execFileSync } from 'node:child_process'
import { createHash, createVerify } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { certificate, domesticDps } from '../../../test/fixtures.ts'
import { buildDps } from '../xml/dpsBuilder.ts'
import { signXml } from './xmlSignature.ts'

const digestOfInfDps = (xml: string): string => {
  const infDps = xml.match(/<infDPS[\s\S]*<\/infDPS>/)?.[0] ?? ''
  const canonical = infDps.replace('<infDPS Id=', '<infDPS xmlns="http://www.sped.fazenda.gov.br/nfse" Id=')

  return createHash('sha256').update(canonical).digest('base64')
}

describe('signXml', () => {
  it('produces a signature that verifies with the certificate', () => {
    const signed = signXml(buildDps(domesticDps('production')).xml, certificate)
    const signedInfo = signed.match(/<SignedInfo>([\s\S]*?)<\/SignedInfo>/)?.[1] ?? ''
    const signatureValue = signed.match(/<SignatureValue>([^<]+)</)?.[1] ?? ''

    expect(digestOfInfDps(signed)).toBe(signed.match(/<DigestValue>([^<]+)</)?.[1])
    expect(
      createVerify('RSA-SHA256')
        .update(`<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">${signedInfo}</SignedInfo>`)
        .verify(certificate.certificatePem, signatureValue, 'base64')
    ).toBe(true)
  })

  it('digests what an XML parser canonicalizes, even with line breaks, tabs and quotes in the text', () => {
    const dps = buildDps({ ...domesticDps('production'), description: 'Sprint 1:\r\n\t"API" e \'painel\'\rfinal' })
    const signed = signXml(dps.xml, certificate)
    const file = join(mkdtempSync(join(tmpdir(), 'c14n-')), 'signed.xml')

    writeFileSync(file, signed)

    expect(digestOfInfDps(execFileSync('xmllint', ['--c14n', file]).toString())).toBe(
      signed.match(/<DigestValue>([^<]+)</)?.[1]
    )
  })

  it('embeds the certificate and closes the signature inside the root', () => {
    const signed = signXml(buildDps(domesticDps('production')).xml, certificate)

    expect(signed).toContain(`<X509Certificate>${certificate.certificateBase64}</X509Certificate>`)
    expect(signed.endsWith('</Signature></DPS>')).toBe(true)
  })
})
