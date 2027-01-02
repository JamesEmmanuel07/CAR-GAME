/** What a tyre stands on, which decides what it throws up. */
export type SurfaceKind = 'asphalt' | 'grass' | 'dirt' | 'gravel'

/** One wheel where it meets the ground. */
export interface WheelState {
  touching: boolean
  /** Contact point in the world. */
  x: number
  y: number
  z: number
  /** Weight on the wheel as a share of its weight at rest. */
  load: number
  surface: SurfaceKind
  /** Speed of the tread over the ground in m/s. Positive spins forwards, negative drags or locks. */
  slip: number
  /** Speed of the tyre sideways over the ground in m/s, to the right of where it points. */
  slide: number
  /** How hot sliding has made the tread, from 0 to 1. */
  heat: number
}

/** The car hitting something. */
export interface Impact {
  /** Contact point in the world. */
  x: number
  y: number
  z: number
  /** Level direction away from what was hit. */
  normalX: number
  normalZ: number
  /** Speed lost to the impact, in m/s. */
  speed: number
  /** Speed along the surface that was hit, in m/s. */
  scrape: number
}

/** Live values the controller writes and visuals, camera and HUD read, without React renders. */
export interface VehicleTelemetry {
  /** Forward speed in m/s. Negative in reverse. */
  speed: number
  /** Forward acceleration in m/s², smoothed. */
  acceleration: number
  /** Front wheel angle. Positive is left. */
  steerAngle: number
  throttle: boolean
  braking: boolean
  /** 1 and up, or -1 for reverse. */
  gear: number
  /** Engine speed as a share of the red line. */
  revs: number
  /** How far the wheels have rolled, in radians. */
  wheelAngle: number
  /** Number of wheels touching the road. */
  groundedWheels: number
  /** Height of each wheel relative to its resting place on the car. */
  wheelOffsets: [number, number, number, number]
  /** Front left, front right, rear left, rear right. */
  wheels: [WheelState, WheelState, WheelState, WheelState]
  /** Impacts since the last frame, oldest first. Whoever shows them empties the list. */
  impacts: Impact[]
}

const createWheel = (): WheelState => ({
  touching: false,
  x: 0,
  y: 0,
  z: 0,
  load: 1,
  surface: 'asphalt',
  slip: 0,
  slide: 0,
  heat: 0,
})

export const createTelemetry = (): VehicleTelemetry => ({
  speed: 0,
  acceleration: 0,
  steerAngle: 0,
  throttle: false,
  braking: false,
  gear: 1,
  revs: 0,
  wheelAngle: 0,
  groundedWheels: 0,
  wheelOffsets: [0, 0, 0, 0],
  wheels: [createWheel(), createWheel(), createWheel(), createWheel()],
  impacts: [],
})
