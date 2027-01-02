import { BufferAttribute, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LAMP_NAMES, type LampLook, type LampName } from './vehicleVisual.ts'

/** Lamps that switch separately. Indicators are split into the two sides of the car. */
export type LampState = Record<Exclude<LampName, 'indicator'> | 'left' | 'right', boolean>

const PREFIX = 'lamp_'
const isLampName = (name: string): name is LampName => (LAMP_NAMES as readonly string[]).includes(name)
export const lampOf = (material: string) => {
  const name = material.startsWith(PREFIX) ? material.slice(PREFIX.length) : ''
  return isLampName(name) ? name : null
}

/**
 * All the lamps of a car as one mesh, which costs one draw call however many
 * there are. Switching a lamp writes the colour of its own vertices, and only
 * when it changes.
 */
export class LampGeometry {
  readonly geometry: BufferGeometry
  private readonly colors: BufferAttribute
  private readonly looks: Record<LampName, LampLook>
  /** The lamp that each vertex belongs to. */
  private readonly owners: { name: LampName; state: keyof LampState; vertices: number[] }[] = []
  private readonly shown: Partial<LampState> = {}

  constructor(parts: { name: LampName; geometry: BufferGeometry }[], looks: Record<LampName, LampLook>) {
    this.looks = looks
    const plain = parts.map(({ geometry }) => {
      const copy = geometry.clone()
      for (const name of Object.keys(copy.attributes)) if (name !== 'position') copy.deleteAttribute(name)
      return copy
    })
    const merged = mergeGeometries(plain)
    if (!merged) throw new Error('The lamps of this car cannot be merged')
    for (const copy of plain) copy.dispose()
    this.geometry = merged

    const position = merged.getAttribute('position')
    let first = 0
    for (const { name, geometry } of parts) {
      const count = geometry.getAttribute('position').count
      const all = Array.from({ length: count }, (_, i) => first + i)
      if (name === 'indicator') {
        this.owners.push({ name, state: 'left', vertices: all.filter((i) => position.getX(i) < 0) })
        this.owners.push({ name, state: 'right', vertices: all.filter((i) => position.getX(i) >= 0) })
      } else this.owners.push({ name, state: name, vertices: all })
      first += count
    }
    this.colors = new BufferAttribute(new Float32Array(position.count * 3), 3)
    merged.setAttribute('color', this.colors)
  }

  show(state: LampState) {
    for (const { name, state: key, vertices } of this.owners) {
      if (this.shown[key] === state[key]) continue
      const color = this.looks[name][state[key] ? 'on' : 'off']
      for (const i of vertices) this.colors.setXYZ(i, ...(color as [number, number, number]))
      this.colors.needsUpdate = true
    }
    Object.assign(this.shown, state)
  }

  dispose() {
    this.geometry.dispose()
  }
}
