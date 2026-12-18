import { type FormEvent, useState } from 'react'

import { brasiliaToday, formatDate, formatTaxId, parseMoneyToCents } from '../../brazilianFormats.ts'
import {
  type CertificateCredentials,
  type CertificateSummary,
  type GovError,
  type IssuedNota,
  issueNota,
  listMunicipalities,
  type Municipality,
  type NotaDraft,
} from '../../issuer-api.ts'
import { ActionButton } from '../action-button/ActionButton.tsx'
import { FormField } from '../form-field/FormField.tsx'
import { NotaPreview } from './nota-preview/NotaPreview.tsx'
import { SERVICE_CODES_URL, STATES } from './nota-step-config.ts'
import styles from './styles.module.scss'

interface NotaStepProps {
  credentials: CertificateCredentials
  certificate: CertificateSummary
  onIssued: (nota: IssuedNota) => void
  onChangeCertificate: () => void
}

/** A nota sent without a final answer: retrying it must reuse both the number and the data. */
interface PendingAttempt {
  dpsNumber: number
  nota: NotaDraft
}

type Outcome =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'rejected'; errors: GovError[] }
  | { kind: 'noAnswer' }
  | { kind: 'refused'; message: string }

const emptyDraft = (): NotaDraft => ({
  regime: 'meEpp',
  simplesTaxPercent: '',
  cityCode: '',
  municipalRegistration: '',
  taker: { taxId: '', name: '', email: '' },
  serviceCode: '',
  description: '',
  competence: brasiliaToday(new Date()),
  valueCents: undefined,
})

