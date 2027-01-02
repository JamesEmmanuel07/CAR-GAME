import type { CanvasTexture, DataTexture } from 'three'
import { buildRoadChunk, CHUNK_COUNT, chunkRange } from '../track/roadGeometry.ts'
import { addBarriers } from '../track/roadside/barriers.ts'
import { buildRoadsideGround, framesBetween } from '../track/roadside/roadsideGeometry.ts'
import { buildSigns, createSignTexture } from '../track/roadside/signs.ts'
import { addCurbs } from '../track/roadside/trackEdges.ts'
import { ROUTE } from '../track/route.ts'
import { buildBridge } from '../track/structures/bridge.ts'
import { buildPortalGround, buildTunnel } from '../track/structures/tunnel.ts'
import type { Chunk } from './ChunkBatch.ts'
import { LightBake } from './lighting/bakedLight.ts'
import { worldLoading } from './loading.ts'
import { BuiltBuilder } from './materials/builtGeometry.ts'
import { createSurfaceTextures } from './materials/surfaceTextures.ts'
import { worldUniforms } from './materials/worldShading.ts'
import {
  bakeSurfaceRows,
  buildMountains,
  buildTerrainChunk,
  createTerrainSurface,
  TERRAIN_CHUNKS,
  TERRAIN_LEVELS,
} from './terrain/terrainChunks.ts'
import { TerrainGrid } from './terrain/terrainGrid.ts'
import { createSightLines } from './vegetation/clearance.ts'
import { createFoliageTexture, createGrassTexture } from './vegetation/foliageTextures.ts'
import { GrassField } from './vegetation/grassField.ts'
import {
  createForest,
  createUndergrowth,
  plantTrees,
  plantUndergrowth,
  TREE_ROWS,
  type Forest,
  type Undergrowth,
} from './vegetation/placement.ts'

/** Everything about the landscape that does not depend on the quality setting. */
export interface World {
  grid: TerrainGrid
  lake: Set<number>
  /** Terrain, roadside banks and mountains. */
  ground: Chunk[]
  road: Chunk[]
  /** Curbs, barriers, drains, sign posts, bridge and tunnel. */
  built: Chunk[]
  signs: ReturnType<typeof buildSigns>['boards']
  signTexture: CanvasTexture
  forest: Forest
  undergrowth: Undergrowth
  grass: GrassField
  foliageTexture: DataTexture
  grassTexture: DataTexture
}

/** Lets the browser draw and respond between two pieces of work. */
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/** Relative time each stage takes, for the progress bar. */
const STAGES = { textures: 42, terrain: 18, plants: 16, track: 12, light: 12 }

