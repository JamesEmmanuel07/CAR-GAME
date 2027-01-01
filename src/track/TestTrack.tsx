import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import type { Shape } from 'three'
import { BLOCKS, CONES, TRACK } from './trackConfig.ts'
import { centerDashes, ovalBand } from './trackGeometry.ts'

const INNER = TRACK.cornerRadius - TRACK.roadWidth / 2
const OUTER = TRACK.cornerRadius + TRACK.roadWidth / 2
const ROAD = ovalBand(INNER, OUTER)
const EDGE_LINES = [
  ovalBand(INNER, INNER + TRACK.edgeLineWidth),
  ovalBand(OUTER - TRACK.edgeLineWidth, OUTER),
]
const DASHES = centerDashes()

const HALF_GROUND = TRACK.groundSize / 2
const WALL_OFFSET = HALF_GROUND - TRACK.wallThickness / 2
const WALLS: { position: [number, number, number]; size: [number, number, number] }[] = [
  [0, -WALL_OFFSET, TRACK.groundSize, TRACK.wallThickness],
  [0, WALL_OFFSET, TRACK.groundSize, TRACK.wallThickness],
  [-WALL_OFFSET, 0, TRACK.wallThickness, TRACK.groundSize],
  [WALL_OFFSET, 0, TRACK.wallThickness, TRACK.groundSize],
].map(([x, z, width, depth]) => ({
  position: [x, TRACK.wallHeight / 2, z],
  size: [width, TRACK.wallHeight, depth],
}))

const CONE = { radius: 0.35, height: 0.9 }

/** Flat painted surface. Small height steps between layers prevent flickering. */
function Paint({ shapes, height, color }: { shapes: Shape | Shape[]; height: number; color: string }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={height} receiveShadow>
      <shapeGeometry args={[shapes, 32]} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
}

/** Flat ground, an oval road and a few fixed obstacles. */
export function TestTrack() {
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[HALF_GROUND, 0.5, HALF_GROUND]} position={[0, -0.5, 0]} />
        {WALLS.map(({ position, size }, index) => (
          <group key={index} position={position}>
            <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
            <mesh>
              <boxGeometry args={size} />
              <meshStandardMaterial color="#d9dde3" />
            </mesh>
          </group>
        ))}
        {CONES.map(([x, z]) => (
          <group key={`${x},${z}`} position={[x, CONE.height / 2, z]}>
            {/* A cylinder, because a cone's sloped side would act as a ramp. */}
            <CylinderCollider args={[CONE.height / 2, CONE.radius]} />
            <mesh castShadow>
              <coneGeometry args={[CONE.radius, CONE.height, 12]} />
              <meshStandardMaterial color="#ff7a00" />
            </mesh>
          </group>
        ))}
        {BLOCKS.map(({ position: [x, z], size }) => (
          <group key={`${x},${z}`} position={[x, size[1] / 2, z]}>
            <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
            <mesh castShadow receiveShadow>
              <boxGeometry args={size} />
              <meshStandardMaterial color="#3a6ea5" />
            </mesh>
          </group>
        ))}
      </RigidBody>

      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[TRACK.groundSize, TRACK.groundSize]} />
        <meshStandardMaterial color="#5b6b4f" />
      </mesh>
      {/* A grid on the grass gives a sense of speed away from the road. */}
      <gridHelper args={[TRACK.groundSize, TRACK.groundSize / 10, '#6b7c5d', '#6b7c5d']} position-y={0.01} />

      <Paint shapes={ROAD} height={0.02} color="#3b3e44" />
      <Paint shapes={EDGE_LINES} height={0.035} color="#f2f2f2" />
      <Paint shapes={DASHES} height={0.035} color="#f2c14e" />
      <mesh rotation-x={-Math.PI / 2} position={[TRACK.cornerRadius, 0.045, TRACK.startLineZ]} receiveShadow>
        <planeGeometry args={[TRACK.roadWidth - 2 * TRACK.edgeLineWidth, 1]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </>
  )
}
