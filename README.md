# Car Game

A 3D Android racing game built without a game engine: React, TypeScript, Vite,
Three.js, React Three Fiber and Rapier physics.

**Status:** a complete time trial. One car on a closed 11.6 km circuit, with a
menu, countdown, timing, checkpoints, results and a saved best lap, in a
procedural mountain landscape at golden hour. The car is a 2024 Mercedes-Benz
C 300 sedan (W206) with the AMG Line.

| Address          | Purpose                                                             |
| ---------------- | ------------------------------------------------------------------- |
| `?scene=test`    | Flat test track                                                     |
| `?scene=inspect` | Free camera for looking at the landscape, see below                 |
| `?scene=car`     | The car on its own, see below                                       |
| `?stats`         | Frame rate, draw calls, triangles, memory and particles. Click to start again |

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
  config/rendering.ts          What each level of scenery and effects costs
  config/physics.ts            Physics timestep and gravity
  scene/GameCanvas.tsx         WebGL renderer
  scene/RaceScene.tsx          Puts the circuit, car, race rules and camera together
  scene/TestScene.tsx          Flat test track for checking handling
  scene/InspectScene.tsx       Free camera for looking at the landscape
  scene/VehicleScene.tsx       The car on its own
  scene/Sun.tsx                Sunlight and shadows of the test track
  input/driveInput.ts          Shared input state for keyboard and touch
  input/useKeyboardControls.ts Key bindings
  input/TouchControls.tsx      On-screen buttons
  vehicle/vehicleSpec.ts       What a car's data sheet contains
  vehicle/specs/               One file per car
  vehicle/playerCar.ts         Which car is driven
  vehicle/vehicleConfig.ts     Turns a spec into physics values; shared assists
  vehicle/drivingModel.ts      Speed and steering maths (pure functions)
  vehicle/gearbox.ts           Torque, gear changes and engine speed
  vehicle/VehicleController.ts Suspension, drive, grip and steering forces
  vehicle/Vehicle.tsx          Rigid body and input
  vehicle/wheelContact.ts      Slip, load and ground under each wheel, for effects
  vehicle/visual/              The car as it is drawn: model, materials, lamps, wheels
  vehicle/visual/cars/         One file per car model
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
  track/surfaces.ts            Grip and material of asphalt, verge and gravel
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
  effects/Effects.tsx          Takes over drawing and connects everything below
  effects/RenderPipeline.ts    The passes of one frame, in order
  effects/Reflections.ts       Mirrors of the road, lake and car, and the surroundings of the car
  effects/shaders/             Ambient occlusion, light shafts, bloom, motion blur, grading
  effects/particles/           Smoke, dust and debris
  performance/                 Measurements shown by `?stats`
  race/RouteTracker.ts         Finds the car's position along the route
  race/TimeTrial.ts            Timer and ordered checkpoints
  race/RaceDirector.tsx        Passes the car's position to the session
  ui/                          Menu, HUD, countdown, pause, results and styles
  styles/global.css            Full-screen, touch-safe page styles
public/vehicles/               Finished car models
tools/vehicles/                Scripts that build the car models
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

1. Copy `vehicle/specs/mercedesC300.ts` and fill in the new car's data sheet.
   State which values are published and which are estimated.
2. Fit `efficiency` and the estimated values until the simulated times match `reference`.
3. Put its model in `public/vehicles/` and describe it in `vehicle/visual/cars/`.
4. Select both in `vehicle/playerCar.ts`.

The physics never reads the model, and the model never affects the physics.

### The car model

The model is a GLB file in metres, with its origin on the ground at the centre of
the car, facing -Z. `VehicleRig.ts` looks for these parts, each in three levels of
detail (`_LOD0` to `_LOD2`): `Body`, `Interior`, `SteeringWheel`, and a right-hand
wheel split into the parts that spin and those that only steer. `Shadow` is a
simple outline that casts the shadow. Material names such as `paint`, `glass` or
`tyre` select the materials in `visual/materials.ts`, and names of lamps make
them switch on.

