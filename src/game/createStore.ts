import { useSyncExternalStore } from 'react'

/** A small value store that game code can use directly and React components can subscribe to. */
export function createStore<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  return {
    get: () => value,
    set(next: T) {
      if (Object.is(next, value)) return
      value = next
      for (const listener of listeners) listener()
    },
    subscribe,
    /** Re-renders the component only when the selected part changes. */
    use<S>(select: (value: T) => S): S {
      return useSyncExternalStore(subscribe, () => select(value))
    },
  }
}
