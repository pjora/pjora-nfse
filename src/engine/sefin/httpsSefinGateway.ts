import https from 'node:https'
import { gunzipSync, gzipSync } from 'node:zlib'

import type { A1Certificate } from '../certificate/a1Certificate.ts'
import type { Environment } from '../domain/Dps.ts'
import { type GovResult, type SefinGateway, sefinHosts } from './SefinGateway.ts'

const TIMEOUT_MS = 30_000
const SEFIN_PREFIX = '/SefinNacional'

interface RawResponse {
  status: number
  body: Buffer
}

const gzipBase64 = (xml: string): string => gzipSync(Buffer.from(xml, 'utf8')).toString('base64')

/** Parses the answer and unzips every `*XmlGZipB64` field into its `*Xml` twin. */
const decodeGovJson = (body: Buffer): Record<string, unknown> => {
  const text = body.toString('utf8')

  try {
    const json = JSON.parse(text) as Record<string, unknown>
    const unzipped = Object.entries(json)
      .filter(([key, value]) => key.endsWith('XmlGZipB64') && typeof value === 'string')
      .map(([key, value]) => [
        key.replace('GZipB64', ''),
        gunzipSync(Buffer.from(value as string, 'base64')).toString('utf8'),
      ])

    return { ...json, ...Object.fromEntries(unzipped) }
  } catch {
    return { raw: text.slice(0, 4000) }
  }
}

/**
 * The Sefin asks for the client certificate through TLS renegotiation, which `fetch` doesn't do, so this adapter uses
 * `https.request`. The key goes as PEM straight from memory, never to a file.
 */
const createHttpsSefinGateway = (environment: Environment, certificate: A1Certificate): SefinGateway => {
  const host = sefinHosts[environment]

  const request = (method: 'GET' | 'POST', path: string, payload?: string): Promise<RawResponse> =>
    new Promise((resolve, reject) => {
      const outgoing = https.request(
        {
          host,
          path,
          method,
          key: certificate.privateKeyPem,
          cert: [certificate.certificatePem, ...certificate.chainPem].join('\n'),
          timeout: TIMEOUT_MS,
          headers: { accept: 'application/json', ...(payload ? { 'content-type': 'application/json' } : {}) },
        },
        (response) => {
          const chunks: Buffer[] = []

          response.on('data', (chunk: Buffer) => chunks.push(chunk))
          response.on('end', () => resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks) }))
        }
      )

      outgoing.on('timeout', () => outgoing.destroy(new Error('timeout')))
      outgoing.on('error', reject)
      if (payload) outgoing.write(payload)
      outgoing.end()
    })

  const exchange = async (method: 'GET' | 'POST', path: string, body?: Record<string, string>): Promise<GovResult> => {
    try {
      const response = await request(method, path, body && JSON.stringify(body))

      return { reached: true, status: response.status, json: decodeGovJson(response.body) }
    } catch {
      return { reached: false }
    }
  }

  return {
    sendDps: (signedXml) => exchange('POST', `${SEFIN_PREFIX}/nfse`, { dpsXmlGZipB64: gzipBase64(signedXml) }),
    findDps: (dpsId) => exchange('GET', `${SEFIN_PREFIX}/dps/${dpsId}`),
    findNfse: (accessKey) => exchange('GET', `${SEFIN_PREFIX}/nfse/${accessKey}`),
  }
}

export { createHttpsSefinGateway, decodeGovJson }
