import { PHYSICS } from '../config/physics.ts'
import { COUNTDOWN_FROM, game } from '../game/gameState.ts'
import { driveInput } from '../input/driveInput.ts'
import { CHECKPOINTS, poseAt, ROUTE } from '../track/route.ts'
import { usesConcrete } from '../track/roadside/barriers.ts'
import { surfaceAt, surfaceKindAt } from '../track/surfaces.ts'
import type { DriverInput } from '../vehicle/drivingModel.ts'
import type { VehicleTelemetry } from '../vehicle/telemetry.ts'
import type { Pose } from '../vehicle/VehicleController.ts'
import { liveRace } from './liveRace.ts'
import { bestLap } from './records.ts'
import { RouteTracker } from './RouteTracker.ts'
import { START_DISTANCE, TimeTrial } from './TimeTrial.ts'

const COUNTDOWN_STEPS = Math.round(COUNTDOWN_FROM / PHYSICS.timeStep)

const WRONG_WAY = { speed: 3, seconds: 0.8 }

/**
 * Runs one time trial after another. Everything here is counted in physics
 * steps, so pausing the physics also stops the countdown and the timer exactly.
 */
export class RaceSession {
  private readonly tracker = new RouteTracker(START_DISTANCE)
  private readonly trial = new TimeTrial(CHECKPOINTS)
  private attempt = -1
  private countdownSteps = COUNTDOWN_STEPS
  private backwardsTime = 0

  /** Call before each step. Returns where to put the car, or null to leave it alone. */
  takePlacement(): Pose | null {
    const { attempt, phase } = game.get()
    const resetRequested = driveInput.consumeReset()

    if (attempt !== this.attempt) {
      this.attempt = attempt
      this.countdownSteps = COUNTDOWN_STEPS
      this.trial.begin(START_DISTANCE)
      return this.moveTo(START_DISTANCE)
    }
    if (resetRequested && phase === 'racing') {
      return this.moveTo(this.trial.lastCheckpoint ?? START_DISTANCE)
    }
    return null
  }

  private moveTo(distance: number) {
    this.tracker.placeAt(distance)
    this.trial.relocate(distance)
    this.backwardsTime = 0
    return poseAt(distance)
  }

  /** The player drives only while racing. Otherwise the brakes hold the car. */
  readInput(input: DriverInput) {
    if (game.get().phase === 'racing') {
      driveInput.readInto(input)
      return
    }
    input.throttle = false
    input.brake = false
    input.handbrake = true
    input.steering = 0
  }

  get surface() {
    return surfaceAt(this.tracker.offset)
  }

  /** What the ground is made of at a point near the car. */
  readonly surfaceUnder = (x: number, z: number) => {
    const { distance, offset } = this.tracker.locate(x, z)
    return surfaceKindAt(distance, offset, x, z)
  }

  /** What the barrier beside the car is made of. */
  readonly barrierMaterial = () => (usesConcrete(this.lapDistance) ? 'concrete' : 'steel')

  private get lapDistance() {
    return ((this.tracker.distance % ROUTE.length) + ROUTE.length) % ROUTE.length
  }

  /** Call after each step with the car's position. */
  afterStep(x: number, z: number, telemetry: VehicleTelemetry) {
    const before = this.tracker.distance
    this.tracker.update(x, z)
    const { phase } = game.get()

    if (phase === 'countdown') this.advanceCountdown()
    else if (phase === 'racing') this.advanceRace(before)

    liveRace.elapsed = this.trial.elapsed
    liveRace.progress = this.trial.finished
      ? 1
      : Math.min(Math.max(this.tracker.distance / ROUTE.length, 0), 1)
    liveRace.speedKmh = Math.abs(telemetry.speed) * 3.6
    liveRace.gear = phase === 'racing' || phase === 'finished' ? telemetry.gear : 0
    liveRace.revs = telemetry.revs
  }

  private advanceCountdown() {
    this.countdownSteps--
    if (this.countdownSteps > 0) {
      const count = Math.ceil(this.countdownSteps * PHYSICS.timeStep - 1e-6)
      if (count !== game.get().count) game.dispatch({ type: 'count', count })
      return
    }
    // The timer starts from zero in the same step that shows GO.
    this.trial.begin(this.tracker.distance)
    game.dispatch({ type: 'go' })
  }

  private advanceRace(before: number) {
    const { timeStep } = PHYSICS
    const { distance } = this.tracker
    const event = this.trial.advance(timeStep, distance)

    const goingBack = distance < before - WRONG_WAY.speed * timeStep
    this.backwardsTime = goingBack ? this.backwardsTime + timeStep : 0
    liveRace.wrongWay = this.backwardsTime > WRONG_WAY.seconds

    if (event === 'checkpoint') {
      const index = this.trial.passed - 1
      const time = this.trial.splits[index]
      const best = bestLap.get()
      game.dispatch({
        type: 'checkpoint',
        notice: {
          number: index + 1,
          total: CHECKPOINTS.length,
          time,
          delta: best ? time - best.splits[index] : null,
        },
      })
    } else if (event === 'finish') {
      liveRace.wrongWay = false
      const previousBest = bestLap.get()?.time ?? null
      const time = this.trial.elapsed
      const isRecord = bestLap.submit({
        time,
        splits: [...this.trial.splits],
        date: new Date().toISOString(),
      })
      game.dispatch({
        type: 'finish',
        result: { time, checkpoints: this.trial.passed, previousBest, isRecord },
      })
    }
  }
}
