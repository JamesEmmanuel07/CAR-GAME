import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BufferAttribute,
  DynamicDrawUsage,
  Frustum,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import { DRAW_ORDER, LAYERS } from '../effects/shared.ts'
import type { SceneryQuality } from '../config/rendering.ts'
import { settings } from '../game/settings.ts'
import { ROUTE, wrapIndex } from '../track/route.ts'
import { SUN } from './environmentConfig.ts'
import { worldUniforms } from './materials/worldShading.ts'
import { nearestRoad } from './terrain/heightField.ts'
import { useDisposal } from './useDisposal.ts'
import { useScenery, useWorld } from './useWorld.ts'
import { GRASS_TILES } from './vegetation/foliageTextures.ts'
import { SMALL_KINDS, TREE_KINDS } from './vegetation/placement.ts'
import {
  createGrassMaterial,
  createPlantMaterial,
  createPlantShadowMaterial,
  createTreeCardMaterial,
  type DetailRange,
} from './vegetation/plantMaterials.ts'
import { PlantLayer, ShadowLayer } from './vegetation/PlantLayer.ts'
import { buildSmallPlant, buildTree, buildTreeCard } from './vegetation/plantModels.ts'
import { takeTreePictures } from './vegetation/treePictures.ts'
import type { World } from './world.ts'

/** Plants in view are collected again after the camera moves or turns this far. */
const REFRESH = { metres: 5, radians: 0.05 }
const STONES = ['boulder', 'stone']

/** Builds the layers of every tree, shrub and rock for one scenery setting. */
function createPlants(world: World, quality: SceneryQuality, pictures: ReturnType<typeof takeTreePictures>) {
  const layers: PlantLayer[] = []
  const shadows: ShadowLayer[] = []
  const geometries: BufferGeometry[] = []
  const shadowMaterial = createPlantShadowMaterial(world.foliageTexture)
  const own = <T extends BufferGeometry>(geometry: T) => {
    geometries.push(geometry)
    return geometry
  }
  const fade = (distance: number) => Math.min(16, distance * 0.2)

  const near: DetailRange = { near: 0, far: quality.treeNear, fade: fade(quality.treeNear) }
  const middle: DetailRange = {
    near: quality.treeNear,
    far: quality.treeMiddle,
    fade: fade(quality.treeNear),
  }
  const card: DetailRange = { near: quality.treeMiddle, far: quality.treeFar, fade: middle.fade }
  const cardGeometry = own(buildTreeCard())
  TREE_KINDS.forEach((kind, column) => {
    const list = world.forest[kind]
    const simple = own(buildTree(kind, 1))
    layers.push(
      new PlantLayer(list, own(buildTree(kind, 0)), createPlantMaterial(world.foliageTexture, near, false), near, {
        precise: true,
        detail: 0,
        capacity: 900,
      }),
      new PlantLayer(list, simple, createPlantMaterial(world.foliageTexture, middle, false), middle, {
        precise: true,
        detail: 1,
        capacity: 4000,
      }),
      new PlantLayer(list, cardGeometry, createTreeCardMaterial(pictures.texture, column, card), card, {
        precise: false,
        detail: 2,
        capacity: quality.treeCards,
      }),
    )
    shadows.push(
      new ShadowLayer(list, simple, layers[layers.length - 1].mesh.material as Material, shadowMaterial, 1200),
    )
  })
  for (const kind of SMALL_KINDS) {
    const stone = STONES.includes(kind)
    const far = kind === 'boulder' ? quality.shrubs * 2.2 : quality.shrubs
    const range: DetailRange = { near: 0, far, fade: far * 0.3 }
    layers.push(
      new PlantLayer(
        world.undergrowth[kind],
        own(buildSmallPlant(kind)),
        createPlantMaterial(world.foliageTexture, range, stone, quality.surfaceRelief),
        range,
        { precise: true, detail: 0, capacity: 1500 },
      ),
    )
  }
  for (const layer of layers) {
    layer.mesh.receiveShadow = true
    layer.mesh.renderOrder = DRAW_ORDER.plants
    if (layer.detail > 0) layer.mesh.layers.enable(LAYERS.surroundings)
    if (layer.detail > 1) layer.mesh.layers.enable(LAYERS.distant)
  }

  return {
    layers,
    shadows,
    dispose() {
      for (const layer of [...layers, ...shadows]) layer.dispose()
      for (const geometry of geometries) geometry.dispose()
      shadowMaterial.dispose()
    },
  }
}

