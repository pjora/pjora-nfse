import { useState } from 'react'

import type { IssuedNota } from '../../issuer-api.ts'
import { ActionButton } from '../action-button/ActionButton.tsx'
import styles from './styles.module.scss'

interface IssuedStepProps {
  nota: IssuedNota
  onIssueAnother: () => void
}

const downloadFile = (contents: BlobPart, type: string, fileName: string) => {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')

  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

const base64Bytes = (base64: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))

const IssuedStep = ({ nota, onIssueAnother }: IssuedStepProps) => {
  const [isKeyCopied, setIsKeyCopied] = useState(false)
  const { danfseBase64, nfseXml } = nota
  const fileName = `nfse-${nota.nfseNumber ?? nota.accessKey}`

  const copyAccessKey = async () => {
    await navigator.clipboard.writeText(nota.accessKey)
    setIsKeyCopied(true)
  }

  return (
    <section className={styles.step} aria-labelledby="issued-title">
      <p className={styles.badge}>Autorizada pela Sefin Nacional</p>
      <h1 id="issued-title" className={styles.title}>
        {nota.nfseNumber ? `NFS-e nº ${nota.nfseNumber} emitida` : 'NFS-e emitida'}
      </h1>
      <p className={styles.lead}>
        Baixe o DANFSe e o XML agora: nada fica salvo aqui. Depois, a nota continua no portal nacional pela chave de
        acesso.
      </p>

      <div className={styles.downloads}>
        {danfseBase64 && (
          <ActionButton onClick={() => downloadFile(base64Bytes(danfseBase64), 'application/pdf', `${fileName}.pdf`)}>
            Baixar DANFSe (PDF)
          </ActionButton>
        )}
        {nfseXml && (
          <ActionButton variant="secondary" onClick={() => downloadFile(nfseXml, 'application/xml', `${fileName}.xml`)}>
            Baixar XML
          </ActionButton>
        )}
      </div>

      {!nfseXml && (
        <p className={styles.notice}>
          A Sefin autorizou a nota, mas não devolveu o XML agora. Baixe o XML e o DANFSe pela consulta pública abaixo.
        </p>
      )}

      <div className={styles.key}>
        <p className={styles.keyLabel} id="access-key-label">
          Chave de acesso
        </p>
        <p className={styles.keyValue} aria-labelledby="access-key-label">
          {nota.accessKey}
        </p>
        <div className={styles.keyActions}>
          <ActionButton variant="secondary" onClick={() => void copyAccessKey()}>
            {isKeyCopied ? 'Chave copiada' : 'Copiar chave'}
          </ActionButton>
          <a className={styles.lookup} href={nota.publicLookupUrl} target="_blank" rel="noreferrer">
            Ver na consulta pública
          </a>
        </div>
        <p className="visually-hidden" aria-live="polite">
          {isKeyCopied ? 'Chave de acesso copiada.' : ''}
        </p>
      </div>

      <ActionButton variant="secondary" onClick={onIssueAnother}>
        Emitir outra nota
      </ActionButton>
    </section>
  )
}

export { IssuedStep }
