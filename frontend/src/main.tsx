import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { APP_TITLE } from './config/env'
import './i18n' // initializes i18next (persisted language) before render
import './store/useThemeStore' // initializes the persisted theme on <html> before render

// Browser tab title is env-configurable (VITE_APP_TITLE, see .env.example)
document.title = `${APP_TITLE} — Enterprise Ticketing`

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
