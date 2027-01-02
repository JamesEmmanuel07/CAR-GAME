import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, MeshStandardMaterial, type Mesh } from 'three'
import { sceneParts } from '../effects/shared.ts'
import { LAKE, WORLD } from './environmentConfig.ts'
import { LAKE_MIRROR_PARS } from './materials/mirrors.ts'
import { shadeWorld } from './materials/worldShading.ts'
import type { TerrainGrid } from './terrain/terrainGrid.ts'
import { useDisposal } from './useDisposal.ts'
import { useWorld } from './useWorld.ts'

function buildSurface(grid: TerrainGrid, lake: Set<number>) {
  // One extra cell all round reaches under the banks, where the terrain hides the edge.
  const cells = new Set<number>()
  for (const point of lake) {
    for (const d of [0, -1, -grid.columns, -grid.columns - 1]) cells.add(point + d)
  }
  const indexOf = new Map<number, number>()
  const positions: number[] = []
  const depths: number[] = []
  const indices: number[] = []
  const vertex = (point: number) => {
    const known = indexOf.get(point)
    if (known !== undefined) return known
    const column = point % grid.columns
    const row = Math.floor(point / grid.columns)
    positions.push(WORLD.minX + column * WORLD.cell, LAKE.level, WORLD.minZ + row * WORLD.cell)
    depths.push(LAKE.level - grid.heights[point])
    indexOf.set(point, depths.length - 1)
    return depths.length - 1
  }
  for (const cell of cells) {
    const [a, b, c, d] = [cell, cell + 1, cell + grid.columns, cell + grid.columns + 1].map(vertex)
    indices.push(a, c, b, b, c, d)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute(
    'normal',
    new BufferAttribute(new Float32Array(positions.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3),
  )
  geometry.setAttribute('depth', new BufferAttribute(new Float32Array(depths), 1))
  geometry.setIndex(indices)
  return geometry
}

/** Dark mountain water with small waves, which mirrors the shore, the trees and the bridge. */
function createWaterMaterial() {
  return shadeWorld(new MeshStandardMaterial({ roughness: 0.07, transparent: true }), {
    key: 'water',
    vertexPars: 'attribute float depth; varying float vDepth;',
    vertex: 'vDepth = depth;',
    fragmentPars: `varying float vDepth;\n${LAKE_MIRROR_PARS}`,
    color: /* glsl */ `
      float shallow = 1.0 - smoothstep(0.0, 3.0, vDepth);
      diffuseColor.rgb = mix(vec3(0.008, 0.018, 0.02), vec3(0.05, 0.055, 0.035), shallow);
      diffuseColor.a = mix(0.97, 0.45, shallow * shallow);`,
    normal: /* glsl */ `
      float calm = 1.0 / (1.0 + length(vViewPosition) * 0.006);
      vec2 wave = texture2D(noiseMap, vWorld.xz / 23.0 + vec2(time * 0.011, time * 0.007)).rg
        + texture2D(noiseMap, vWorld.xz / 9.0 - vec2(time * 0.017, time * 0.006)).ba - 1.0;
      normal = normalize(mat3(viewMatrix) * normalize(vec3(wave.x * 0.16 * calm, 1.0, wave.y * 0.16 * calm)));`,
    light: 'vec2 baked = bakedLight(vWorld.xz); sunShare = baked.x;',
    reflection: /* glsl */ `
      vec3 ripple = (vec4(normal, 0.0) * viewMatrix).xyz;
      vec4 seen = lakeReflection(vWorld, ripple.xz, 1.0);
      mirrored = seen.a;
      radiance = mix(radiance, seen.rgb, seen.a);`,
  })
}

export function Lake() {
  const { grid, lake } = useWorld()
  const geometry = useMemo(() => buildSurface(grid, lake), [grid, lake])
  const material = useMemo(() => createWaterMaterial(), [])
  useDisposal(geometry)
  useDisposal(material)
  const mesh = useRef<Mesh>(null)
  useEffect(() => {
    sceneParts.lake = mesh.current
    return () => {
      sceneParts.lake = null
    }
  }, [])
  return <mesh ref={mesh} name="lake" geometry={geometry} material={material} receiveShadow />
}
