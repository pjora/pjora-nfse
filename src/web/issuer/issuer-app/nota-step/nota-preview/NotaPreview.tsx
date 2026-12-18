import { formatDate, formatMoney, formatTaxId } from '../../../brazilianFormats.ts'
import type { CertificateSummary, NotaDraft } from '../../../issuer-api.ts'
import styles from './styles.module.scss'

interface NotaPreviewProps {
  certificate: CertificateSummary
  draft: NotaDraft
  cityName?: string
  valueCents?: number
}

const NotaPreview = ({ certificate, draft, cityName, valueCents }: NotaPreviewProps) => (
  <aside className={styles.preview} aria-label="Prévia da nota">
    <p className={styles.kicker}>Prévia · NFS-e</p>

    <dl className={styles.parties}>
      <div>
        <dt>Prestador</dt>
        <dd>{certificate.companyName}</dd>
        <dd className={styles.mono}>{formatTaxId(certificate.cnpj)}</dd>
        {cityName && <dd>{cityName}</dd>}
      </div>
      <div>
        <dt>Tomador</dt>
        <dd>{draft.taker.name || '—'}</dd>
        <dd className={styles.mono}>{draft.taker.taxId ? formatTaxId(draft.taker.taxId) : '—'}</dd>
      </div>
    </dl>

    <p className={styles.service}>
      {draft.serviceCode && <span className={styles.mono}>{draft.serviceCode} · </span>}
      {draft.description || 'A descrição do serviço aparece aqui.'}
    </p>

    <div className={styles.total}>
      <span>Valor do serviço</span>
      <strong>{valueCents === undefined ? '—' : formatMoney(valueCents)}</strong>
    </div>

    <p className={styles.footnote}>
      Competência {draft.competence ? formatDate(draft.competence) : '—'}
      {draft.regime === 'meEpp' && draft.simplesTaxPercent && ` · Simples Nacional ${draft.simplesTaxPercent}%`}
      {draft.regime === 'mei' && ' · MEI'}
    </p>
  </aside>
)

export { NotaPreview }
