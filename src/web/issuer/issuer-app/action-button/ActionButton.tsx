import type { ButtonHTMLAttributes } from 'react'

import styles from './styles.module.scss'

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary'
}

const ActionButton = ({ variant = 'primary', className, type = 'button', ...buttonProps }: ActionButtonProps) => (
  <button
    {...buttonProps}
    type={type}
    className={[styles.button, styles[variant], className].filter(Boolean).join(' ')}
  />
)

export { ActionButton }
