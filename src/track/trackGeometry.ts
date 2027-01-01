import { Path, Shape } from 'three'
import { TRACK } from './trackConfig.ts'

const HALF_STRAIGHT = TRACK.straightLength / 2

function traceOval<T extends Path>(path: T, radius: number): T {
  path.moveTo(radius, -HALF_STRAIGHT)
  path.lineTo(radius, HALF_STRAIGHT)
  path.absarc(0, HALF_STRAIGHT, radius, 0, Math.PI, false)
  path.lineTo(-radius, -HALF_STRAIGHT)
  path.absarc(0, -HALF_STRAIGHT, radius, Math.PI, Math.PI * 2, false)
  return path
}

/** A flat oval band between two distances from the track's centre axis. */
export function ovalBand(innerRadius: number, outerRadius: number) {
  const shape = traceOval(new Shape(), outerRadius)
  shape.holes.push(traceOval(new Path(), innerRadius))
  return shape
}

/** Centre line dashes, built as shapes so they can share one geometry and draw call. */
export function centerDashes() {
  const radius = TRACK.cornerRadius
  const cornerLength = Math.PI * radius
  const lapLength = 2 * (TRACK.straightLength + cornerLength)
  const count = Math.round(lapLength / (TRACK.dashLength + TRACK.dashGap))

  return Array.from({ length: count }, (_, index) => {
    const distance = (index * lapLength) / count
    const secondHalf = distance >= lapLength / 2
    const along = secondHalf ? distance - lapLength / 2 : distance

    // Position and heading on the first half of the lap; the second half is its mirror image.
    let x: number = radius
    let y = along - HALF_STRAIGHT
    let angle = 0
    if (along > TRACK.straightLength) {
      angle = (along - TRACK.straightLength) / radius
      x = Math.cos(angle) * radius
      y = HALF_STRAIGHT + Math.sin(angle) * radius
    }
    const mirror = secondHalf ? -1 : 1
    const alongX = (-Math.sin(angle) * TRACK.dashLength) / 2
    const alongY = (Math.cos(angle) * TRACK.dashLength) / 2
    const acrossX = (Math.cos(angle) * TRACK.dashWidth) / 2
    const acrossY = (Math.sin(angle) * TRACK.dashWidth) / 2

    const shape = new Shape()
    shape.moveTo(mirror * (x - alongX + acrossX), mirror * (y - alongY + acrossY))
    shape.lineTo(mirror * (x + alongX + acrossX), mirror * (y + alongY + acrossY))
    shape.lineTo(mirror * (x + alongX - acrossX), mirror * (y + alongY - acrossY))
    shape.lineTo(mirror * (x - alongX - acrossX), mirror * (y - alongY - acrossY))
    shape.closePath()
    return shape
  })
}
