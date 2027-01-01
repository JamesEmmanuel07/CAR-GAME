import { useState } from 'react'
import { worldLoading } from '../environment/loading.ts'
import { game } from '../game/gameState.ts'
import { IDENTITY } from '../game/identity.ts'
import { bestLap } from '../race/records.ts'
import { CHECKPOINTS, ROUTE } from '../track/route.ts'
import { PLAYER_CAR } from '../vehicle/playerCar.ts'
import { CIRCUIT_OUTLINE } from './circuitOutline.ts'
import { formatTime } from './format.ts'
import { SettingsPanel } from './SettingsPanel.tsx'
import { useMenuKeys } from './useMenuKeys.ts'

const WATTS_PER_HORSEPOWER = 735.5
const DRIVE = { front: 'Front-wheel drive', rear: 'Rear-wheel drive', all: 'All-wheel drive' }

function CarFacts() {
  const { name, powertrain, mass, reference } = PLAYER_CAR.spec
  return (
    <section className="car-facts" aria-label="Your car">
      <h2>{name}</h2>
      <dl>
        <div>
          <dt>Power</dt>
          <dd>
            {Math.round(powertrain.power / WATTS_PER_HORSEPOWER)} <small>hp</small>
          </dd>
        </div>
        <div>
          <dt>Top speed</dt>
          <dd>
            {Math.round(powertrain.topSpeed * 3.6)} <small>km/h</small>
          </dd>
        </div>
        {reference && (
          <div>
            <dt>0–100 km/h</dt>
            <dd>
              {reference.zeroTo100.toFixed(1)} <small>s</small>
            </dd>
          </div>
        )}
        <div>
          <dt>Weight with driver</dt>
          <dd>
            {mass.toLocaleString('en')} <small>kg</small>
          </dd>
        </div>
      </dl>
      <p>{DRIVE[powertrain.drivenWheels]}</p>
    </section>
  )
}

/** Starts the race once the landscape has been built, and shows progress until then. */
function PlayButton() {
  const percent = worldLoading.use((share) => Math.floor(share * 100))
  const ready = percent >= 100
  return (
    <button
      type="button"
      className="button button--primary"
      data-primary
      // Still focusable while loading, so that Enter works as soon as it is ready.
      aria-disabled={!ready}
      onClick={() => ready && game.dispatch({ type: 'start' })}
    >
      {ready ? 'Play' : `Loading ${percent}%`}
    </button>
  )
}

function Home({ onSettings }: { onSettings: () => void }) {
  const best = bestLap.use((record) => record)
  const menuRef = useMenuKeys<HTMLDivElement>()

  return (
    <div className="menu__main" ref={menuRef}>
      <h1 className="title">
        <span>{IDENTITY.title[0]}</span>
        <span>{IDENTITY.title[1]}</span>
      </h1>
      <p className="menu__circuit">
        {IDENTITY.circuit}, {(ROUTE.length / 1000).toFixed(1)} km, {CHECKPOINTS.length} checkpoints
      </p>
      <div className="menu__best">
        <span>Best lap</span>
        <strong>{best ? formatTime(best.time) : 'Not set yet'}</strong>
      </div>
      <nav className="actions">
        <PlayButton />
        <button type="button" className="button" onClick={onSettings}>
          Settings
        </button>
      </nav>
    </div>
  )
}

export function MainMenu() {
  const [showSettings, setShowSettings] = useState(false)

  return (
    <main className="menu">
      {showSettings ? (
        <SettingsPanel onClose={() => setShowSettings(false)} />
      ) : (
        <Home onSettings={() => setShowSettings(true)} />
      )}
      {!showSettings && (
        <aside className="menu__side">
          <svg className="menu__map" viewBox={CIRCUIT_OUTLINE.viewBox} aria-hidden="true">
            <path d={CIRCUIT_OUTLINE.path} pathLength={1} />
          </svg>
          <CarFacts />
        </aside>
      )}
    </main>
  )
}
