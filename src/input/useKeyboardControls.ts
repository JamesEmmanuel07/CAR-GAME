import { useEffect } from 'react'
import { game, isOnTrack } from '../game/gameState.ts'
import { isTestScene } from '../game/launchOptions.ts'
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
const PAUSE_KEYS = ['Escape', 'KeyP']

/** In menus, the same keys must still move focus and press buttons. */
const isDriving = () => isTestScene || isOnTrack(game.get().phase)

export function useKeyboardControls() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Leave browser shortcuts such as Ctrl+R alone.
      if (event.ctrlKey || event.metaKey || event.altKey) return

      if (PAUSE_KEYS.includes(event.code) && !event.repeat) {
        game.dispatch({ type: game.get().phase === 'paused' ? 'resume' : 'pause' })
        return
      }
      if (!isDriving()) return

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
    // Nothing held before a menu opened may still be held after it closes.
    const unsubscribe = game.subscribe(() => {
      if (!isDriving()) releaseAll()
    })

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', releaseAll)
    document.addEventListener('visibilitychange', releaseAll)
    return () => {
      unsubscribe()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseAll)
      document.removeEventListener('visibilitychange', releaseAll)
      releaseAll()
    }
  }, [])
}
