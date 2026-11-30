import { useSyncExternalStore } from 'react'
import { getSettings, subscribeSettings } from '../services/settingsService.js'

export function useSettings() { return useSyncExternalStore(subscribeSettings, getSettings, getSettings) }
