import { createHash, createSign } from 'node:crypto'

import { NFSE_NAMESPACE } from '../xml/canonicalXml.ts'

const DSIG_NAMESPACE = 'http://www.w3.org/2000/09/xmldsig#'
const C14N = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315'
const RSA_SHA256 = 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256'
const ENVELOPED = 'http://www.w3.org/2000/09/xmldsig#enveloped-signature'
const SHA256 = 'http://www.w3.org/2001/04/xmlenc#sha256'

class UnsignableXmlError extends Error {
  constructor() {
    super('XML has no inf* element with an Id to sign')
  }
}

interface SigningCredentials {
  privateKeyPem: string
  certificateBase64: string
}

/**
 * Enveloped RSA-SHA256 signature of the element with an `Id`. The XML is built canonical already, so the
 * canonical form of the signed element is its text plus the inherited namespace declaration.
 */
const signXml = (xml: string, credentials: SigningCredentials): string => {
  const [signedElement, name, id] = xml.match(/<(inf[A-Za-z]+) Id="([^"]+)">[\s\S]*<\/\1>/) ?? []
  if (!signedElement || !name || !id) throw new UnsignableXmlError()

  const canonical = signedElement.replace(`<${name} Id=`, `<${name} xmlns="${NFSE_NAMESPACE}" Id=`)
  const digest = createHash('sha256').update(canonical).digest('base64')

  const signedInfo = [
    `<CanonicalizationMethod Algorithm="${C14N}"></CanonicalizationMethod>`,
    `<SignatureMethod Algorithm="${RSA_SHA256}"></SignatureMethod>`,
    `<Reference URI="#${id}"><Transforms>`,
    `<Transform Algorithm="${ENVELOPED}"></Transform>`,
    `<Transform Algorithm="${C14N}"></Transform></Transforms>`,
    `<DigestMethod Algorithm="${SHA256}"></DigestMethod>`,
    `<DigestValue>${digest}</DigestValue></Reference>`,
  ].join('')

  const signatureValue = createSign('RSA-SHA256')
    .update(`<SignedInfo xmlns="${DSIG_NAMESPACE}">${signedInfo}</SignedInfo>`)
    .sign(credentials.privateKeyPem, 'base64')

  const signature = [
    `<Signature xmlns="${DSIG_NAMESPACE}">`,
    `<SignedInfo>${signedInfo}</SignedInfo>`,
    `<SignatureValue>${signatureValue}</SignatureValue>`,
    `<KeyInfo><X509Data><X509Certificate>${credentials.certificateBase64}</X509Certificate></X509Data></KeyInfo>`,
    '</Signature>',
  ].join('')

  const rootClose = xml.lastIndexOf('</')

  return xml.slice(0, rootClose) + signature + xml.slice(rootClose)
}

export { type SigningCredentials, signXml, UnsignableXmlError }
