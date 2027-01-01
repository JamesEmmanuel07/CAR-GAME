import { useState } from 'react'
import { SETTING_OPTIONS, settings, type Settings } from '../game/settings.ts'
import { bestLap } from '../race/records.ts'
import { useMenuKeys } from './useMenuKeys.ts'

const LABELS: { [K in keyof Settings]: { title: string; help: string } } = {
  resolution: { title: 'Resolution', help: 'Lower runs faster' },
  scenery: { title: 'Scenery', help: 'Lower draws less landscape' },
  shadows: { title: 'Shadows', help: 'Off runs faster' },
  touchControls: { title: 'Touch controls', help: 'Auto shows them on touch screens' },
}

function Choice<K extends keyof Settings>({ setting }: { setting: K }) {
  const current = settings.use((value) => value[setting])
  const { title, help } = LABELS[setting]
  return (
    <div className="setting" role="group" aria-label={title}>
      <div>
        <strong>{title}</strong>
        <span>{help}</span>
      </div>
      <div className="setting__options">
        {SETTING_OPTIONS[setting].map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === current}
            onClick={() => settings.change({ [setting]: option })}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  )
}

function ClearBest() {
  const hasBest = bestLap.use((record) => record !== null)
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="setting">
      <div>
        <strong>Best lap</strong>
        <span>{hasBest ? 'Deleting it cannot be undone' : 'No lap recorded'}</span>
      </div>
      <div className="setting__options">
        {confirming && hasBest ? (
          <>
            <button type="button" onClick={() => setConfirming(false)}>
              Keep
            </button>
            <button type="button" className="setting__danger" onClick={() => bestLap.clear()}>
              Delete
            </button>
          </>
        ) : (
          <button type="button" disabled={!hasBest} onClick={() => setConfirming(true)}>
            Delete best lap
          </button>
        )}
      </div>
    </div>
  )
}

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const panelRef = useMenuKeys<HTMLElement>()
  return (
    <section className="menu__main settings" ref={panelRef} aria-label="Settings">
      <h2 className="heading">Settings</h2>
      <Choice setting="resolution" />
      <Choice setting="scenery" />
      <Choice setting="shadows" />
      <Choice setting="touchControls" />
      <ClearBest />
      <div className="actions">
        <button type="button" className="button button--primary" data-primary onClick={onClose}>
          Done
        </button>
      </div>
    </section>
  )
}
