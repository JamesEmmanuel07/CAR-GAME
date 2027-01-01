import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from 'three'
import { createRandom, fbm, mix } from '../noise.ts'
import { FOLIAGE_GRID, FOLIAGE_TILE } from './foliageTextures.ts'
import type { SmallKind, TreeKind } from './placement.ts'

type Point = [number, number, number]
type Tile = keyof typeof FOLIAGE_TILE

interface LeafOptions {
  /** Turns the picture so that it grows along the spine from its bottom edge. */
  upright?: boolean
  /** How far both sides hang below the middle, compared with their width. */
  fold?: number
  /** Width at the far end compared with the root. */
  tip?: number
}

/**
 * Builds plants from textured leaves and solid wood in one geometry. All models
 * are one unit tall and are scaled for each plant.
 *
 * `plant` holds, for each vertex: how much light reaches it through the
 * branches, how far it sways, and whether it is bark (1) or leaves (0).
 */
class PlantBuilder {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly plants: number[] = []
  private readonly indices: number[] = []

  private vertex(p: Point, n: Point, u: number, v: number, light: number, sway: number, bark: number) {
    const length = Math.hypot(...n) || 1
    this.positions.push(...p)
    this.normals.push(n[0] / length, n[1] / length, n[2] / length)
    this.uvs.push(u, v)
    this.plants.push(light, sway, bark)
    return this.positions.length / 3 - 1
  }

  /**
   * A leafy strip from a root outwards. `spine` is its centre line and `side`
   * points across it. Normals point away from the middle of the plant, which
   * lights the whole crown as one soft shape instead of separate cards.
   */
  leaf(
    tile: Tile,
    spine: Point[],
    side: Point,
    halfWidth: number,
    light: [number, number],
    { upright = false, fold = 0, tip = 1 }: LeafOptions = {},
  ) {
    const [column, row] = FOLIAGE_TILE[tile]
    const at = (u: number, v: number): [number, number] => [
      (column + 0.01 + u * 0.98) / FOLIAGE_GRID[0],
      1 - (row + 0.01 + (1 - v) * 0.98) / FOLIAGE_GRID[1],
    ]
    let previous = -1
    spine.forEach((p, index) => {
      const t = index / (spine.length - 1)
      const shade = mix(light[0], light[1], t)
      const out = Math.hypot(p[0], p[2])
      const wide = halfWidth * mix(1, tip, t)
      const corner = (s: number) => {
        const fall = Math.abs(s) * fold * wide
        const q: Point = [p[0] + side[0] * wide * s, p[1] + side[1] * wide * s - fall, p[2] + side[2] * wide * s]
        const n: Point = [q[0], 0.16 + out * 0.5, q[2]]
        const [u, v] = upright ? at((s + 1) / 2, t) : at(t, (s + 1) / 2)
        return this.vertex(q, n, u, v, shade * (s === 0 ? 1 : 1 - fold * 0.25), p[1] * 0.5 + out, 0)
      }
      const edges = fold > 0 ? [-1, 0, 1] : [-1, 1]
      const [left] = edges.map(corner)
      for (let k = 0; k + 1 < edges.length && previous >= 0; k++) {
        this.indices.push(previous + k, previous + k + 1, left + k)
        this.indices.push(previous + k + 1, left + k + 1, left + k)
      }
      previous = left
    })
  }

  /** A tapering round stem. */
  stem(from: Point, to: Point, radius0: number, radius1: number, sides: number, light: number) {
    const axis = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2])
    const length = axis.length()
    axis.normalize()
    const x = new Vector3(Math.abs(axis.y) > 0.9 ? 1 : 0, Math.abs(axis.y) > 0.9 ? 0 : 1, 0).cross(axis).normalize()
    const y = axis.clone().cross(x)
    const first = this.positions.length / 3
    for (let k = 0; k <= sides; k++) {
      const angle = (k / sides) * Math.PI * 2
      const n = x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(y, Math.sin(angle))
      for (const [center, radius, v] of [
        [from, radius0, 0],
        [to, radius1, length],
      ] as const) {
        this.vertex(
          [center[0] + n.x * radius, center[1] + n.y * radius, center[2] + n.z * radius],
          [n.x, n.y, n.z],
          k / sides,
          v,
          light,
          center[1] * 0.5,
          1,
        )
      }
    }
    for (let k = 0; k < sides; k++) {
      const a = first + k * 2
      this.indices.push(a, a + 2, a + 1, a + 2, a + 3, a + 1)
    }
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2))
    geometry.setAttribute('plant', new BufferAttribute(new Float32Array(this.plants), 3))
    geometry.setIndex(this.indices)
    return geometry
  }
}

