import { createStore } from '../game/createStore.ts'
import { readStored, removeStored, writeStored } from '../game/storage.ts'
import { CHECKPOINT_COUNT, ROUTE_VERSION } from '../track/routeDefinition.ts'
import { PLAYER_CAR } from '../vehicle/playerCar.ts'

export interface LapRecord {
  /** Seconds. */
  time: number
  /** Time at each checkpoint, ending with the finish. */
  splits: number[]
  /** When it was set, as an ISO date. */
  date: string
}

/** Each car has its own record, and changing the route starts new ones. */
const KEY = `racing-game:best:v${ROUTE_VERSION}:${PLAYER_CAR.spec.id}`

function load(): LapRecord | null {
  const value = readStored(KEY) as Partial<LapRecord> | null
  const isTime = (time: unknown): time is number =>
    typeof time === 'number' && Number.isFinite(time) && time > 0
  const valid =
    typeof value === 'object' &&
    value !== null &&
    isTime(value.time) &&
    Array.isArray(value.splits) &&
    value.splits.length === CHECKPOINT_COUNT &&
    value.splits.every(isTime) &&
    typeof value.date === 'string'
  return valid ? (value as LapRecord) : null
}

const store = createStore(load())

export const bestLap = {
  get: store.get,
  use: store.use,
  /** Saves the lap if it is the fastest so far, and returns whether it was. */
  submit(lap: LapRecord) {
    const best = store.get()
    if (best && best.time <= lap.time) return false
    store.set(lap)
    writeStored(KEY, lap)
    return true
  },
  clear() {
    store.set(null)
    removeStored(KEY)
  },
}
