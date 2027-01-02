import {
  DynamicDrawUsage,
  Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import type { DetailRange } from './plantMaterials.ts'
import type { ScatterList } from './ScatterList.ts'

const sphere = new Sphere()

/**
 * Draws one kind of plant at one level of detail with a single draw call. The
 * plants in view are collected into the instance buffers whenever the camera
 * has moved far enough; the rest are never sent to the graphics card.
 */
export class PlantLayer {
  readonly mesh: InstancedMesh
  private readonly list: ScatterList
  private readonly range: DetailRange
  /** Checks every plant instead of whole squares. Worth it for detailed models. */
  private readonly precise: boolean
  private readonly capacity: number
  /** 0 for the most detailed model, 1 for a simpler one and 2 for flat cards. */
  readonly detail: number

  constructor(
    list: ScatterList,
    geometry: BufferGeometry,
    material: Material,
    range: DetailRange,
    options: { precise: boolean; detail: number; capacity: number },
  ) {
    this.list = list
    this.range = range
    this.precise = options.precise
    this.detail = options.detail
    this.capacity = Math.max(1, Math.min(list.count, options.capacity))
    this.mesh = new InstancedMesh(geometry, material, this.capacity)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(this.capacity * 3), 3)
    this.mesh.instanceColor.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.matrixAutoUpdate = false
  }

  /** `margin` is how far the camera may move before the next call. */
  collect(camera: Vector3, frustum: Frustum, margin: number) {
    const { list, mesh, range } = this
    const near = Math.max(0, range.near - range.fade - margin)
    const far = range.far + margin
    const matrices = mesh.instanceMatrix.array as Float32Array
    const tints = mesh.instanceColor!.array as Float32Array
    let count = 0
    const copy = (first: number, length: number) => {
      const fits = Math.min(length, this.capacity - count)
      if (fits <= 0) return
      matrices.set(list.matrices.subarray(first * 16, (first + fits) * 16), count * 16)
      tints.set(list.tints.subarray(first * 3, (first + fits) * 3), count * 3)
      count += fits
    }
    for (const cell of list.cells) {
      sphere.center.set(cell.x, cell.y, cell.z)
      const distance = sphere.center.distanceTo(camera)
      if (distance - cell.radius > far || distance + cell.radius < near) continue
      sphere.radius = cell.radius + margin
      if (!frustum.intersectsSphere(sphere)) continue
      if (!this.precise) {
        copy(cell.first, cell.count)
        continue
      }
      for (let i = cell.first; i < cell.first + cell.count; i++) {
        const m = i * 16
        const height = list.matrices[m + 5]
        sphere.center.set(
          list.matrices[m + 12],
          list.matrices[m + 13] + height / 2,
          list.matrices[m + 14],
        )
        const d = Math.hypot(
          list.matrices[m + 12] - camera.x,
          list.matrices[m + 13] - camera.y,
          list.matrices[m + 14] - camera.z,
        )
        if (d > far || d < near) continue
        sphere.radius = height * 0.6 + margin
        if (frustum.intersectsSphere(sphere)) copy(i, 1)
      }
    }
    mesh.count = count
    mesh.instanceMatrix.clearUpdateRanges()
    mesh.instanceColor!.clearUpdateRanges()
    if (count === 0) return
    mesh.instanceMatrix.addUpdateRange(0, count * 16)
    mesh.instanceColor!.addUpdateRange(0, count * 3)
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }

  dispose() {
    this.mesh.dispose()
    ;(this.mesh.material as Material).dispose()
  }
}

/**
 * Trees that only throw shadows. Most of them stand beside or behind the
 * camera, so they have their own list and are skipped in the visible image.
 */
export class ShadowLayer {
  readonly mesh: InstancedMesh
  private readonly list: ScatterList
  private readonly capacity: number
  private casters = 0

  constructor(
    list: ScatterList,
    geometry: BufferGeometry,
    material: Material,
    shadowMaterial: Material,
    capacity: number,
  ) {
    this.list = list
    this.capacity = Math.max(1, Math.min(list.count, capacity))
    this.mesh = new InstancedMesh(geometry, material, this.capacity)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.customDepthMaterial = shadowMaterial
    this.mesh.castShadow = true
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.count = 0
    this.mesh.onBeforeShadow = () => {
      this.mesh.count = this.casters
    }
    this.mesh.onAfterShadow = () => {
      this.mesh.count = 0
    }
  }

  /** Collects trees whose shadow can fall within `range` of a point. `sun` points to the sun. */
  collect(center: Vector3, range: number, sun: readonly [number, number, number]) {
    const { list } = this
    const matrices = this.mesh.instanceMatrix.array as Float32Array
    const flat = Math.hypot(sun[0], sun[2])
    const stretch = flat / sun[1]
    let count = 0
    for (const cell of list.cells) {
      if (Math.hypot(cell.x - center.x, cell.z - center.z) > range + cell.radius + 30 * stretch) continue
      for (let i = cell.first; i < cell.first + cell.count && count < this.capacity; i++) {
        const m = i * 16
        const x = list.matrices[m + 12] - center.x
        const z = list.matrices[m + 14] - center.z
        const length = list.matrices[m + 5] * stretch
        // Distance from the centre to the line of the shadow on the ground.
        const towards = Math.min(length, Math.max(0, (x * sun[0] + z * sun[2]) / flat))
        const gap = Math.hypot(x - (sun[0] / flat) * towards, z - (sun[2] / flat) * towards)
        if (gap > range * 1.25) continue
        matrices.set(list.matrices.subarray(m, m + 16), count * 16)
        count++
      }
    }
    this.casters = count
    this.mesh.instanceMatrix.clearUpdateRanges()
    if (count === 0) return
    this.mesh.instanceMatrix.addUpdateRange(0, count * 16)
    this.mesh.instanceMatrix.needsUpdate = true
  }

  dispose() {
    this.mesh.dispose()
  }
}
