import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],

  // Termux Chrome: npm run dev -> 5173.
  clearScreen: false,
  server: {
    host: '127.0.0.1', // Termux test is intentionally accessible only on this device.
    port: mode === 'termux' ? 5173 : 5173,
    strictPort: true,
    // Browser preview can render the locked gate; Termux default still binds loopback.
    allowedHosts: ['.e2b.app'],
    // Keep the browser on a same-origin URL; only Vite (not the browser) reaches Go localhost.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
        headers: { Origin: 'http://127.0.0.1:5173' },
      },
    },
  },
  envPrefix: ['VITE_'],

  build: {
    // Capacitor Android uses Chromium WebView.
    target: 'chrome105',
  },
}))
