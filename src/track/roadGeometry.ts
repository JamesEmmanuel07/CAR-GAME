import { BufferAttribute, BufferGeometry } from 'three'
import { RACING_LINE } from './racingLine.ts'
import { ROUTE, wrapIndex } from './route.ts'
import { ROAD } from './routeDefinition.ts'

/** Samples per chunk, about 240 m, so chunks behind the camera can be skipped. */
export const CHUNK_SAMPLES = 60
export const CHUNK_COUNT = Math.ceil(ROUTE.samples / CHUNK_SAMPLES)

/** First and last sample of a chunk. Neighbouring chunks share their edge. */
export function chunkRange(chunk: number): [number, number] {
  return [chunk * CHUNK_SAMPLES, Math.min((chunk + 1) * CHUNK_SAMPLES, ROUTE.samples)]
}

/** The asphalt of one chunk. It lies exactly on the physics surface. */
export function buildRoadChunk(chunk: number) {
  const [from, to] = chunkRange(chunk)
  const rows = to - from + 1
  const positions = new Float32Array(rows * 6)
  const normals = new Float32Array(rows * 6)
  /** Metres right of the centre line, metres from the start, racing line, tightness of the corner. */
  const road = new Float32Array(rows * 8)
  const indices: number[] = []
  for (let row = 0; row < rows; row++) {
    const i = wrapIndex(from + row)
    const before = wrapIndex(i - 1)
    const after = wrapIndex(i + 1)
    const climb = (ROUTE.y[after] - ROUTE.y[before]) / (2 * ROUTE.spacing)
    const nx = -ROUTE.tangentX[i] * climb + ROUTE.tangentZ[i] * ROUTE.bank[i]
    const nz = -ROUTE.tangentZ[i] * climb - ROUTE.tangentX[i] * ROUTE.bank[i]
    const length = Math.hypot(nx, 1, nz)
    for (let side = 0; side < 2; side++) {
      const offset = side === 0 ? -ROAD.halfWidth : ROAD.halfWidth
      const v = row * 2 + side
      positions.set(
        [
          ROUTE.x[i] - ROUTE.tangentZ[i] * offset,
          ROUTE.y[i] + ROUTE.bank[i] * offset,
          ROUTE.z[i] + ROUTE.tangentX[i] * offset,
        ],
        v * 3,
      )
      normals.set([nx / length, 1 / length, nz / length], v * 3)
      road.set(
        [offset, (from + row) * ROUTE.spacing, RACING_LINE[i], Math.abs(ROUTE.curvature[i]) * 100],
        v * 4,
      )
    }
    if (row > 0) {
      const a = (row - 1) * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setAttribute('road', new BufferAttribute(road, 4))
  geometry.setIndex(new BufferAttribute(new Uint32Array(indices), 1))
  return geometry
}
