import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'
import { BuiltBuilder, FINISH } from '../../environment/materials/builtGeometry.ts'
import { shadeWorld, STRUCTURE_LIGHT } from '../../environment/materials/worldShading.ts'
import { terrainHeight } from '../../environment/terrain/heightField.ts'
import { IDENTITY } from '../../game/identity.ts'
import { CHECKPOINTS, inSpan, ROUTE } from '../route.ts'
import { barrierAt, frameAt, pointAt, type RouteFrame } from '../routeFrame.ts'

/** Pictures are 128 px squares, eight to a row. The top row is one wide banner. */
const CELL = 128
const GRID = 8
const SIZE = CELL * GRID

type Draw = (context: CanvasRenderingContext2D) => void

const COLORS = { white: '#ece7da', black: '#171513', red: '#a52a20', blue: '#274a73', amber: '#e2a32c', green: '#2f5f43' }

const font = (size: number) => `italic 800 ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`

function label(context: CanvasRenderingContext2D, text: string, size: number, color: string, y = 68) {
  context.fillStyle = color
  context.font = font(size)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(text, 64, y)
}

const panel = (color: string, border: string): Draw => (context) => {
  context.fillStyle = border
  context.fillRect(0, 0, CELL, CELL)
  context.fillStyle = color
  context.fillRect(6, 6, CELL - 12, CELL - 12)
}

const chevron = (direction: 1 | -1): Draw => (context) => {
  panel(COLORS.red, COLORS.white)(context)
  context.fillStyle = COLORS.white
  context.save()
  context.translate(64, 64)
  context.scale(direction, 1)
  context.beginPath()
  for (const [x, y] of [[-30, -52], [6, -52], [40, 0], [6, 52], [-30, 52], [4, 0]]) context.lineTo(x, y)
  context.fill()
  context.restore()
}

const warning = (draw: Draw): Draw => (context) => {
  panel(COLORS.amber, COLORS.black)(context)
  context.strokeStyle = COLORS.black
  context.fillStyle = COLORS.black
  context.lineWidth = 11
  context.lineCap = 'round'
  draw(context)
}

const bend = (direction: 1 | -1): Draw =>
  warning((context) => {
    context.save()
    context.translate(64, 0)
    context.scale(direction, 1)
    context.beginPath()
    context.moveTo(-18, 104)
    context.lineTo(-18, 70)
    context.quadraticCurveTo(-18, 48, 6, 48)
    context.lineTo(14, 48)
    context.stroke()
    context.beginPath()
    for (const [x, y] of [[12, 26], [42, 48], [12, 70]]) context.lineTo(x, y)
    context.fill()
    context.restore()
  })

const countdown = (metres: number): Draw => (context) => {
  panel(COLORS.white, COLORS.black)(context)
  label(context, String(metres), 66, COLORS.black)
}

const tunnel: Draw = (context) => {
  panel(COLORS.blue, COLORS.white)(context)
  context.fillStyle = COLORS.white
  context.beginPath()
  context.moveTo(24, 82)
  context.lineTo(24, 56)
  context.arc(64, 56, 40, Math.PI, 0)
  context.lineTo(104, 82)
  context.fill()
  context.fillStyle = COLORS.blue
  context.beginPath()
  context.moveTo(40, 82)
  context.lineTo(40, 60)
  context.arc(64, 60, 24, Math.PI, 0)
  context.lineTo(88, 82)
  context.fill()
  label(context, `${Math.round(ROUTE.tunnel.to - ROUTE.tunnel.from)} m`, 27, COLORS.white, 103)
}

const gorge: Draw = (context) => {
  panel(COLORS.green, COLORS.white)(context)
  context.strokeStyle = COLORS.white
  context.lineWidth = 7
  context.beginPath()
  context.moveTo(14, 42)
  context.lineTo(114, 42)
  context.moveTo(24, 82)
  context.quadraticCurveTo(64, 20, 104, 82)
  for (const x of [34, 94]) {
    context.moveTo(x, 44)
    context.lineTo(x, 64)
  }
  context.stroke()
  label(context, `${Math.round(ROUTE.bridge.to - ROUTE.bridge.from)} m`, 27, COLORS.white, 103)
}

const checkpoint = (number: number): Draw => (context) => {
  panel(COLORS.black, COLORS.white)(context)
  for (let x = 0; x < 12; x++) {
    for (let y = 0; y < 2; y++) {
      if ((x + y) % 2) continue
      context.fillStyle = COLORS.white
      context.fillRect(6 + x * 9.7, 6 + y * 9.7, 9.7, 9.7)
    }
  }
  label(context, String(number), 74, COLORS.amber, 80)
}

