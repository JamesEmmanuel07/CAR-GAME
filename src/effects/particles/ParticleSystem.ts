import { Scene, Vector3, type Mesh, type Object3D, type WebGLRenderer } from 'three'
import type { EFFECTS } from '../../config/rendering.ts'
import { createTelemetry, type VehicleTelemetry } from '../../vehicle/telemetry.ts'
import type { SoftLayer } from '../RenderPipeline.ts'
import { CarEmitters, type CarMoment } from './CarEmitters.ts'
import { createChipMesh, createCloudMesh, type DrawingUniforms } from './drawing.ts'
import { CHIPS, CLOUDS } from './kinds.ts'
import { ParticleField } from './ParticleField.ts'

type Quality = (typeof EFFECTS.particles)[keyof typeof EFFECTS.particles]

/** A light breeze across the main straight, in m/s, and how much gusts change it. */
const WIND = { x: 1.1, z: 0.7, gust: 0.45 } as const

/** Smoke, dust and debris of one car: the emitters, the simulation and what draws it. */
export class ParticleSystem implements SoftLayer {
  /** Smoke and dust. The pipeline draws it over the finished scene. */
  readonly scene = new Scene()
  /** Solid pieces, which belong in the normal scene. */
  readonly solid: Mesh
  private readonly clouds: ParticleField
  private readonly chips: ParticleField
  private readonly cloudDrawing: ReturnType<typeof createCloudMesh>
  private readonly chipDrawing: ReturnType<typeof createChipMesh>
  private readonly emitters: CarEmitters
  private readonly exhausts: readonly (readonly [number, number, number])[]
  private readonly moment: CarMoment
  private readonly last = new Vector3()
  private readonly now = new Vector3()
  private readonly wind = new Vector3()
  private time = 0
  private known = false

  constructor(
    renderer: WebGLRenderer, quality: Quality, shared: DrawingUniforms, landscape: boolean,
    exhausts: readonly (readonly [number, number, number])[],
  ) {
    const cloudKinds = Object.values(CLOUDS)
    const chipKinds = Object.values(CHIPS)
    this.clouds = new ParticleField(renderer, quality.clouds, cloudKinds)
    this.chips = new ParticleField(renderer, quality.chips, chipKinds)
    this.cloudDrawing = createCloudMesh(this.clouds, cloudKinds, shared, landscape)
    this.chipDrawing = createChipMesh(this.chips, chipKinds, shared, landscape)
    this.scene.add(this.cloudDrawing.mesh)
    this.solid = this.chipDrawing.mesh
    this.emitters = new CarEmitters((b) => this.clouds.emit(b), (b) => this.chips.emit(b), quality.rate)
    this.exhausts = exhausts
    this.moment = {
      telemetry: createTelemetry(), forward: new Vector3(), right: new Vector3(), up: new Vector3(), velocity: new Vector3(),
      exhausts: exhausts.map(() => new Vector3()), barrier: 'concrete',
    }
  }

  get active() {
    return this.clouds.active
  }

  get counts() {
    return { clouds: this.clouds.spawned, chips: this.chips.spawned }
  }

  setSize(width: number, height: number) {
    this.cloudDrawing.setSize(width, height)
  }

  /** Call once per frame after the car has moved. A paused game passes no time. */
  update(
    renderer: WebGLRenderer, car: Object3D, telemetry: VehicleTelemetry, barrier: CarMoment['barrier'], dt: number,
  ) {
    this.solid.visible = this.chips.active
    if (dt <= 0) return
    const { moment, now, last } = this
    this.time += dt
    car.updateWorldMatrix(true, false)
    const e = car.matrixWorld.elements
    Object.assign(moment.right, { x: e[0], y: e[1], z: e[2] })
    Object.assign(moment.up, { x: e[4], y: e[5], z: e[6] })
    Object.assign(moment.forward, { x: -e[8], y: -e[9], z: -e[10] })
    now.setFromMatrixPosition(car.matrixWorld)
    const jumped = !this.known || now.distanceTo(last) > 90 * dt + 1
    ;(moment.velocity as Vector3).subVectors(now, last).divideScalar(dt)
    if (jumped) (moment.velocity as Vector3).set(0, 0, 0)
    last.copy(now)
    this.known = true
    this.exhausts.forEach((place, i) => (moment.exhausts[i] as Vector3).set(...place).applyMatrix4(car.matrixWorld))
    moment.barrier = barrier
    moment.telemetry = telemetry

    for (const field of [this.clouds, this.chips]) field.follow(now)
    this.emitters.update(moment, dt)
    const gust = 1 + Math.sin(this.time * 0.7) * WIND.gust + Math.sin(this.time * 1.9) * WIND.gust * 0.5
    this.wind.set(WIND.x * gust, 0, WIND.z * gust)
    for (const field of [this.clouds, this.chips]) field.step(renderer, dt, this.wind)
    this.solid.visible = this.chips.active
  }

  dispose() {
    this.clouds.dispose()
    this.chips.dispose()
    this.cloudDrawing.dispose()
    this.chipDrawing.dispose()
  }
}
