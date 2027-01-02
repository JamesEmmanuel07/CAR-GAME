import {
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three'
import { DRAW_ORDER, LAYERS } from '../../effects/shared.ts'
import { GRAVITY, type VehicleSetup } from '../vehicleConfig.ts'
import type { VehicleTelemetry } from '../telemetry.ts'
import { createContactShadow } from './contactShadow.ts'
import { createGlow } from './glow.ts'
import { LampGeometry, lampOf } from './lamps.ts'
import { createMaterials, createShadowMaterial, SURFACES, type Surface } from './materials.ts'
import type { LampName, LampSwitches, VehicleVisual } from './vehicleVisual.ts'

/** Versions of a model, from full detail to simplest. */
export const DETAIL_LEVELS = 3

const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
/** A car is drawn in less detail only once it is this much past the limit, so that it does not flicker. */
const MARGIN = 1.12

type WheelPart = 'spin' | 'rearward' | 'forward'
/** Parts of the model that belong to wheels. Calipers sit behind the axle or in front of it. */
const WHEEL_NODES: Record<string, WheelPart> = {
  WheelSpin: 'spin',
  HubRearward: 'rearward',
  HubForward: 'forward',
}

interface Level {
  body: Group
  wheels: { part: WheelPart; mesh: InstancedMesh; used: number[] }[]
  steeringWheel: Object3D | null
  lamps: LampGeometry | null
}

const isSurface = (name: string): name is Surface => (SURFACES as readonly string[]).includes(name)
const meshesIn = (node: Object3D) => {
  const found: { geometry: BufferGeometry; material: string }[] = []
  node.traverse((object) => {
    if (object instanceof Mesh) {
      found.push({ geometry: object.geometry, material: (object.material as Material).name })
    }
  })
  return found
}

/**
 * The visible car: builds it from a model file and moves its parts. It only
 * reads the telemetry and never touches the physics body, whose group it is
 * placed in. It does not depend on React.
 */
export class VehicleRig {
  readonly root = new Group()
  /** Everything carried by the springs: all but the wheels and brakes. */
  private readonly sprung = new Group()
  private readonly levels: Level[] = []
  private readonly materials
  private readonly lampMaterial = new MeshBasicMaterial({
    vertexColors: true,
    // Tone mapping would fade a bright red lamp to pink.
    toneMapped: false,
  })
  private readonly shadowMaterial = createShadowMaterial()
  private readonly contact: ReturnType<typeof createContactShadow>
  private readonly glow: ReturnType<typeof createGlow>
  private readonly setup: VehicleSetup
  private readonly visual: VehicleVisual
  private level = 0
  private roll = 0
  private pitch = 0
  private blink = 0

  // Reused every frame to avoid creating garbage.
  private readonly position = new Vector3()
  private readonly steer = new Quaternion()
  private readonly turn = new Quaternion()
  private readonly size = new Vector3()
  private readonly matrix = new Matrix4()

  constructor(model: Object3D, setup: VehicleSetup, visual: VehicleVisual) {
    this.setup = setup
    this.visual = visual
    this.materials = createMaterials(visual.materials)
    this.contact = createContactShadow(setup.spec.dimensions.width, setup.spec.dimensions.length)
    this.root.add(this.sprung, this.contact)

    this.glow = createGlow(visual.brakeGlow)
    this.sprung.add(this.glow)

    for (let i = 0; i < DETAIL_LEVELS; i++) this.levels.push(this.buildLevel(model, i))
    const shadow = model.getObjectByName('Shadow')
    if (shadow) {
      for (const { geometry } of meshesIn(shadow)) {
        const mesh = new Mesh(geometry, this.shadowMaterial)
        mesh.castShadow = true
        this.sprung.add(mesh)
      }
    }
    // The road mirrors the simplest version, whatever the camera sees.
    const simplest = this.levels[DETAIL_LEVELS - 1]
    simplest.body.traverse((object) => object.layers.enable(LAYERS.car))
    for (const { mesh } of simplest.wheels) mesh.layers.enable(LAYERS.car)
    this.showLevel(0)
  }

  private buildLevel(model: Object3D, index: number): Level {
    const body = new Group()
    const level: Level = { body, wheels: [], steeringWheel: null, lamps: null }
    const lamps: { name: LampName; geometry: BufferGeometry }[] = []
    this.sprung.add(body)

    for (const name of ['Body', 'Interior']) {
      const node = model.getObjectByName(`${name}_LOD${index}`)
      if (!node) continue
      for (const { geometry, material } of meshesIn(node)) {
        const lamp = lampOf(material)
        if (lamp) lamps.push({ name: lamp, geometry })
        else body.add(this.surfaceMesh(geometry, material))
      }
    }
    if (body.children.length === 0) throw new Error(`${this.visual.model} has no Body_LOD${index}`)
    if (lamps.length > 0) {
      level.lamps = new LampGeometry(lamps, this.visual.lamps)
      body.add(new Mesh(level.lamps.geometry, this.lampMaterial))
    }

    const wheel = model.getObjectByName(`SteeringWheel_LOD${index}`)
    if (wheel) {
      const holder = new Group()
      const turning = new Group()
      holder.position.copy(wheel.position)
      holder.quaternion.copy(wheel.quaternion)
      for (const part of meshesIn(wheel)) turning.add(this.surfaceMesh(part.geometry, part.material))
      holder.add(turning)
      body.add(holder)
      level.steeringWheel = turning
    }

    for (const [name, part] of Object.entries(WHEEL_NODES)) {
      const node = model.getObjectByName(`${name}_LOD${index}`)
      if (!node) continue
      const used = this.setup.wheels.flatMap((w, i) => {
        const rearward = w.front === w.x > 0
        return part === 'spin' || (part === 'rearward') === rearward ? [i] : []
      })
      for (const { geometry, material } of meshesIn(node)) {
        const mesh = new InstancedMesh(geometry, this.surface(material), used.length)
        mesh.frustumCulled = false // it moves with the car, which is nearly always in view
        mesh.receiveShadow = true
        this.root.add(mesh)
        level.wheels.push({ part, mesh, used })
        if (index < DETAIL_LEVELS - 1 || part !== 'spin' || material !== 'tyre') continue
        // The shadow needs only the outline, so the simplest tyre casts it at every distance.
        const shade = new InstancedMesh(geometry, this.shadowMaterial, used.length)
        shade.instanceMatrix = mesh.instanceMatrix
        shade.frustumCulled = false
        shade.castShadow = true
        this.root.add(shade)
      }
    }
    return level
  }

  private surface(name: string) {
    if (!isSurface(name)) throw new Error(`${this.visual.model} uses an unknown material: ${name}`)
    return this.materials[name]
  }

  private surfaceMesh(geometry: BufferGeometry, name: string) {
    const mesh = new Mesh(geometry, this.surface(name))
    mesh.receiveShadow = !mesh.material.transparent
    // Clear covers go over the lamps and the cabin behind them.
    mesh.renderOrder = mesh.material.transparent ? 1 : DRAW_ORDER.car
    return mesh
  }

  /** Moves every part to where the telemetry says it is. */
  update(telemetry: VehicleTelemetry, switches: LampSwitches, delta: number) {
    this.leanBody(telemetry, delta)
    this.placeWheels(telemetry, this.levels[this.level])
    if (this.level < DETAIL_LEVELS - 1) this.placeWheels(telemetry, this.levels[DETAIL_LEVELS - 1])
    this.contact.visible = telemetry.groundedWheels > 2
    const { steeringWheel } = this.levels[this.level]
    if (steeringWheel) steeringWheel.rotation.z = telemetry.steerAngle * this.visual.interior.steeringRatio
    this.switchLamps(telemetry, switches, delta)
  }

  /**
   * The body leans outwards in corners, back when accelerating and forwards when
   * braking. The physics keeps the car level for stable handling, so this small
   * movement on the springs is added here. The wheels stay on the road.
   */
  private leanBody({ speed, steerAngle, acceleration, groundedWheels }: VehicleTelemetry, delta: number) {
    const { rollPerG, pitchPerG, maxLean, leanHeight, leanRate } = this.visual.animation
    const limit = this.setup.lateralAcceleration / GRAVITY
    const onGround = groundedWheels > 0 ? 1 : 0
    const sideways = (speed * speed * Math.tan(steerAngle)) / (this.setup.spec.dimensions.wheelbase * GRAVITY)
    const roll = -MathUtils.clamp(sideways, -limit, limit) * rollPerG * onGround
    const pitch = MathUtils.clamp(acceleration / GRAVITY, -1.5, 1.5) * pitchPerG * onGround
    this.roll = MathUtils.damp(this.roll, MathUtils.clamp(roll, -maxLean, maxLean), leanRate, delta)
    this.pitch = MathUtils.damp(this.pitch, MathUtils.clamp(pitch, -maxLean, maxLean), leanRate, delta)
    this.sprung.rotation.set(this.pitch, 0, this.roll)
    this.sprung.position.set(0, -leanHeight, 0).applyEuler(this.sprung.rotation)
    this.sprung.position.y += leanHeight
  }

  private placeWheels({ steerAngle, wheelAngle, wheelOffsets }: VehicleTelemetry, level: Level) {
    const { position, steer, turn, matrix, size } = this
    const { tyres } = this.setup.spec
    const scale = tyres.radius / this.visual.wheel.radius
    for (const { part, mesh, used } of level.wheels) {
      used.forEach((wheelIndex, instance) => {
        const wheel = this.setup.wheels[wheelIndex]
        const left = wheel.x < 0
        // The model is a right-hand wheel. Half a turn makes it a left-hand one, which then spins the other way.
        steer.setFromAxisAngle(Y, (wheel.front ? steerAngle : 0) + (left ? Math.PI : 0))
        if (part === 'spin') steer.multiply(turn.setFromAxisAngle(X, left ? wheelAngle : -wheelAngle))
        size.set(tyres.width[wheel.front ? 'front' : 'rear'] / this.visual.wheel.width, scale, scale)
        position.set(wheel.x, tyres.radius + wheelOffsets[wheelIndex], wheel.z)
        mesh.setMatrixAt(instance, matrix.compose(position, steer, size))
      })
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  private switchLamps({ braking, gear }: VehicleTelemetry, switches: LampSwitches, delta: number) {
    const signalling = switches.left || switches.right
    this.blink = signalling ? (this.blink + delta / this.visual.animation.blinkTime) % 1 : 0
    const lit = this.blink < 0.5
    this.glow.visible = braking
    const state = {
      head: switches.headlights,
      drl: true,
      tail: switches.headlights,
      dials: switches.headlights,
      brake: braking,
      reverse: gear < 0,
      left: switches.left && lit,
      right: switches.right && lit,
    }
    this.levels[this.level].lamps?.show(state)
    if (this.level < DETAIL_LEVELS - 1) this.levels[DETAIL_LEVELS - 1].lamps?.show(state)
  }

  /** Picks a version for the distance to the camera. `limits` is where the second and third take over. */
  chooseLevel(distance: number, limits: readonly [number, number]) {
    let next = this.level
    while (next > 0 && distance < limits[next - 1]) next--
    while (next < DETAIL_LEVELS - 1 && distance > limits[next] * MARGIN) next++
    if (next !== this.level) this.showLevel(next)
  }

  private showLevel(index: number) {
    this.level = index
    const show = (object: Object3D, on: boolean) => {
      // Layers instead of `visible`, because reflections show another version.
      if (on) object.layers.enable(0)
      else object.layers.disable(0)
    }
    this.levels.forEach(({ body, wheels }, i) => {
      body.traverse((object) => show(object, i === index))
      for (const { mesh } of wheels) show(mesh, i === index)
    })
  }

  /** Frees what belongs to this car. The model's own geometry is shared and stays loaded. */
  dispose() {
    for (const { lamps, wheels } of this.levels) {
      lamps?.dispose()
      for (const { mesh } of wheels) mesh.dispose()
    }
    for (const material of Object.values(this.materials)) material.dispose()
    this.lampMaterial.dispose()
    this.glow.geometry.dispose()
    this.glow.material.dispose()
    this.contact.geometry.dispose()
    this.contact.material.dispose()
    this.shadowMaterial.dispose()
  }
}
