import { useState } from 'react'
import { PRESETS, presetOf, SETTING_OPTIONS, settings, type Preset, type Settings } from '../game/settings.ts'
import { bestLap } from '../race/records.ts'
import { useMenuKeys } from './useMenuKeys.ts'

const LABELS: { [K in keyof Settings]: { title: string; help: string } } = {
  resolution: { title: 'Resolution', help: 'Lower runs faster' },
  scenery: { title: 'Scenery', help: 'Lower draws less landscape' },
  shadows: { title: 'Shadows', help: 'Sharpness of moving shadows' },
  ambientOcclusion: { title: 'Ambient shade', help: 'Soft shade in corners and under the car' },
  reflections: { title: 'Reflections', help: 'Surroundings in the paint, road and lake' },
  volumetricLight: { title: 'Sun shafts', help: 'Sunlight caught in the haze' },
  motionBlur: { title: 'Motion blur', help: 'Grows with speed' },
  particles: { title: 'Smoke and dust', help: 'From tyres, ground, crashes and exhaust' },
  leafLight: { title: 'Light through leaves', help: 'Foliage glows against the sun' },
  bloom: { title: 'Bloom', help: 'Glow around the sun and lamps' },
  colourGrading: { title: 'Colour grading', help: 'Warm film look' },
  antialiasing: { title: 'Smooth edges', help: 'MSAA is sharper and slower' },
  touchControls: { title: 'Touch controls', help: 'Auto shows them on touch screens' },
}

function PresetChoice() {
  const current = settings.use(presetOf)
  return (
    <div className="setting" role="group" aria-label="Graphics">
      <div>
        <strong>Graphics</strong>
        <span>{current ? 'Sets everything below' : 'Custom'}</span>
      </div>
      <div className="setting__options">
        {(Object.keys(PRESETS) as Preset[]).map((name) => (
          <button key={name} type="button" aria-pressed={name === current} onClick={() => settings.change(PRESETS[name])}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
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
      <PresetChoice />
      <Choice setting="touchControls" />
      <details className="settings__more">
        <summary>Graphics in detail</summary>
        {(Object.keys(SETTING_OPTIONS) as (keyof Settings)[])
          .filter((key) => key !== 'touchControls')
          .map((key) => (
            <Choice key={key} setting={key} />
          ))}
      </details>
      <ClearBest />
      <div className="actions">
        <button type="button" className="button button--primary" data-primary onClick={onClose}>
          Done
        </button>
      </div>
    </section>
  )
}
