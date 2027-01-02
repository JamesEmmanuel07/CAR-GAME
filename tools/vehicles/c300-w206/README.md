# Mercedes-Benz C 300 (W206), AMG Line

A model of the 2024 sedan, made for this game. No part of it comes from another
model.

## How it was made

1. **Cameras.** Position, direction and lens of five photographs were calculated
   from points with known places, such as wheel centres, and the published size of
   the car. `cameras.json` holds the result.
2. **Surface.** Points along the car were measured in the photographs and joined
   by one smooth surface (`body.py`).
3. **Details.** `build.py` cuts doors, windows, lamps and grille out of that
   surface and adds the separate parts. `wheel.py` and `interior.py` do the rest.
4. **Assembly.** `../assemble.py` runs in Blender. It bakes soft shade into the
   vertices, makes the simpler versions and writes `public/vehicles/c300-w206.glb`.

```
BLENDER=/path/to/blender tools/vehicles/build.sh c300-w206
```

It needs Python 3 with numpy and scipy, and Blender 4.5.

## Sources

- Photographs: Wikimedia Commons, "Mercedes-Benz W206 C 300 4MATIC AMG Line Polar
  White", CC BY-SA. They were only measured. None of them is in this project.
- Dimensions: see `src/vehicle/specs/mercedesC300.ts`.

## Limits

- Shapes that the photographs do not show, such as the underside, are simplified.
- The interior has the right layout, but its small controls are approximate.
- The number plate is blank on purpose.
- Mercedes-Benz, its star and "C 300" are trademarks of Mercedes-Benz Group AG.
  This project has no connection to the company. Get permission or remove the
  emblems before publishing the game.
