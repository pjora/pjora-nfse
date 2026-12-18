import { useEffect, useRef } from 'react'

import { MONTH_IN_PJORA, PJORA_URL } from './pjora-dialog-config.ts'
import styles from './styles.module.scss'

interface PjoraDialogProps {
  onClose: () => void
}

const PjoraDialog = ({ onClose }: PjoraDialogProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="pjora-title" onClose={onClose}>
      <p className={styles.kicker}>Nota emitida. E o resto do mês?</p>
      <h2 id="pjora-title" className={styles.title}>
        A PJora cuida da sua empresa inteira, no automático.
      </h2>
      <p className={styles.lead}>
        Este emissor é só um pedaço. Na PJora, impostos, notas, pró-labore e prazos da sua PJ andam sozinhos, e você
        acompanha tudo de um lugar.
      </p>

      <div className={styles.lia}>
        <span className={styles.liaMark} aria-hidden="true">
          IA
        </span>
        <p>
          <strong>Conheça a Lia, a assistente de IA da PJora.</strong> Pergunte do seu jeito, como “quanto vou pagar de
          DAS?”, e ela responde com os números da sua empresa, avisa antes de cada prazo e explica cada cobrança.
        </p>
      </div>

      <h3 className={styles.monthTitle}>Um mês na PJora</h3>
      <ul className={styles.month}>
        {MONTH_IN_PJORA.map((item) => (
          <li key={item.title} className={styles.monthItem}>
            <strong>{item.title}</strong>
            <span>{item.text}</span>
          </li>
        ))}
      </ul>

      <div className={styles.actions}>
        <a className={styles.cta} href={PJORA_URL} target="_blank" rel="noreferrer">
          Conhecer a PJora
        </a>
        <button className={styles.dismiss} type="button" onClick={() => dialogRef.current?.close()}>
          Agora não, só baixar a nota
        </button>
      </div>
    </dialog>
  )
}

export { PjoraDialog }
