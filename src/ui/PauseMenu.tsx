import { useState } from 'react'
import { game } from '../game/gameState.ts'
import { SettingsPanel } from './SettingsPanel.tsx'
import { useMenuKeys } from './useMenuKeys.ts'

function PauseActions({ onSettings }: { onSettings: () => void }) {
  const menuRef = useMenuKeys<HTMLElement>()
  return (
    <section className="menu__main" ref={menuRef}>
      <h2 className="heading">Paused</h2>
      <nav className="actions actions--column">
        <button
          type="button"
          className="button button--primary"
          data-primary
          onClick={() => game.dispatch({ type: 'resume' })}
        >
          Resume
        </button>
        <button type="button" className="button" onClick={() => game.dispatch({ type: 'restart' })}>
          Restart
        </button>
        <button type="button" className="button" onClick={onSettings}>
          Settings
        </button>
        <button type="button" className="button" onClick={() => game.dispatch({ type: 'menu' })}>
          Main menu
        </button>
      </nav>
    </section>
  )
}

export function PauseMenu() {
  const [showSettings, setShowSettings] = useState(false)
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Paused">
      {showSettings ? (
        <SettingsPanel onClose={() => setShowSettings(false)} />
      ) : (
        <PauseActions onSettings={() => setShowSettings(true)} />
      )}
    </div>
  )
}
