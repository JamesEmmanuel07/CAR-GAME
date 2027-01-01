import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import type { GroundCover } from './groundCover.ts'

const edgeA = new Vector3()
const edgeB = new Vector3()

/**
 * Collects ground surfaces that share the ground material. Each vertex has a
 * position, a normal and the mix of materials that cover it.
 */
export class GroundBuilder {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly covers: number[] = []
  private readonly indices: number[] = []

  get vertexCount() {
    return this.positions.length / 3
  }

  /** `shade` is how open the spot is to the sky, from 0 to 1. Returns the vertex index. */
  vertex(
    x: number,
    y: number,
    z: number,
    normal: readonly [number, number, number],
    cover: GroundCover,
    shade = 1,
  ) {
    this.positions.push(x, y, z)
    this.normals.push(...normal)
    this.covers.push(
      Math.round(cover.litter * 255),
      Math.round(cover.rock * 255),
      Math.round(cover.gravel * 255),
      Math.round(shade * 255),
    )
    return this.vertexCount - 1
  }

  /** Adds a triangle, turned so that it faces up. */
  triangle(a: number, b: number, c: number) {
    const p = this.positions
    edgeA.set(p[b * 3] - p[a * 3], 0, p[b * 3 + 2] - p[a * 3 + 2])
    edgeB.set(p[c * 3] - p[a * 3], 0, p[c * 3 + 2] - p[a * 3 + 2])
    const up = edgeA.z * edgeB.x - edgeA.x * edgeB.z
    if (up >= 0) this.indices.push(a, b, c)
    else this.indices.push(a, c, b)
  }

  /** Adds a triangle exactly as given, for upright faces. */
  rawTriangle(a: number, b: number, c: number) {
    this.indices.push(a, b, c)
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
    geometry.setAttribute('cover', new BufferAttribute(new Uint8Array(this.covers), 4, true))
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.indices), 1))
    return geometry
  }
}
