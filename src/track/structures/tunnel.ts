import { BuiltBuilder, FINISH } from '../../environment/materials/builtGeometry.ts'
import { TUNNEL_LIGHT } from '../../environment/materials/worldShading.ts'
import { groundCover } from '../../environment/terrain/groundCover.ts'
import { GroundBuilder } from '../../environment/terrain/groundGeometry.ts'
import { nearestRoad, terrainHeight } from '../../environment/terrain/heightField.ts'
import { PORTAL_CUT } from '../../environment/terrain/terrainChunks.ts'
import { ROUTE } from '../route.ts'
import { ROAD } from '../routeDefinition.ts'
import { frameAt, pointAt, type RouteFrame } from '../routeFrame.ts'
import { framesBetween } from '../roadside/roadsideGeometry.ts'

type Point = [number, number, number]

const EDGE = ROAD.halfWidth + ROAD.vergeWidth
/** The bore: upright walls up to `spring`, then half an ellipse. */
const BORE = { halfWidth: EDGE + 1, spring: 2.7, rise: 5.2, steps: 14 }
/** Half the width of the wall around each mouth. */
const HEADWALL = 26

const ceilingAt = (offset: number) =>
  BORE.spring + BORE.rise * Math.sqrt(Math.max(0, 1 - (offset / BORE.halfWidth) ** 2))

/** The vault from the right-hand wall over to the left, as seen from inside. */
const vault = (grow: number, steps: number = BORE.steps) =>
  Array.from({ length: steps + 1 }, (_, k) => {
    const angle = (k / steps) * Math.PI
    return [
      Math.cos(angle) * (BORE.halfWidth + grow),
      BORE.spring + Math.sin(angle) * (BORE.rise + grow),
    ] as const
  })

export function buildTunnel() {
  const builder = new BuiltBuilder()
  const frames = framesBetween(ROUTE.tunnel.from, ROUTE.tunnel.to)
  const { halfWidth, spring } = BORE

  builder.sweep(frames, () => [[halfWidth, 0], [halfWidth, 1.15]], FINISH.concreteDark)
  builder.sweep(frames, () => [[halfWidth, 1.15], [halfWidth, spring]], FINISH.concretePale)
  builder.sweep(frames, () => [[-halfWidth, spring], [-halfWidth, 1.15]], FINISH.concretePale)
  builder.sweep(frames, () => [[-halfWidth, 1.15], [-halfWidth, 0]], FINISH.concreteDark)
  builder.sweep(frames, () => vault(0), FINISH.concrete)
  for (const side of [-1, 1]) {
    builder.sweep(
      frames,
      () => (side < 0 ? [[-halfWidth, 0], [-ROAD.halfWidth, 0]] : [[ROAD.halfWidth, 0], [halfWidth, 0]]),
      FINISH.concreteDark,
    )
    // A stripe of reflective paint guides drivers along the wall.
    const stripe = side * (halfWidth - 0.015)
    builder.sweep(
      frames,
      () => (side < 0 ? [[stripe, 1.42], [stripe, 1.27]] : [[stripe, 1.27], [stripe, 1.42]]),
      FINISH.reflectorAmber,
    )
    const tray = side * (halfWidth - 0.55)
    builder.sweep(
      frames,
      () =>
        side < 0
          ? [[tray - 0.3, 4.35], [tray + 0.1, 4.35], [tray + 0.1, 4.2], [tray - 0.3, 4.2]]
          : [[tray + 0.3, 4.2], [tray - 0.1, 4.2], [tray - 0.1, 4.35], [tray + 0.3, 4.35]],
      FINISH.darkSteel,
    )
  }
  addFittings(builder)
  for (const end of [-1, 1]) addMouth(builder, end)
  return builder.build()
}

