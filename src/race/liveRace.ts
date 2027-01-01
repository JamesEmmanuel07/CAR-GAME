/**
 * Values that change every physics step. The HUD reads them on each animation
 * frame and writes straight to the page, so React does not render at 60 fps.
 */
export const liveRace = {
  /** Seconds since GO. */
  elapsed: 0,
  /** Share of the lap completed, from 0 to 1. */
  progress: 0,
  wrongWay: false,
  /** km/h, never negative. */
  speedKmh: 0,
  /** 1 and up, 0 for neutral, -1 for reverse. */
  gear: 0,
  /** Engine speed as a share of the red line. */
  revs: 0,
}
