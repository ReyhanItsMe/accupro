// Membangun backend desktop untuk Windows dan Linux (amd64) ke desktop/bin.
// Backend tidak memakai cgo, jadi bisa dibangun lintas platform dari mesin mana pun.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const outDir = join(root, 'desktop', 'bin')
const go = process.env.GO || 'go'
const targets = [
  ['linux', 'desktop_server-linux-amd64'],
  ['windows', 'desktop_server-windows-amd64.exe'],
]

mkdirSync(outDir, { recursive: true })
for (const [goos, name] of targets) {
  console.log(`[desktop] membangun ${name}`)
  execFileSync(go, ['build', '-trimpath', '-ldflags=-s -w', '-o', join(outDir, name), './cmd/desktop_server'], {
    cwd: join(root, 'backend-go'),
    stdio: 'inherit',
    env: { ...process.env, CGO_ENABLED: '0', GOOS: goos, GOARCH: 'amd64' },
  })
}
console.log('[desktop] selesai')
