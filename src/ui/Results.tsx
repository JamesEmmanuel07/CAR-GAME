import { game, type RaceResult } from '../game/gameState.ts'
import { CHECKPOINTS } from '../track/route.ts'
import { formatDelta, formatTime } from './format.ts'
import { useMenuKeys } from './useMenuKeys.ts'

export function Results({ result }: { result: RaceResult }) {
  const menuRef = useMenuKeys<HTMLElement>()
  const { time, previousBest, isRecord, checkpoints } = result
  const difference = previousBest === null ? null : time - previousBest

  return (
    <div className="overlay overlay--results" role="dialog" aria-modal="true" aria-label="Results">
      <section className="menu__main results" ref={menuRef}>
        <h2 className="heading" data-record={isRecord}>
          {isRecord ? 'New best lap' : 'Lap complete'}
        </h2>
        <strong className="results__time">{formatTime(time)}</strong>
        <dl className="results__facts">
          <div>
            <dt>{isRecord && previousBest !== null ? 'Previous best' : 'Best lap'}</dt>
            <dd>{formatTime(previousBest ?? time)}</dd>
          </div>
          <div>
            <dt>Difference</dt>
            <dd data-faster={difference === null ? undefined : difference < 0}>
              {difference === null ? 'First lap' : formatDelta(difference)}
            </dd>
          </div>
          <div>
            <dt>Checkpoints</dt>
            <dd>
              {checkpoints}/{CHECKPOINTS.length}
            </dd>
          </div>
        </dl>
        <nav className="actions">
          <button
            type="button"
            className="button button--primary"
            data-primary
            onClick={() => game.dispatch({ type: 'restart' })}
          >
            Race again
          </button>
          <button type="button" className="button" onClick={() => game.dispatch({ type: 'menu' })}>
            Main menu
          </button>
        </nav>
      </section>
    </div>
  )
}