async function build(): Promise<World> {
  const total = Object.values(STAGES).reduce((sum, value) => sum + value, 0)
  let before = 0
  /** Runs one stage in slices, and reports progress after each. */
  const stage = async (name: keyof typeof STAGES, steps: (() => void)[]) => {
    for (let i = 0; i < steps.length; i++) {
      steps[i]()
      worldLoading.set((before + (STAGES[name] * (i + 1)) / steps.length) / total)
      await pause()
    }
    before += STAGES[name]
  }
  /** Splits a loop over `count` rows into steps. */
  const sliced = (count: number, parts: number, work: (from: number, to: number) => void) =>
    Array.from({ length: parts }, (_, i) => () => {
      work(Math.floor((count * i) / parts), Math.floor((count * (i + 1)) / parts))
    })

  let painted = 0
  const surfaces = await createSurfaceTextures(async () => {
    worldLoading.set((STAGES.textures * ++painted) / 8 / total)
    await pause()
  })
  before = STAGES.textures
  worldUniforms.surfaceColor.value = surfaces.color
  worldUniforms.surfaceDetail.value = surfaces.detail
  worldUniforms.noiseMap.value = surfaces.noise

  const grid = new TerrainGrid()
  const surface = createTerrainSurface(grid)
  let lake = new Set<number>()
  const ground: Chunk[] = []
  await stage('terrain', [
    ...sliced(grid.rows, 8, (from, to) => grid.bakeRows(from, to)),
    () => {
      lake = grid.findLake()
    },
    ...sliced(grid.rows, 8, (from, to) => bakeSurfaceRows(grid, surface, lake, from, to)),
    ...sliced(TERRAIN_CHUNKS.length, 3, (from, to) => {
      for (const chunk of TERRAIN_CHUNKS.slice(from, to)) {
        ground.push({
          levels: TERRAIN_LEVELS.map((_, level) => buildTerrainChunk(grid, surface, chunk, level)),
          fixed: chunk.hasPortal,
        })
      }
    }),
    () => ground.push(...buildMountains().map((geometry) => ({ levels: [geometry] }))),
  ])

  const forest = createForest()
  const undergrowth = createUndergrowth()
  const grass = new GrassField()
  const sight = createSightLines()
  let foliageTexture: DataTexture
  let grassTexture: DataTexture
  await stage('plants', [
    ...sliced(TREE_ROWS, 6, (from, to) => plantTrees(forest, grid, sight, from, to)),
    ...sliced(ROUTE.samples, 3, (from, to) => plantUndergrowth(undergrowth, grid, sight, from, to)),
    ...sliced(ROUTE.samples, 6, (from, to) => grass.growSamples(grid, from, to)),
    () => {
      grass.finish()
      for (const list of Object.values(undergrowth)) list.pack()
      foliageTexture = createFoliageTexture()
    },
    () => {
      grassTexture = createGrassTexture()
    },
  ])

  const light = new LightBake(grid)
  await stage('light', [
    ...sliced(grid.rows, 8, (from, to) => light.bakeRows(from, to)),
    () => {
      worldUniforms.bakedLightMap.value = light.finish(forest)
      for (const list of Object.values(forest)) list.pack()
    },
  ])

  // The signs are painted with the game's own typeface.
  await document.fonts.load("italic 800 40px 'Barlow Condensed'").catch(() => [])
  const road: Chunk[] = []
  const built: Chunk[] = []
  const signs = buildSigns()
  await stage('track', [
    ...sliced(CHUNK_COUNT, 7, (from, to) => {
      for (let chunk = from; chunk < to; chunk++) {
        road.push({ levels: [buildRoadChunk(chunk)] })
        const near = buildRoadsideGround(chunk, true)
        const far = buildRoadsideGround(chunk, false)
        const farthest = buildRoadsideGround(chunk, false, 3)
        if (near && far && farthest) ground.push({ levels: [near, far, farthest] })
        const [first, last] = chunkRange(chunk)
        const frames = framesBetween(first * ROUTE.spacing, last * ROUTE.spacing)
        built.push({
          // Far away, every third frame is enough to follow the road.
          levels: [1, 1, 3].map((every, level) => {
            const builder = new BuiltBuilder()
            const used = frames.filter((_, i) => i % every === 0 || i === frames.length - 1)
            addCurbs(builder, used, level === 0)
            addBarriers(builder, used, level === 0)
            return builder.build()
          }),
        })
      }
    }),
    () => {
      ground.push(...buildPortalGround().map((geometry) => ({ levels: [geometry] })))
      built.push({ levels: [buildBridge()] }, { levels: [buildTunnel()] }, { levels: [signs.posts] })
    },
  ])

  // Effects.tsx reports the last percent, once the first frames are on the screen.
  worldLoading.set(0.99)
  return {
    grid,
    lake,
    ground,
    road,
    built,
    signs: signs.boards,
    signTexture: createSignTexture(),
    forest,
    undergrowth,
    grass,
    foliageTexture: foliageTexture!,
    grassTexture: grassTexture!,
  }
}

let world: Promise<World> | null = null

/** Builds the landscape the first time it is needed, and keeps it. */
export function loadWorld() {
  world ??= build()
  return world
}
