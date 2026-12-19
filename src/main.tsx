import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { pruneContentCaches } from './pwa/contentCache'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

void pruneContentCaches(__CONTENT_CACHE__).catch(() => {})
