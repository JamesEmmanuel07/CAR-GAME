import { BufferAttribute, BufferGeometry, Color } from 'three'
import { inSpan, ROUTE, wrapIndex } from './route.ts'
import { ROAD } from './routeDefinition.ts'

/** One point of a road cross-section: metres to the right, metres above the road, and colour. */
interface ProfilePoint {
  offset: number
  height: number
  color: Color
}

const ASPHALT_EDGE = ROAD.halfWidth
const VERGE_EDGE = ROAD.halfWidth + ROAD.vergeWidth
/** Samples per chunk, about 240 m, so chunks behind the camera can be skipped. */
const CHUNK_SAMPLES = 60
/** Length of one repeat of the road texture, adjusted to fit the lap exactly. */
const TEXTURE_LENGTH = ROUTE.length / Math.round(ROUTE.length / 12)

const COLORS = {
  verge: new Color('#6f7a4c'),
  paved: new Color('#77787a'),
  gravel: new Color('#b09c78'),
  slope: new Color('#56643c'),
  concrete: new Color('#a9a8a3'),
  rail: new Color('#c3c8cc'),
  curbRed: new Color('#b3261e'),
  curbWhite: new Color('#e9e6df'),
}

/** Curbs line corners tighter than this radius. */
const CURB_RADIUS = 260

class StripBuilder {
  private readonly positions: number[] = []
  private readonly colors: number[] = []
  private readonly uvs: number[] = []
  private readonly indices: number[] = []

  /**
   * Joins the same cross-section segment along a range of samples. `segment`
   * returns its left and right points, or null to leave a gap.
   */
  add(from: number, to: number, segment: (i: number) => [ProfilePoint, ProfilePoint] | null) {
    const firstRepeat = Math.floor((from * ROUTE.spacing) / TEXTURE_LENGTH)
    let previous = -1
    for (let index = from; index <= to; index++) {
      const points = segment(index)
      if (!points) {
        previous = -1
        continue
      }
      const i = wrapIndex(index)
      const base = this.positions.length / 3
      points.forEach(({ offset, height, color }, side) => {
        this.positions.push(
          ROUTE.x[i] - ROUTE.tangentZ[i] * offset,
          ROUTE.y[i] + ROUTE.bank[i] * offset + height,
          ROUTE.z[i] + ROUTE.tangentX[i] * offset,
        )
        this.colors.push(color.r, color.g, color.b)
        this.uvs.push(side, (index * ROUTE.spacing) / TEXTURE_LENGTH - firstRepeat)
      })
      if (previous >= 0) {
        this.indices.push(previous, previous + 1, base, previous + 1, base + 1, base)
      }
      previous = base
    }
  }

