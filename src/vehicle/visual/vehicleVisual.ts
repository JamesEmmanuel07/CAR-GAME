/**
 * What makes one car look different from another. The renderer contains nothing
 * about any particular car: it reads a description like this one, a model file
 * and the live telemetry. Wheel positions are not repeated here, because they
 * come from the physics setup and have to match it.
 *
 * Units: metres, radians and seconds. Colours are linear RGB from 0 to 1.
 */
export interface VehicleVisual {
  id: string
  /** File in `public/`. See "How car models work" in the README for what it must contain. */
  model: string
  /** Size of the modelled wheel. It is scaled to the size of the tyres in the car's spec. */
  wheel: { radius: number; width: number }
  materials: VehicleMaterials
  lamps: Record<LampName, LampLook>
  /** Where the brake lamps shine brightly enough to glow. */
  brakeGlow: readonly LampGlow[]
  /** Ends of the exhaust pipes, seen from the car's origin. */
  exhausts: readonly (readonly [number, number, number])[]
  interior: InteriorLayout
  animation: VehicleAnimation
}

type Color = readonly [number, number, number]

export interface PaintLook {
  color: Color
  /** 0 for plain colour, higher for metallic paint. */
  metalness: number
  roughness: number
  /** Strength of the clear layer on top, from 0 to 1. */
  clearcoat: number
}

/** Only what differs between cars. Everything else comes from the shared material library. */
export interface VehicleMaterials {
  paint: PaintLook
  /** Multiplies the colour of the hood or roof covering. */
  roofTint?: Color
  /** Share of light that the windows absorb. */
  glassTint: number
}

/** Names of the lamps in a model file, as `lamp_<name>`. */
export const LAMP_NAMES = ['head', 'drl', 'tail', 'brake', 'reverse', 'indicator', 'dials'] as const
export type LampName = (typeof LAMP_NAMES)[number]
export interface LampLook {
  off: Color
  on: Color
}

/** A soft disc around a lamp. It faces forwards or backwards, away from the middle of the car. */
export interface LampGlow {
  position: readonly [number, number, number]
  radius: number
  color: Color
}

export interface InteriorLayout {
  /** Where a cockpit camera belongs: the driver's eyes, seen from the car's origin. */
  driverEye: readonly [number, number, number]
  /** How far the steering wheel turns for each radian of the front wheels. */
  steeringRatio: number
}

export interface VehicleAnimation {
  /** Lean of the body on its springs, in radians per g of acceleration. */
  rollPerG: number
  pitchPerG: number
  /** Greatest lean in either direction. */
  maxLean: number
  /** Height that the body leans about. */
  leanHeight: number
  /** How quickly it settles. Higher is stiffer. */
  leanRate: number
  /** Seconds for one blink of the indicators. */
  blinkTime: number
}

/** Lamps that the driver controls. The others follow the telemetry. */
export interface LampSwitches {
  headlights: boolean
  left: boolean
  right: boolean
}

export const DEFAULT_SWITCHES: LampSwitches = { headlights: true, left: false, right: false }
