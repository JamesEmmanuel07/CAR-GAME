# Car Game

A 3D Android racing game built without a game engine: React, TypeScript, Vite,
Three.js, React Three Fiber and Rapier physics.

**Status:** a complete time trial. One car on a closed 11.6 km circuit, with a
menu, countdown, timing, checkpoints, results and a saved best lap, in a
procedural mountain landscape at golden hour. The detailed car is still to come.

| Address          | Purpose                                                             |
| ---------------- | ------------------------------------------------------------------- |
| `?scene=test`    | Flat test track                                                     |
| `?scene=inspect` | Free camera for looking at the landscape, see below                 |
| `?stats`         | Frame rate, draw calls, triangles and memory. Click to start again  |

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
  scene/InspectScene.tsx       Free camera for looking at the landscape
  scene/Sun.tsx                Sunlight and shadows of the test track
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
  track/routeFrame.ts          Position and direction at any distance, for building along the road
  track/roadGeometry.ts        Visible asphalt
  track/racingLine.ts          Where tyres darken the road
  track/roadside/              Curbs, drains, verges, runoff, barriers and signs
  track/structures/            Bridge and tunnel
  track/TrackSurfaces.tsx      Everything visible on and beside the road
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
  environment/environmentConfig.ts  Sun, sky, fog, lake and size of the landscape
  environment/world.ts         Builds the landscape once, in small steps
  environment/ChunkBatch.ts    Draws many pieces at once, each with its own detail level
  environment/terrain/         Heights, ground cover and terrain pieces
  environment/vegetation/      Placement, models, textures and drawing of plants and rocks
  environment/materials/       Surface textures and shaders
  environment/lighting/        Sky, haze, sun, baked light and tunnel exposure
  performance/                 Measurements shown by `?stats`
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

## How the landscape works

Everything is generated when the page loads; there are no image or model files.
`world.ts` builds it in short steps, so the page keeps responding, and the menu
shows the progress.

- **Terrain.** `heightField.ts` gives the height anywhere: noise for hills and
  ridged noise for mountains, blended to the exact edge of the road. Nothing in
  it affects physics, which only uses the road and its barriers.
- **Ground cover** is decided in `groundCover.ts` and used by both the ground
  material and the trees, so the forest floor lies under the forest.
- **Trees** are detailed models near the camera, simple models further away, and
  then cards with pictures of the detailed model, which are taken at start-up.
  Only plants in view are sent to the graphics card.
- **Sight lines.** `clearance.ts` keeps trees out of the view across corners.
- **Light.** Shadows near the car are real-time. Further away they come from a
  map that is baked at start-up. The sky, haze and ambient light share one
  function in `atmosphere.ts`.

The player's Scenery setting picks `low`, `medium` or `high` in
`config/rendering.ts`.

### Looking at the landscape

Open `?scene=inspect&stats`. W and S move along the road, A and D across it, Q
and E change the height, Shift moves faster, Page Up and Page Down jump 250 m,
and dragging looks around. To start somewhere else, add `at` (metres from the
start), `offset`, `height`, `turn` or `tilt`. The tunnel is at 3600 and the
bridge at 7850: `?scene=inspect&at=7900&offset=-90&height=12&turn=-60`.

### Reserved for later

Ambient occlusion, subsurface scattering, planar reflections, particles,
volumetric light, motion blur, colour grading and bloom are not built. The
`effects` switches in `config/rendering.ts` are placeholders for them, all off,
and nothing reads them yet.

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
