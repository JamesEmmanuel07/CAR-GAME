export const CHASE_CAMERA = {
  /** Distance behind the car at standstill, and how much is added at high speed. */
  distance: 6,
  extraDistanceAtTopSpeed: 2,
  /** m/s at which the full extra distance applies, whichever car is driven. */
  fullDistanceSpeed: 60,
  height: 2.5,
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
