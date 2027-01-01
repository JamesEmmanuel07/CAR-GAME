import { useEffect, useRef } from 'react'
import { game } from '../game/gameState.ts'
import { liveRace } from '../race/liveRace.ts'
import { formatDelta, formatGear, formatTime } from './format.ts'

/** Writes text only when it changes, so unchanged values cost nothing. */
function setText(element: HTMLElement | null, text: string) {
  if (element && element.textContent !== text) element.textContent = text
}

function CheckpointNotice() {
  const notice = game.use((state) => state.checkpoint)
  if (!notice) return null
  const { number, total, time, delta } = notice
  return (
    // The key restarts the animation for each checkpoint.
    <div className="checkpoint" key={number} role="status">
      <span>
        Checkpoint {number}/{total}
      </span>
      <strong>{formatTime(time)}</strong>
      {delta !== null && <em data-faster={delta < 0}>{formatDelta(delta)}</em>}
    </div>
  )
}

export function Hud() {
  const timer = useRef<HTMLElement>(null)
  const percent = useRef<HTMLElement>(null)
  const bar = useRef<HTMLElement>(null)
  const speed = useRef<HTMLElement>(null)
  const gear = useRef<HTMLElement>(null)
  const revs = useRef<HTMLDivElement>(null)
  const wrongWay = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = requestAnimationFrame(update)
      setText(timer.current, formatTime(liveRace.elapsed))
      setText(percent.current, `${Math.floor(liveRace.progress * 100)}%`)
      setText(speed.current, String(Math.round(liveRace.speedKmh)))
      setText(gear.current, formatGear(liveRace.gear))
      if (bar.current) bar.current.style.transform = `scaleX(${liveRace.progress.toFixed(4)})`
      if (revs.current) {
        revs.current.style.setProperty('--revs', liveRace.revs.toFixed(3))
        revs.current.dataset.shift = String(liveRace.revs > 0.88)
      }
      if (wrongWay.current) wrongWay.current.hidden = !liveRace.wrongWay
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <div className="hud">
      <div className="hud__timing">
        <strong ref={timer} className="hud__timer" role="timer" />
        <div className="hud__progress">
          <i>
            <b ref={bar} />
          </i>
          <span ref={percent} />
        </div>
      </div>

      <button
        type="button"
        className="hud__pause"
        aria-label="Pause"
        tabIndex={-1}
        onClick={() => game.dispatch({ type: 'pause' })}
      >
        <i />
        <i />
      </button>

      <CheckpointNotice />
      <div className="wrong-way" ref={wrongWay} role="alert" hidden>
        Wrong way
      </div>

      <div className="speedo">
        <div className="speedo__revs" ref={revs} aria-hidden="true" />
        <div className="speedo__row">
          <strong ref={speed} className="speedo__speed" />
          <div>
            <b ref={gear} className="speedo__gear" />
            <span>km/h</span>
          </div>
        </div>
      </div>
    </div>
  )
}
