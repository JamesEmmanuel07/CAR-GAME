# Car Game

A 3D Android racing game built without a game engine: React, TypeScript, Vite,
Three.js, React Three Fiber and Rapier physics.

**Status:** a complete time trial. One car on a closed 11.6 km circuit, with a
menu, countdown, timing, checkpoints, results and a saved best lap. The scenery
and detailed car are still to come. The flat test track is at `?scene=test`.

## Controls

| Action          | Keyboard          | Touch        |
| --------------- | ----------------- | ------------ |
| Accelerate      | W / Arrow Up      | ▲            |
| Brake, reverse  | S / Arrow Down    | ▼            |
| Steer           | A D / Arrow keys  | ◀ ▶          |
| Handbrake       | Space             | -            |
| Back to last checkpoint | R         | Reset        |
| Pause, resume   | Esc or P          | Pause button |
| Menus           | Arrow keys, Enter | Tap          |

Touch buttons appear only on devices with a touch screen, unless changed in the
settings.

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
  scene/RaceScene.tsx          Puts the circuit, car, race rules and camera together
  scene/TestScene.tsx          Flat test track for checking handling
  scene/Sun.tsx                Sunlight and shadows that follow the car
  input/driveInput.ts          Shared input state for keyboard and touch
  input/useKeyboardControls.ts Key bindings
  input/TouchControls.tsx      On-screen buttons
  vehicle/vehicleSpec.ts       What a car's data sheet contains
  vehicle/specs/               One file per car
  vehicle/playerCar.ts         Which car is driven
  vehicle/vehicleConfig.ts     Turns a spec into physics values; shared assists
  vehicle/drivingModel.ts      Speed and steering maths (pure functions)
  vehicle/gearbox.ts           Gear and engine speed shown in the HUD
  vehicle/VehicleController.ts Suspension, drive, grip and steering forces
  vehicle/Vehicle.tsx          Rigid body and input
  vehicle/CarModel.tsx         Placeholder visuals
  camera/                      Chase and menu cameras and their tuning values
  track/routeDefinition.ts     The circuit design: corners, heights, structures
  track/route.ts               Route samples that everything else is built from
  track/circuitGeometry.ts     Visible road, curbs, runoff and barriers
  track/trackCollision.ts      Physics road surface and barriers
  track/surfaces.ts            Grip of asphalt, verge and gravel
  track/Circuit.tsx            The circuit in the scene
  track/TestTrack.tsx          Flat test track (with trackConfig, trackGeometry)
  game/gameState.ts            Phases of the game and the allowed transitions
  game/settings.ts             Player settings, saved in the browser
  game/identity.ts             Names shown in the interface
  race/RaceSession.ts          Countdown, timer, resets and finish for each attempt
  race/records.ts              Best lap, saved in the browser
  race/liveRace.ts             Values the HUD reads every frame
  race/RouteTracker.ts         Finds the car's position along the route
  race/TimeTrial.ts            Timer and ordered checkpoints
  race/RaceDirector.tsx        Passes the car's position to the session
  ui/                          Menu, HUD, countdown, pause, results and styles
  styles/global.css            Full-screen, touch-safe page styles
```

Add a folder only when its first real feature arrives.

## How the car works

Rapier simulates one rigid body. Before every fixed 1/60 s physics step,
`VehicleController` casts a ray down from each wheel for the suspension, then
applies impulses for drive, braking, sideways grip and steering. Nothing moves
the mesh directly.

Speed comes from engine power, air drag, rolling resistance and tyre grip, so
each car reaches its own top speed.

### Adding a car

1. Copy `vehicle/specs/lightRoadster.ts` and fill in the new car's data sheet.
2. Fit `usablePower` and `dragArea` until the simulated times match `reference`.
3. Select it in `vehicle/playerCar.ts`.

## How a race works

`gameState.ts` holds one phase at a time: `menu`, `countdown`, `racing`,
`paused` or `finished`. It changes only through `game.dispatch`, which ignores
actions that the current phase does not allow.

The countdown and timer count physics steps, so they stop exactly with the
physics when the game is paused. Checkpoints count only in order and only when
driven through forwards. The best lap is stored per car and per route version.

## Changing the circuit

Edit the corner list in `track/routeDefinition.ts` and raise `ROUTE_VERSION`.
Road, collision, barriers, runoff and checkpoints are all rebuilt from it.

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
