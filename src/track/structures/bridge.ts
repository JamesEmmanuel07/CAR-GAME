import { BuiltBuilder, FINISH } from '../../environment/materials/builtGeometry.ts'
import { mix } from '../../environment/noise.ts'
import { terrainHeight } from '../../environment/terrain/heightField.ts'
import { ROUTE } from '../route.ts'
import { ROAD } from '../routeDefinition.ts'
import { frameAt, pointAt, type RouteFrame } from '../routeFrame.ts'
import { framesBetween } from '../roadside/roadsideGeometry.ts'

const EDGE = ROAD.halfWidth + ROAD.vergeWidth
const DECK = {
  halfWidth: EDGE + 1.1,
  /** Depth of the slab at its edge, and of the girder in the middle. */
  slab: 0.75,
  girder: 2.9,
  /** Distance from the centre line to each arch and its columns. */
  arches: 6.2,
}
const COLUMN_SPACING = 12.5

/** An open-spandrel arch bridge: a deck on columns, carried over the gorge by two concrete arches. */
export function buildBridge() {
  const builder = new BuiltBuilder()
  const { from, to } = ROUTE.bridge
  const frames = framesBetween(from, to)
  addDeck(builder, frames)
  addRailings(builder, frames)

  const middle = (from + to) / 2
  const groundAt = (distance: number, offset: number) => {
    const [x, , z] = pointAt(frameAt(distance), offset, 0)
    return terrainHeight(x, z)
  }
  const depthAt = (distance: number, offset: number) =>
    frameAt(distance).y - groundAt(distance, offset)

  // The arch stands where the gorge is deep enough on both sides.
  let halfSpan = 100
  while (
    halfSpan > 40 &&
    Math.min(depthAt(middle - halfSpan, 0), depthAt(middle + halfSpan, 0)) < 19
  ) {
    halfSpan -= 1
  }
  const footDepth = Math.max(depthAt(middle - halfSpan, 0), depthAt(middle + halfSpan, 0)) + 1
  const crown = DECK.girder + 0.5
  /** Depth of the arch's upper face below the road. */
  const archDepth = (distance: number) =>
    crown + (footDepth - crown) * ((distance - middle) / halfSpan) ** 2

  for (const offset of [-DECK.arches, DECK.arches]) {
    addArch(builder, middle, halfSpan, archDepth, offset)
    const columns = Math.floor((to - from) / 2 / COLUMN_SPACING)
    for (let k = -columns; k <= columns; k++) {
      const distance = middle + k * COLUMN_SPACING
      if (distance < from + 4 || distance > to - 4) continue
      const onArch = Math.abs(distance - middle) < halfSpan - 2
      const bottom = onArch ? archDepth(distance) + 0.4 : depthAt(distance, offset) + 2
      if (bottom < DECK.girder + 1) continue
      const frame = frameAt(distance)
      const width = onArch ? 0.95 : 1.5
      builder.roadBox(frame, offset, -bottom, [width, bottom - DECK.girder + 0.3, width], FINISH.concrete)
      // A crossbeam ties each pair of columns to the girder.
      if (offset > 0) {
        builder.roadBox(frame, 0, -DECK.girder - 0.55, [DECK.arches * 2 + 2, 0.7, 1.2], FINISH.concreteDark)
      }
    }
  }
  for (const end of [from, to]) addAbutment(builder, end, end === from ? -1 : 1)
  return builder.build()
}

function addDeck(builder: BuiltBuilder, frames: RouteFrame[]) {
  const { halfWidth, slab, girder } = DECK
  for (const side of [-1, 1]) {
    const strip = (a: number, b: number): [number, number][] =>
      side < 0
        ? [
            [-b, 0],
            [-a, 0],
          ]
        : [
            [a, 0],
            [b, 0],
          ]
    builder.sweep(frames, () => strip(ROAD.halfWidth, EDGE + 0.1), FINISH.concretePale)
    builder.sweep(frames, () => strip(EDGE + 0.5, halfWidth), FINISH.concrete)
  }
  // The underside, from the right-hand edge to the left.
  const under = [
    [halfWidth, 0],
    [halfWidth, -slab],
    [7.4, -slab - 0.35],
    [5.4, -girder],
    [-5.4, -girder],
    [-7.4, -slab - 0.35],
    [-halfWidth, -slab],
    [-halfWidth, 0],
  ] as const
  builder.sweep(frames, () => under, FINISH.concrete)
  // Steel expansion joints where the deck meets the road.
  for (const frame of [frames[0], frames[frames.length - 1]]) {
    builder.roadBox(frame, 0, -0.03, [EDGE * 2, 0.04, 0.4], FINISH.darkSteel)
  }
}

