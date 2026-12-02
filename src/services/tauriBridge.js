/** Temporary compatibility facade. New backend calls live in capacitorBridge.js.
 * Keep this module until remaining legacy UI imports are migrated safely. */
import { Browser } from '@capacitor/browser'
import { isNative, nativePlugin } from './capacitorBridge.js'
export { isRealBackend, callBackend, callCommand, httpCommand } from './capacitorBridge.js'
const Native = nativePlugin
const native = isNative
export const isTauri = isNative // old UI predicate; does not start a Rust backend

// Compatibility shim for the frozen Tauri Android file and opener imports.
// It delegates only the exact operations used by the existing UI to the native plugin.
if (typeof window !== 'undefined' && native()) {
  window.__TAURI_ANDROID_FS_PLUGIN_INTERNALS__ = { isAndroid: true }
  let openedUri = ''
  window.__TAURI_INTERNALS__ = { invoke: async (command, args = {}, options = {}) => {
    if (command === 'plugin:opener|open_url') { await Browser.open({ url: args.url }); return null }
    if (command === 'plugin:android-fs|write_file' || command === 'plugin:android-fs|write_text_file') {
      const action = options?.headers?.['tpafs-cmd-type']
      const opt = JSON.parse(decodeURIComponent(options?.headers?.['tpafs-cmd-args'] ?? '%7B%7D'))
      if (action === 'Open') { openedUri = opt.uri; return { id: 1, supportsRawIpcRequestBody: false } }
      if (action === 'Write') {
        if (!openedUri) throw new Error('No open document')
        const raw = args.format === 'textToUtf8' ? btoa(unescape(encodeURIComponent(args.data))) : args.data.split(',')[1]
        await Native.writeUri({ uri: openedUri, data: raw })
        return null
      }
      if (action === 'Close') { openedUri = ''; return null }
    }
    const names = {
      'plugin:android-fs|show_save_file_picker': 'pickSave',
      'plugin:android-fs|show_open_file_picker': 'pickOpen',
      'plugin:android-fs|read_file': 'readUri',
      'plugin:android-fs|read_text_file': 'readUri',
      'plugin:android-fs|get_file_byte_length': 'getFileByteLength',
    }
    if (!names[command]) throw new Error(`Native file command unsupported: ${command}`)
    const result = (await Native[names[command]](args)).result
    if (command === 'plugin:android-fs|read_file' || command === 'plugin:android-fs|read_text_file') {
      return Uint8Array.from(atob(result), ch => ch.charCodeAt(0))
    }
    return result
  } }
}
