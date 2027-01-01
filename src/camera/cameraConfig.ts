export const CHASE_CAMERA = {
  /** Distance behind the car at standstill, and how much is added at high speed. */
  distance: 6,
  extraDistanceAtTopSpeed: 2,
  /** m/s at which the full extra distance applies, whichever car is driven. */
  fullDistanceSpeed: 60,
  height: 2.5,
  /** Upright screens show less to the sides, so the camera moves back by this factor. */
  portraitScale: 1.5,
  /** The camera aims at a point this far ahead of the car and above the ground. */
  lookAhead: 3,
  lookHeight: 0.9,
  /** Smoothing rates per second. Higher follows more tightly. */
  turnSmoothing: 4,
  distanceSmoothing: 2,
  heightSmoothing: 6,
  /** A jump longer than this in one frame (a reset) moves the camera without smoothing. */
  snapDistance: 5,
} as const

export const MENU_CAMERA = {
  distance: 7,
  portraitDistance: 10,
  height: 1.3,
  lookHeight: 0.9,
  /** Viewing angle from straight ahead of the car, and how far it drifts either way. */
  angle: 0.65,
  swing: 0.35,
  speed: 0.12,
  /** Metres the car sits right of centre on wide screens. */
  sideShift: 1.9,
} as const
