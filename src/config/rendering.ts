/** Central place for settings that trade visual quality against mobile GPU cost. */
export const RENDERING = {
  /**
   * Min/max device pixel ratio. Phones often report 3 or more; rendering at
   * that density multiplies fragment work for little visible gain.
   */
  dpr: [1, 1.5] as [number, number],
  shadowMapSize: 1024,
  /** Shadows are drawn within this many metres of the car. */
  shadowRange: 14,
  skyColor: '#9fc5e8',
} as const
