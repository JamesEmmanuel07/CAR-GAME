import type { Vector3Like } from 'three'
import type { VehicleTelemetry, WheelState } from '../../vehicle/telemetry.ts'
import { CHIPS, CLOUDS, type ChipName, type CloudName } from './kinds.ts'
import type { Burst } from './ParticleField.ts'

type Emit = (burst: Burst) => void
type BarrierMaterial = 'concrete' | 'steel'

const CLOUD_INDEX = Object.fromEntries(Object.keys(CLOUDS).map((name, i) => [name, i])) as Record<CloudName, number>
const CHIP_INDEX = Object.fromEntries(Object.keys(CHIPS).map((name, i) => [name, i])) as Record<ChipName, number>

/** Everything about the moment that the emitters need. */
export interface CarMoment {
  telemetry: VehicleTelemetry
  /** Unit vectors in the world. */
  forward: Vector3Like
  right: Vector3Like
  up: Vector3Like
  velocity: Vector3Like
  /** Exhaust outlets in the world. */
  exhausts: readonly Vector3Like[]
  barrier: BarrierMaterial
}

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1)

/**
 * Decides what the car throws up, from what its wheels, engine and body are
 * doing. Every amount is a rate per second that follows from slip, speed, load
 * and surface. There are no timers: a parked car with its engine idling gives
 * off a trace of exhaust and nothing else. This runs on the processor and only
 * produces a handful of bursts; each particle then belongs to the graphics card.
 */
export class CarEmitters {
  private readonly clouds: Emit
  private readonly chips: Emit
  private readonly rate: number
  /** Parts of a particle left over from the last frame, for each source. */
  private readonly owed = new Map<string, number>()
  private readonly last = new Map<string, Vector3Like>()
  private readonly burst: Burst = {
    kind: 0, count: 0, place: { x: 0, y: 0, z: 0 }, moved: { x: 0, y: 0, z: 0 }, radius: 0.1,
    velocity: { x: 0, y: 0, z: 0 }, spread: 0, size: 0.1, ground: 0,
  }

  constructor(clouds: Emit, chips: Emit, rate: number) {
    this.clouds = clouds
    this.chips = chips
    this.rate = rate
  }

  update(moment: CarMoment, dt: number) {
    moment.telemetry.wheels.forEach((wheel, i) => this.wheel(moment, wheel, i, dt))
    this.exhaust(moment, dt)
    for (const impact of moment.telemetry.impacts) this.impact(moment, impact)
    moment.telemetry.impacts.length = 0
  }

  /** Whole particles to start now, when `perSecond` of them are due. */
  private due(source: string, perSecond: number, dt: number) {
    const total = (this.owed.get(source) ?? 0) + perSecond * this.rate * dt
    const whole = Math.floor(total)
    this.owed.set(source, total - whole)
    return whole
  }

  /** How far a source moved since the last frame. Nothing if it was out of use or the car was moved. */
  private path(source: string, now: Vector3Like, dt: number) {
    const before = this.last.get(source)
    const moved = before
      ? { x: now.x - before.x, y: now.y - before.y, z: now.z - before.z }
      : { x: 0, y: 0, z: 0 }
    if (Math.hypot(moved.x, moved.y, moved.z) > 90 * dt + 1) moved.x = moved.y = moved.z = 0
    this.last.set(source, { x: now.x, y: now.y, z: now.z })
    return moved
  }

  private send(
    to: Emit, kind: number, count: number, place: Vector3Like, moved: Vector3Like,
    velocity: Vector3Like, options: { radius: number; spread: number; size: number; ground: number },
  ) {
    if (count < 1) return
    to(Object.assign(this.burst, options, { kind, count, place, moved, velocity }))
  }