  /** A post holding the guardrail, seen from the road. */
  addPost(i: number, offset: number, color: Color) {
    const base = this.positions.length / 3
    const half = 0.07
    for (const [along, height] of [
      [-half, -0.3],
      [half, -0.3],
      [half, 0.75],
      [-half, 0.75],
    ]) {
      this.positions.push(
        ROUTE.x[i] - ROUTE.tangentZ[i] * offset + ROUTE.tangentX[i] * along,
        ROUTE.y[i] + ROUTE.bank[i] * offset + height,
        ROUTE.z[i] + ROUTE.tangentX[i] * offset + ROUTE.tangentZ[i] * along,
      )
      this.colors.push(color.r, color.g, color.b)
      this.uvs.push(0, 0)
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return geometry
  }
}

const point = (offset: number, height: number, color: Color): ProfilePoint => ({
  offset,
  height,
  color,
})

function buildRoadside(from: number, to: number) {
  const builder = new StripBuilder()
  const onStructure = (i: number) => {
    const distance = wrapIndex(i) * ROUTE.spacing
    return inSpan(distance, ROUTE.bridge) || inSpan(distance, ROUTE.tunnel)
  }
  const usesConcrete = (i: number) => {
    const distance = wrapIndex(i) * ROUTE.spacing
    const nearStart = distance < 300 || distance > ROUTE.length - 300
    return nearStart || inSpan(distance, ROUTE.bridge, 30) || inSpan(distance, ROUTE.tunnel, 30)
  }

  for (const side of [-1, 1] as const) {
    const barrierAt = (i: number) =>
      (side < 0 ? ROUTE.barrierLeft : ROUTE.barrierRight)[wrapIndex(i)]
    // Strips face up only when their points run left to right.
    const across = (inner: ProfilePoint, outer: ProfilePoint): [ProfilePoint, ProfilePoint] =>
      side < 0 ? [outer, inner] : [inner, outer]

    builder.add(from, to, (i) => {
      const color = onStructure(i) ? COLORS.paved : COLORS.verge
      return across(
        point(side * ASPHALT_EDGE, 0, color),
        point(side * VERGE_EDGE, 0, color),
      )
    })
    // Gravel, where the barrier stands further back.
    builder.add(from, to, (i) => {
      const barrier = barrierAt(i)
      if (barrier < VERGE_EDGE + 0.05) return null
      return across(
        point(side * VERGE_EDGE, 0, COLORS.gravel),
        point(side * barrier, 0, COLORS.gravel),
      )
    })
    // Bank falling away behind the barrier.
    builder.add(from, to, (i) => {
      const barrier = barrierAt(i)
      const width = onStructure(i) ? 0.8 : 14
      const color = onStructure(i) ? COLORS.concrete : COLORS.slope
      return across(
        point(side * barrier, 0, color),
        point(side * (barrier + width), onStructure(i) ? 0 : -6, color),
      )
    })
    // Curbs: one short strip per colour block.
    for (let start = from; start < to; start++) {
      const color = start % 2 === 0 ? COLORS.curbRed : COLORS.curbWhite
      builder.add(start, start + 1, (i) => {
        if (Math.abs(ROUTE.curvature[wrapIndex(i)]) < 1 / CURB_RADIUS) return null
        return across(
          point(side * (ASPHALT_EDGE - 0.1), 0.02, color),
          point(side * (ASPHALT_EDGE + 0.8), 0.06, color),
        )
      })
    }

    // Barrier faces: inner side, top, outer side.
    const wall = (bottom: number, top: number, thickness: number, color: Color, concrete: boolean) => {
      const when = (
        i: number,
        a: [number, number],
        b: [number, number],
      ): [ProfilePoint, ProfilePoint] | null => {
        if (usesConcrete(i) !== concrete) return null
        const barrier = barrierAt(i)
        return across(
          point(side * (barrier + a[0]), a[1], color),
          point(side * (barrier + b[0]), b[1], color),
        )
      }
      builder.add(from, to, (i) => when(i, [0, bottom], [0.06, top]))
      builder.add(from, to, (i) => when(i, [0.06, top], [thickness, top]))
      builder.add(from, to, (i) => when(i, [thickness, top], [thickness + 0.06, bottom]))
    }
    wall(0, 1, 0.35, COLORS.concrete, true)
    wall(0.42, 0.8, 0.1, COLORS.rail, false)
    // Rail posts, as short thin walls.
    for (let start = from; start < to; start++) {
      if (usesConcrete(start)) continue
      const i = wrapIndex(start)
      const barrier = barrierAt(i)
      builder.addPost(i, side * (barrier + 0.14), COLORS.slope)
    }
  }
  return builder.build()
}

function buildAsphalt(from: number, to: number) {
  const builder = new StripBuilder()
  const white = new Color('#ffffff')
  builder.add(from, to, () => [
    point(-ASPHALT_EDGE, 0, white),
    point(ASPHALT_EDGE, 0, white),
  ])
  return builder.build()
}

export interface CircuitChunk {
  asphalt: BufferGeometry
  roadside: BufferGeometry
}

/** The whole circuit as separate chunks. Neighbouring chunks share their edge positions. */
export function buildCircuitChunks(): CircuitChunk[] {
  const chunks: CircuitChunk[] = []
  for (let from = 0; from < ROUTE.samples; from += CHUNK_SAMPLES) {
    const to = Math.min(from + CHUNK_SAMPLES, ROUTE.samples)
    chunks.push({ asphalt: buildAsphalt(from, to), roadside: buildRoadside(from, to) })
  }
  return chunks
}
