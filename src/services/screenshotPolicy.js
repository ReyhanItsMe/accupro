/** Blokir screenshot dan rekaman layar di Android (FLAG_SECURE). Aktif secara default; pengguna boleh mematikannya. */
import { Capacitor } from '@capacitor/core'
import { nativePlugin } from './capacitorBridge.js'

export function screenshotControlAvailable() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
}

export async function readScreenshotBlocked() {
  const result = await nativePlugin.getScreenshotBlocked()
  return result?.blocked !== false
}

export async function writeScreenshotBlocked(blocked) {
  const result = await nativePlugin.setScreenshotBlocked({ blocked: Boolean(blocked) })
  return result?.blocked !== false
}
