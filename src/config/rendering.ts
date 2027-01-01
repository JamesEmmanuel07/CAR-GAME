/** Values for one scenery setting. Distances are in metres from the camera. */
export interface SceneryQuality {
  /** Where terrain drops to half and to a quarter of its full detail. */
  terrainDetail: [number, number]
  /** Where barriers, curbs and banks drop to their simple shapes. */
  roadsideDetail: number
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
  shadowMapSize: number
  /** Reserved for the M5 effects, which will read their settings from here. */
  effects: {
    ambientOcclusion: boolean
    planarReflections: boolean
    volumetricLight: boolean
    bloom: boolean
    motionBlur: boolean
    particles: boolean
  }
}

const NO_EFFECTS = {
  ambientOcclusion: false,
  planarReflections: false,
  volumetricLight: false,
  bloom: false,
  motionBlur: false,
  particles: false,
}

const SCENERY: Record<'low' | 'medium' | 'high', SceneryQuality> = {
  low: {
    terrainDetail: [110, 400],
    roadsideDetail: 110,
    treeNear: 26,
    treeMiddle: 78,
    treeFar: 1000,
    treeCards: 5000,
    shrubs: 55,
    grass: 34,
    surfaceRelief: false,
    shadowRange: 36,
    shadowMapSize: 1024,
    effects: NO_EFFECTS,
  },
  medium: {
    terrainDetail: [300, 900],
    roadsideDetail: 230,
    treeNear: 55,
    treeMiddle: 160,
    treeFar: 1700,
    treeCards: 9000,
    shrubs: 90,
    grass: 52,
    surfaceRelief: true,
    shadowRange: 55,
    shadowMapSize: 2048,
    effects: NO_EFFECTS,
  },
  high: {
    terrainDetail: [500, 1400],
    roadsideDetail: 360,
    treeNear: 85,
    treeMiddle: 260,
    treeFar: 2400,
    treeCards: 14000,
    shrubs: 150,
    grass: 75,
    surfaceRelief: true,
    shadowRange: 75,
    shadowMapSize: 2048,
    effects: NO_EFFECTS,
  },
}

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
  /** Far enough for the mountains. */
  viewDistance: 9500,
  /** Shadow settings of the flat test track, which has no scenery. */
  shadowMapSize: 1024,
  shadowRange: 14,
  skyColor: '#9fc5e8',
} as const
