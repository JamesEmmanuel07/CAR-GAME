/** An oval: two straights along Z joined by two half circles, centred on the origin. */
export const TRACK = {
  groundSize: 260,
  straightLength: 120,
  cornerRadius: 35,
  roadWidth: 13,
  edgeLineWidth: 0.35,
  dashLength: 3,
  dashGap: 5,
  dashWidth: 0.25,
  startLineZ: 12,
  wallHeight: 1.2,
  wallThickness: 2,
} as const

/** [x, z] positions on the right-hand straight, clear of the line straight ahead of the spawn point. */
export const CONES: [number, number][] = [
  [32, -10],
  [38, -25],
  [32, -40],
  [38, -55],
]

/** Solid blocks on the infield. */
export const BLOCKS: { position: [number, number]; size: [number, number, number] }[] = [
  { position: [0, -20], size: [6, 1.5, 2] },
  { position: [-8, 15], size: [2, 1.5, 6] },
  { position: [10, 30], size: [3, 2, 3] },
]
