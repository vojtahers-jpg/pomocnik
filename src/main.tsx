import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './business.css'
import './features/gym/gym.css'
import App from './App.tsx'
import { registerSW } from 'virtual:pwa-register'
import { installViewportGuard } from './lib/viewportGuard'

// iOS (aplikace z plochy) nechává stránku odrolovanou – viz lib/viewportGuard.ts
installViewportGuard()

// Register service worker
const updateSW = registerSW({
  onNeedRefresh() {
    if (confirm('Je k dispozici nová verze Pomocníka. Aktualizovat?')) {
      updateSW(true)
    }
  },
  onOfflineReady() {
    console.log('App ready to work offline')
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
