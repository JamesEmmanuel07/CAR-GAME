import { WORLD } from '../environmentConfig.ts'

/** Side of one square in which plants are grouped, in metres. */
export const SCATTER_CELL = 64
const COLUMNS = WORLD.sizeX / SCATTER_CELL

export interface ScatterItem {
  x: number
  y: number
  z: number
  /** Rotation about the vertical axis. */
  turn: number
  width: number
  height: number
  tint: [number, number, number]
}

/** All the plants of one kind in one square, next to each other in the arrays. */
export interface ScatterCell {
  first: number
  count: number
  x: number
  y: number
  z: number
  /** Distance from the centre to the furthest plant, including its size. */
  radius: number
}

/**
 * Every plant of one kind. After `pack`, plants in the same square lie together,
 * so a whole square can be copied to the graphics card in one piece.
 */
export class ScatterList {
  private items: ScatterItem[] = []
  cells: ScatterCell[] = []
  matrices = new Float32Array()
  tints = new Float32Array()
  count = 0

  add(item: ScatterItem) {
    this.items.push(item)
  }

  forEach(visit: (item: ScatterItem) => void) {
    this.items.forEach(visit)
  }

  pack() {
    const groups = new Map<number, ScatterItem[]>()
    for (const item of this.items) {
      const column = Math.floor((item.x - WORLD.minX) / SCATTER_CELL)
      const row = Math.floor((item.z - WORLD.minZ) / SCATTER_CELL)
      const key = row * COLUMNS + column
      const group = groups.get(key)
      if (group) group.push(item)
      else groups.set(key, [item])
    }
    this.count = this.items.length
    this.matrices = new Float32Array(this.count * 16)
    this.tints = new Float32Array(this.count * 3)
    let index = 0
    for (const group of groups.values()) {
      const middle = (key: 'x' | 'y' | 'z') =>
        group.reduce((sum, item) => sum + item[key], 0) / group.length
      const cell = { first: index, count: group.length, x: middle('x'), y: middle('y'), z: middle('z'), radius: 0 }
      for (const item of group) {
        const sin = Math.sin(item.turn)
        const cos = Math.cos(item.turn)
        const { width: w, height: h } = item
        this.matrices.set(
          [cos * w, 0, -sin * w, 0, 0, h, 0, 0, sin * w, 0, cos * w, 0, item.x, item.y, item.z, 1],
          index * 16,
        )
        this.tints.set(item.tint, index * 3)
        const reach = Math.hypot(item.x - cell.x, item.y - cell.y, item.z - cell.z) + Math.max(w, h)
        cell.radius = Math.max(cell.radius, reach)
        index++
      }
      this.cells.push(cell)
    }
    this.items = []
  }
}
