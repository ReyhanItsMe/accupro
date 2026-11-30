import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],

  // Termux Chrome: npm run dev -> 5173; Tauri: npm run dev:tauri -> 1420.
  clearScreen: false,
  server: {
    host: '127.0.0.1', // Termux test is intentionally accessible only on this device.
    port: mode === 'termux' ? 5173 : 1420,
    strictPort: true,
    // Browser preview can render the locked gate; Termux default still binds loopback.
    allowedHosts: ['.e2b.app'],
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],

  build: {
    // Tauri memakai Chromium (Windows/Android) atau WebKit (macOS/Linux/iOS)
    target: process.env.TAURI_ENV_PLATFORM === 'android' ? 'chrome105' : 'safari13',
    minify: !process.env.TAURI_ENV_DEBUG,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
  },
}))