/** Lamps, lining joints, fans and exit signs. */
function addFittings(builder: BuiltBuilder) {
  const { from, to } = ROUTE.tunnel
  for (let along = TUNNEL_LIGHT.spacing; along < to - from - 3; along += TUNNEL_LIGHT.spacing) {
    const frame = frameAt(from + along)
    for (const offset of [-6.3, 6.3]) {
      const height = ceilingAt(offset) - 0.42
      builder.roadBox(frame, offset, height + 0.1, [0.55, 0.26, 2.5], FINISH.darkSteel)
      builder.roadBox(frame, offset, height + 0.06, [0.4, 0.06, 2.3], FINISH.lamp)
    }
    const joint = framesBetween(from + along + 6.4, from + along + 6.6)
    builder.sweep(joint, () => vault(-0.02), FINISH.concreteDark)
  }
  const length = to - from
  for (const share of [0.25, 0.5, 0.75]) {
    for (const offset of [-2.1, 2.1]) addFan(builder, from + length * share, offset)
  }
  for (let along = 30; along < length; along += 50) {
    for (const side of [-1, 1]) {
      const frame = frameAt(from + along)
      builder.roadBox(frame, side * (BORE.halfWidth - 0.06), 1.75, [0.08, 0.42, 1.1], FINISH.exitGreen)
    }
  }
}

/** A jet fan: a steel tube hung from the ceiling. */
function addFan(builder: BuiltBuilder, distance: number, offset: number) {
  const radius = 0.48
  const height = 7.1
  const frames = [-1.7, 1.7].map((along) => frameAt(distance + along))
  const ring = (r: number, outwards: boolean) =>
    Array.from({ length: 13 }, (_, k) => {
      const angle = (k / 12) * Math.PI * 2 * (outwards ? -1 : 1)
      return [offset + Math.cos(angle) * r, height + Math.sin(angle) * r] as const
    })
  builder.sweep(frames, () => ring(radius, true), FINISH.galvanised)
  builder.sweep(frames, () => ring(radius - 0.06, false), FINISH.hole)
  for (const along of [-1.1, 1.1]) {
    builder.roadBox(frameAt(distance + along), offset, height + radius - 0.05, [0.08, 0.6, 0.08], FINISH.darkSteel)
  }
}

/** The stone wall around one tunnel mouth, with a concrete arch standing out from it. */
function addMouth(builder: BuiltBuilder, end: number) {
  const frame = frameAt(end < 0 ? ROUTE.tunnel.from : ROUTE.tunnel.to)
  // `along` is measured out of the tunnel.
  const at = (offset: number, height: number, along: number): Point => {
    const [x, , z] = pointAt(frame, offset, 0)
    return [x + frame.tx * end * along, frame.y + height, z + frame.tz * end * along]
  }
  const ground = (offset: number, along: number) => {
    const [x, , z] = at(offset, 0, along)
    return terrainHeight(x, z) - frame.y
  }
  const topAt = (offset: number) => Math.max(ground(offset, -0.4), ground(offset, 0.4)) + 0.9
  const quad = (p0: Point, p1: Point, p2: Point, p3: Point, stone: boolean) => {
    const f = stone ? FINISH.stone : FINISH.concretePale
    // Seen from outside, offsets run the other way at the far end.
    if (end < 0) builder.quad(p0, p1, p2, p3, f)
    else builder.quad(p1, p0, p3, p2, f)
  }

  const columns: number[] = []
  for (let o = -HEADWALL; o <= HEADWALL + 0.01; o += 1) columns.push(o)
  const all = [...columns, -BORE.halfWidth, BORE.halfWidth].sort((a, b) => a - b)
  for (let k = 0; k + 1 < all.length; k++) {
    const [a, b] = [all[k], all[k + 1]]
    if (b - a < 1e-6) continue
    const open = Math.abs((a + b) / 2) < BORE.halfWidth
    const bottom = (o: number) => (open ? ceilingAt(o) : -1.5)
    quad(at(a, bottom(a), 0), at(b, bottom(b), 0), at(b, topAt(b), 0), at(a, topAt(a), 0), true)
    // Coping along the top.
    quad(at(a, topAt(a) - 0.35, 0.25), at(b, topAt(b) - 0.35, 0.25), at(b, topAt(b), 0.25), at(a, topAt(a), 0.25), false)
    quad(at(a, topAt(a), 0.25), at(b, topAt(b), 0.25), at(b, topAt(b), -0.7), at(a, topAt(a), -0.7), false)
    quad(at(a, topAt(a) - 0.35, 0), at(b, topAt(b) - 0.35, 0), at(b, topAt(b) - 0.35, 0.25), at(a, topAt(a) - 0.35, 0.25), false)
  }

  const reach = 0.9
  const ring = (grow: number): (readonly [number, number])[] => [
    [BORE.halfWidth + grow, -0.5],
    ...vault(grow, 20),
    [-BORE.halfWidth - grow, -0.5],
  ]
  const inner = ring(0)
  const outer = ring(0.95)
  for (let k = 0; k + 1 < inner.length; k++) {
    const [i0, i1, o0, o1] = [inner[k], inner[k + 1], outer[k], outer[k + 1]]
    quad(at(i1[0], i1[1], reach), at(i0[0], i0[1], reach), at(o0[0], o0[1], reach), at(o1[0], o1[1], reach), false)
    quad(at(o1[0], o1[1], reach), at(o0[0], o0[1], reach), at(o0[0], o0[1], 0), at(o1[0], o1[1], 0), false)
    quad(at(i1[0], i1[1], 0), at(i0[0], i0[1], 0), at(i0[0], i0[1], reach), at(i1[0], i1[1], reach), false)
  }
}

