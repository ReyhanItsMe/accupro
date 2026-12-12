import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { isTauri } from './services/tauriBridge.js'
import { installDebugLog } from './services/debugLog.js'
import './index.css'

// Android memakai inset native dari MainActivity; jangan tambahkan env() untuk kedua kalinya.
if (isTauri() && /Android/i.test(navigator.userAgent)) {
  document.documentElement.classList.add('accupro-native-android')
}

// Keep app imagery in place while leaving normal links and controls draggable as usual.
document.addEventListener('dragstart', event => {
  if (event.target instanceof Element && event.target.closest('img')) event.preventDefault()
}, true)

// Log debug ke Termux hanya aktif di APK debuggable. Di build lain fungsi ini tidak melakukan apa pun.
void installDebugLog()

// Build landing (vite --mode landing, dipakai Vercel) hanya memuat situs publik.
// Import dinamis membuat kode aplikasi penuh tidak ikut dibundel di build itu.
const root = createRoot(document.getElementById('root'))
const render = Component => root.render(
  <StrictMode>
    <BrowserRouter>
      <Component />
    </BrowserRouter>
  </StrictMode>,
)

if (import.meta.env.MODE === 'landing') {
  import('./landing/LandingApp.jsx').then(module => render(module.default))
} else {
  import('./App.jsx').then(module => render(module.default))
}