/** Steel railings on top of the concrete parapets. */
function addRailings(builder: BuiltBuilder, frames: RouteFrame[]) {
  for (const side of [-1, 1]) {
    const offset = side * (EDGE + 0.34)
    for (const height of [1.24, 1.5]) {
      const half = 0.045
      const tube = [
        [offset - half, height - half],
        [offset - half, height + half],
        [offset + half, height + half],
        [offset + half, height - half],
        [offset - half, height - half],
      ] as const
      // Runs clockwise seen along the road, so the faces point outwards.
      builder.sweep(frames, () => tube, FINISH.galvanised)
    }
    for (const frame of frames) {
      builder.roadBox(frame, offset, 0.98, [0.07, 0.56, 0.07], FINISH.galvanised)
    }
  }
}

function addArch(
  builder: BuiltBuilder,
  middle: number,
  halfSpan: number,
  depthOf: (distance: number) => number,
  offset: number,
) {
  const width = 1.9
  const pieces = 28
  const section = (t: number) => {
    const distance = middle + halfSpan * t
    const frame = frameAt(distance)
    const slope = (depthOf(distance + 0.5) - depthOf(distance - 0.5)) * 1
    const length = Math.hypot(1, slope)
    const thick = mix(1.5, 2.5, Math.abs(t))
    const at = (o: number, across: number) => {
      // Measured at right angles to the curve of the arch.
      const back = frameAt(distance - (slope / length) * across)
      return pointAt({ ...back, y: frame.y, bank: 0 }, offset + o, -depthOf(distance) - across / length)
    }
    return [at(-width / 2, 0), at(width / 2, 0), at(width / 2, thick), at(-width / 2, thick)]
  }
  for (let k = 0; k < pieces; k++) {
    const near = section((k / pieces) * 2 - 1)
    const next = section(((k + 1) / pieces) * 2 - 1)
    for (let c = 0; c < 4; c++) {
      const d = (c + 1) % 4
      builder.quad(near[c], near[d], next[d], next[c], FINISH.concretePale)
    }
  }
  for (const side of [-1, 1]) {
    const frame = frameAt(middle + side * halfSpan)
    const depth = depthOf(middle + side * halfSpan)
    builder.roadBox(frame, offset, -depth - 4.5, [4, 5, 5.5], FINISH.concreteDark)
  }
}

/** The wall that holds the road's embankment at one end of the bridge. */
function addAbutment(builder: BuiltBuilder, distance: number, outwards: number) {
  const frame = frameAt(distance)
  const halfWidth = 27
  const step = 3
  const topAt = (offset: number) => {
    const [x, , z] = pointAt(frame, offset, 0)
    const ground = terrainHeight(x + frame.tx * outwards * 0.3, z + frame.tz * outwards * 0.3)
    return Math.abs(offset) < EDGE + 1.2 ? pointAt(frame, offset, -0.12)[1] : ground + 0.25
  }
  for (let offset = -halfWidth; offset < halfWidth; offset += step) {
    const at = (o: number, y: number, along: number): [number, number, number] => {
      const [x, , z] = pointAt(frame, o, 0)
      return [x + frame.tx * along, y, z + frame.tz * along]
    }
    const a = offset
    const b = offset + step
    const [ta, tb] = [topAt(a), topAt(b)]
    const face = -outwards * 0.45
    const back = outwards * 0.45
    const quad = (p: [number, number, number][], flip: boolean) =>
      flip
        ? builder.quad(p[1], p[0], p[3], p[2], FINISH.concreteDark)
        : builder.quad(p[0], p[1], p[2], p[3], FINISH.concreteDark)
    quad([at(a, ta - 7, face), at(b, tb - 7, face), at(b, tb, face), at(a, ta, face)], outwards < 0)
    quad([at(a, ta, face), at(b, tb, face), at(b, tb, back), at(a, ta, back)], outwards < 0)
  }
}
