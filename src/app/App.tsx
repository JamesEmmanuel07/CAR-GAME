import { useEffect } from 'react'
import { game } from '../game/gameState.ts'
import { isInspectScene, isTestScene, isVehicleScene, showStats } from '../game/launchOptions.ts'
import { TouchControls } from '../input/TouchControls.tsx'
import { useKeyboardControls } from '../input/useKeyboardControls.ts'
import { PerformancePanel } from '../performance/PerformancePanel.tsx'
import { GameCanvas } from '../scene/GameCanvas.tsx'
import { GameInterface } from '../ui/GameInterface.tsx'

export function App() {
  useKeyboardControls()

  // Phones switch apps without warning, so stop the clock when the game is hidden.
  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden) game.dispatch({ type: 'pause' })
    }
    document.addEventListener('visibilitychange', pauseWhenHidden)
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden)
  }, [])

  return (
    <>
      <GameCanvas />
      {isTestScene && <TouchControls mode="auto" />}
      {!isTestScene && !isInspectScene && !isVehicleScene && <GameInterface />}
      {showStats && <PerformancePanel />}
    </>
  )
}
