import type { PointerEvent, SyntheticEvent } from 'react'
import type { Settings } from '../game/settings.ts'
import { driveInput, type DriveAction } from './driveInput.ts'
import './TouchControls.css'

const preventDefault = (event: SyntheticEvent) => event.preventDefault()

interface HoldButtonProps {
  action: DriveAction
  label: string
  symbol: string
}

/** Holds its action until the finger lifts, even if the finger slides off the button. */
function HoldButton({ action, label, symbol }: HoldButtonProps) {
  const press = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    event.currentTarget.dataset.held = 'true'
    driveInput.press(action, `pointer-${event.pointerId}`)
  }
  // Fires after pointer up and pointer cancel, so it covers every way a hold can end.
  const release = (event: PointerEvent<HTMLButtonElement>) => {
    delete event.currentTarget.dataset.held
    driveInput.release(action, `pointer-${event.pointerId}`)
  }

  return (
    <button
      type="button"
      className={`touch-button touch-button--${action}`}
      aria-label={label}
      tabIndex={-1}
      onPointerDown={press}
      onLostPointerCapture={release}
    >
      {symbol}
    </button>
  )
}

interface TouchControlsProps {
  /** `auto` shows them only on devices with a touch screen; see TouchControls.css. */
  mode: Settings['touchControls']
}

export function TouchControls({ mode }: TouchControlsProps) {
  return (
    <div className="touch-controls" data-mode={mode} onContextMenu={preventDefault}>
      <button
        type="button"
        className="touch-button touch-button--reset"
        tabIndex={-1}
        onPointerDown={() => driveInput.requestReset()}
      >
        Reset
      </button>
      <div className="touch-controls__group">
        <HoldButton action="left" label="Steer left" symbol="◀" />
        <HoldButton action="right" label="Steer right" symbol="▶" />
      </div>
      <div className="touch-controls__group">
        <HoldButton action="brake" label="Brake or reverse" symbol="▼" />
        <HoldButton action="throttle" label="Accelerate" symbol="▲" />
      </div>
    </div>
  )
}
