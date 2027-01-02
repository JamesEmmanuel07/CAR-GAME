/**
 * What particles are made of. The values are written into the shaders, so the
 * graphics card needs nothing from here while the game runs.
 */
export interface ParticleKind {
  /** Downward acceleration in m/s². Negative rises. */
  gravity: number
  /** How quickly the air slows it to the speed of the wind, per second. */
  drag: number
  /** Speed of the eddies that carry it about, in m/s. */
  turbulence: number
  /** Share of speed kept when it hits the ground. */
  bounce: number
  /** Shortest and longest life in seconds. */
  life: readonly [number, number]
}

/** Soft particles that overlap into one mass: smoke and dust. */
export interface CloudKind extends ParticleKind {
  color: readonly [number, number, number]
  /** Radius when it has spread out, as a multiple of the radius at first. */
  growth: number
  opacity: number
}

export const CLOUDS = {
  /** Burnt rubber: thick and pale, rises slowly with the heat. */
  smoke: { gravity: -0.5, drag: 1.5, turbulence: 0.85, bounce: 0, life: [1.5, 3.2], color: [0.54, 0.55, 0.58], growth: 5.5, opacity: 0.27 },
  /** Dry stone dust, which hangs in the air behind the car. */
  gravelDust: { gravity: 0.06, drag: 1.3, turbulence: 0.8, bounce: 0, life: [1.6, 3.6], color: [0.4, 0.375, 0.335], growth: 5.5, opacity: 0.17 },
  /** Brown soil is heavier and settles sooner. */
  soilDust: { gravity: 0.3, drag: 1.7, turbulence: 0.55, bounce: 0, life: [0.9, 2], color: [0.17, 0.13, 0.095], growth: 4.2, opacity: 0.24 },
  /** Powdered concrete from a barrier. */
  concreteDust: { gravity: 0.15, drag: 2.3, turbulence: 0.7, bounce: 0, life: [0.9, 2.3], color: [0.6, 0.58, 0.54], growth: 4.5, opacity: 0.4 },
  exhaust: { gravity: -0.5, drag: 2.6, turbulence: 0.5, bounce: 0, life: [0.35, 0.9], color: [0.5, 0.51, 0.54], growth: 4, opacity: 0.085 },
} as const satisfies Record<string, CloudKind>
export type CloudName = keyof typeof CLOUDS

/** Solid pieces, drawn as small shapes. */
export interface ChipKind extends ParticleKind {
  color: readonly [number, number, number]
  /** Width, height and length as multiples of its size. */
  shape: readonly [number, number, number]
  /** Light it gives off by itself when it is thrown, which fades with age. */
  glow: number
}

export const CHIPS = {
  stone: { gravity: 9.81, drag: 0.12, turbulence: 0, bounce: 0.38, life: [0.8, 1.7], color: [0.34, 0.31, 0.27], shape: [1, 0.7, 0.85], glow: 0 },
  soil: { gravity: 9.81, drag: 0.35, turbulence: 0, bounce: 0.1, life: [0.7, 1.4], color: [0.1, 0.066, 0.04], shape: [1, 0.85, 1.1], glow: 0 },
  /** Light enough for the air to hold up. */
  blade: { gravity: 5, drag: 3.1, turbulence: 1, bounce: 0, life: [0.9, 2], color: [0.09, 0.14, 0.03], shape: [0.28, 0.06, 2.6], glow: 0 },
  concrete: { gravity: 9.81, drag: 0.12, turbulence: 0, bounce: 0.32, life: [0.8, 1.7], color: [0.46, 0.44, 0.41], shape: [1, 0.6, 1.2], glow: 0 },
  spark: { gravity: 9.81, drag: 0.5, turbulence: 0, bounce: 0.45, life: [0.25, 0.7], color: [1, 0.5, 0.16], shape: [0.35, 0.35, 5], glow: 14 },
} as const satisfies Record<string, ChipKind>
export type ChipName = keyof typeof CHIPS