interface TreeShape {
  /** How steeply twigs hang down on both sides of a branch. Gives the crown its depth from the side. */
  fold: number
  tile: Tile
  /** Height of the lowest branches. */
  crown: number
  /** Widest radius of the crown, and how it narrows. */
  radius: number
  taper: number
  /** Rings of branches, and branches in each, for the near and the middle model. */
  rings: [number, number]
  branches: [number, number]
  /** Fall of a branch over its length: negative at the top of the tree lifts it. */
  droop: [number, number]
  trunk: number
  irregular: number
}

const SHAPES: Record<TreeKind, TreeShape> = {
  // Narrow, with long hanging branches.
  spruce: { tile: 'spruce', fold: 0.95, crown: 0.06, radius: 0.19, taper: 0.9, rings: [17, 9], branches: [6, 4], droop: [0.55, -0.1], trunk: 0.016, irregular: 0.22 },
  // Broad and dense, with level branches.
  fir: { tile: 'fir', fold: 0.55, crown: 0.04, radius: 0.215, taper: 0.82, rings: [17, 9], branches: [7, 5], droop: [0.22, -0.3], trunk: 0.018, irregular: 0.14 },
  // A long bare trunk under an open, uneven crown.
  pine: { tile: 'pine', fold: 0.6, crown: 0.4, radius: 0.205, taper: 0.46, rings: [10, 6], branches: [6, 4], droop: [0.12, -0.55], trunk: 0.02, irregular: 0.42 },
  // Light and feathery, turning gold.
  larch: { tile: 'larch', fold: 0.8, crown: 0.09, radius: 0.18, taper: 0.84, rings: [15, 8], branches: [5, 4], droop: [0.35, -0.2], trunk: 0.015, irregular: 0.3 },
}

/** Model of a tree at detail level 0 (near) or 1 (middle distance). */
export function buildTree(kind: TreeKind, level: 0 | 1) {
  const shape = SHAPES[kind]
  const builder = new PlantBuilder()
  const random = createRandom(kind.length * 131 + kind.charCodeAt(0))
  const rings = shape.rings[level]
  const branches = shape.branches[level]
  builder.stem([0, -0.02, 0], [0, 0.97, 0], shape.trunk, 0.002, level === 0 ? 7 : 4, 0.7)
  if (kind === 'pine' && level === 0) {
    // Dead stubs on the bare trunk.
    for (let k = 0; k < 5; k++) {
      const angle = k * 2.4
      const y = 0.17 + k * 0.045
      builder.stem([0, y, 0], [Math.cos(angle) * 0.055, y + 0.006, Math.sin(angle) * 0.055], 0.004, 0.001, 3, 0.6)
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    const t = (ring + 0.15) / rings
    const y = mix(shape.crown, 0.955, t ** 0.94)
    const reach = shape.radius * (1 - t) ** shape.taper * (kind === 'pine' ? Math.sin(Math.min(1, t * 1.7 + 0.42) * 1.57) : 1) + 0.016
    for (let b = 0; b < branches; b++) {
      const angle = ring * 2.39996 + ((b + (random() - 0.5) * 0.55) / branches) * Math.PI * 2
      const length = reach * (1 + (random() - 0.5) * 2 * shape.irregular)
      const droop = mix(shape.droop[0], shape.droop[1], t) * length * (0.8 + random() * 0.4)
      const level0 = y + (random() - 0.5) * (0.5 / rings) * 0.7
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const along = (s: number, fall: number): Point => [cos * length * s, level0 - fall, sin * length * s]
      // Branches lift from the trunk before they hang, and lean to one side.
      const spine =
        level === 0
          ? [along(0.02, 0), along(0.52, droop * 0.3 - length * 0.04), along(1, droop)]
          : [along(0.02, 0), along(1, droop)]
      const roll = (random() - 0.5) * 1.1
      const side: Point = [-sin * Math.cos(roll), Math.sin(roll), cos * Math.cos(roll)]
      const width = length * (level === 0 ? 0.52 : 0.78)
      const sky = mix(0.62, 1, t)
      builder.leaf(shape.tile, spine, side, width, [0.34 * sky, sky], { fold: shape.fold })
    }
  }
  // The leading shoot.
  for (let k = 0; k < (level === 0 ? 3 : 2); k++) {
    const angle = (k / (level === 0 ? 3 : 2)) * Math.PI
    builder.leaf(
      shape.tile,
      [[0, kind === 'pine' ? 0.83 : 0.88, 0], [0, 1, 0]],
      [Math.cos(angle), 0, Math.sin(angle)],
      kind === 'pine' ? 0.06 : 0.026,
      [0.8, 1],
      { tip: 0.12 },
    )
  }
  return builder.build()
}

/** A card that always faces the camera. Its picture is taken from the near model. */
export function buildTreeCard() {
  const geometry = new BufferGeometry()
  const half = TREE_CARD_WIDTH / 2
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-half, 0, 0, half, 0, 0, half, 1, 0, -half, 1, 0]), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}
/** Width of the card compared with the height of the tree. */
export const TREE_CARD_WIDTH = 0.54

