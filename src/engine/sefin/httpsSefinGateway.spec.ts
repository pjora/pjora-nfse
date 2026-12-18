import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

import { decodeGovJson } from './httpsSefinGateway.ts'

describe('decodeGovJson', () => {
  it('unzips every *XmlGZipB64 field into its *Xml twin', () => {
    const body = Buffer.from(
      JSON.stringify({ chaveAcesso: '1', nfseXmlGZipB64: gzipSync('<NFSe/>').toString('base64') })
    )

    expect(decodeGovJson(body)).toMatchObject({ chaveAcesso: '1', nfseXml: '<NFSe/>' })
  })

  it('keeps an answer that is not JSON as raw text', () => {
    expect(decodeGovJson(Buffer.from('<html>Bad gateway</html>'))).toEqual({ raw: '<html>Bad gateway</html>' })
  })
})
