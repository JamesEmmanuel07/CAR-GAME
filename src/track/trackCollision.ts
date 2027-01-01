import type { RapierContext } from '@react-three/rapier'
import { COLLISION_GROUPS } from '../config/physics.ts'
import { ROUTE, wrapIndex } from './route.ts'

/** Much taller than the visible barrier, so a crash can never send the car over it. */
const WALL = {
  halfThickness: 0.5,
  halfHeight: 3,
  /** Nearby stretches are merged into one box while it stays this close to the true line. */
  tolerance: 0.05,
  maxSamples: 10,
}

/**
 * Adds the road surface and barriers to the physics world as one fixed body.
 * They use the same route samples as the visible road.
 */
export function createTrackBody(
  rapier: RapierContext['rapier'],
  world: RapierContext['world'],
) {
  const body = world.createRigidBody(rapier.RigidBodyDesc.fixed())
  const n = ROUTE.samples

  // The surface reaches past the barriers, which leaves no gap at their base.
  const margin = 2
  const vertices = new Float32Array(n * 6)
  const indices = new Uint32Array(n * 6)
  for (let i = 0; i < n; i++) {
    for (let side = 0; side < 2; side++) {
      const offset =
        side === 0 ? -ROUTE.barrierLeft[i] - margin : ROUTE.barrierRight[i] + margin
      const v = (i * 2 + side) * 3
      vertices[v] = ROUTE.x[i] - ROUTE.tangentZ[i] * offset
      vertices[v + 1] = ROUTE.y[i] + ROUTE.bank[i] * offset
      vertices[v + 2] = ROUTE.z[i] + ROUTE.tangentX[i] * offset
    }
    const a = i * 2
    const b = wrapIndex(i + 1) * 2
    indices.set([a, a + 1, b, a + 1, b + 1, b], i * 6)
  }
  world.createCollider(
    rapier.ColliderDesc.trimesh(
      vertices,
      indices,
      rapier.TriMeshFlags.FIX_INTERNAL_EDGES,
    ).setFriction(0),
    body,
  )

  for (const side of [-1, 1]) {
    const line = Array.from({ length: n + 1 }, (_, index) => {
      const i = wrapIndex(index)
      const inner = (side < 0 ? ROUTE.barrierLeft[i] : ROUTE.barrierRight[i]) * side
      const offset = inner + WALL.halfThickness * side
      return {
        x: ROUTE.x[i] - ROUTE.tangentZ[i] * offset,
        y: ROUTE.y[i] + ROUTE.bank[i] * inner,
        z: ROUTE.z[i] + ROUTE.tangentX[i] * offset,
      }
    })
    for (let start = 0; start < n; ) {
      let end = start + 1
      while (end < n && end - start < WALL.maxSamples && isStraight(line, start, end + 1)) end++
      const a = line[start]
      const b = line[end]
      const yaw = Math.atan2(b.x - a.x, b.z - a.z)
      world.createCollider(
        rapier.ColliderDesc.cuboid(
          WALL.halfThickness,
          WALL.halfHeight,
          Math.hypot(b.x - a.x, b.z - a.z) / 2 + 0.1,
        )
          .setTranslation((a.x + b.x) / 2, (a.y + b.y) / 2 + WALL.halfHeight - 1, (a.z + b.z) / 2)
          .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
          .setFriction(0)
          .setCollisionGroups(COLLISION_GROUPS.wall),
        body,
      )
      start = end
    }
  }
  return body
}

interface LinePoint {
  x: number
  z: number
}

/** Whether every point between two others lies close to the line joining them. */
function isStraight(line: LinePoint[], start: number, end: number) {
  const a = line[start]
  const b = line[end]
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  for (let i = start + 1; i < end; i++) {
    const cross = (line[i].x - a.x) * (b.z - a.z) - (line[i].z - a.z) * (b.x - a.x)
    if (Math.abs(cross) / length > WALL.tolerance) return false
  }
  return true
}