function buildShrub(tile: Tile, cards: number, lean: number, width: number, height: number) {
  const builder = new PlantBuilder()
  const random = createRandom(cards * 17 + tile.length)
  for (let k = 0; k < cards; k++) {
    const angle = (k / cards) * Math.PI + (random() - 0.5) * 0.4
    const out = (random() - 0.5) * 0.3
    const cx = Math.cos(angle + 1.57) * out
    const cz = Math.sin(angle + 1.57) * out
    const tilt = (random() - 0.5) * lean
    builder.leaf(
      tile,
      [[cx, -0.05, cz], [cx + Math.cos(angle + 1.57) * tilt, height * (0.85 + random() * 0.25), cz + Math.sin(angle + 1.57) * tilt]],
      [Math.cos(angle), 0, Math.sin(angle)],
      width,
      [0.45, 1],
      { upright: true },
    )
  }
  return builder.build()
}

function buildFern() {
  const builder = new PlantBuilder()
  const random = createRandom(77)
  for (let k = 0; k < 8; k++) {
    const angle = (k / 8) * Math.PI * 2 + random() * 0.5
    const reach = 0.46 + random() * 0.16
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const top = 0.62 + random() * 0.4
    builder.leaf(
      'fern',
      [[cos * 0.03, 0, sin * 0.03], [cos * reach * 0.5, top, sin * reach * 0.5], [cos * reach, top * 0.72, sin * reach]],
      [-sin, 0, cos],
      0.15,
      [0.5, 1],
    )
  }
  return builder.build()
}

/** A rock with flat faces, broken along a few planes. */
function buildRock(seed: number, detail: number) {
  const source = new IcosahedronGeometry(0.5, detail)
  const position = source.getAttribute('position')
  const random = createRandom(seed)
  const planes = Array.from({ length: 9 }, () => {
    const n = new Vector3(random() - 0.5, random() - 0.35, random() - 0.5).normalize()
    return { n, d: 0.3 + random() * 0.14 }
  })
  const p = new Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    p.multiplyScalar(1 + fbm(p.x * 3 + seed, p.y * 3 + p.z * 2, 3, seed) * 0.35)
    for (const { n, d } of planes) {
      const over = p.dot(n) - d
      if (over > 0) p.addScaledVector(n, -over * 0.92)
    }
    position.setXYZ(i, p.x, p.y + 0.42, p.z)
  }
  source.computeVertexNormals()
  const count = position.count
  const plants = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) plants.set([mix(0.55, 1, position.getY(i)), 0, 1], i * 3)
  source.setAttribute('plant', new BufferAttribute(plants, 3))
  return source as BufferGeometry
}

function buildLog() {
  const builder = new PlantBuilder()
  builder.stem([-2.1, 0.17, 0], [2.3, 0.14, 0.25], 0.2, 0.15, 9, 0.85)
  builder.stem([2.3, 0.14, 0.25], [2.305, 0.14, 0.25], 0.15, 0.001, 9, 1.3)
  builder.stem([-2.1, 0.17, 0], [-2.105, 0.17, 0], 0.2, 0.001, 9, 1.3)
  builder.stem([0.7, 0.2, 0.1], [1.0, 0.62, 0.4], 0.05, 0.015, 5, 0.9)
  builder.stem([-0.6, 0.2, 0.05], [-0.8, 0.5, -0.35], 0.045, 0.012, 5, 0.9)
  return builder.build()
}

function buildStump() {
  const builder = new PlantBuilder()
  builder.stem([0, -0.1, 0], [0, 0.5, 0], 0.34, 0.25, 10, 0.85)
  builder.stem([0, 0.5, 0], [0.02, 0.505, 0], 0.25, 0.001, 10, 1.35)
  for (let k = 0; k < 5; k++) {
    const angle = k * 1.3
    builder.stem([Math.cos(angle) * 0.2, 0.1, Math.sin(angle) * 0.2], [Math.cos(angle) * 0.6, -0.1, Math.sin(angle) * 0.6], 0.1, 0.03, 5, 0.75)
  }
  return builder.build()
}

export function buildSmallPlant(kind: SmallKind): BufferGeometry {
  switch (kind) {
    case 'bush':
      return buildShrub('leaves', 5, 0.5, 0.52, 0.95)
    case 'heath':
      return buildShrub('heath', 4, 0.4, 0.55, 0.95)
    case 'fern':
      return buildFern()
    case 'boulder':
      return buildRock(5, 2)
    case 'stone':
      return buildRock(11, 1)
    case 'log':
      return buildLog()
    case 'stump':
      return buildStump()
  }
}
