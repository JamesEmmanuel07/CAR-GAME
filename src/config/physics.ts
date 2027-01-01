export const PHYSICS = {
  /** Fixed step in seconds. Rendering interpolates between steps on faster displays. */
  timeStep: 1 / 60,
  gravity: [0, -9.81, 0] as [number, number, number],
  /** Negative priority: physics runs before the camera and other frame updates. */
  updatePriority: -10,
} as const
