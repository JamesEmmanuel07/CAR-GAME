/** 83.4567 becomes "1:23.456". Milliseconds are cut, not rounded, as in motorsport timing. */
export function formatTime(seconds: number) {
  // The small addition undoes floating-point error such as 1.9999999 for 2.
  const total = Math.floor(seconds * 1000 + 1e-4)
  const minutes = Math.floor(total / 60_000)
  const rest = total % 60_000
  const wholeSeconds = String(Math.floor(rest / 1000)).padStart(2, '0')
  return `${minutes}:${wholeSeconds}.${String(rest % 1000).padStart(3, '0')}`
}

/** A time difference with its sign: "-0.412", "+1.003" or "+1:02.500". */
export function formatDelta(seconds: number) {
  const size = Math.abs(seconds)
  const text = size >= 60 ? formatTime(size) : (Math.floor(size * 1000 + 1e-4) / 1000).toFixed(3)
  return `${seconds < 0 ? '−' : '+'}${text}`
}

export function formatGear(gear: number) {
  if (gear === 0) return 'N'
  return gear < 0 ? 'R' : String(gear)
}
