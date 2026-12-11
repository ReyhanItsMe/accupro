// Proses utama Electron untuk AccuPro (Windows dan Linux).
// Alur: cek platform -> ambil kunci database dari safeStorage -> jalankan backend Go -> buka jendela.
// UI dimuat lewat protokol app://accupro, bukan server HTTP lokal, sehingga tidak ada port yang bisa dipanggil program lain.
const { app, BrowserWindow, dialog, protocol, safeStorage, shell } = require('electron')
const { spawn } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const APP_SCHEME = 'app'
const APP_HOST = 'accupro'
const ORIGIN = `${APP_SCHEME}://${APP_HOST}`
const SUPPORTED_PLATFORMS = new Set(['win32', 'linux'])
const KEY_FILE = 'db-key.bin'
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
}

// Harus dipanggil sebelum app siap agar protokol app:// diperlakukan seperti origin web biasa.
protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

// Nama tetap agar folder data sama di mode dev dan build terpasang (bukan dari nama paket npm).
app.setName('AccuPro')

const state = { backend: null, port: 0, token: '', distDir: '' }

// Log sederhana ke desktop.log di folder data pengguna. Dipakai untuk mendiagnosis masalah saat start.
function logLine(message) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true })
    fs.appendFileSync(path.join(app.getPath('userData'), 'desktop.log'), `${new Date().toISOString()} ${message}\n`)
  } catch {
    // Log tidak boleh menghentikan aplikasi.
  }
}

function fail(message) {
  dialog.showErrorBox('AccuPro', message)
  app.quit()
}

function backendPath() {
  const name = process.platform === 'win32' ? 'desktop_server-windows-amd64.exe' : 'desktop_server-linux-amd64'
  return app.isPackaged
    ? path.join(process.resourcesPath, 'backend', name)
    : path.join(__dirname, 'bin', name)
}

function distPath() {
  return app.isPackaged ? path.join(app.getAppPath(), 'dist') : path.join(__dirname, '..', 'dist')
}

// Kunci database dibuat sekali, lalu disimpan terenkripsi oleh sistem (DPAPI di Windows, keyring di Linux).
function databaseKeyHex() {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Layanan penyimpanan kunci sistem tidak tersedia, jadi AccuPro tidak bisa menyimpan data dengan aman. Di Linux, pasang dan jalankan GNOME Keyring atau KWallet, lalu buka ulang AccuPro.')
  }
  if (process.platform === 'linux' && typeof safeStorage.getSelectedStorageBackend === 'function' && safeStorage.getSelectedStorageBackend() === 'basic_text') {
    throw new Error('Tidak ada keyring di sistem ini (GNOME Keyring atau KWallet). AccuPro menolak menyimpan kunci tanpa perlindungan. Pasang keyring, lalu buka ulang AccuPro.')
  }
  const file = path.join(app.getPath('userData'), KEY_FILE)
  if (fs.existsSync(file)) return safeStorage.decryptString(fs.readFileSync(file))
  const hex = crypto.randomBytes(32).toString('hex')
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  fs.writeFileSync(file, safeStorage.encryptString(hex), { mode: 0o600 })
  return hex
}

function startBackend(keyHex) {
  const dataDir = path.join(app.getPath('userData'), 'data')
  const token = crypto.randomBytes(32).toString('hex')
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  const child = spawn(backendPath(), [], {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    env: { ...process.env, ACCUPRO_DATA_DIR: dataDir, ACCUPRO_TOKEN: token },
  })
  const log = fs.createWriteStream(path.join(app.getPath('userData'), 'backend.log'), { flags: 'a' })
  child.stderr.pipe(log)
  return new Promise((resolve, reject) => {
    let out = ''
    const timer = setTimeout(() => reject(new Error('Backend AccuPro tidak siap dalam 15 detik.')), 15000)
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`Backend AccuPro berhenti (kode ${code}).`)) })
    child.stdout.on('data', chunk => {
      out += chunk.toString('utf8')
      const match = out.match(/ACCUPRO_PORT=(\d+)/)
      if (match) {
        clearTimeout(timer)
        child.removeAllListeners('exit')
        resolve({ child, port: Number(match[1]), token })
      }
    })
    // Kunci dikirim lewat stdin. Stdin tetap terbuka: backend berhenti sendiri saat AccuPro keluar.
    child.stdin.write(`${keyHex}\n`)
  })
}

function registerProtocol() {
  protocol.handle(APP_SCHEME, async request => {
    const url = new URL(request.url)
    if (url.host !== APP_HOST) return new Response('not found', { status: 404 })
    if (url.pathname === '/api/invoke') {
      if (request.method !== 'POST') return new Response('method not allowed', { status: 405 })
      const body = await request.arrayBuffer()
      const upstream = await fetch(`http://127.0.0.1:${state.port}/api/invoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-AccuPro-Token': state.token },
        body,
      })
      return new Response(upstream.body, {
        status: upstream.status,
        headers: { 'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      })
    }
    const requested = decodeURIComponent(url.pathname)
    const relative = requested === '/' ? 'index.html' : requested.replace(/^\/+/, '')
    const file = path.resolve(state.distDir, relative)
    if (!file.startsWith(path.resolve(state.distDir) + path.sep)) return new Response('forbidden', { status: 403 })
    try {
      const data = await fs.promises.readFile(file)
      const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'
      const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' }
      if (type.startsWith('text/html')) headers['Content-Security-Policy'] = CSP
      return new Response(data, { headers })
    } catch {
      // Rute aplikasi (SPA) kembali ke index.html. Berkas yang hilang berekstensi tetap 404.
      if (path.extname(relative)) return new Response('not found', { status: 404 })
      const html = await fs.promises.readFile(path.join(state.distDir, 'index.html'))
      return new Response(html, { headers: { 'Content-Type': MIME['.html'], 'Content-Security-Policy': CSP } })
    }
  })
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 560,
    title: 'AccuPro',
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  })
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${ORIGIN}/`)) event.preventDefault()
  })
  win.loadURL(`${ORIGIN}/`)
}

async function boot() {
  logLine(`start platform=${process.platform} packaged=${app.isPackaged} version=${app.getVersion()}`)
  if (!SUPPORTED_PLATFORMS.has(process.platform)) {
    return fail('AccuPro desktop hanya tersedia untuk Windows dan Linux. Di Android, pakai APK.')
  }
  state.distDir = distPath()
  if (!fs.existsSync(path.join(state.distDir, 'index.html'))) {
    return fail('Berkas tampilan tidak ditemukan. Jalankan "npm run desktop:web" lebih dulu.')
  }
  if (!fs.existsSync(backendPath())) {
    return fail('Backend AccuPro tidak ditemukan. Jalankan "npm run desktop:backend" lebih dulu.')
  }
  logLine('mengambil kunci database')
  const keyHex = databaseKeyHex()
  logLine('menjalankan backend')
  const backend = await startBackend(keyHex)
  logLine(`backend siap di port ${backend.port}`)
  state.backend = backend.child
  state.port = backend.port
  state.token = backend.token
  backend.child.on('exit', code => {
    dialog.showErrorBox('AccuPro', `Backend berhenti tak terduga (kode ${code}). Aplikasi akan ditutup.`)
    app.quit()
  })
  registerProtocol()
  createWindow()
  logLine('jendela dibuka')
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => {
    if (state.backend && !state.backend.killed) state.backend.kill()
  })
  app.whenReady().then(() => boot().catch(error => {
    logLine(`gagal: ${error.stack || error.message}`)
    fail(error.message)
  }))
}
