import type { Pose } from '../vehicle/VehicleController.ts'
import {
  BRIDGE,
  CHECKPOINT_COUNT,
  CORNERS,
  ROAD,
  RUNOFF,
  START_EAST,
  TUNNEL,
} from './routeDefinition.ts'

interface Point {
  x: number
  z: number
}

/** A stretch of the route, in metres from the start line. */
export interface Span {
  from: number
  to: number
}

export function inSpan(distance: number, span: Span, margin = 0) {
  return distance >= span.from - margin && distance <= span.to + margin
}

const count = CORNERS.length
const corner = (index: number) => CORNERS[(index + count) % count]
const toPoint = (index: number): Point => ({ x: corner(index)[0], z: -corner(index)[1] })

/** Replaces each corner of the polygon with an arc of its radius, as points about 1 m apart. */
function traceCenterline(): Point[] {
  const points: Point[] = []
  const line = (a: Point, b: Point) => {
    const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z)))
    for (let i = 0; i < steps; i++) {
      points.push({ x: a.x + ((b.x - a.x) * i) / steps, z: a.z + ((b.z - a.z) * i) / steps })
    }
  }
  const arcs = CORNERS.map((_, index) => {
    const at = toPoint(index)
    const before = toPoint(index - 1)
    const after = toPoint(index + 1)
    const inLength = Math.hypot(at.x - before.x, at.z - before.z)
    const outLength = Math.hypot(after.x - at.x, after.z - at.z)
    const inDir = { x: (at.x - before.x) / inLength, z: (at.z - before.z) / inLength }
    const outDir = { x: (after.x - at.x) / outLength, z: (after.z - at.z) / outLength }
    const turn = Math.atan2(
      inDir.x * outDir.z - inDir.z * outDir.x,
      inDir.x * outDir.x + inDir.z * outDir.z,
    )
    const radius = corner(index)[2]
    const tangent = radius * Math.tan(Math.abs(turn) / 2)
    return {
      start: { x: at.x - inDir.x * tangent, z: at.z - inDir.z * tangent },
      end: { x: at.x + outDir.x * tangent, z: at.z + outDir.z * tangent },
      inDir,
      turn,
      radius,
    }
  })
  const first = { x: START_EAST, z: -CORNERS[0][1] }
  let from = first
  for (const { start, end, inDir, turn, radius } of arcs) {
    line(from, start)
    const side = Math.sign(turn)
    const center = { x: start.x - inDir.z * side * radius, z: start.z + inDir.x * side * radius }
    const steps = Math.max(2, Math.round(Math.abs(turn) * radius))
    for (let i = 0; i < steps; i++) {
      const angle = (turn * i) / steps
      const rx = start.x - center.x
      const rz = start.z - center.z
      points.push({
        x: center.x + rx * Math.cos(angle) - rz * Math.sin(angle),
        z: center.z + rx * Math.sin(angle) + rz * Math.cos(angle),
      })
    }
    from = end
  }
  line(from, first)
  return points
}

/** Moving average over a closed loop. */
function smoothLoop(values: Float64Array, halfWindow: number): Float64Array {
  const n = values.length
  const result = new Float64Array(n)
  let sum = 0
  for (let k = -halfWindow; k <= halfWindow; k++) sum += values[(k + n) % n]
  for (let i = 0; i < n; i++) {
    result[i] = sum / (2 * halfWindow + 1)
    sum += values[(i + halfWindow + 1) % n] - values[(i - halfWindow + n) % n]
  }
  return result
}

