import { useState } from 'react'

import type { CertificateCredentials, CertificateSummary, IssuedNota } from '../issuer-api.ts'
import { CertificateStep } from './certificate-step/CertificateStep.tsx'
import { IssuedStep } from './issued-step/IssuedStep.tsx'
import { NotaStep } from './nota-step/NotaStep.tsx'
import { PjoraDialog } from './pjora-dialog/PjoraDialog.tsx'
import styles from './styles.module.scss'

/** The certificate and its password live only in this state: never in storage, gone when the tab closes. */
type IssuerState =
  | { step: 'certificate' }
  | { step: 'nota'; credentials: CertificateCredentials; certificate: CertificateSummary }
  | { step: 'issued'; credentials: CertificateCredentials; certificate: CertificateSummary; nota: IssuedNota }

const STEPS = [
  { step: 'certificate', label: 'Certificado' },
  { step: 'nota', label: 'Dados da nota' },
  { step: 'issued', label: 'Nota emitida' },
] as const

const IssuerApp = () => {
  const [state, setState] = useState<IssuerState>({ step: 'certificate' })
  const [hasSeenPjoraDialog, setHasSeenPjoraDialog] = useState(false)
  const [isPjoraDialogOpen, setIsPjoraDialogOpen] = useState(false)

  const showIssuedNota = (credentials: CertificateCredentials, certificate: CertificateSummary, nota: IssuedNota) => {
    setState({ step: 'issued', credentials, certificate, nota })
    window.scrollTo({ top: 0 })

    if (hasSeenPjoraDialog) return
    setHasSeenPjoraDialog(true)
    setIsPjoraDialogOpen(true)
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <a className={styles.home} href="/">
          <span className={styles.logo} aria-hidden="true">
            <svg viewBox="0 0 120 120" width="18" height="18">
              <path
                d="M46 60H70A20 20 0 0 0 70 20H46V80A24 24 0 0 1 22 104H14"
                fill="none"
                stroke="currentColor"
                strokeWidth="18"
              />
            </svg>
          </span>
          Emissor NFS-e
        </a>

        <ol className={styles.steps} aria-label="Etapas">
          {STEPS.map(({ step, label }, index) => (
            <li key={step} className={styles.stepItem} aria-current={state.step === step ? 'step' : undefined}>
              <span className={styles.stepNumber}>{String(index + 1).padStart(2, '0')}</span> {label}
            </li>
          ))}
        </ol>
      </header>

      <main className={styles.main}>
        {state.step === 'certificate' && (
          <CertificateStep
            onOpened={(credentials, certificate) => setState({ step: 'nota', credentials, certificate })}
          />
        )}

        {state.step === 'nota' && (
          <NotaStep
            credentials={state.credentials}
            certificate={state.certificate}
            onIssued={(nota) => showIssuedNota(state.credentials, state.certificate, nota)}
            onChangeCertificate={() => setState({ step: 'certificate' })}
          />
        )}

        {state.step === 'issued' && (
          <IssuedStep
            nota={state.nota}
            onIssueAnother={() =>
              setState({ step: 'nota', credentials: state.credentials, certificate: state.certificate })
            }
          />
        )}
      </main>

      <footer className={styles.footer}>
        Código aberto em <a href="https://github.com/pjora/pjora-nfse">github.com/pjora/pjora-nfse</a> · um projeto da{' '}
        <a href="https://pjora.app">PJora</a>
      </footer>

      {isPjoraDialogOpen && <PjoraDialog onClose={() => setIsPjoraDialogOpen(false)} />}
    </div>
  )
}

export { IssuerApp }
