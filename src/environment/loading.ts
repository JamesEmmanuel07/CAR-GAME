import { createStore } from '../game/createStore.ts'

/** Share of the landscape that has been built, from 0 to 1. */
export const worldLoading = createStore(0)
