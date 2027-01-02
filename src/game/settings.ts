import { createStore } from './createStore.ts'
import { readStored, writeStored } from './storage.ts'

const LEVELS = ['off', 'low', 'medium', 'high'] as const
const SWITCH = ['off', 'on'] as const

export const SETTING_OPTIONS = {
  /** Highest device pixel ratio to render at. */
  resolution: ['low', 'medium', 'high'],
  /** How much landscape is drawn, and how finely. */
  scenery: ['low', 'medium', 'high'],
  shadows: LEVELS,
  ambientOcclusion: LEVELS,
  reflections: LEVELS,
  volumetricLight: LEVELS,
  motionBlur: LEVELS,
  particles: LEVELS,
  /** Sunlight shining through leaves, needles and grass. */
  leafLight: SWITCH,
  bloom: SWITCH,
  colourGrading: SWITCH,
  /** Smooths edges: FXAA filters the finished picture, MSAA takes more samples while drawing. */
  antialiasing: ['off', 'fxaa', 'msaa'],
  touchControls: ['auto', 'on', 'off'],
} as const

export type Settings = {
  [K in keyof typeof SETTING_OPTIONS]: (typeof SETTING_OPTIONS)[K][number]
}
type Graphics = Omit<Settings, 'touchControls'>

const all = <L extends 'low' | 'medium' | 'high'>(level: L) => ({
  scenery: level,
  shadows: level,
  ambientOcclusion: level,
  reflections: level,
  volumetricLight: level,
  motionBlur: level,
  particles: level,
})

/** One choice that sets everything about the picture. Each part can be changed afterwards. */
export const PRESETS = {
  low: { ...all('low'), resolution: 'low', leafLight: 'on', bloom: 'off', colourGrading: 'on', antialiasing: 'fxaa' },
  medium: { ...all('medium'), resolution: 'medium', leafLight: 'on', bloom: 'on', colourGrading: 'on', antialiasing: 'fxaa' },
  high: { ...all('high'), resolution: 'high', leafLight: 'on', bloom: 'on', colourGrading: 'on', antialiasing: 'msaa' },
} as const satisfies Record<string, Graphics>
export type Preset = keyof typeof PRESETS

/** The preset that matches the settings exactly, or null. */
export function presetOf(settings: Settings): Preset | null {
  for (const name of Object.keys(PRESETS) as Preset[]) {
    const preset: Graphics = PRESETS[name]
    if ((Object.keys(preset) as (keyof Graphics)[]).every((key) => preset[key] === settings[key])) return name
  }
  return null
}

const KEY = 'racing-game:settings'
const DEFAULTS: Settings = { ...PRESETS.medium, touchControls: 'auto' }

function load(): Settings {
  const stored = readStored(KEY)
  const settings = { ...DEFAULTS }
  if (typeof stored !== 'object' || stored === null) return settings
  const values = { ...stored } as Record<string, unknown>
  // Shadows used to be only on or off.
  if (values.shadows === 'on') values.shadows = DEFAULTS.shadows
  const pick = <K extends keyof Settings>(key: K) => {
    const valid = (SETTING_OPTIONS[key] as readonly unknown[]).includes(values[key])
    if (valid) settings[key] = values[key] as Settings[K]
  }
  for (const key of Object.keys(SETTING_OPTIONS) as (keyof Settings)[]) pick(key)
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
