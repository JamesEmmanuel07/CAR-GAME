import { game, isOnTrack } from '../game/gameState.ts'
import { settings } from '../game/settings.ts'
import { TouchControls } from '../input/TouchControls.tsx'
import { Countdown } from './Countdown.tsx'
import { Hud } from './Hud.tsx'
import { MainMenu } from './MainMenu.tsx'
import { PauseMenu } from './PauseMenu.tsx'
import { Results } from './Results.tsx'
import './interface.css'

/** Chooses what to show on top of the 3D view for each phase of the game. */
export function GameInterface() {
  const phase = game.use((state) => state.phase)
  const attempt = game.use((state) => state.attempt)
  const result = game.use((state) => state.result)
  const touchControls = settings.use((value) => value.touchControls)

  return (
    <div className="interface" data-phase={phase}>
      {phase === 'menu' && <MainMenu />}
      {(isOnTrack(phase) || phase === 'paused') && (
        // Kept through a pause, and rebuilt for every attempt.
        <div
          className="race-layer"
          key={attempt}
          data-touch={touchControls}
          inert={phase === 'paused'}
        >
          <Hud />
          <Countdown />
        </div>
      )}
      {isOnTrack(phase) && <TouchControls mode={touchControls} />}
      {phase === 'paused' && <PauseMenu />}
      {phase === 'finished' && result && <Results result={result} />}
    </div>
  )
}
