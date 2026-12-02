import { nativePlugin } from './capacitorBridge.js'

function decode64(text) {
  const binary = atob(text)
  return Uint8Array.from(binary, ch => ch.charCodeAt(0))
}
function encode64(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}
// Capacitor Android SAF plugin: never use a WebView blob URL to write a private document.
export async function showSaveFilePicker(defaultFileName, mimeType) { return (await nativePlugin.pickSave({ defaultFileName, mimeType })).result }
export async function showOpenFilePicker() { return (await nativePlugin.pickOpen()).result }
export async function writeFile(uri, bytes) { await nativePlugin.writeUri({ uri, data: encode64(bytes) }) }
export async function readFile(uri) { return decode64((await nativePlugin.readUri({ uri })).result) }
export async function writeTextFile(uri, text) { return writeFile(uri, new TextEncoder().encode(text)) }
export async function readTextFile(uri) { return new TextDecoder().decode(await readFile(uri)) }
export async function getFileByteLength(uri) { return (await nativePlugin.getFileByteLength({ uri })).result }