function buildRoute() {
  const raw = traceCenterline()
  // Smoothing eases each straight into its arc, so steering does not have to change instantly.
  let xs: Float64Array = Float64Array.from(raw, (p) => p.x)
  let zs: Float64Array = Float64Array.from(raw, (p) => p.z)
  for (let pass = 0; pass < 2; pass++) {
    xs = smoothLoop(xs, 9)
    zs = smoothLoop(zs, 9)
  }

  const cumulative = new Float64Array(raw.length + 1)
  for (let i = 0; i < raw.length; i++) {
    const j = (i + 1) % raw.length
    cumulative[i + 1] = cumulative[i] + Math.hypot(xs[j] - xs[i], zs[j] - zs[i])
  }
  const length = cumulative[raw.length]
  const samples = Math.round(length / ROAD.sampleSpacing)
  const spacing = length / samples

  const x = new Float64Array(samples)
  const z = new Float64Array(samples)
  for (let i = 0, j = 0; i < samples; i++) {
    const distance = i * spacing
    while (cumulative[j + 1] < distance) j++
    const t = (distance - cumulative[j]) / (cumulative[j + 1] - cumulative[j])
    const k = (j + 1) % raw.length
    x[i] = xs[j] + (xs[k] - xs[j]) * t
    z[i] = zs[j] + (zs[k] - zs[j]) * t
  }

  const tangentX = new Float64Array(samples)
  const tangentZ = new Float64Array(samples)
  for (let i = 0; i < samples; i++) {
    const a = (i - 1 + samples) % samples
    const b = (i + 1) % samples
    const d = Math.hypot(x[b] - x[a], z[b] - z[a])
    tangentX[i] = (x[b] - x[a]) / d
    tangentZ[i] = (z[b] - z[a]) / d
  }

  let curvature: Float64Array = new Float64Array(samples)
  for (let i = 0; i < samples; i++) {
    const a = (i - 1 + samples) % samples
    const b = (i + 1) % samples
    const cross = tangentX[a] * tangentZ[b] - tangentZ[a] * tangentX[b]
    curvature[i] = -Math.asin(cross) / (2 * spacing)
  }
  curvature = smoothLoop(curvature, 2)
  const bank = smoothLoop(
    curvature.map((c) => Math.max(-ROAD.maxBank, Math.min(ROAD.maxBank, c * 11))),
    6,
  )

  // Heights are set at the corners and eased between them.
  const cornerDistance = CORNERS.map((_, index) => {
    const p = toPoint(index)
    let best = 0
    let bestDistance = Infinity
    for (let i = 0; i < samples; i++) {
      const d = (x[i] - p.x) ** 2 + (z[i] - p.z) ** 2
      if (d < bestDistance) [best, bestDistance] = [i, d]
    }
    return best * spacing
  })
  let y: Float64Array = new Float64Array(samples)
  for (let i = 0; i < samples; i++) {
    const distance = i * spacing
    let next = cornerDistance.findIndex((d) => d > distance)
    if (next < 0) next = 0
    const previous = (next - 1 + count) % count
    const start = cornerDistance[previous]
    const gap = (cornerDistance[next] - start + length) % length
    const t = ((distance - start + length) % length) / gap
    y[i] = corner(previous)[3] + (corner(next)[3] - corner(previous)[3]) * t
  }
  for (let pass = 0; pass < 3; pass++) y = smoothLoop(y, 16)

  const spanAfter = (definition: { afterCorner: number; length: number }): Span => {
    const a = cornerDistance[definition.afterCorner]
    const b = cornerDistance[definition.afterCorner + 1]
    const middle = (a + b) / 2
    return { from: middle - definition.length / 2, to: middle + definition.length / 2 }
  }

  const tunnel = spanAfter(TUNNEL)
  const bridge = spanAfter(BRIDGE)

  // `outside` is 1 where a left-hand corner throws cars to the right, and -1 for the left side.
  const barrierOffsets = (outside: 1 | -1) => {
    const width = new Float64Array(samples)
    const extend = Math.round(RUNOFF.extend / spacing)
    for (let i = 0; i < samples; i++) {
      if (curvature[i] * outside < 1 / RUNOFF.maxRadius) continue
      for (let k = -extend / 2; k <= extend; k++) {
        width[Math.round(i + k + samples) % samples] = RUNOFF.maxWidth
      }
    }
    for (let i = 0; i < samples; i++) {
      const distance = i * spacing
      // Smoothing below spreads the change over about 50 m, so stop well before structures.
      if (inSpan(distance, tunnel, 50) || inSpan(distance, bridge, 50)) width[i] = 0
    }
    return smoothLoop(smoothLoop(width, 6), 6).map((w) => ROAD.halfWidth + ROAD.vergeWidth + w)
  }

  return {
    length,
    samples,
    spacing,
    x,
    y,
    z,
    /** Unit direction of travel. */
    tangentX,
    tangentZ,
    /** 1 / radius. Positive turns left. */
    curvature,
    /** Sideways slope. Positive raises the right-hand side. */
    bank,
    /** Distance from the centre line to the barrier on each side. */
    barrierLeft: barrierOffsets(-1),
    barrierRight: barrierOffsets(1),
    tunnel,
    bridge,
  }
}

/** The circuit, sampled every few metres. Sample 0 is the start line. */
export const ROUTE = buildRoute()

export const wrapIndex = (index: number) =>
  ((index % ROUTE.samples) + ROUTE.samples) % ROUTE.samples

/** Checkpoint distances from the start. The last one is the finish line after a full lap. */
export const CHECKPOINTS = Array.from(
  { length: CHECKPOINT_COUNT },
  (_, index) => ((index + 1) * ROUTE.length) / CHECKPOINT_COUNT,
)

/** Position on the route at any distance, including negative ones. `offset` is metres to the right. */
export function poseAt(distance: number, offset = 0): Pose {
  const exact = distance / ROUTE.spacing
  const base = Math.floor(exact)
  const t = exact - base
  const a = wrapIndex(base)
  const b = wrapIndex(base + 1)
  const mix = (values: Float64Array) => values[a] + (values[b] - values[a]) * t
  const tx = mix(ROUTE.tangentX)
  const tz = mix(ROUTE.tangentZ)
  return {
    x: mix(ROUTE.x) - tz * offset,
    y: mix(ROUTE.y) + mix(ROUTE.bank) * offset,
    z: mix(ROUTE.z) + tx * offset,
    heading: Math.atan2(-tx, -tz),
  }
}
