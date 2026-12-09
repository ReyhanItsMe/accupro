import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('public key generator validates, XOR-obfuscates, and writes only a release-tagged Go source file', () => {
  const generator = read('backend-go/gen_key.go')
  const generatedRuntime = read('backend-go/mobile/license_public_key_generated.go')
  const common = read('backend-go/mobile/embedded_key.go')
  const ignore = read('.gitignore')
  assert.match(generator, /^\/\/go:build ignore/)
  assert.match(generator, /strings\.TrimSpace\(os\.Getenv\("ACCU_PUBLIC_KEY"\)\)/)
  assert.match(generator, /if publicKeyHex == ""/)
  assert.match(generator, /hex\.DecodeString\(publicKeyHex\)/)
  assert.match(generator, /len\(publicKey\) != 32/)
  assert.match(generator, /value \^ xorMask/)
  assert.match(generator, /generatedLicensePublicKeyXOR = \[\]byte/)
  assert.match(generator, /embeddedLicensePublicKeyXOR = generatedLicensePublicKeyXOR/)
  assert.match(generator, /filepath\.Join\("mobile", "key_generated\.go"\)/)
  assert.match(generator, /os\.Exit\(1\)/)
  assert.match(generator, /accupro_release_key/)
  assert.match(ignore, /backend-go\/mobile\/key_generated\.go/)
  assert.match(common, /generatedLicensePublicKeyXORMask byte = 0x5a/)
  assert.match(generatedRuntime, /value \^ generatedLicensePublicKeyXORMask/)
  assert.match(generatedRuntime, /hex\.EncodeToString\(key\)/)
})

test('Android keeps the established Gomobile ABI and no longer loads a public-key asset', () => {
  const bridge = read('backend-go/mobile/bridge.go')
  const plugin = read('android/app/src/main/java/com/accupro/app/AccuProPlugin.kt')
  const signatures = [
    /func Init\(directory, deviceID, keyHex, publicKeyHex string\) error/,
    /func Invoke\(cmd, args string\) \(string, error\)/,
    /func BiometricSet\(pin string, enabled bool\) \(string, error\)/,
    /func BiometricUnlock\(\) \(string, error\)/,
  ]
  for (const signature of signatures) assert.match(bridge, signature)
  assert.match(bridge, /embeddedLicensePublicKeyHex\(\)/)
  assert.match(bridge, /handlers\.New\([\s\S]*embeddedLicensePublicKeyHex\(\)\)/)
  assert.match(plugin, /Mobile\.init\(context\.applicationInfo\.dataDir, deviceId, key, ""\)/)
  assert.doesNotMatch(plugin, /accu_public_key|context\.assets\.open\(/)
  assert.doesNotMatch(bridge, /accu_public_key\.hex/)
  assert.equal(existsSync(new URL('../android/app/src/main/assets/accu_public_key.hex', import.meta.url)), false)
  assert.equal(existsSync(new URL('../public/accu_public_key.hex', import.meta.url)), false)
})

test('CI injects the existing GitHub key variable/secret before tagged Gomobile binding, without creating an asset', () => {
  const workflow = read('.github/workflows/build-apk.yml')
  assert.match(workflow, /ACCU_PUBLIC_KEY:\s*\$\{\{ vars\.ACCU_PUBLIC_KEY_HEX \|\| secrets\.ACCU_PUBLIC_KEY_HEX \}\}/)
  assert.match(workflow, /GOMEMLIMIT=256MiB go run gen_key\.go/)
  assert.match(workflow, /go test -p 2 -tags=accupro_release_key \.\/mobile/)
  assert.match(workflow, /GOFLAGS='-p=2 -tags=accupro_release_key' gomobile bind/)
  assert.ok(workflow.indexOf('Generate and verify embedded license public key') < workflow.indexOf('Bind Go mobile AAR with embedded key'))
  assert.doesNotMatch(workflow, /accu_public_key\.hex/)
})
