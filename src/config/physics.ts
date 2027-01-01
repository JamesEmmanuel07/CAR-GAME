export const PHYSICS = {
  /** Fixed step in seconds. Rendering interpolates between steps on faster displays. */
  timeStep: 1 / 60,
  gravity: [0, -9.81, 0] as [number, number, number],
  /** Negative priority: physics runs before the camera and other frame updates. */
  updatePriority: -10,
} as const

/**
 * Rapier collision groups: membership in the high 16 bits, filter in the low
 * 16. Suspension rays ignore walls, because a ray that starts inside a solid
 * hits it at zero distance and would read as a fully compressed spring.
 */
export const COLLISION_GROUPS = {
  wall: 0x0002ffff,
  suspensionRay: 0xfffffffd,
} as const
