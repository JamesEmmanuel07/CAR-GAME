import { inSpan, poseAt, ROUTE, wrapIndex, type Span } from '../../track/route.ts'
import { LAKE, SUN } from '../environmentConfig.ts'
import { clamp, fbm, mix, ridgedNoise, smoothstep } from '../noise.ts'

/**
 * The height of the landscape at any point. Hills come from noise around a
 * smooth surface that passes through the whole circuit, and near the road they
 * blend into cuttings and embankments that meet the edge of the road exactly.
 */

/** Level ground kept behind each barrier. */
const SHOULDER = 1.5
/** Width over which cuttings and embankments blend into the hills. */
const BLEND = { road: 44, bridge: 34, portal: 15 }
/** Rock kept above the tunnel road, enough to cover its ceiling. */
export const TUNNEL_COVER = 11

// ---------- Nearest point on the route ----------

const BUCKET = 64
const buckets = new Map<number, number[]>()
const bucketKey = (bx: number, bz: number) => (bx + 512) * 1024 + bz + 512
for (let i = 0; i < ROUTE.samples; i++) {
  const key = bucketKey(Math.floor(ROUTE.x[i] / BUCKET), Math.floor(ROUTE.z[i] / BUCKET))
  const list = buckets.get(key)
  if (list) list.push(i)
  else buckets.set(key, [i])
}

/** Where a point lies relative to the nearest part of the road. */
export interface RoadPoint {
  /** Metres from the start line. */
  distance: number
  /** Metres to the right of the centre line. */
  offset: number
  /** Metres outwards from the barrier. Negative on the track. */
  beyond: number
  /** Height of the road surface, extended sideways at its banking. */
  height: number
}

/** The nearest point of the road, or null if it is more than about 130 m away. */
export function nearestRoad(x: number, z: number): RoadPoint | null {
  const bx = Math.floor(x / BUCKET)
  const bz = Math.floor(z / BUCKET)
  let best = -1
  let bestDistance = Infinity
  for (let ring = 0; ring <= 2; ring++) {
    for (let j = -ring; j <= ring; j++) {
      for (let i = -ring; i <= ring; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue
        for (const s of buckets.get(bucketKey(bx + i, bz + j)) ?? []) {
          const d = (ROUTE.x[s] - x) ** 2 + (ROUTE.z[s] - z) ** 2
          if (d < bestDistance) [best, bestDistance] = [s, d]
        }
      }
    }
    if (bestDistance < (ring * BUCKET) ** 2) break
  }
  if (best < 0) return null

  const dx = x - ROUTE.x[best]
  const dz = z - ROUTE.z[best]
  const tx = ROUTE.tangentX[best]
  const tz = ROUTE.tangentZ[best]
  const along = clamp((dx * tx + dz * tz) / ROUTE.spacing, -1, 1)
  const offset = -dx * tz + dz * tx
  const other = wrapIndex(best + Math.sign(along))
  const t = Math.abs(along)
  const barriers = offset < 0 ? ROUTE.barrierLeft : ROUTE.barrierRight
  const barrier = mix(barriers[best], barriers[other], t)
  const bank = mix(ROUTE.bank[best], ROUTE.bank[other], t)
  return {
    distance: (best + along) * ROUTE.spacing,
    offset,
    beyond: Math.abs(offset) - barrier,
    height:
      mix(ROUTE.y[best], ROUTE.y[other], t) +
      bank * clamp(offset, -barrier - SHOULDER, barrier + SHOULDER),
  }
}

// ---------- Hills and mountains ----------

const ANCHOR_STEP = 20
const anchors: { x: number; y: number; z: number }[] = []
for (let i = 0; i < ROUTE.samples; i += ANCHOR_STEP) {
  if (inSpan(i * ROUTE.spacing, ROUTE.bridge)) continue
  anchors.push({ x: ROUTE.x[i], y: ROUTE.y[i], z: ROUTE.z[i] })
}

const middleOf = (span: Span) => {
  const pose = poseAt((span.from + span.to) / 2)
  return { ...pose, forwardX: -Math.sin(pose.heading), forwardZ: -Math.cos(pose.heading) }
}
const bridge = middleOf(ROUTE.bridge)
const tunnel = middleOf(ROUTE.tunnel)

/** Position in a structure's own axes: along the road and to its right. */
function localTo(structure: typeof bridge, x: number, z: number) {
  const dx = x - structure.x
  const dz = z - structure.z
  return {
    along: dx * structure.forwardX + dz * structure.forwardZ,
    right: -dx * structure.forwardZ + dz * structure.forwardX,
  }
}

/** The lake lies to the left of the bridge. */
export const LAKE_CENTER = {
  x: bridge.x + bridge.forwardZ * LAKE.distance,
  z: bridge.z - bridge.forwardX * LAKE.distance,
}