`tools/vehicles/build.sh c300-w206` rebuilds the model. Its
[README](tools/vehicles/c300-w206/README.md) explains how it was made.

Open `?scene=car` to look at it. Drag to look around and scroll to move closer. W
rolls the wheels, A and D steer, B brakes, R selects reverse, Q and E indicate, L
switches the headlights and C looks from the driver's seat. To start from another
side, add `turn`, `tilt`, `distance`, `at` or `inside`.

## How a race works

`gameState.ts` holds one phase at a time: `menu`, `countdown`, `racing`,
`paused` or `finished`. It changes only through `game.dispatch`, which ignores
actions that the current phase does not allow.

The countdown and timer count physics steps, so they stop exactly with the
physics when the game is paused. Checkpoints count only in order and only when
driven through forwards. The best lap is stored per car and per route version.

## How the landscape works

The landscape is generated when the page loads, without image or model files.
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

## How the effects work

`Effects.tsx` replaces React Three Fiber's own drawing. `RenderPipeline.ts` then
draws each frame in this order. Effects that are off are never created.

1. **Particles** move (see below).
2. **Reflections.** The scenery is drawn upside down below the road, the car by
   itself the same way, and one side of a small cube around the car. The lake takes
   turns with the road. Paint, road and water read these pictures.
3. **The scene** goes into a picture that can hold bright light, with its depth.
   Alpha stores which share of the light is ambient.
4. **Ambient occlusion** searches the depth for nearby surfaces (GTAO) and follows
   a short ray to the sun for contact shadows, at half size, then blurs. It darkens
   ambient light only.
5. **Light shafts** step through the air, read the sun's shadow map at each step
   and add the light that haze scatters to the camera.
6. **Smoke and dust** are drawn at half size and fade where they touch surfaces.
7. Everything is joined, **bloom** is added, and the last pass does **motion blur**
   or edge smoothing, exposure, **colour grading** and the film curve.

**Light through leaves** is part of the plant material (`LEAF_LIGHT` in
`plantMaterials.ts`).

`EFFECTS` in `config/rendering.ts` holds the cost of every level, and `PRESETS`
in `game/settings.ts` the combinations behind Low, Medium and High. Players can
also set each effect by itself.

### Particles

- `wheelContact.ts` works out how fast each tyre slips, how hot it has been
  rubbed and what it stands on. `VehicleController` records collisions.
- `CarEmitters.ts` turns those into bursts: how many, where, how fast. This is all
  the processor does.
- `ParticleField.ts` keeps position, speed and traits in textures. A shader starts
  new particles over the oldest ones, and moves, slows, blows about, bounces and
  ages all of them. Nothing is read back.
- `drawing.ts` draws them from those textures. `kinds.ts` describes what smoke,
  dust, stones, soil, grass, concrete and sparks are like.

### Limits

- Motion blur knows the movement of the camera, the car and its wheels, but not of
  swaying trees or smoke.
- Ambient occlusion and contact shadows only know what is on the screen.
- Leaves have no measured thickness; the shader estimates it.
- The road's mirror assumes that the road is flat around the car. Low and Medium
  leave out nearby trees, and mirror the scenery less often than every frame.
- Particles bounce on the height of the ground below the car when they started,
  not on barriers.
- The test track has no reflections, light shafts or baked light.

## Changing the circuit

Edit the corner list in `track/routeDefinition.ts` and raise `ROUTE_VERSION`.
Road, collision, barriers, runoff and checkpoints are all rebuilt from it.

## Conventions

- Per-frame work goes in `useFrame` and mutates refs. Do not call React state
  setters every frame.
- Physics code runs in `useBeforePhysicsStep` and uses `PHYSICS.timeStep`. Other
  movement is multiplied by `delta`, so speed does not depend on refresh rate.
- Put settings that affect GPU cost in `config/rendering.ts`.

## Dependency notes

- React is held at 19.3.x because React Three Fiber 9.8 requires React < 19.4.
- Drei and Capacitor are planned but not installed until a feature needs them.
