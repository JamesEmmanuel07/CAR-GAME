import { TouchControls } from '../input/TouchControls.tsx'
import { useKeyboardControls } from '../input/useKeyboardControls.ts'
import { GameCanvas } from '../scene/GameCanvas.tsx'

export function App() {
  useKeyboardControls()

  return (
    <>
      <GameCanvas />
      <TouchControls />
    </>
  )
}
