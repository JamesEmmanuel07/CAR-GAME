import { groundCover } from '../../environment/terrain/groundCover.ts'
import { GroundBuilder } from '../../environment/terrain/groundGeometry.ts'
import { nearestRoad, terrainHeight } from '../../environment/terrain/heightField.ts'
import { PORTAL_CUT } from '../../environment/terrain/terrainChunks.ts'
import { chunkRange } from '../roadGeometry.ts'
import { inSpan, ROUTE } from '../route.ts'
import { ROAD } from '../routeDefinition.ts'
import { barrierAt, frameAt, pointAt, type RouteFrame } from '../routeFrame.ts'

const VERGE_EDGE = ROAD.halfWidth + ROAD.vergeWidth
/** Metres past the barrier at which the ground is shaped. The last point is tucked under the terrain. */
const BANK = [0.5, 1.5, 3, 6, 10, 15]

/** Length of ground in front of each tunnel mouth that is built by `portalGeometry`. */
const PORTAL_REACH = PORTAL_CUT.along + 12

/**
 * Frames along a stretch: one per route sample, plus one exactly at each end.
 * `from` and `to` are metres and must not cross the start line.
 */
export function framesBetween(from: number, to: number): RouteFrame[] {
  const frames = [frameAt(from)]
  const first = Math.floor(from / ROUTE.spacing + 0.02) + 1
  for (let i = first; i * ROUTE.spacing < to - 0.05; i++) frames.push(frameAt(i * ROUTE.spacing))
  frames.push(frameAt(to))
  return frames
}

/** The parts of a chunk that lie on natural ground, as [from, to] in metres. */
function groundStretches(chunk: number, portalGap: number): [number, number][] {
  const [a, b] = chunkRange(chunk)
  let stretches: [number, number][] = [[a * ROUTE.spacing, b * ROUTE.spacing]]
  const holes = [
    [ROUTE.tunnel.from - portalGap, ROUTE.tunnel.to + portalGap],
    [ROUTE.bridge.from, ROUTE.bridge.to],
  ]
  for (const [from, to] of holes) {
    stretches = stretches.flatMap(([start, end]): [number, number][] => {
      if (to <= start || from >= end) return [[start, end]]
      const parts: [number, number][] = []
      if (from > start) parts.push([start, from])
      if (to < end) parts.push([to, end])
      return parts
    })
  }
  return stretches
}

function slopeNormal(x: number, z: number): [number, number, number] {
  const sx = (terrainHeight(x + 1, z) - terrainHeight(x - 1, z)) / 2
  const sz = (terrainHeight(x, z + 1) - terrainHeight(x, z - 1)) / 2
  const length = Math.hypot(sx, 1, sz)
  return [-sx / length, 1 / length, -sz / length]
}

/**
 * Verges, gravel traps and the banks behind the barriers, joined to the terrain.
 * `every` leaves out frames along the road, for ground that is seen from far away.
 */
export function buildRoadsideGround(chunk: number, detailed: boolean, every = 1) {
  const builder = new GroundBuilder()
  const addRows = (
    frames: RouteFrame[],
    row: (frame: RouteFrame) => number[], // vertex indices across the strip
  ) => {
    let previous: number[] | null = null
    for (const [i, frame] of frames.entries()) {
      if (i % every !== 0 && i < frames.length - 1) continue
      const current = row(frame)
      if (previous) {
        for (let k = 0; k + 1 < current.length; k++) {
          builder.triangle(previous[k], previous[k + 1], current[k])
          builder.triangle(previous[k + 1], current[k + 1], current[k])
        }
      }
      previous = current
    }
  }
  const bankOffsets = detailed ? BANK : [0.5, 3, 8, 15]

  for (const side of [-1, 1]) {
    // On the track side the ground is level with the road, as the physics expects.
    for (const [from, to] of groundStretches(chunk, 0)) {
      addRows(framesBetween(from, to), (frame) => {
        const barrier = barrierAt(frame, side)
        const normal: [number, number, number] = [frame.tz * frame.bank, 1, -frame.tx * frame.bank]
        return [0, 0.35, 1, 1.6, 2.6].map((step, index) => {
          const trap = barrier - VERGE_EDGE
          const offset =
            index < 3
              ? ROAD.halfWidth + step * ROAD.vergeWidth
              : VERGE_EDGE + trap * (index === 3 ? 0.12 : 1)
          const at = Math.min(offset, barrier) + (index === 4 ? 0.5 : 0)
          const inTrap = trap > 0.6
          const gravel = index < 2 ? 0.1 : inTrap && index >= 2 ? (index === 2 ? 0.55 : 1) : 0.3
          const litter = index === 0 ? 0.55 : index === 1 ? 0.15 : 0.3
          return builder.vertex(
            ...pointAt(frame, side * at, index === 0 ? -0.005 : 0),
            normal,
            { litter: litter * (1 - gravel), rock: 0, gravel },
          )
        })
      })
    }
    for (const [from, to] of groundStretches(chunk, PORTAL_REACH - 2)) {
      addRows(framesBetween(from, to), (frame) => {
        const barrier = barrierAt(frame, side)
        return bankOffsets.map((past, index) => {
          const [x, , z] = pointAt(frame, side * (barrier + past), 0)
          const last = index === bankOffsets.length - 1
          // Ground at the end of the bridge is measured just outside it.
          const nudge = inSpan(frame.distance, ROUTE.bridge, 0.01)
            ? Math.sign(frame.distance - (ROUTE.bridge.from + ROUTE.bridge.to) / 2) * 0.05
            : 0
          const px = x + frame.tx * nudge
          const pz = z + frame.tz * nudge
          const road = nearestRoad(px, pz)
          const y = terrainHeight(px, pz, road)
          const normal = slopeNormal(px, pz)
          const slope = Math.hypot(normal[0], normal[2]) / normal[1]
          return builder.vertex(
            x,
            y - (last ? 0.7 : 0),
            z,
            normal,
            groundCover(x, z, y, slope, road, false),
          )
        })
      })
    }
  }
  return builder.vertexCount > 0 ? builder.build() : null
}
