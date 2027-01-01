import { ROUTE, wrapIndex } from './route.ts'

/** Everything needed to place something beside the road at one distance. */
export interface RouteFrame {
  distance: number
  x: number
  y: number
  z: number
  /** Unit direction of travel. */
  tx: number
  tz: number
  bank: number
  curvature: number
  barrierLeft: number
  barrierRight: number
}

export function frameAt(distance: number): RouteFrame {
  const exact = distance / ROUTE.spacing
  const base = Math.floor(exact + 1e-9)
  const t = Math.max(0, exact - base)
  const a = wrapIndex(base)
  const b = wrapIndex(base + 1)
  const at = (values: Float64Array) => values[a] + (values[b] - values[a]) * t
  return {
    distance,
    x: at(ROUTE.x),
    y: at(ROUTE.y),
    z: at(ROUTE.z),
    tx: at(ROUTE.tangentX),
    tz: at(ROUTE.tangentZ),
    bank: at(ROUTE.bank),
    curvature: at(ROUTE.curvature),
    barrierLeft: at(ROUTE.barrierLeft),
    barrierRight: at(ROUTE.barrierRight),
  }
}

/** A point `offset` metres to the right of the centre line and `height` above the road surface. */
export function pointAt(frame: RouteFrame, offset: number, height: number): [number, number, number] {
  return [
    frame.x - frame.tz * offset,
    frame.y + frame.bank * offset + height,
    frame.z + frame.tx * offset,
  ]
}

/** Distance to the barrier on one side: -1 is left, 1 is right. */
export const barrierAt = (frame: RouteFrame, side: number) =>
  side < 0 ? frame.barrierLeft : frame.barrierRight
