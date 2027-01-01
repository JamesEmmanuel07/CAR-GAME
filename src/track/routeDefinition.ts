/**
 * The hand-designed circuit. Corners are listed in driving order as
 * [east, north, corner radius, road height], in metres. Straights join them.
 * Everything else (road, collision, terrain, scenery, checkpoints) is derived
 * from this list.
 */
export const CORNERS: readonly (readonly [number, number, number, number])[] = [
  [1100, -900, 190, 24], // End of the main straight
  [1400, -400, 160, 34],
  [1020, 20, 130, 52], // Uphill sweepers
  [1420, 460, 150, 74],
  [1200, 1010, 150, 96], // After the tunnel
  [640, 1060, 90, 104], // Summit
  [600, 250, 42, 74], // First hairpin, downhill
  [500, 250, 42, 72],
  [480, 820, 46, 92], // Second hairpin, uphill
  [365, 820, 46, 90],
  [330, 180, 75, 56],
  [-60, 240, 120, 58],
  [-120, 900, 140, 78],
  [-720, 1100, 170, 76], // After the bridge
  [-1200, 800, 120, 62],
  [-920, 330, 75, 46],
  [-1400, 40, 95, 36],
  [-1150, -430, 130, 28],
  [-1500, -900, 62, 20], // Tight last corner
]

/** Index of the corner that each structure comes directly after, and its length. */
export const TUNNEL = { afterCorner: 3, length: 260 }
export const BRIDGE = { afterCorner: 12, length: 250 }

/** Position of the start line along the main straight, as metres east. */
export const START_EAST = -700
/** Changes when the route changes, so old best times are not compared with a different track. */
export const ROUTE_VERSION = 1

export const ROAD = {
  halfWidth: 7,
  /** Strip between the asphalt and the barrier. */
  vergeWidth: 3.5,
  /** Distance between route samples. */
  sampleSpacing: 4,
  maxBank: 0.07,
} as const

/** Gravel between the verge and the barrier on the outside of corners. */
export const RUNOFF = {
  maxWidth: 14,
  /** Corners with a larger radius than this get none. */
  maxRadius: 230,
  /** How far it continues past the corner, where cars that brake too late end up. */
  extend: 70,
} as const

export const CHECKPOINT_COUNT = 20
