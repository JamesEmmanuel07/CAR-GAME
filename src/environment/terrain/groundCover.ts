import { LAKE } from '../environmentConfig.ts'
import { clamp, fbm, smoothstep } from '../noise.ts'
import type { RoadPoint } from './heightField.ts'

/** How much of each material covers the ground. Grass fills whatever is left. */
export interface GroundCover {
  /** Needles, soil and roots. */
  litter: number
  rock: number
  gravel: number
}

/** How thick the forest is at a point, from 0 (meadow) to 1. Trees and forest floor both use it. */
export function forestDensity(x: number, z: number, height: number, slope: number) {
  const clumps = fbm(x / 260, z / 260, 3, 91) + 0.35 * fbm(x / 60, z / 60, 2, 97)
  const open = smoothstep(-0.44, -0.06, clumps)
  const treeLine = 1 - smoothstep(250, 360, height + fbm(x / 140, z / 140, 2, 99) * 90)
  const footing = 1 - smoothstep(0.75, 1.15, slope)
  const shore = smoothstep(LAKE.level + 0.8, LAKE.level + 4, height)
  return open * treeLine * footing * (height < LAKE.level + 20 ? Math.max(shore, 0) : 1)
}

/** What covers the ground. `slope` is rise per metre. */
export function groundCover(
  x: number,
  z: number,
  height: number,
  slope: number,
  road: RoadPoint | null,
  nearLake: boolean,
): GroundCover {
  const patch = fbm(x / 24, z / 24, 3, 61)
  const forest = forestDensity(x, z, height, slope)
  const outcrop = smoothstep(0.26, 0.42, fbm(x / 90, z / 90, 4, 67) + slope * 0.22)
  let rock = clamp(smoothstep(0.5, 0.82, slope + patch * 0.28) + outcrop * 0.85, 0, 1)
  let litter = forest * (0.62 + patch * 0.5) + smoothstep(0.3, 0.55, slope + patch * 0.4) * 0.55
  let gravel = nearLake ? 1 - smoothstep(0.3, 2.2, height - LAKE.level + patch) : 0

  if (road) {
    const away = road.beyond
    // Verges are mown, with bare earth worn along the foot of the barrier.
    const mown = 1 - smoothstep(0, 7, away)
    litter = litter * (1 - mown) + mown * clamp(0.2 + patch * 0.7, 0, 0.7)
    const foot = 1 - smoothstep(0.3, 1.3, Math.abs(away))
    gravel = Math.max(gravel, foot * clamp(0.5 + patch, 0, 0.85))
    rock *= smoothstep(1, 5, away)
  }
  litter = clamp(litter, 0, 1) * (1 - rock) * (1 - gravel)
  rock *= 1 - gravel
  return { litter, rock, gravel }
}