const PICTURES = {
  chevronLeft: chevron(-1),
  chevronRight: chevron(1),
  bendLeft: bend(-1),
  bendRight: bend(1),
  metres150: countdown(150),
  metres100: countdown(100),
  metres50: countdown(50),
  tunnel,
  gorge,
}
type Picture = keyof typeof PICTURES | number

const names = Object.keys(PICTURES) as (keyof typeof PICTURES)[]
/** Checkpoint numbers follow the named pictures. */
const cellOf = (picture: Picture) =>
  GRID + (typeof picture === 'number' ? names.length + picture - 1 : names.indexOf(picture))

export function createSignTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const context = canvas.getContext('2d')!
  context.fillStyle = COLORS.black
  context.fillRect(0, 0, SIZE, CELL)
  context.fillStyle = COLORS.white
  for (let x = 0; x < 40; x++) {
    for (let y = 0; y < 2; y++) if ((x + y) % 2) context.fillRect(x * 25.6, y * 12 + 104 - (y ? 0 : 104), 25.6, 12)
  }
  context.font = font(84)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = COLORS.amber
  context.fillText(IDENTITY.circuit.toUpperCase(), SIZE / 2, CELL / 2 + 4)
  const draw = (cell: number, picture: Draw) => {
    context.save()
    context.translate((cell % GRID) * CELL, Math.floor(cell / GRID) * CELL)
    picture(context)
    context.restore()
  }
  for (const name of names) draw(cellOf(name), PICTURES[name])
  CHECKPOINTS.slice(0, -1).forEach((_, index) => draw(cellOf(index + 1), checkpoint(index + 1)))

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** A corner tight enough to need signs. */
interface Bend {
  from: number
  to: number
  left: boolean
  radius: number
}

function findBends(maxRadius: number): Bend[] {
  const bends: Bend[] = []
  let current: Bend | null = null
  for (let i = 0; i < ROUTE.samples; i++) {
    const c = ROUTE.curvature[i]
    const distance = i * ROUTE.spacing
    if (Math.abs(c) * maxRadius < 1) {
      current = null
      continue
    }
    if (!current) {
      current = { from: distance, to: distance, left: c > 0, radius: Infinity }
      bends.push(current)
    }
    current.to = distance
    current.radius = Math.min(current.radius, 1 / Math.abs(c))
  }
  return bends
}

const onStructure = (distance: number) =>
  inSpan(distance, ROUTE.bridge, 6) || inSpan(distance, ROUTE.tunnel, 20)

