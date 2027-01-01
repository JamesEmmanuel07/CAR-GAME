import { FINISH, type BuiltBuilder } from '../../environment/materials/builtGeometry.ts'
import { inSpan, ROUTE } from '../route.ts'
import { barrierAt, type RouteFrame } from '../routeFrame.ts'

type Profile = readonly (readonly [number, number])[]

/** Places a cross-section drawn for the right-hand side at an offset on either side. */
export const onSide = (profile: Profile, side: number, offset: number): Profile => {
  const placed = profile.map(([o, h]) => [side * (offset + o), h] as const)
  return side < 0 ? placed.reverse() : placed
}

/** Concrete stands where the road is close to people or drops: the grid, the bridge and the tunnel. */
export function usesConcrete(distance: number) {
  const nearStart = distance < 300 || distance > ROUTE.length - 300
  return nearStart || inSpan(distance, ROUTE.bridge, 30) || inSpan(distance, ROUTE.tunnel, 30)
}

// Zero is the face that cars hit. Every part of a barrier lies behind it.
const CONCRETE: Profile = [
  [0, -0.1],
  [0, 0.08],
  [0.17, 0.33],
  [0.25, 1],
  [0.43, 1],
  [0.52, 0.33],
  [0.68, 0.08],
  [0.68, -0.4],
]
const CONCRETE_FAR: Profile = [
  [0, -0.1],
  [0.25, 1],
  [0.43, 1],
  [0.68, -0.4],
]
/** The folded steel of a real guardrail, seen from the road and from behind. */
const RAIL: Profile = [
  [0.12, 0.43],
  [0.02, 0.48],
  [0.02, 0.54],
  [0.1, 0.61],
  [0.02, 0.68],
  [0.02, 0.74],
  [0.12, 0.79],
  [0.13, 0.43],
]
const RAIL_FAR: Profile = [
  [0.03, 0.43],
  [0.04, 0.79],
  [0.12, 0.43],
]

/** Posts carry a reflector at this spacing, counted in posts. */
const REFLECTOR_EVERY = 5

export function addBarriers(builder: BuiltBuilder, frames: readonly RouteFrame[], detailed: boolean) {
  for (const side of [-1, 1]) {
    builder.sweep(
      frames,
      (frame) =>
        usesConcrete(frame.distance)
          ? onSide(detailed ? CONCRETE : CONCRETE_FAR, side, barrierAt(frame, side))
          : null,
      FINISH.concrete,
    )
    // Rails reach one post into the concrete, which leaves no gap between them.
    const hasRail = (distance: number) =>
      !usesConcrete(distance - ROUTE.spacing) || !usesConcrete(distance + ROUTE.spacing)
    builder.sweep(
      frames,
      (frame) =>
        hasRail(frame.distance)
          ? onSide(detailed ? RAIL : RAIL_FAR, side, barrierAt(frame, side))
          : null,
      FINISH.galvanised,
    )
    if (!detailed) continue
    frames.slice(0, -1).forEach((frame) => {
      if (!hasRail(frame.distance)) return
      const offset = side * (barrierAt(frame, side) + 0.22)
      builder.roadBox(frame, offset, -0.5, [0.12, 1.27, 0.07], FINISH.galvanised)
      builder.roadBox(frame, offset - side * 0.08, 0.5, [0.1, 0.22, 0.14], FINISH.galvanised)
      if (Math.round(frame.distance / ROUTE.spacing) % REFLECTOR_EVERY === 0) {
        builder.roadBox(
          frame,
          offset,
          0.79,
          [0.09, 0.14, 0.03],
          side < 0 ? FINISH.reflectorAmber : FINISH.reflectorWhite,
        )
      }
    })
  }
}