/** Fine ground around both tunnel mouths, where the terrain grid is cut away. */
export function buildPortalGround() {
  return [-1, 1].map((end) => {
    const builder = new GroundBuilder()
    const mouth = end < 0 ? ROUTE.tunnel.from : ROUTE.tunnel.to
    const reach = PORTAL_CUT.along + 20
    const halfWidth = PORTAL_CUT.sideways + 18
    const vertexAt = (frame: RouteFrame, offset: number, tuck: number, nudge: number) => {
      const [x, , z] = pointAt(frame, offset, 0)
      const px = x + frame.tx * nudge
      const pz = z + frame.tz * nudge
      const road = nearestRoad(px, pz)
      const y = terrainHeight(px, pz, road)
      const sx = (terrainHeight(px + 1.5, pz) - terrainHeight(px - 1.5, pz)) / 3
      const sz = (terrainHeight(px, pz + 1.5) - terrainHeight(px, pz - 1.5)) / 3
      // Right at the wall the height jumps, which says nothing about the slope.
      const steep = Math.hypot(sx, sz) > 1.6
      const length = Math.hypot(sx, 1, sz)
      const cover = groundCover(x, z, y, steep ? 0.5 : Math.hypot(sx, sz), road, false)
      return builder.vertex(
        x,
        y - tuck,
        z,
        steep ? [0, 1, 0] : [-sx / length, 1 / length, -sz / length],
        cover,
      )
    }
    const addGrid = (distances: number[], offsets: number[], nudge: number) => {
      let previous: number[] = []
      distances.forEach((distance, row) => {
        const frame = frameAt(distance)
        const current = offsets.map((offset) => {
          const rim = Math.abs(offset) > halfWidth - 0.1 || row === 0
          return vertexAt(frame, offset, rim ? 0.5 : 0, nudge)
        })
        for (let k = 0; k + 1 < current.length && row > 0; k++) {
          builder.triangle(previous[k], previous[k + 1], current[k])
          builder.triangle(previous[k + 1], current[k + 1], current[k])
        }
        previous = current
      })
    }
    // Rows run from the far edge up to the wall.
    const rows = (direction: number) =>
      [1, 0.9, 0.76, 0.62, 0.46, 0.3, 0.16, 0.06, 0].map((t) => mouth + direction * reach * t)
    const outside = [0.4, 1.5, 3, 5, 7.5, 10.5, 14, 18, 23, 28, 34].map((past) => EDGE + past)
    for (const side of [-1, 1]) {
      const offsets = [...outside, halfWidth].map((offset) => side * offset)
      addGrid(rows(end), offsets, end * 0.06)
    }
    const above: number[] = []
    for (let o = -halfWidth; o <= halfWidth + 0.01; o += halfWidth / 12) above.push(o)
    addGrid(rows(-end), above, -end * 0.06)
    return builder.build()
  })
}