/** Every sign around the circuit: the boards, and the posts and gantry that carry them. */
export function buildSigns() {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const posts = new BuiltBuilder()

  const face = (
    center: [number, number, number],
    right: [number, number, number],
    width: number,
    height: number,
    uv: [number, number, number, number],
  ) => {
    const first = positions.length / 3
    const n = [-right[2], 0, right[0]]
    for (const [i, j, u, v] of [
      [-1, -1, uv[0], uv[1]],
      [1, -1, uv[2], uv[1]],
      [1, 1, uv[2], uv[3]],
      [-1, 1, uv[0], uv[3]],
    ]) {
      positions.push(
        center[0] + right[0] * i * (width / 2) + n[0] * 0.03,
        center[1] + j * (height / 2),
        center[2] + right[2] * i * (width / 2) + n[2] * 0.03,
      )
      normals.push(...n)
      uvs.push(u, v)
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  const cellUv = (picture: Picture): [number, number, number, number] => {
    const cell = cellOf(picture)
    const column = cell % GRID
    const row = Math.floor(cell / GRID)
    const inset = 0.004
    return [column / GRID + inset, 1 - (row + 1) / GRID + inset, (column + 1) / GRID - inset, 1 - row / GRID - inset]
  }

  /** A board on posts behind the barrier, turned towards drivers who are `before` metres away. */
  const addSign = (
    picture: Picture,
    distance: number,
    side: number,
    size: number,
    clearance: number,
    before = 55,
  ) => {
    if (onStructure(distance)) return
    const frame = frameAt(distance)
    const offset = side * (barrierAt(frame, side) + 1.35)
    const [x, , z] = pointAt(frame, offset, 0)
    const ground = terrainHeight(x, z)
    const viewer = frameAt(distance - before)
    const dx = viewer.x - x
    const dz = viewer.z - z
    const length = Math.hypot(dx, dz)
    // Seen from the front, right runs at a quarter turn from the facing direction.
    const right: [number, number, number] = [dz / length, 0, -dx / length]
    const middle = Math.max(ground, pointAt(frame, offset, 0)[1]) + clearance + size / 2
    face([x, middle, z], right, size, size, cellUv(picture))
    const front = [-right[2], 0, right[0]] as const
    const half = (v: readonly number[], s: number): [number, number, number] => [v[0] * s, 0, v[2] * s]
    posts.box([x, middle, z], half(right, size / 2), [0, size / 2, 0], half(front, 0.02), FINISH.darkSteel)
    for (const s of [-0.3, 0.3]) {
      const top = middle + size * 0.4
      posts.box(
        [x + right[0] * size * s - front[0] * 0.06, (top + ground - 0.4) / 2, z + right[2] * size * s - front[2] * 0.06],
        half(right, 0.05),
        [0, (top - ground + 0.4) / 2, 0],
        half(front, 0.05),
        size > 1.3 ? FINISH.timber : FINISH.galvanised,
      )
    }
  }

  for (const bend of findBends(155)) {
    const outside = bend.left ? 1 : -1
    const spacing = Math.max(9, bend.radius * 0.11)
    for (let d = bend.from + spacing * 1.2; d <= bend.to + spacing; d += spacing) {
      addSign(bend.left ? 'chevronLeft' : 'chevronRight', d, outside, 1.15, 0.95)
    }
    if (bend.from < 320) continue
    addSign(bend.left ? 'bendLeft' : 'bendRight', bend.from - 185, outside, 1.5, 1.2)
    if (bend.radius > 110) continue
    for (const metres of [150, 100, 50] as const) {
      for (const side of [-1, 1]) addSign(`metres${metres}`, bend.from - metres, side, 1.05, 0.9)
    }
  }
  CHECKPOINTS.slice(0, -1).forEach((distance, index) => {
    for (const side of [-1, 1]) addSign(index + 1, distance, side, 1.35, 1.15, 80)
  })
  addSign('tunnel', ROUTE.tunnel.from - 130, 1, 1.9, 1.3)
  addSign('gorge', ROUTE.bridge.from - 70, 1, 1.9, 1.3)
  addGantry(posts, face)

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setIndex(indices)
  return { boards: geometry, posts: posts.build() }
}

/** The steel gantry over the start line, with the circuit's name on both sides. */
function addGantry(
  builder: BuiltBuilder,
  face: (
    center: [number, number, number],
    right: [number, number, number],
    width: number,
    height: number,
    uv: [number, number, number, number],
  ) => void,
) {
  const frame: RouteFrame = frameAt(1.5)
  const reach = frame.barrierRight + 1.6
  const low = 6.1
  const high = 7.9
  for (const side of [-1, 1]) {
    for (const along of [-0.55, 0.55]) {
      const leg = frameAt(1.5 + along)
      builder.roadBox(leg, side * reach, -1, [0.22, high + 1, 0.22], FINISH.darkSteel)
    }
    for (let h = 0.4; h < low; h += 1.1) {
      builder.roadBox(frame, side * reach, h, [0.1, 0.1, 1.1], FINISH.darkSteel)
    }
    builder.roadBox(frame, side * reach, -0.6, [1.2, 0.8, 2], FINISH.concrete)
  }
  for (const along of [-0.55, 0.55]) {
    const beam = frameAt(1.5 + along)
    for (const h of [low, high]) builder.roadBox(beam, 0, h, [reach * 2 + 0.3, 0.16, 0.16], FINISH.darkSteel)
  }
  for (let o = -reach; o <= reach; o += reach / 7) {
    builder.roadBox(frame, o, low, [0.08, high - low, 0.08], FINISH.darkSteel)
  }
  for (const direction of [-1, 1]) {
    const center = pointAt(frameAt(1.5 + direction * 0.68), 0, (low + high) / 2 + 0.08)
    // Drivers arrive facing the side that looks back along the road.
    const right: [number, number, number] = [frame.tz * direction, 0, -frame.tx * direction]
    face(center, right, 12.8, 1.6, [0, 1 - 1 / GRID + 0.002, 1, 1])
  }
}

/** Painted metal with a retroreflective coat. */
export function createSignMaterial(texture: CanvasTexture) {
  return shadeWorld(new MeshStandardMaterial({ map: texture, roughness: 0.55 }), {
    key: 'sign',
    light: /* glsl */ `
      ${STRUCTURE_LIGHT}
      totalEmissiveRadiance += diffuseColor.rgb * 0.16;`,
  })
}
