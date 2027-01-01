import { createStore } from './createStore.ts'
import { readStored, writeStored } from './storage.ts'

export const SETTING_OPTIONS = {
  /** Highest device pixel ratio to render at. */
  resolution: ['low', 'medium', 'high'],
  /** How much landscape is drawn, and how finely. */
  scenery: ['low', 'medium', 'high'],
  shadows: ['off', 'on'],
  touchControls: ['auto', 'on', 'off'],
} as const

export type Settings = {
  [K in keyof typeof SETTING_OPTIONS]: (typeof SETTING_OPTIONS)[K][number]
}

const KEY = 'racing-game:settings'
const DEFAULTS: Settings = { resolution: 'high', scenery: 'medium', shadows: 'on', touchControls: 'auto' }

function load(): Settings {
  const stored = readStored(KEY)
  const settings = { ...DEFAULTS }
  if (typeof stored !== 'object' || stored === null) return settings
  const values = stored as Record<string, unknown>
  const pick = <K extends keyof Settings>(key: K) => {
    const valid = (SETTING_OPTIONS[key] as readonly unknown[]).includes(values[key])
    if (valid) settings[key] = values[key] as Settings[K]
  }
  pick('resolution')
  pick('scenery')
  pick('shadows')
  pick('touchControls')
  return settings
}

const store = createStore(load())

export const settings = {
  get: store.get,
  use: store.use,
  change(change: Partial<Settings>) {
    store.set({ ...store.get(), ...change })
    writeStored(KEY, store.get())
  },
}
