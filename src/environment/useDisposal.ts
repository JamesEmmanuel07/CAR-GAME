import { useEffect } from 'react'

const waiting = new Map<object, ReturnType<typeof setTimeout>>()

/**
 * Frees GPU resources once the component that owns them is gone. React's strict
 * mode removes and adds every component once, so the resource is only freed if
 * it is not taken up again straight away.
 */
export function useDisposal(resource: { dispose(): void }) {
  useEffect(() => {
    clearTimeout(waiting.get(resource))
    waiting.delete(resource)
    return () => {
      const free = () => {
        waiting.delete(resource)
        resource.dispose()
      }
      waiting.set(resource, setTimeout(free))
    }
  }, [resource])
}
