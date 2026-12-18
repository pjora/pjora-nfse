import type { Environment } from '../domain/Dps.ts'

/** `reached: false` means the government did not answer: the outcome is unknown, never "refused". */
type GovResult = { reached: true; status: number; json: Record<string, unknown> } | { reached: false }

interface SefinGateway {
  sendDps(signedXml: string): Promise<GovResult>
  findDps(dpsId: string): Promise<GovResult>
  findNfse(accessKey: string): Promise<GovResult>
}

const sefinHosts = {
  production: 'sefin.nfse.gov.br',
  restricted: 'sefin.producaorestrita.nfse.gov.br',
} as const satisfies Record<Environment, string>

const publicLookupUrl = (accessKey: string): string =>
  `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${accessKey}`

export { type GovResult, publicLookupUrl, sefinHosts, type SefinGateway }
