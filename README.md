# Car Game

A 3D Android racing game built without a game engine: React, TypeScript, Vite,
Three.js, React Three Fiber and Rapier physics.

**Status:** driving prototype. One placeholder car on a flat test track, with
keyboard and touch controls.

## Controls

| Action          | Keyboard          | Touch        |
| --------------- | ----------------- | ------------ |
| Accelerate      | W / Arrow Up      | ▲            |
| Brake, reverse  | S / Arrow Down    | ▼            |
| Steer           | A D / Arrow keys  | ◀ ▶          |
| Handbrake       | Space             | -            |
| Reset the car   | R                 | Reset        |

Touch buttons appear only on devices with a touch screen.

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
  main.tsx                     React entry point
  app/App.tsx                  Canvas, touch controls and keyboard listener
  config/rendering.ts          Mobile quality settings
  config/physics.ts            Physics timestep and gravity
  scene/GameCanvas.tsx         WebGL renderer
  scene/TestScene.tsx          Puts the car, track, camera and lights together
  scene/Sun.tsx                Sunlight and shadows that follow the car
  input/driveInput.ts          Shared input state for keyboard and touch
  input/useKeyboardControls.ts Key bindings
  input/TouchControls.tsx      On-screen buttons
  vehicle/vehicleConfig.ts     All car tuning values
  vehicle/drivingModel.ts      Speed and steering maths (pure functions)
  vehicle/Vehicle.tsx          Rigid body and controller
  vehicle/CarModel.tsx         Placeholder visuals
  camera/cameraConfig.ts       Chase camera tuning values
  camera/ChaseCamera.tsx       Chase camera
  track/trackConfig.ts         Track size and obstacle positions
  track/trackGeometry.ts       Road and line shapes
  track/TestTrack.tsx          Ground, road, walls and obstacles
  styles/global.css            Full-screen, touch-safe page styles
```

Add a folder only when its first real feature arrives.

## How the car works

Rapier simulates one box-shaped body that rests on the ground without friction.
Before every fixed 1/60 s physics step, `Vehicle.tsx` reads the input and applies
impulses for drive and braking, sideways grip, and turning. Nothing moves the
mesh directly. To change the handling, edit `vehicle/vehicleConfig.ts`.

Pitch and roll are locked until the car has suspension, so ramps and slopes will
not work yet.

To use a detailed car model, replace `CarModel.tsx`. Keep the origin on the
ground at the centre of the car, facing -Z.

## Conventions

- Per-frame work goes in `useFrame` and mutates refs. Do not call React state
  setters every frame.
- Physics code runs in `useBeforePhysicsStep` and uses `PHYSICS.timeStep`. Other
  movement is multiplied by `delta`, so speed does not depend on refresh rate.
- Put settings that affect GPU cost in `config/rendering.ts`.

## Dependency notes

- React is held at 19.3.x because React Three Fiber 9.8 requires React < 19.4.
- Drei and Capacitor are planned but not installed until a feature needs them.
