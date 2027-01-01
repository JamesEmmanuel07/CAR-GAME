/** Where the car waits before the start line, in metres along the route. */
export const START_DISTANCE = -8

/** Metres per second. Covering ground faster than this is not driving, so it passes no checkpoint. */
const MAX_PLAUSIBLE_SPEED = 300

export type TrialEvent = 'checkpoint' | 'finish' | null

/**
 * Timing and checkpoint rules for one attempt. Checkpoints count only in order
 * and only when crossed forwards; the last one is the finish line.
 */
export class TimeTrial {
  elapsed = 0
  /** Number of checkpoints passed, which is also the index of the next one. */
  passed = 0
  /** Time at each checkpoint passed so far. */
  splits: number[] = []
  private previous = START_DISTANCE
  private readonly checkpoints: readonly number[]

  constructor(checkpoints: readonly number[]) {
    this.checkpoints = checkpoints
  }

  begin(distance: number) {
    this.elapsed = 0
    this.passed = 0
    this.splits = []
    this.previous = distance
  }

  /** Call after moving the car back to the track, so the jump is not read as driving. */
  relocate(distance: number) {
    this.previous = distance
  }

  get finished() {
    return this.passed === this.checkpoints.length
  }

  /** Where to put the car back: the last checkpoint passed, or null before the first. */
  get lastCheckpoint(): number | null {
    return this.passed > 0 ? this.checkpoints[this.passed - 1] : null
  }

  advance(dt: number, distance: number): TrialEvent {
    if (this.finished) return null
    const gate = this.checkpoints[this.passed]
    const previous = this.previous
    this.previous = distance
    const plausible = distance - previous <= MAX_PLAUSIBLE_SPEED * dt
    if (plausible && previous < gate && distance >= gate) {
      // Time the crossing within the step, not at the end of it.
      const time = this.elapsed + (dt * (gate - previous)) / (distance - previous)
      this.elapsed = this.passed === this.checkpoints.length - 1 ? time : this.elapsed + dt
      this.passed++
      this.splits.push(time)
      return this.finished ? 'finish' : 'checkpoint'
    }
    this.elapsed += dt
    return null
  }
}
