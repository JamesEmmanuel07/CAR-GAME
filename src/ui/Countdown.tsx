import { game } from '../game/gameState.ts'

/** The start lights and number. It stays mounted after GO so that GO plays only once. */
export function Countdown() {
  const count = game.use((state) => state.count)
  const started = game.use((state) => state.phase === 'racing' || state.resumeTo === 'racing')
  const lit = started ? 0 : 4 - count

  return (
    <div className="countdown" data-started={started} role="status">
      <div className="countdown__lights" aria-hidden="true">
        {[1, 2, 3].map((light) => (
          <i key={light} data-lit={light <= lit} />
        ))}
      </div>
      <strong key={started ? 'go' : count}>{started ? 'GO' : count}</strong>
    </div>
  )
}
