/** Compatibility import path only. The implementation is Capacitor + Go; no Rust runtime. */
export { isRealBackend, callBackend, callCommand, httpCommand } from './capacitorBridge.js'
export { isNative as isTauri } from './capacitorBridge.js'
