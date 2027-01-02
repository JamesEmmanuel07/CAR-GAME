/** Values for one scenery setting. Distances are in metres from the camera. */
export interface SceneryQuality {
  /** Where terrain drops to a half, a quarter and an eighth of its full detail. */
  terrainDetail: [number, number, number]
  /** Where barriers, curbs and banks drop to their simple shapes. */
  roadsideDetail: [number, number]
  /** Where near tree models change to simpler ones, those to flat cards, and cards disappear. */
  treeNear: number
  treeMiddle: number
  treeFar: number
  /** Most tree cards drawn at once, per species. */
  treeCards: number
  shrubs: number
  grass: number
  /** Surface relief on ground, road and structures. Costs one more texture read per material. */
  surfaceRelief: boolean
  /** Shadows are drawn within this distance to either side of a point ahead of the car. */
  shadowRange: number
}

const SCENERY: Record<'low' | 'medium' | 'high', SceneryQuality> = {
  low: {
    terrainDetail: [40, 180, 450],
    roadsideDetail: [60, 180],
    treeNear: 18,
    treeMiddle: 50,
    treeFar: 850,
    treeCards: 5000,
    shrubs: 40,
    grass: 24,
    surfaceRelief: false,
    shadowRange: 36,
  },
  medium: {
    terrainDetail: [220, 700, 1500],
    roadsideDetail: [230, 700],
    treeNear: 55,
    treeMiddle: 160,
    treeFar: 1700,
    treeCards: 9000,
    shrubs: 90,
    grass: 52,
    surfaceRelief: true,
    shadowRange: 55,
  },
  high: {
    terrainDetail: [450, 1300, 2600],
    roadsideDetail: [360, 1200],
    treeNear: 85,
    treeMiddle: 260,
    treeFar: 2400,
    treeCards: 14000,
    shrubs: 150,
    grass: 75,
    surfaceRelief: true,
    shadowRange: 75,
  },
}

/** Quality of one effect. `off` removes its work completely. */
export type EffectLevel = 'off' | 'low' | 'medium' | 'high'
type Levels<T> = Record<Exclude<EffectLevel, 'off'>, T>

/**
 * What each level of each effect costs. `scale` is a share of the picture's
 * width and height, so half the scale is a quarter of the pixels.
 */
export const EFFECTS = {
  /** Width of the shadow map in texels. Its height is half of that. */
  shadows: {
    low: { mapSize: 1024 },
    medium: { mapSize: 2048 },
    high: { mapSize: 4096 },
  } satisfies Levels<{ mapSize: number }>,
  /** Directions searched around each pixel, and steps along each of them. */
  ambientOcclusion: {
    low: { scale: 0.5, directions: 1, steps: 3 },
    medium: { scale: 0.5, directions: 2, steps: 3 },
    high: { scale: 0.5, directions: 3, steps: 5 },
  } satisfies Levels<{ scale: number; directions: number; steps: number }>,
  /**
   * `planarEvery` and `probeEvery` are the number of frames between updates of
   * the mirrored picture and of one face of the car's surroundings. `planarTrees`
   * also mirrors the trees close to the road, which have the most triangles, and
   * `range` is how far hills and barriers are drawn in reflections, in metres.
   */
  reflections: {
    low: { planarScale: 0.3, planarEvery: 3, planarTrees: false, range: 200, probeSize: 64, probeEvery: 3 },
    medium: { planarScale: 0.4, planarEvery: 2, planarTrees: false, range: 900, probeSize: 96, probeEvery: 2 },
    high: { planarScale: 0.6, planarEvery: 1, planarTrees: true, range: 2500, probeSize: 160, probeEvery: 1 },
  } satisfies Levels<{
    planarScale: number
    planarEvery: number
    planarTrees: boolean
    range: number
    probeSize: number
    probeEvery: number
  }>,
  /** Steps taken along every line of sight, and how far they reach in metres. */
  volumetricLight: {
    low: { scale: 0.25, steps: 8, reach: 70 },
    medium: { scale: 0.35, steps: 12, reach: 90 },
    high: { scale: 0.5, steps: 22, reach: 130 },
  } satisfies Levels<{ scale: number; steps: number; reach: number }>,
  motionBlur: {
    low: { samples: 5 },
    medium: { samples: 8 },
    high: { samples: 14 },
  } satisfies Levels<{ samples: number }>,
  /**
   * Particles alive at once, as the size of the textures that hold them: smoke
   * and dust, then stones, soil and grass. `rate` scales how many are thrown up.
   */
  particles: {
    low: { clouds: [24, 20], chips: [20, 16], rate: 0.45, scale: 0.5 },
    medium: { clouds: [40, 32], chips: [32, 32], rate: 0.75, scale: 0.5 },
    high: { clouds: [64, 48], chips: [64, 40], rate: 1, scale: 0.5 },
  } satisfies Levels<{
    clouds: [number, number]
    chips: [number, number]
    rate: number
    scale: number
  }>,
} as const

/** Central place for settings that trade visual quality against mobile GPU cost. */
export const RENDERING = {
  /**
   * Min/max device pixel ratio for each resolution setting. Phones often report
   * 3 or more; rendering at that density multiplies fragment work for little
   * visible gain.
   */
  dpr: {
    low: 0.7,
    medium: 1,
    high: [1, 1.5] as [number, number],
  },
  /** How much of the landscape is drawn, for each scenery setting. */
  scenery: SCENERY,
  /**
   * Distance from the camera, in metres, at which a car changes to its middle and
   * to its simplest version. The low setting never uses the full one while driving.
   */
  vehicleDetail: {
    low: [3, 30],
    medium: [14, 50],
    high: [25, 90],
  } satisfies Record<string, [number, number]>,
  /** Far enough for the mountains. */
  viewDistance: 9500,
  /** Shadow settings of the flat test track, which has no scenery. */
  shadowMapSize: 1024,
  shadowRange: 14,
  skyColor: '#9fc5e8',
} as const
