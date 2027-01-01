# Car Game

A 3D Android racing game built without a game engine: React, TypeScript, Vite,
Three.js and React Three Fiber.

**Status:** foundation only. The app shows a test scene (a rotating box on a
ground plane); there is no gameplay yet.

## Requirements

- Node.js 20.19+ or 22.12+ for web development
- Node.js 24+ once Capacitor is added (required by the Capacitor 9 CLI)

## Commands

| Command             | Purpose                                                    |
| ------------------- | ---------------------------------------------------------- |
| `npm install`       | Install dependencies                                       |
| `npm run dev`       | Start the dev server at http://localhost:5173              |
| `npm run dev:lan`   | Same, reachable from a phone on the same Wi-Fi network     |
| `npm run typecheck` | Type-check                                                 |
| `npm run lint`      | Lint with oxlint                                           |
| `npm run build`     | Type-check and create a production build in `dist/`        |
| `npm run preview`   | Serve the production build locally                         |

## Structure

```
src/
  main.tsx              React entry point
  app/App.tsx           Top-level composition (canvas now, UI overlays later)
  config/rendering.ts   Mobile quality settings
  scene/GameCanvas.tsx  WebGL renderer and camera
  scene/TestScene.tsx   Temporary test content
  styles/global.css     Full-screen, touch-safe page styles
```

Add a folder only when its first real feature arrives (for example `vehicle/`,
`track/`, `input/`, `ui/`).

## Conventions

- Per-frame work goes in `useFrame` and mutates refs. Do not call React state
  setters every frame.
- Multiply movement by `delta` so speed does not depend on refresh rate.
- Put settings that affect GPU cost in `config/rendering.ts`.

## Dependency notes

- React is held at 19.3.x because React Three Fiber 9.8 requires React < 19.4.
- Rapier, Drei and Capacitor are planned but not installed until a feature
  needs them.
