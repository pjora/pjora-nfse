interface CertificateCredentials {
  file: File
  password: string
}

interface CertificateSummary {
  cnpj: string
  companyName: string
  validUntil: string
}

interface Municipality {
  code: string
  name: string
}

interface NotaDraft {
  regime: 'mei' | 'meEpp'
  simplesTaxPercent: string
  cityCode: string
  municipalRegistration: string
  taker: { taxId: string; name: string; email: string }
  serviceCode: string
  description: string
  competence: string
  valueCents: number | undefined
}

interface GovError {
  code: string
  message: string
  detail?: string
}

interface IssuedNota {
  accessKey: string
  nfseNumber?: string
  issuedAt?: string
  publicLookupUrl: string
  nfseXml?: string
  danfseBase64?: string
}

interface FieldIssue {
  path: string
  message: string
}

type CertificateAnswer = { kind: 'opened'; certificate: CertificateSummary } | { kind: 'refused'; message: string }

type IssueAnswer =
  | { kind: 'issued'; nota: IssuedNota }
  | { kind: 'rejected'; errors: GovError[] }
  | { kind: 'noAnswer'; dpsNumber: number }
  | { kind: 'invalid'; issues: FieldIssue[] }
  | { kind: 'refused'; message: string }

const REFUSAL_MESSAGES: Record<string, string> = {
  invalidFile: 'Esse arquivo não é um certificado A1. Envie o .pfx ou .p12 da empresa.',
  wrongPassword: 'A senha não abre esse certificado. Confira e tente de novo.',
  missingPrivateKey: 'Esse arquivo não tem a chave privada, então não assina notas. Exporte o A1 completo.',
  notYetValid: 'Esse certificado ainda não começou a valer.',
  expired: 'Esse certificado venceu. Renove o A1 da empresa para emitir.',
  missingCnpj: 'Esse certificado não é de uma empresa (e-CNPJ).',
  tooLarge: 'O arquivo é grande demais para ser um certificado A1.',
  tooManyRequests: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
  unexpected: 'Algo deu errado do nosso lado. Tente de novo em instantes.',
}

const OFFLINE_MESSAGE = 'Não conseguimos falar com o emissor. Confira sua internet e tente de novo.'

const refusalMessage = (reason: unknown): string =>
  (typeof reason === 'string' && REFUSAL_MESSAGES[reason]) || REFUSAL_MESSAGES.unexpected!

const certificateForm = (credentials: CertificateCredentials): FormData => {
  const form = new FormData()

  form.set('certificate', credentials.file)
  form.set('password', credentials.password)

  return form
}

const postForm = async (path: string, form: FormData): Promise<{ status: number; body: Record<string, unknown> }> => {
  const response = await fetch(path, { method: 'POST', body: form })
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>

  return { status: response.status, body }
}

const openCertificate = async (credentials: CertificateCredentials): Promise<CertificateAnswer> => {
  try {
    const { status, body } = await postForm('/api/certificate', certificateForm(credentials))
    if (status !== 200) return { kind: 'refused', message: refusalMessage(body.reason) }

    return { kind: 'opened', certificate: body as unknown as CertificateSummary }
  } catch {
    return { kind: 'refused', message: OFFLINE_MESSAGE }
  }
}

const issueNota = async (
  credentials: CertificateCredentials,
  draft: NotaDraft,
  dpsNumber: number
): Promise<IssueAnswer> => {
  const form = certificateForm(credentials)
  form.set('nota', JSON.stringify({ ...draft, dpsNumber }))

  try {
    const { status, body } = await postForm('/api/nfse', form)

    if (status === 422 && body.reason === 'invalidNota') return { kind: 'invalid', issues: body.issues as FieldIssue[] }
    if (status !== 200) return { kind: 'refused', message: refusalMessage(body.reason) }
    if (body.status === 'issued') return { kind: 'issued', nota: body as unknown as IssuedNota }
    if (body.status === 'rejected') return { kind: 'rejected', errors: body.errors as GovError[] }

    return { kind: 'noAnswer', dpsNumber }
  } catch {
    // The request may have reached the Sefin, so the outcome is unknown: only a retry with the same number is safe.
    return { kind: 'noAnswer', dpsNumber }
  }
}

const listMunicipalities = async (state: string): Promise<Municipality[]> => {
  const response = await fetch(`/api/municipalities/${state}`)
  if (!response.ok) throw new Error(`municípios of ${state}: ${response.status}`)

  return (await response.json()) as Municipality[]
}

export {
  type CertificateCredentials,
  type CertificateSummary,
  type GovError,
  type IssueAnswer,
  type IssuedNota,
  issueNota,
  listMunicipalities,
  type Municipality,
  type NotaDraft,
  openCertificate,
}
