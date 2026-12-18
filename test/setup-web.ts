import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// jsdom has no modal dialog: open it, focus inside, close it with Escape and fire "close", as browsers do.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
    this.querySelector<HTMLElement>('a[href], button, input')?.focus()
    this.addEventListener('keydown', (event) => event.key === 'Escape' && this.close())
  }

  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return

    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}