const GRASS_CAPACITY = 9000

/** Three crossed cards, one unit high, placed for each tuft by the shader. */
function createGrass(world: World, range: number) {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * Math.PI
    const x = Math.cos(angle) * 0.5
    const z = Math.sin(angle) * 0.5
    positions.push(-x, 0, -z, x, 0, z, x, 1, z, -x, 1, -z)
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1)
    const a = k * 4
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
  }
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(positions.length).fill(1), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setIndex(indices)
  const place = new InstancedBufferAttribute(new Float32Array(GRASS_CAPACITY * 4), 4)
  place.setUsage(DynamicDrawUsage)
  geometry.setAttribute('place', place)
  geometry.instanceCount = 0
  const mesh = new Mesh(geometry, createGrassMaterial(world.grassTexture, range, GRASS_TILES))
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  return {
    mesh,
    place,
    /** Draws the first `count` tufts that were written to `place`. */
    show(count: number) {
      place.clearUpdateRanges()
      place.addUpdateRange(0, count * 4)
      place.needsUpdate = true
      geometry.instanceCount = count
    },
    dispose() {
      geometry.dispose()
      mesh.material.dispose()
    },
  }
}

/** Forest, undergrowth and roadside grass. */
export function Vegetation() {
  const world = useWorld()
  const quality = useScenery()
  const shadowsOn = settings.use((value) => value.shadows !== 'off')
  const renderer = useThree((state) => state.gl)

  const pictures = useMemo(
    () => takeTreePictures(renderer, world.foliageTexture, worldUniforms.surfaceColor.value!),
    [renderer, world],
  )
  const plants = useMemo(() => createPlants(world, quality, pictures), [world, quality, pictures])
  const grass = useMemo(() => createGrass(world, quality.grass), [world, quality])
  useDisposal(pictures)
  useDisposal(plants)
  useDisposal(grass)

  const last = useRef({ plants: null as unknown, position: new Vector3(), turn: new Quaternion() })
  const tools = useMemo(
    () => ({ frustum: new Frustum(), matrix: new Matrix4(), focus: new Vector3() }),
    [],
  )

  useFrame(({ camera }, delta) => {
    worldUniforms.time.value = (worldUniforms.time.value + delta) % 3600
    const previous = last.current
    const moved = previous.position.distanceTo(camera.position)
    if (
      previous.plants === plants &&
      moved < REFRESH.metres &&
      previous.turn.angleTo(camera.quaternion) < REFRESH.radians
    ) {
      return
    }
    previous.plants = plants
    previous.position.copy(camera.position)
    previous.turn.copy(camera.quaternion)

    const { frustum, matrix, focus } = tools
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(matrix)
    for (const layer of plants.layers) layer.collect(camera.position, frustum, REFRESH.metres * 1.6)
    if (shadowsOn) {
      const [x, z, range] = worldUniforms.shadowArea.value
      focus.set(x, 0, z)
      for (const shadow of plants.shadows) shadow.collect(focus, range + REFRESH.metres, SUN.direction)
    }

    const road = nearestRoad(camera.position.x, camera.position.z)
    let tufts = 0
    if (road) {
      const sample = wrapIndex(Math.round(road.distance / ROUTE.spacing))
      tufts = world.grass.copyAround(
        sample,
        quality.grass + REFRESH.metres,
        grass.place.array as Float32Array,
      )
    }
    grass.show(tufts)
  })

  return (
    <>
      {plants.layers.map((layer, index) => (
        <primitive key={index} object={layer.mesh} />
      ))}
      {shadowsOn &&
        plants.shadows.map((shadow, index) => <primitive key={index} object={shadow.mesh} />)}
      <primitive object={grass.mesh} />
    </>
  )
}
