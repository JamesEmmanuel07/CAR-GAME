import { useEffect } from 'react'
import { driveInput, type DriveAction } from './driveInput.ts'

/** Physical key codes, so WASD keeps its position on non-QWERTY layouts. */
const KEY_ACTIONS: Partial<Record<string, DriveAction>> = {
  KeyW: 'throttle',
  ArrowUp: 'throttle',
  KeyS: 'brake',
  ArrowDown: 'brake',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'handbrake',
}
const RESET_KEY = 'KeyR'

export function useKeyboardControls() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Leave browser shortcuts such as Ctrl+R alone.
      if (event.ctrlKey || event.metaKey || event.altKey) return

      const action = KEY_ACTIONS[event.code]
      if (action) {
        event.preventDefault()
        driveInput.press(action, event.code)
      } else if (event.code === RESET_KEY && !event.repeat) {
        driveInput.requestReset()
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      const action = KEY_ACTIONS[event.code]
      if (action) driveInput.release(action, event.code)
    }
    // Key-up events are lost while the page is in the background.
    const releaseAll = () => driveInput.releaseAll()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', releaseAll)
    document.addEventListener('visibilitychange', releaseAll)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseAll)
      document.removeEventListener('visibilitychange', releaseAll)
      releaseAll()
    }
  }, [])
}
