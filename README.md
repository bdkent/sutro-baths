# Sutro Baths

A walkable 3D reconstruction of the Sutro Baths, the glass-roofed salt-water swimming palace that opened at Lands End, San Francisco, in March 1896 and burned in June 1966. It shows the Baths in **summer 1896**, their first season.

You come in from Point Lobos Avenue, walk down through Adolph Sutro's museum and the Grand Staircase to the promenade and the seats, then down among the bathers to the seven pools. You can go down the slides, wade and swim, walk out to the seawall and the beach, switch between day, dusk and night, and compare the model with real photographs from the spots where they were taken.

- [Research notes](docs/research.md): what the model is based on, what is guessed, and the sources
- [Performance](docs/performance.md): the drawing budget and how it is checked
- Site plan data, with a confidence level on every place: [`src/siteplan.ts`](src/siteplan.ts)
- Built from the same template as [Dreamland](https://github.com/bdkent/dreamland)

## Run it

```sh
npm install
npm run dev            # http://localhost:5173
npm run build          # static site in dist/
npm run build:single   # one self-contained HTML file in dist-single/
```

Checks, each of which builds first, then opens the site in headless Chromium:

```sh
npm run perf           # draw calls, triangles and shader programs against tools/perf-budget.json
npm run zfight         # overlapping surfaces that would flicker
npm run walk           # every viewpoint, slide and note can be reached on foot from the road
```

`.github/workflows/pages.yml` builds and publishes the site to GitHub Pages on every push to `main`. It needs a one-time setting: Settings > Pages > Source: "GitHub Actions".

## Controls

| Key | Action |
|---|---|
| Mouse | Look (click the view to capture the mouse; Esc frees it). If the browser refuses, drag to look. |
| Double-click | Walk to that spot |
| W A S D / arrows | Walk |
| Shift | Run |
| N | Day, dusk, night |
| L | Labels and photo markers |
| M | Map |
| P | Real photographs, with their sources |
| E | Elevator between the foot of the Grand Staircase and the museum |
| R | Go down the slide you are standing on; R again to get off |
| 1–9 | Jump to a viewpoint |

On a phone or tablet: double-tap any spot to walk there, drag to look around, or steer with the joystick in the bottom-left corner.

## How it's built

- [three.js](https://threejs.org) with TypeScript and Vite. One unit is one foot. x runs east from the west (sea) wall, z runs south from the south wall, and y is height above high water, the datum the architects used, so a blueprint reading "E 80, S 115" is `x = 80, z = -115`.
- `src/siteplan.ts` is the data: walls, column lines, floor levels, tanks, stairs and roofs, with where each figure comes from, and the named places with a note and a confidence of *measured*, *described* or *guess*.
- `src/models/` builds each part: `shell` (walls, columns, trusses, glass vaults), `tanks` (pools, slides, rings, rafts), `stands` (promenade, seats, suit counter, restaurant), `stairhall`, `museum` (gallery and entrance), `powerhouse` (north front, orchestrion, boiler house), `terrain`, `site` and `beach` (cove, seawall, road, depot, picnic parties), `cliffhouse`, `plants`; `exhibits`, `animals`, `furniture` and `vehicles` hold the smaller models.
- `src/floors.ts` holds every surface that can be stood on, on all levels; `src/player.ts` is the first-person walker over them.
- `src/look/` is the scene-wide look, applied after the world is built so the models keep using plain `mat(color)` calls: surfaces, light bounced about indoors, sky and sun, water, about 2,300 people (bathers, swimmers, strolling and seated spectators), flags, batching, level of detail, adaptive resolution. **Anything animated needs `userData.dynamic = true`**, or it is merged and stops moving.
- `src/sources/` is the photograph viewer: `catalog.ts` lists each image with its archive, reference, rights and the spot it was taken from. The rules for adding one are at the top of that file.
- `src/notes.ts` holds the short texts for smaller things (the mummies, the plunge, the settling pond), each with its source.

Graphics quality is picked automatically; the menu or `?quality=low|medium|high|ultra` overrides it. `?time=dusk` or `?time=night` starts at that time of day.
