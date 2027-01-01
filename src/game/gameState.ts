import { createStore } from './createStore.ts'

/** `racing` starts exactly at GO. */
export type Phase = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished'

export interface CheckpointNotice {
  number: number
  total: number
  time: number
  /** Seconds compared with the best lap at this point, or null without one. */
  delta: number | null
}

export interface RaceResult {
  time: number
  checkpoints: number
  /** Best time before this race, or null if this is the first. */
  previousBest: number | null
  isRecord: boolean
}

export interface GameState {
  phase: Phase
  /** What to return to after a pause. Null unless paused. */
  resumeTo: 'countdown' | 'racing' | null
  /** Changes whenever the car must go back to the grid. */
  attempt: number
  /** Number shown in the countdown. */
  count: number
  checkpoint: CheckpointNotice | null
  /** Set only in the finished phase. */
  result: RaceResult | null
}

export type GameAction =
  | { type: 'start' }
  | { type: 'count'; count: number }
  | { type: 'go' }
  | { type: 'checkpoint'; notice: CheckpointNotice }
  | { type: 'finish'; result: RaceResult }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'restart' }
  | { type: 'menu' }

export const COUNTDOWN_FROM = 3

export const INITIAL_STATE: GameState = {
  phase: 'menu',
  resumeTo: null,
  attempt: 0,
  count: COUNTDOWN_FROM,
  checkpoint: null,
  result: null,
}

/** Applies an action, or returns the same state if the action is not allowed in this phase. */
export function reduceGame(state: GameState, action: GameAction): GameState {
  const { phase } = state
  const newAttempt = (next: Phase): GameState => ({
    ...INITIAL_STATE,
    phase: next,
    attempt: state.attempt + 1,
  })

  switch (action.type) {
    case 'start':
      return phase === 'menu' ? newAttempt('countdown') : state
    case 'count':
      return phase === 'countdown' ? { ...state, count: action.count } : state
    case 'go':
      return phase === 'countdown' ? { ...state, phase: 'racing' } : state
    case 'checkpoint':
      return phase === 'racing' ? { ...state, checkpoint: action.notice } : state
    case 'finish':
      return phase === 'racing'
        ? { ...state, phase: 'finished', checkpoint: null, result: action.result }
        : state
    case 'pause':
      return phase === 'racing' || phase === 'countdown'
        ? { ...state, phase: 'paused', resumeTo: phase }
        : state
    case 'resume':
      return phase === 'paused' && state.resumeTo
        ? { ...state, phase: state.resumeTo, resumeTo: null }
        : state
    case 'restart':
      return phase === 'paused' || phase === 'finished' ? newAttempt('countdown') : state
    case 'menu':
      return phase === 'paused' || phase === 'finished' ? newAttempt('menu') : state
  }
}

const store = createStore(INITIAL_STATE)

/** The only way to change the phase of the game is to dispatch an action. */
export const game = {
  get: store.get,
  use: store.use,
  subscribe: store.subscribe,
  dispatch: (action: GameAction) => store.set(reduceGame(store.get(), action)),
}

/** Whether the player has control of the car or is waiting on the grid. */
export const isOnTrack = (phase: Phase) => phase === 'countdown' || phase === 'racing'
