import forge from 'node-forge'

import type { SigningCredentials } from '../signing/xmlSignature.ts'

const CNPJ_OTHER_NAME_OID = '2.16.76.1.3.3'
const MAX_PFX_BYTES = 64 * 1024

type CertificateRejection =
  'invalidFile' | 'wrongPassword' | 'missingPrivateKey' | 'notYetValid' | 'expired' | 'missingCnpj'

class CertificateRejectedError extends Error {
  readonly reason: CertificateRejection

  constructor(reason: CertificateRejection) {
    super(`A1 certificate rejected: ${reason}`)
    this.reason = reason
  }
}

interface A1Certificate extends SigningCredentials {
  cnpj: string
  companyName: string
  validFrom: Date
  validUntil: Date
  certificatePem: string
  chainPem: string[]
}

type Asn1 = forge.asn1.Asn1

const children = (node: Asn1 | undefined): Asn1[] => (Array.isArray(node?.value) ? (node.value as Asn1[]) : [])

/** The CNPJ comes from the ICP-Brasil otherName, never from any 14 digits: the holder's otherName has digits too. */
const cnpjFromSubjectAltName = (certificate: forge.pki.Certificate): string | null => {
  const extension = certificate.getExtension('subjectAltName') as { value?: string } | null
  if (!extension?.value) return null

  for (const name of children(forge.asn1.fromDer(extension.value))) {
    if (name.tagClass !== forge.asn1.Class.CONTEXT_SPECIFIC || name.type !== 0) continue

    const [typeId, wrapped] = children(name)
    if (!typeId || forge.asn1.derToOid(typeId.value as string) !== CNPJ_OTHER_NAME_OID) continue

    const [inner] = children(wrapped)
    const digits = String(inner?.value ?? '').match(/\d{14}/)?.[0]
    if (digits) return digits
  }

  return null
}

const cnpjFromCommonName = (certificate: forge.pki.Certificate): string | null => {
  const commonName = String(certificate.subject.getField('CN')?.value ?? '')

  return commonName.match(/:(\d{14})\s*$/)?.[1] ?? null
}

/** ICP-Brasil e-CNPJ common names read "RAZAO SOCIAL:CNPJ". */
const companyNameFromCommonName = (certificate: forge.pki.Certificate): string =>
  String(certificate.subject.getField('CN')?.value ?? '')
    .replace(/:\d{14}\s*$/, '')
    .trim()

const bagsOf = (p12: forge.pkcs12.Pkcs12Pfx, bagType: string): forge.pkcs12.Bag[] =>
  p12.getBags({ bagType })[bagType] ?? []

/** node-forge also opens legacy RC2/3DES files, which the OpenSSL 3 inside Node refuses. */
const readPkcs12 = (pfx: Buffer, password: string): forge.pkcs12.Pkcs12Pfx => {
  let asn1: Asn1

  try {
    asn1 = forge.asn1.fromDer(forge.util.createBuffer(pfx.toString('binary')))
  } catch {
    throw new CertificateRejectedError('invalidFile')
  }

  try {
    return forge.pkcs12.pkcs12FromAsn1(asn1, false, password)
  } catch {
    throw new CertificateRejectedError('wrongPassword')
  }
}

const matchesKey = (certificate: forge.pki.Certificate, key: forge.pki.rsa.PrivateKey): boolean =>
  (certificate.publicKey as forge.pki.rsa.PublicKey).n.equals(key.n)

const certificateDerBase64 = (certificate: forge.pki.Certificate): string =>
  forge.util.encode64(forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes())

/** Opens an e-CNPJ A1 in memory. Refuses a file that doesn't open, has expired, has no private key or no CNPJ. */
const readA1Certificate = (pfx: Buffer, password: string, now: Date = new Date()): A1Certificate => {
  if (pfx.length === 0 || pfx.length > MAX_PFX_BYTES) throw new CertificateRejectedError('invalidFile')

  const p12 = readPkcs12(pfx, password)
  const keyBags = [
    ...bagsOf(p12, forge.pki.oids.pkcs8ShroudedKeyBag ?? ''),
    ...bagsOf(p12, forge.pki.oids.keyBag ?? ''),
  ]
  const key = keyBags.find((bag) => bag.key)?.key as forge.pki.rsa.PrivateKey | undefined
  if (!key) throw new CertificateRejectedError('missingPrivateKey')

  const certificates = bagsOf(p12, forge.pki.oids.certBag ?? '').flatMap((bag) => (bag.cert ? [bag.cert] : []))
  const leaf = certificates.find((certificate) => matchesKey(certificate, key))
  if (!leaf) throw new CertificateRejectedError('missingPrivateKey')

  if (now < leaf.validity.notBefore) throw new CertificateRejectedError('notYetValid')
  if (now > leaf.validity.notAfter) throw new CertificateRejectedError('expired')

  const cnpj = cnpjFromSubjectAltName(leaf) ?? cnpjFromCommonName(leaf)
  if (!cnpj) throw new CertificateRejectedError('missingCnpj')

  return {
    cnpj,
    companyName: companyNameFromCommonName(leaf),
    validFrom: leaf.validity.notBefore,
    validUntil: leaf.validity.notAfter,
    privateKeyPem: forge.pki.privateKeyToPem(key),
    certificatePem: forge.pki.certificateToPem(leaf),
    certificateBase64: certificateDerBase64(leaf),
    chainPem: certificates
      .filter((certificate) => certificate !== leaf)
      .map((certificate) => forge.pki.certificateToPem(certificate)),
  }
}

export { type A1Certificate, type CertificateRejection, CertificateRejectedError, readA1Certificate }
