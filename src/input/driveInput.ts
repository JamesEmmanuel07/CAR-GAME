import type { DriverInput } from '../vehicle/drivingModel.ts'

export type DriveAction = 'throttle' | 'brake' | 'left' | 'right' | 'handbrake'

/**
 * Shared input state, read by the vehicle inside the physics step. It lives
 * outside React so that pressing a control never triggers a render.
 *
 * Each action tracks which sources (keys or touches) hold it, so releasing W
 * does not cancel a throttle that is also held by Arrow Up or a finger.
 */
const held: Record<DriveAction, Set<string>> = {
  throttle: new Set(),
  brake: new Set(),
  left: new Set(),
  right: new Set(),
  handbrake: new Set(),
}

let resetRequested = false

export const driveInput = {
  press(action: DriveAction, source: string) {
    held[action].add(source)
  },
  release(action: DriveAction, source: string) {
    held[action].delete(source)
  },
  releaseAll() {
    for (const sources of Object.values(held)) sources.clear()
  },
  isHeld(action: DriveAction) {
    return held[action].size > 0
  },
  /** 1 is full left, -1 is full right. */
  steering() {
    return Number(held.left.size > 0) - Number(held.right.size > 0)
  },
  /** Copies the held controls into the form the car uses. */
  readInto(input: DriverInput) {
    input.throttle = held.throttle.size > 0
    input.brake = held.brake.size > 0
    input.handbrake = held.handbrake.size > 0
    input.steering = driveInput.steering()
  },
  requestReset() {
    resetRequested = true
  },
  /** Returns true once for each requested reset. */
  consumeReset() {
    const requested = resetRequested
    resetRequested = false
    return requested
  },
}