  private wheel({ telemetry, forward, right, up, velocity }: CarMoment, wheel: WheelState, index: number, dt: number) {
    const moved = this.path(`wheel${index}`, wheel, dt)
    if (!wheel.touching) return
    const { slip, slide, load, surface } = wheel
    const speed = Math.abs(telemetry.speed)
    const rubbing = Math.hypot(slip, slide)
    /** Velocity from shares of the car's own motion, the direction of the tread, and up. */
    const thrown = (share: number, back: number, rise: number, aside = 0) => ({
      x: velocity.x * share - forward.x * back + right.x * aside + up.x * rise,
      y: velocity.y * share - forward.y * back + right.y * aside + up.y * rise,
      z: velocity.z * share - forward.z * back + right.z * aside + up.z * rise,
    })
    const at = (height: number) => ({ x: wheel.x + up.x * height, y: wheel.y + up.y * height, z: wheel.z + up.z * height })
    const ground = wheel.y
    const key = (name: string) => `${index}${name}`

    if (surface === 'asphalt') {
      // Rubber smokes only once it has been rubbed hot, and thickens with the speed of the slide.
      const thick = clamp01((wheel.heat - 0.22) / 0.5) * clamp01((rubbing - 1) / 5)
      const rate = thick * (26 + rubbing * 6) * load
      this.send(this.clouds, CLOUD_INDEX.smoke, this.due(key('smoke'), Math.min(rate, 95), dt), at(0.1), moved,
        thrown(0.18, slip * 0.22, 0.55), { radius: 0.13, spread: 0.5, size: 0.17 + thick * 0.1, ground })
      return
    }

    // Loose ground is thrown up by rolling too, more so when the tyre slips.
    const work = (speed * 0.4 + rubbing * 1.9) * load
    if (work < 0.8) return
    const back = slip * 0.55
    if (surface === 'gravel') {
      this.send(this.clouds, CLOUD_INDEX.gravelDust, this.due(key('dust'), Math.min(work * 5.2, 90), dt), at(0.12), moved,
        thrown(0.28, back * 0.4, 0.7), { radius: 0.2, spread: 0.8, size: 0.2 + Math.min(work, 20) * 0.008, ground })
      this.send(this.chips, CHIP_INDEX.stone, this.due(key('stone'), Math.min(work * 6, 120), dt), at(0.04), moved,
        thrown(0.55, back, 1.1 + Math.min(work, 20) * 0.09, slide * 0.2), { radius: 0.1, spread: 1.3, size: 0.016, ground })
      return
    }
    const grass = surface === 'grass'
    this.send(this.clouds, CLOUD_INDEX.soilDust, this.due(key('soil'), Math.min(work * (grass ? 1.5 : 4), grass ? 24 : 75), dt), at(0.1), moved,
      thrown(0.25, back * 0.35, 0.5), { radius: 0.17, spread: 0.6, size: 0.16 + Math.min(work, 20) * 0.006, ground })
    this.send(this.chips, CHIP_INDEX.soil, this.due(key('clod'), Math.min(work * (grass ? 1.8 : 5), grass ? 35 : 90), dt), at(0.04), moved,
      thrown(0.5, back, 1 + Math.min(work, 20) * 0.08, slide * 0.2), { radius: 0.09, spread: 1, size: grass ? 0.016 : 0.021, ground })
    if (grass) {
      this.send(this.chips, CHIP_INDEX.blade, this.due(key('blade'), Math.min(work * 6, 110), dt), at(0.07), moved,
        thrown(0.5, back * 0.8, 1.5 + Math.min(work, 20) * 0.07, slide * 0.2), { radius: 0.14, spread: 1.2, size: 0.021, ground })
    }
  }

  private exhaust({ telemetry, forward, velocity, exhausts }: CarMoment, dt: number) {
    const effort = telemetry.throttle ? 0.35 + telemetry.revs * 0.65 : telemetry.revs * 0.2
    exhausts.forEach((place, i) => {
      const moved = this.path(`exhaust${i}`, place, dt)
      const push = 1 + effort * 5
      this.send(this.clouds, CLOUD_INDEX.exhaust, this.due(`exhaust${i}`, 5 + effort * 26, dt), place, moved, {
        x: velocity.x * 0.75 - forward.x * push,
        y: velocity.y * 0.75 - forward.y * push + 0.1,
        z: velocity.z * 0.75 - forward.z * push,
      }, { radius: 0.03, spread: 0.25, size: 0.055 + effort * 0.025, ground: place.y - 0.35 })
    })
  }

  private impact({ velocity, barrier, telemetry }: CarMoment, impact: VehicleTelemetry['impacts'][number]) {
    const { normalX, normalZ, speed, scrape } = impact
    const ground = telemetry.wheels[0].y
    const place = { x: impact.x, y: Math.max(impact.y, ground + 0.25), z: impact.z }
    const still = { x: 0, y: 0, z: 0 }
    // A touch leaves a puff. Force grows with the square of the speed that was lost.
    const force = Math.min(speed * speed * 0.35 + speed * 1.2, 70)
    const rubbed = Math.min(scrape, 30) * Math.min(speed, 2)
    const along = { x: velocity.x * 0.3 + normalX * speed * 0.3, y: 0.6 + speed * 0.12, z: velocity.z * 0.3 + normalZ * speed * 0.3 }
    const fast = { x: velocity.x * 0.55 + normalX * speed * 0.4, y: 1.2 + speed * 0.22, z: velocity.z * 0.55 + normalZ * speed * 0.4 }
    const spread = 0.8 + Math.min(speed, 14) * 0.28
    const size = 0.14 + Math.min(speed, 12) * 0.014
    if (barrier === 'concrete') {
      this.send(this.clouds, CLOUD_INDEX.concreteDust, this.due('crash', (force + rubbed * 0.12) * 0.75, 1), place, still, along, { radius: 0.3, spread: spread * 0.6, size, ground })
      this.send(this.chips, CHIP_INDEX.concrete, this.due('debris', speed > 2 ? force * 1.1 : 0, 1), place, still, fast, { radius: 0.2, spread, size: 0.02, ground })
      this.send(this.chips, CHIP_INDEX.spark, this.due('sparks', rubbed * 0.12, 1), place, still, fast, { radius: 0.08, spread, size: 0.006, ground })
    } else {
      // Steel gives sparks, and only the dust that was lying on it.
      this.send(this.clouds, CLOUD_INDEX.concreteDust, this.due('crash', force * 0.22, 1), place, still, along, { radius: 0.3, spread: spread * 0.5, size: size * 0.8, ground })
      this.send(this.chips, CHIP_INDEX.spark, this.due('sparks', force * 0.9 + rubbed * 0.4, 1), place, still, fast, { radius: 0.1, spread: spread * 1.3, size: 0.007, ground })
      this.send(this.chips, CHIP_INDEX.soil, this.due('debris', speed > 4 ? force * 0.3 : 0, 1), place, still, fast, { radius: 0.3, spread, size: 0.018, ground })
    }
  }
}
