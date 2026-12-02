import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App.jsx'
import { isTauri } from './services/tauriBridge.js'
import './index.css'

// Android memakai inset native dari MainActivity; jangan tambahkan env() untuk kedua kalinya.
if (isTauri() && /Android/i.test(navigator.userAgent)) {
  document.documentElement.classList.add('accupro-native-android')
}

// Keep app imagery in place while leaving normal links and controls draggable as usual.
document.addEventListener('dragstart', event => {
  if (event.target instanceof Element && event.target.closest('img')) event.preventDefault()
}, true)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
