import { type FormEvent, useState } from 'react'

import { type CertificateCredentials, type CertificateSummary, openCertificate } from '../../issuer-api.ts'
import { ActionButton } from '../action-button/ActionButton.tsx'
import { FormField } from '../form-field/FormField.tsx'
import styles from './styles.module.scss'

interface CertificateStepProps {
  onOpened: (credentials: CertificateCredentials, certificate: CertificateSummary) => void
}

const CertificateStep = ({ onOpened }: CertificateStepProps) => {
  const [file, setFile] = useState<File>()
  const [password, setPassword] = useState('')
  const [refusal, setRefusal] = useState<string>()
  const [isOpening, setIsOpening] = useState(false)

  const openSelectedCertificate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!file) return setRefusal('Escolha o arquivo do certificado.')

    setIsOpening(true)
    setRefusal(undefined)

    const credentials = { file, password }
    const answer = await openCertificate(credentials)

    setIsOpening(false)
    if (answer.kind === 'refused') return setRefusal(answer.message)

    onOpened(credentials, answer.certificate)
  }

  return (
    <section className={styles.step} aria-labelledby="certificate-title">
      <h1 id="certificate-title" className={styles.title}>
        Comece pelo certificado da empresa
      </h1>
      <p className={styles.lead}>
        A nota é assinada com o certificado digital A1 (e-CNPJ). Ele só é usado para assinar esta nota e depois
        descartado.
      </p>

      <form className={styles.form} onSubmit={openSelectedCertificate} noValidate>
        <FormField id="certificate-file" label="Certificado A1 (.pfx ou .p12)">
          {(control) => (
            <input
              {...control}
              type="file"
              accept=".pfx,.p12,application/x-pkcs12"
              onChange={(event) => setFile(event.currentTarget.files?.[0])}
            />
          )}
        </FormField>

        <FormField id="certificate-password" label="Senha do certificado">
          {(control) => (
            <input
              {...control}
              type="password"
              autoComplete="off"
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
            />
          )}
        </FormField>

        {refusal && (
          <p className={styles.refusal} role="alert">
            {refusal}
          </p>
        )}

        <ActionButton type="submit" disabled={isOpening}>
          {isOpening ? 'Abrindo o certificado…' : 'Abrir certificado'}
        </ActionButton>
      </form>

      <aside className={styles.promise} aria-label="O que acontece com o certificado">
        <strong>Nada fica salvo.</strong> O arquivo e a senha vão direto para o servidor que assina a nota, ficam só na
        memória durante o pedido e são descartados. Nada vai para banco de dados, log ou cookie.
      </aside>
    </section>
  )
}

export { CertificateStep }