const NotaStep = ({ credentials, certificate, onIssued, onChangeCertificate }: NotaStepProps) => {
  const [draft, setDraft] = useState(emptyDraft)
  const [valueText, setValueText] = useState('')
  const [state, setState] = useState('')
  const [municipalities, setMunicipalities] = useState<Municipality[]>([])
  const [municipalitiesError, setMunicipalitiesError] = useState<string>()
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' })
  const [pendingAttempt, setPendingAttempt] = useState<PendingAttempt>()

  const isLocked = outcome.kind === 'sending' || pendingAttempt !== undefined

  const updateDraft = <Field extends keyof NotaDraft>(field: Field, value: NotaDraft[Field]) =>
    setDraft((current) => ({ ...current, [field]: value }))

  const updateTaker = (field: keyof NotaDraft['taker'], value: string) =>
    setDraft((current) => ({ ...current, taker: { ...current.taker, [field]: value } }))

  const chooseState = async (chosenState: string) => {
    setState(chosenState)
    setDraft((current) => ({ ...current, cityCode: '' }))
    setMunicipalities([])
    setMunicipalitiesError(undefined)
    if (!chosenState) return

    try {
      setMunicipalities(await listMunicipalities(chosenState))
    } catch {
      setMunicipalitiesError('Não conseguimos carregar os municípios. Escolha a UF de novo.')
    }
  }

  const sendNota = async (attempt: PendingAttempt) => {
    setOutcome({ kind: 'sending' })
    setPendingAttempt(attempt)

    const answer = await issueNota(credentials, attempt.nota, attempt.dpsNumber)

    if (answer.kind === 'noAnswer') return setOutcome({ kind: 'noAnswer' })

    setPendingAttempt(undefined)

    if (answer.kind === 'issued') return onIssued(answer.nota)
    if (answer.kind === 'invalid') {
      setFieldErrors(Object.fromEntries(answer.issues.map((issue) => [issue.path, issue.message])))
      return setOutcome({ kind: 'idle' })
    }

    setOutcome(answer)
  }

  const signAndIssue = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const valueCents = parseMoneyToCents(valueText)
    if (valueCents === undefined || valueCents === 0) {
      return setFieldErrors({ valueCents: 'Informe o valor do serviço, como 1.500,00.' })
    }

    setFieldErrors({})
    // The number is chosen once, before the first attempt: a retry after a lost answer reuses it (Anexo I, nDPS).
    void sendNota({ dpsNumber: Date.now(), nota: { ...draft, valueCents } })
  }

  return (
    <section className={styles.step} aria-labelledby="nota-title">
      <div className={styles.main}>
        <h1 id="nota-title" className={styles.title}>
          Dados da nota
        </h1>

        <div className={styles.issuer}>
          <div>
            <p className={styles.issuerName}>{certificate.companyName}</p>
            <p className={styles.issuerMeta}>
              CNPJ {formatTaxId(certificate.cnpj)} · certificado válido até {formatDate(certificate.validUntil)}
            </p>
          </div>
          <ActionButton variant="secondary" onClick={onChangeCertificate} disabled={isLocked}>
            Trocar certificado
          </ActionButton>
        </div>

        <form className={styles.form} onSubmit={signAndIssue} noValidate>
          <fieldset className={styles.group} disabled={isLocked}>
            <legend className={styles.legend}>Prestador</legend>

            <fieldset className={styles.choices}>
              <legend className={styles.choicesLegend}>Regime no Simples Nacional</legend>
              <label className={styles.choice}>
                <input
                  type="radio"
                  name="regime"
                  checked={draft.regime === 'meEpp'}
                  onChange={() => setDraft((current) => ({ ...current, regime: 'meEpp' }))}
                />
                ME ou EPP
              </label>
              <label className={styles.choice}>
                <input
                  type="radio"
                  name="regime"
                  checked={draft.regime === 'mei'}
                  onChange={() => setDraft((current) => ({ ...current, regime: 'mei', simplesTaxPercent: '' }))}
                />
                MEI
              </label>
            </fieldset>

            {draft.regime === 'meEpp' && (
              <FormField
                id="simples-tax-percent"
                label="Alíquota do Simples Nacional (%)"
                hint="A alíquota efetiva do DAS deste mês, que a nota informa ao tomador. Veja no seu PGDAS-D ou com seu contador."
                error={fieldErrors.simplesTaxPercent}
              >
                {(control) => (
                  <input
                    {...control}
                    inputMode="decimal"
                    placeholder="6,00"
                    value={draft.simplesTaxPercent}
                    onChange={(event) => updateDraft('simplesTaxPercent', event.currentTarget.value)}
                  />
                )}
              </FormField>
            )}

            <div className={styles.row}>
              <FormField id="state" label="UF">
                {(control) => (
                  <select {...control} value={state} onChange={(event) => void chooseState(event.currentTarget.value)}>
                    <option value="">Escolha</option>
                    {STATES.map((stateCode) => (
                      <option key={stateCode}>{stateCode}</option>
                    ))}
                  </select>
                )}
              </FormField>

              <FormField id="city" label="Município do prestador" error={municipalitiesError ?? fieldErrors.cityCode}>
                {(control) => (
                  <select
                    {...control}
                    value={draft.cityCode}
                    disabled={municipalities.length === 0}
                    onChange={(event) => updateDraft('cityCode', event.currentTarget.value)}
                  >
                    <option value="">{state ? 'Escolha o município' : 'Escolha a UF primeiro'}</option>
                    {municipalities.map((municipality) => (
                      <option key={municipality.code} value={municipality.code}>
                        {municipality.name}
                      </option>
                    ))}
                  </select>
                )}
              </FormField>
            </div>

            <FormField
              id="municipal-registration"
              label="Inscrição municipal (opcional)"
              error={fieldErrors.municipalRegistration}
            >
              {(control) => (
                <input
                  {...control}
                  value={draft.municipalRegistration}
                  onChange={(event) => updateDraft('municipalRegistration', event.currentTarget.value)}
                />
              )}
            </FormField>
          </fieldset>

          <fieldset className={styles.group} disabled={isLocked}>
            <legend className={styles.legend}>Tomador</legend>

            <FormField id="taker-tax-id" label="CPF ou CNPJ" error={fieldErrors['taker.taxId']}>
              {(control) => (
                <input
                  {...control}
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft.taker.taxId}
                  onChange={(event) => updateTaker('taxId', event.currentTarget.value)}
                />
              )}
            </FormField>

            <FormField id="taker-name" label="Nome ou razão social" error={fieldErrors['taker.name']}>
              {(control) => (
                <input
                  {...control}
                  autoComplete="off"
                  value={draft.taker.name}
                  onChange={(event) => updateTaker('name', event.currentTarget.value)}
                />
              )}
            </FormField>

            <FormField id="taker-email" label="E-mail (opcional)" error={fieldErrors['taker.email']}>
              {(control) => (
                <input
                  {...control}
                  type="email"
                  autoComplete="off"
                  value={draft.taker.email}
                  onChange={(event) => updateTaker('email', event.currentTarget.value)}
                />
              )}
            </FormField>
          </fieldset>

          <fieldset className={styles.group} disabled={isLocked}>
            <legend className={styles.legend}>Serviço</legend>

            <FormField
              id="service-code"
              label="Código de tributação nacional"
              hint={
                <>
                  Seis dígitos, como 010101. Encontre o seu na{' '}
                  <a href={SERVICE_CODES_URL} target="_blank" rel="noreferrer">
                    documentação técnica da NFS-e
                  </a>
                  .
                </>
              }
              error={fieldErrors.serviceCode}
            >
              {(control) => (
                <input
                  {...control}
                  inputMode="numeric"
                  maxLength={6}
                  value={draft.serviceCode}
                  onChange={(event) => updateDraft('serviceCode', event.currentTarget.value.replace(/\D/g, ''))}
                />
              )}
            </FormField>

            <FormField id="description" label="Descrição do serviço" error={fieldErrors.description}>
              {(control) => (
                <textarea
                  {...control}
                  maxLength={2000}
                  value={draft.description}
                  onChange={(event) => updateDraft('description', event.currentTarget.value)}
                />
              )}
            </FormField>

            <div className={styles.row}>
              <FormField id="competence" label="Competência" error={fieldErrors.competence}>
                {(control) => (
                  <input
                    {...control}
                    type="date"
                    value={draft.competence}
                    onChange={(event) => updateDraft('competence', event.currentTarget.value)}
                  />
                )}
              </FormField>

              <FormField id="value" label="Valor do serviço (R$)" error={fieldErrors.valueCents}>
                {(control) => (
                  <input
                    {...control}
                    inputMode="decimal"
                    placeholder="1.500,00"
                    value={valueText}
                    onChange={(event) => setValueText(event.currentTarget.value)}
                  />
                )}
              </FormField>
            </div>
          </fieldset>

          {outcome.kind === 'rejected' && (
            <div className={styles.problem} role="alert">
              <p className={styles.problemTitle}>A Sefin Nacional recusou a nota. Corrija e envie de novo:</p>
              <ul>
                {outcome.errors.map((error) => (
                  <li key={`${error.code}-${error.message}`}>
                    <strong>{error.code}</strong> {error.message}
                    {error.detail && ` (${error.detail})`}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {outcome.kind === 'refused' && (
            <p className={styles.problem} role="alert">
              {outcome.message}
            </p>
          )}

          {outcome.kind === 'noAnswer' && pendingAttempt ? (
            <div className={styles.unknown} role="alert">
              <p className={styles.problemTitle}>A Sefin Nacional não respondeu a tempo.</p>
              <p>
                A nota pode ter sido emitida ou não. Verificar consulta a Sefin pelo mesmo número e só envia de novo se
                a nota não existir, então não há risco de emitir duas vezes.
              </p>
              <ActionButton onClick={() => void sendNota(pendingAttempt)}>Verificar e tentar de novo</ActionButton>
            </div>
          ) : (
            <ActionButton type="submit" disabled={isLocked}>
              {outcome.kind === 'sending' ? 'Assinando e enviando…' : 'Assinar e emitir'}
            </ActionButton>
          )}
        </form>
      </div>

      <NotaPreview
        certificate={certificate}
        draft={draft}
        cityName={municipalities.find((municipality) => municipality.code === draft.cityCode)?.name}
        valueCents={parseMoneyToCents(valueText)}
      />
    </section>
  )
}

export { NotaStep }
