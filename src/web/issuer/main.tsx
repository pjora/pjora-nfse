import '../styles/global.scss'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { IssuerApp } from './issuer-app/IssuerApp.tsx'

const container = document.getElementById('issuer')
if (!container) throw new Error('The issuer page has no #issuer element.')

createRoot(container).render(
  <StrictMode>
    <IssuerApp />
  </StrictMode>
)