/** The valley under the bridge: a gorge from the mountains that widens into the lake. */
function carveValley(height: number, x: number, z: number) {
  const { along, right } = localTo(bridge, x, z)
  const downstream = -right
  if (downstream < -1500 || downstream > 900 || Math.abs(along) > 600) return height
  const meander = Math.sin(downstream / 170) * 26 * smoothstep(60, 220, Math.abs(downstream))
  const gorge =
    (1 - smoothstep(16, 98, Math.abs(along - meander))) *
    (1 - smoothstep(LAKE.distance, LAKE.distance + 120, downstream)) *
    smoothstep(-1500, -900, downstream)
  const shore = fbm(x / 130, z / 130, 3, 71) * 90
  const toLake = Math.hypot(x - LAKE_CENTER.x, z - LAKE_CENTER.z) + shore
  const basin = 1 - smoothstep(LAKE.radius * 0.55, LAKE.radius * 1.35, toLake)
  // A rim of higher ground holds the water in.
  const rim = 1 - smoothstep(LAKE.radius * 1.5, LAKE.radius * 2.5, toLake)
  height = mix(height, Math.max(height, LAKE.level + 6), rim)
  const bed = LAKE.level - 5 + Math.max(0, -downstream - 90) * 0.16
  return mix(height, Math.min(height, bed), Math.max(gorge, basin))
}

/** The land without the road cut into it. */
function naturalHeight(x: number, z: number, road: RoadPoint | null) {
  let weights = 0
  let sum = 0
  let nearest = Infinity
  for (const anchor of anchors) {
    const d = (anchor.x - x) ** 2 + (anchor.z - z) ** 2
    if (d < nearest) nearest = d
    const weight = 1 / (d + 500) ** 2
    weights += weight
    sum += weight * anchor.y
  }
  const away = road ? Math.max(0, road.beyond) : Math.sqrt(nearest)
  let height = sum / weights

  const wild = smoothstep(4, 240, away)
  height += wild * (fbm(x / 520, z / 520, 4, 11) * 105 + fbm(x / 170, z / 170, 3, 23) * 24)
  height += smoothstep(3, 50, away) * fbm(x / 42, z / 42, 3, 31) * 3.4

  // Mountains rise outside the circuit, lower towards the sun so its light reaches the valley.
  const rise = smoothstep(260, 2700, away)
  if (rise > 0) {
    const fromCenter = Math.hypot(x, z + 90) || 1
    const towardsSun = (x * SUN.direction[0] + (z + 90) * SUN.direction[2]) / fromCenter
    const openness = 1 - 0.68 * smoothstep(0.45, 0.95, towardsSun)
    const warp = fbm(x / 1900, z / 1900, 2, 47) * 700
    const crest = ridgedNoise((x + warp) / 2100, (z - warp) / 2100, 6, 53)
    height += rise * openness * (crest * 1150 + 110)
  }

  height = carveValley(height, x, z)

  const { along, right } = localTo(tunnel, x, z)
  const over = (1 - smoothstep(40, 168, Math.abs(along))) * Math.exp(-((right / 120) ** 2))
  return height + over * 42
}

/** Ground height at a point. Inside the tunnel this is the hill above, not the road. */
export function terrainHeight(x: number, z: number, road = nearestRoad(x, z)): number {
  const natural = naturalHeight(x, z, road)
  if (!road) return natural

  if (inSpan(road.distance, ROUTE.tunnel)) {
    const cover = road.height + TUNNEL_COVER
    // Beside the wall around each mouth, the hill meets the cutting outside without a step.
    const inside = Math.min(road.distance - ROUTE.tunnel.from, ROUTE.tunnel.to - road.distance)
    const reach = mix(15, 60, smoothstep(0, 45, inside))
    return natural > cover ? natural : mix(cover, natural, smoothstep(5, reach, road.beyond))
  }

  let away = Math.max(0, road.beyond - SHOULDER)
  let width = BLEND.road
  if (inSpan(road.distance, ROUTE.bridge)) {
    // No ground is attached to the bridge itself, only to the road at each end.
    const inside = Math.min(road.distance - ROUTE.bridge.from, ROUTE.bridge.to - road.distance)
    away = Math.hypot(away, inside)
    width = BLEND.bridge
  } else {
    const toBridge = Math.max(ROUTE.bridge.from - road.distance, road.distance - ROUTE.bridge.to)
    const toTunnel = Math.max(ROUTE.tunnel.from - road.distance, road.distance - ROUTE.tunnel.to)
    width = mix(BLEND.bridge, width, smoothstep(0, 60, toBridge))
    width = mix(BLEND.portal, width, smoothstep(4, 90, toTunnel))
  }
  const ditch = 0.45 * smoothstep(0, 2.5, away) * (1 - smoothstep(3, 9, away))
  return mix(road.height, natural, smoothstep(0, width, away)) - ditch
}
