import type { A1Certificate } from '../certificate/a1Certificate.ts'
import { renderDanfse } from '../danfse/renderDanfse.ts'
import { brasiliaDate } from '../domain/brasiliaTime.ts'
import type { Environment, Issuer, Taker } from '../domain/Dps.ts'
import type { GovResult, SefinGateway } from '../sefin/SefinGateway.ts'
import { signXml } from '../signing/xmlSignature.ts'
import { onlyDigits, xmlValue } from '../xml/canonicalXml.ts'
import { buildDps } from '../xml/dpsBuilder.ts'

/** The last série of the "aplicativo próprio" range 1–49999 (Anexo I v1.02, LEIAUTE `serie`; E0010 rejects others). */
const SERIES = '49999'

/** E0014: this município + CNPJ + série + número already produced an NFS-e (Anexo I v1.02, RN DPS). */
const DUPLICATE_DPS = 'E0014'

/** The government refuses an issue date ahead of its own clock, so ours goes 60 s back. */
const CLOCK_SKEW_MS = 60_000

interface NotaRequest {
  environment: Environment
  issuer: Issuer
  taker: Taker
  serviceCode: string
  description: string
  valueCents: number
  competence?: string
  /** Chosen by the caller before the first attempt, so a retry after a lost answer can never become a second nota. */
  dpsNumber?: number
}

interface GovError {
  code: string
  message: string
  detail?: string
}

interface DpsReference {
  dpsNumber: number
  dpsId: string
}

type IssueOutcome =
  | (DpsReference & {
      status: 'issued'
      accessKey: string
      nfseNumber?: string
      issuedAt?: string
      nfseXml?: string
      danfse?: Uint8Array
    })
  | (DpsReference & { status: 'rejected'; errors: GovError[] })
  | (DpsReference & { status: 'noAnswer' })

interface IssueContext {
  certificate: A1Certificate
  gateway: SefinGateway
  now: () => Date
}

type IssuedLookup = { accessKey: string; nfseXml?: string } | 'notFound' | 'notOurs' | 'unreachable'

const govErrors = (status: number, json: Record<string, unknown>): GovError[] => {
  const raw = json.erros ?? json.Erros ?? json.erro ?? []
  const list = (Array.isArray(raw) ? raw : [raw]) as Array<Record<string, unknown>>

  const errors = list.map((error) => ({
    code: String(error.Codigo ?? error.codigo ?? ''),
    message: String(error.Descricao ?? error.descricao ?? error.Mensagem ?? ''),
    ...(error.Complemento ? { detail: String(error.Complemento) } : {}),
  }))

  if (errors.length > 0) return errors

  const message = typeof json.raw === 'string' ? json.raw : JSON.stringify(json)

  return [{ code: `HTTP ${status}`, message: message.slice(0, 500) }]
}

const belongsToRequest = (request: NotaRequest, nfseXml: string): boolean =>
  xmlValue(nfseXml, 'vServ') === (request.valueCents / 100).toFixed(2) &&
  nfseXml.includes(`>${onlyDigits(request.taker.taxId)}<`)

const findIssued = async (gateway: SefinGateway, request: NotaRequest, dpsId: string): Promise<IssuedLookup> => {
  const lookup = await gateway.findDps(dpsId)
  if (!lookup.reached) return 'unreachable'
  if (lookup.status === 404) return 'notFound'

  const accessKey = String(lookup.json.chaveAcesso ?? '')
  if (lookup.status !== 200 || !accessKey) return 'unreachable'

  const nfse = await gateway.findNfse(accessKey)
  const nfseXml = nfse.reached ? (nfse.json.nfseXml as string | undefined) : undefined
  if (!nfseXml) return { accessKey }

  return belongsToRequest(request, nfseXml) ? { accessKey, nfseXml } : 'notOurs'
}

const issuedOutcome = async (
  reference: DpsReference,
  accessKey: string,
  nfseXml: string | undefined
): Promise<IssueOutcome> => ({
  ...reference,
  status: 'issued',
  accessKey,
  nfseXml,
  nfseNumber: nfseXml && xmlValue(nfseXml, 'nNFSe'),
  issuedAt: nfseXml && xmlValue(nfseXml, 'dhProc'),
  danfse: nfseXml ? await renderDanfse(nfseXml) : undefined,
})

const outcomeOfAnswer = async (
  result: GovResult,
  context: IssueContext,
  request: NotaRequest,
  reference: DpsReference
): Promise<IssueOutcome> => {
  if (!result.reached || result.status >= 500) return { ...reference, status: 'noAnswer' }

  const accessKey = String(result.json.chaveAcesso ?? '')
  if (result.status < 300 && accessKey) {
    return issuedOutcome(reference, accessKey, result.json.nfseXml as string | undefined)
  }

  const errors = govErrors(result.status, result.json)
  if (!errors.some((error) => error.code === DUPLICATE_DPS)) return { ...reference, status: 'rejected', errors }

  const found = await findIssued(context.gateway, request, reference.dpsId)
  if (found === 'unreachable') return { ...reference, status: 'noAnswer' }
  if (typeof found === 'object') return issuedOutcome(reference, found.accessKey, found.nfseXml)

  return { ...reference, status: 'rejected', errors }
}

/**
 * Builds, signs and sends one DPS, and keeps nothing. The number is the current time in milliseconds: Anexo I asks it
 * to be unique per município + CNPJ + série, not sequential. A retry with the same number looks the DPS up first.
 */
const issueNfse = async (request: NotaRequest, context: IssueContext): Promise<IssueOutcome> => {
  const now = context.now()
  const issuedAt = new Date(now.getTime() - CLOCK_SKEW_MS)
  const dpsNumber = request.dpsNumber ?? now.getTime()

  const dps = buildDps({
    environment: request.environment,
    issuer: request.issuer,
    series: SERIES,
    number: dpsNumber,
    issuedAt,
    competence: request.competence ?? brasiliaDate(issuedAt),
    taker: request.taker,
    serviceCode: request.serviceCode,
    description: request.description,
    valueCents: request.valueCents,
  })
  const reference = { dpsNumber, dpsId: dps.id }

  if (request.dpsNumber !== undefined) {
    const found = await findIssued(context.gateway, request, dps.id)

    if (found === 'unreachable') return { ...reference, status: 'noAnswer' }
    if (typeof found === 'object') return issuedOutcome(reference, found.accessKey, found.nfseXml)
  }

  const answer = await context.gateway.sendDps(signXml(dps.xml, context.certificate))

  return outcomeOfAnswer(answer, context, request, reference)
}

export { type GovError, type IssueContext, issueNfse, type IssueOutcome, type NotaRequest, SERIES }
