import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// DYSLEXIA FRIENDLY (2026-12-18, sheets/userFonts.ts): its faces declared; the browser downloads one only once someone picks it.
import '@fontsource/opendyslexic/400.css'
import '@fontsource/opendyslexic/700.css'
import App from './App.tsx'
import SheetPage from './SheetPage.tsx'

// ?sheet=true renders the standalone full-tab character sheet instead of the app
const isSheetTab = new URLSearchParams(window.location.search).has('sheet')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isSheetTab ? <SheetPage /> : <App />}
  </StrictMode>,
)
