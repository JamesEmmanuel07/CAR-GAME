import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three'
import { pointAt, type RouteFrame } from '../../track/routeFrame.ts'
import { SURFACE } from './surfaceTextures.ts'

/** How a built surface looks. All of them share one material. */
export interface Finish {
  color: Color
  /** Which surface texture gives it its grain. */
  layer: number
  roughness: number
  metalness: number
  /** How much it glows, from 0 to 1. */
  glow: number
  /** Red and white blocks along the surface. */
  striped: boolean
}

const finish = (color: string, change: Partial<Omit<Finish, 'color'>> = {}): Finish => ({
  color: new Color(color),
  layer: SURFACE.concrete,
  roughness: 0.85,
  metalness: 0,
  glow: 0,
  striped: false,
  ...change,
})

export const FINISH = {
  concrete: finish('#a7a39a'),
  concreteDark: finish('#77736c'),
  concretePale: finish('#c6c0b2'),
  stone: finish('#968b7c', { layer: SURFACE.rock, roughness: 0.9 }),
  galvanised: finish('#a3a8aa', { roughness: 0.42, metalness: 0.85 }),
  darkSteel: finish('#3c4040', { roughness: 0.55, metalness: 0.6 }),
  curb: finish('#ffffff', { striped: true, roughness: 0.62 }),
  paintedGreen: finish('#4d5f4a', { layer: SURFACE.asphalt, roughness: 0.75 }),
  timber: finish('#7b6650', { layer: SURFACE.bark, roughness: 0.9 }),
  hole: finish('#161514', { roughness: 1 }),
  lamp: finish('#ffdfae', { glow: 1, roughness: 0.4 }),
  reflectorAmber: finish('#ff9a2b', { glow: 0.3, roughness: 0.25 }),
  reflectorWhite: finish('#fff3df', { glow: 0.3, roughness: 0.25 }),
  exitGreen: finish('#2fbf71', { glow: 0.5, roughness: 0.4 }),
} satisfies Record<string, Finish>

type Point = readonly [number, number, number]

const a = new Vector3()
const b = new Vector3()

/** Collects everything people built: curbs, barriers, bridge, tunnel. Texture coordinates are in metres. */
export class BuiltBuilder {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly colors: number[] = []
  private readonly finishes: number[] = []
  private readonly indices: number[] = []

  get isEmpty() {
    return this.indices.length === 0
  }

  vertex(p: Point, n: Point, u: number, v: number, f: Finish) {
    this.positions.push(p[0], p[1], p[2])
    this.normals.push(n[0], n[1], n[2])
    this.uvs.push(u, v)
    this.colors.push(f.color.r * 255, f.color.g * 255, f.color.b * 255, f.striped ? 0 : 255)
    this.finishes.push(f.layer, f.roughness * 255, f.metalness * 255, f.glow * 255)
    return this.positions.length / 3 - 1
  }

  triangle(i: number, j: number, k: number) {
    this.indices.push(i, j, k)
  }

  /** A flat four-sided face. Corners run anticlockwise as seen from outside. */
  quad(p0: Point, p1: Point, p2: Point, p3: Point, f: Finish, uStart = 0, vStart = 0) {
    a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
    b.set(p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2])
    const width = a.length()
    const height = b.length()
    const n = a.clone().cross(b).normalize().toArray()
    const first = this.vertex(p0, n, uStart, vStart, f)
    this.vertex(p1, n, uStart + width, vStart, f)
    this.vertex(p2, n, uStart + width, vStart + height, f)
    this.vertex(p3, n, uStart, vStart + height, f)
    this.indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  /**
   * A box. `x`, `y` and `z` are half-length vectors from its centre, and may be
   * slanted. They must form a right-handed set.
   */
  box(center: Point, x: Point, y: Point, z: Point, f: Finish, bottom = true) {
    const at = (i: number, j: number, k: number): Point => [
      center[0] + x[0] * i + y[0] * j + z[0] * k,
      center[1] + x[1] * i + y[1] * j + z[1] * k,
      center[2] + x[2] * i + y[2] * j + z[2] * k,
    ]
    this.quad(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), f)
    this.quad(at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1), f)
    this.quad(at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1), f)
    this.quad(at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1), f)
    this.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), f)
    if (bottom) this.quad(at(-1, -1, -1), at(1, -1, -1), at(1, -1, 1), at(-1, -1, 1), f)
  }

  /** A box lined up with the road: sizes are across, up and along. `height` is that of its base. */
  roadBox(
    frame: RouteFrame,
    offset: number,
    height: number,
    size: readonly [number, number, number],
    f: Finish,
  ) {
    const center = pointAt(frame, offset, height + size[1] / 2)
    this.box(
      center,
      [(-frame.tz * size[0]) / 2, (frame.bank * size[0]) / 2, (frame.tx * size[0]) / 2],
      [0, size[1] / 2, 0],
      [(-frame.tx * size[2]) / 2, 0, (-frame.tz * size[2]) / 2],
      f,
    )
  }

  /**
   * Sweeps a cross-section along the road. Each point of `profile` is
   * [metres to the right, metres above the road]. The visible side is on the
   * left of the line when looking along the road, so points run left to right
   * for surfaces that face up.
   */
  sweep(
    frames: readonly RouteFrame[],
    profile: (frame: RouteFrame) => readonly (readonly [number, number])[] | null,
    f: Finish,
  ) {
    const rows = frames.map(profile)
    const points = rows.find((row) => row !== null)?.length ?? 0
    for (let s = 0; s + 1 < points; s++) {
      let previous = -1
      frames.forEach((frame, index) => {
        const row = rows[index]
        if (!row) {
          previous = -1
          return
        }
        const [o0, h0] = row[s]
        const [o1, h1] = row[s + 1]
        const length = Math.hypot(o1 - o0, h1 - h0) || 1
        const right = -(h1 - h0) / length
        const n: Point = [-frame.tz * right, (o1 - o0) / length, frame.tx * right]
        const start = s * 0.37
        const left = this.vertex(pointAt(frame, o0, h0), n, start, frame.distance, f)
        this.vertex(pointAt(frame, o1, h1), n, start + length, frame.distance, f)
        if (previous >= 0) {
          this.indices.push(previous, previous + 1, left, previous + 1, left + 1, left)
        }
        previous = left
      })
    }
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2))
    geometry.setAttribute('tint', new BufferAttribute(new Uint8Array(this.colors), 4, true))
    geometry.setAttribute('finish', new BufferAttribute(new Uint8Array(this.finishes), 4))
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.indices), 1))
    return geometry
  }
}
