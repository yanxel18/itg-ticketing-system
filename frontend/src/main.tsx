import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { APP_TITLE } from './config/env'

// Browser tab title is env-configurable (VITE_APP_TITLE, see .env.example)
document.title = `${APP_TITLE} — Enterprise Ticketing`

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
