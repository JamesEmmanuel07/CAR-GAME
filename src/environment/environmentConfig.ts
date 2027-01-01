/** The look and layout of the landscape. Values that trade quality for speed are in config/rendering.ts. */

/** The detailed landscape around the circuit, in metres. Mountains continue past it. */
export const WORLD = {
  minX: -2064,
  minZ: -1632,
  sizeX: 4096,
  sizeZ: 3072,
  /** Size of one terrain chunk, and of its smallest grid cell. */
  chunk: 256,
  cell: 8,
  /** How far the mountains reach from the centre, and their grid size. */
  mountainRange: 6800,
  mountainCell: 100,
} as const

const SUN_ELEVATION = (15 * Math.PI) / 180
const SUN_AZIMUTH = (155 * Math.PI) / 180

/**
 * Direction towards the sun: low in the west and slightly south. The bridge
 * faces it across the lake, and trees throw long shadows over the straights.
 */
export const SUN = {
  direction: [
    Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
    Math.sin(SUN_ELEVATION),
    Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
  ] as [number, number, number],
  color: [1, 0.66, 0.38] as [number, number, number],
  intensity: 6.2,
} as const

/** Linear colours of light from the sky. Fog uses the same ones, so distant hills melt into it. */
export const SKY = {
  zenith: [0.11, 0.2, 0.37],
  middle: [0.34, 0.42, 0.5],
  horizonAway: [0.5, 0.5, 0.53],
  horizonSun: [1.25, 0.72, 0.36],
  glow: [1.0, 0.56, 0.24],
  /** Light reflected up from grass and earth. */
  ground: [0.1, 0.09, 0.055],
} as const

export const FOG = {
  /** Share of light lost per metre at `baseHeight`, and the height over which haze thins out. */
  density: 0.00034,
  baseHeight: 30,
  falloff: 260,
} as const

export const LAKE = {
  level: 38,
  /** Metres from the bridge to the middle of the lake, and its rough radius. */
  distance: 420,
  radius: 215,
} as const

export const EXPOSURE = {
  outside: 1,
  /** The eye opens up a little in the tunnel. */
  tunnel: 1.35,
} as const
