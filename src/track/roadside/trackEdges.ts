import { FINISH, type BuiltBuilder } from '../../environment/materials/builtGeometry.ts'
import { smoothstep } from '../../environment/noise.ts'
import { inSpan, ROUTE } from '../route.ts'
import { ROAD } from '../routeDefinition.ts'
import { barrierAt, type RouteFrame } from '../routeFrame.ts'
import { onSide } from './barriers.ts'

/** Curbs line corners tighter than this radius, and painted strips those tighter still. */
const CURB_RADIUS = 260
const PAINT_RADIUS = 165
/** Corners tighter than this drain to a channel on the low side. */
const DRAIN_RADIUS = 420
const VERGE_EDGE = ROAD.halfWidth + ROAD.vergeWidth

const onStructure = (distance: number) =>
  inSpan(distance, ROUTE.bridge, 2) || inSpan(distance, ROUTE.tunnel, 2)

export function addCurbs(builder: BuiltBuilder, frames: readonly RouteFrame[], detailed: boolean) {
  for (const side of [-1, 1]) {
    builder.sweep(
      frames,
      (frame) => {
        const tight = Math.abs(frame.curvature) * CURB_RADIUS
        if (tight < 1) return null
        // Curbs rise out of the road at each end instead of starting with a step.
        const rise = smoothstep(1, 1.18, tight)
        return onSide(
          [
            [-0.1, 0.004],
            [0.04, 0.012 + 0.03 * rise],
            [0.72, 0.016 + 0.055 * rise],
            [0.9, -0.01],
          ],
          side,
          ROAD.halfWidth,
        )
      },
      FINISH.curb,
    )
    builder.sweep(
      frames,
      (frame) =>
        Math.abs(frame.curvature) * PAINT_RADIUS < 1
          ? null
          : onSide(
              [
                [0.86, 0.014],
                [2.1, 0.014],
              ],
              side,
              ROAD.halfWidth,
            ),
      FINISH.paintedGreen,
    )
    if (detailed) addDrain(builder, frames, side)
  }
}

/** A slotted concrete channel with steel grates, at the foot of the barrier on the inside of corners. */
function addDrain(builder: BuiltBuilder, frames: readonly RouteFrame[], side: number) {
  // Positive curvature turns left and banks to the left.
  const hasDrain = (frame: RouteFrame) =>
    frame.curvature * -side * DRAIN_RADIUS > 1 &&
    barrierAt(frame, side) < VERGE_EDGE + 0.4 &&
    !onStructure(frame.distance)
  const strip = (from: number, to: number, height: number) =>
    onSide(
      [
        [from, height],
        [to, height],
      ],
      side,
      VERGE_EDGE,
    )
  builder.sweep(frames, (f) => (hasDrain(f) ? strip(-0.95, -0.4, 0.012) : null), FINISH.concrete)
  builder.sweep(frames, (f) => (hasDrain(f) ? strip(-0.75, -0.6, 0.017) : null), FINISH.hole)
  for (const frame of frames.slice(0, -1)) {
    if (!hasDrain(frame)) continue
    builder.roadBox(frame, side * (VERGE_EDGE - 0.675), 0.004, [0.46, 0.02, 0.5], FINISH.darkSteel)
  }
}
