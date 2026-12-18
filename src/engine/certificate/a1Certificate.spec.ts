import { describe, expect, it } from 'vitest'

import { certificate, CERTIFICATE_PASSWORD, CNPJ, pfxFixture } from '../../../test/fixtures.ts'
import { CertificateRejectedError, type CertificateRejection, readA1Certificate } from './a1Certificate.ts'

const rejectionOf = (read: () => unknown): CertificateRejection | 'accepted' => {
  try {
    read()

    return 'accepted'
  } catch (error) {
    if (error instanceof CertificateRejectedError) return error.reason

    throw error
  }
}

describe('readA1Certificate', () => {
  it('reads the CNPJ from the ICP-Brasil otherName, skipping the responsible person otherName before it', () => {
    expect(certificate.cnpj).toBe(CNPJ)
    expect(certificate.companyName).toBe('EMPRESA TESTE LTDA')
  })

  it('opens legacy RC2/3DES files', () => {
    expect(readA1Certificate(pfxFixture('legacy'), CERTIFICATE_PASSWORD).cnpj).toBe(CNPJ)
  })

  it('rejects a wrong password, an expired certificate and a file that is not a PKCS#12', () => {
    const pfx = pfxFixture('modern')

    expect(rejectionOf(() => readA1Certificate(pfx, 'errada'))).toBe('wrongPassword')
    expect(rejectionOf(() => readA1Certificate(pfx, CERTIFICATE_PASSWORD, new Date('2040-01-01')))).toBe('expired')
    expect(rejectionOf(() => readA1Certificate(Buffer.from('not a certificate'), CERTIFICATE_PASSWORD))).toBe(
      'invalidFile'
    )
  })
})
