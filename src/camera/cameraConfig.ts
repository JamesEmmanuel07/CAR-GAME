export const CHASE_CAMERA = {
  /** Distance behind the car at standstill, and how much is added at top speed. */
  distance: 6.5,
  extraDistanceAtTopSpeed: 2,
  height: 2.8,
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
