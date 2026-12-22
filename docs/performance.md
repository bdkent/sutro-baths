# Performance

The walkthrough has to stay smooth on a laptop (the target is a recent MacBook
at 50+ fps). Nearly everything is in one hall, so most views see nearly all of
it. This page says where the frame time goes, what the engine does to keep it
down, and the budget every change should stay inside.

## The budget check

```sh
npm run perf        # builds, then runs tools/perf.cjs
```

`tools/perf.cjs` opens the built site in headless Chromium, renders six
viewpoints by day and by night, and prints draw calls and triangles per frame,
split by pass (sun shadow map, great-tank reflection, main scene, AO normals,
post). It exits with an error if any view goes over `tools/perf-budget.json`.
The budget is for the default (medium) level; high and ultra are meant to go
over it.

| Budget | Limit | Now (Dec 2026) |
|---|---|---|
| Draw calls per frame | 4,000 | 1,300 (top of the seats) to 1,900 (entrance) |
| Triangles per frame, all passes | 11 M | 4.7 M (bluff) to 6.8 M (south seats) |
| Shader programs | 160 | about 90 |

Draw calls and triangles don't depend on the machine, so the check is
repeatable anywhere. The milliseconds it prints come from a software GPU and
are only good for before/after comparisons on the same machine.

## Rules of thumb for model code

- **Repeated things: share one geometry, or use `InstancedMesh`.** Static
  meshes are merged per material and map cell by `src/look/batch.ts`, so many
  small static meshes are fine, but each distinct material in a cell is one more
  draw call in every pass. Reuse materials (`mat(color)` caches by color)
  rather than making a new one per mesh.
- **Keep segment counts sane.** A 64-segment cylinder 200 ft away is wasted.
  Curved ornament far from the walks doesn't need more than 12 to 16 segments.
  Far-off copies are simplified automatically (below), but the near copy is
  drawn in full in the shadow map, the reflection and the AO pass too.
- **Anything animated needs `userData.dynamic = true`** (on it or a parent),
  or the batcher merges it and it stops moving.
- **Don't add lights.** Every `PointLight` is evaluated for every pixel of every
  lit material, and switching lights on or off recompiles every shader (the
  pause on N). The night glow is a baked map of the lamp positions and a fill inside the hall
  instead (`src/look/surfaces.ts`, `src/look/inside.ts`).
- **Slow procedural textures** (per-pixel noise on a canvas) go in
  `later()` from `src/look/idle.ts`: return the texture at once and paint it
  after the first frame.

## What the engine does

| Where | What |
|---|---|
| `src/look/batch.ts` | Merges static meshes per material per 220-ft map cell, so frustum culling still works and draw calls drop several-fold. |
| `src/look/lod.ts` | Each merged cell over 2,500 triangles becomes a `THREE.LOD` with two copies simplified by meshoptimizer (0.35 ft and 1.6 ft error), switched at about 1.5 px of on-screen error. Made after the first frame in idle time. |
| `src/look/crowd.ts` | Three detail levels per costume: full within 75 ft, a fifth of the triangles to 240 ft, a twentieth to 900 ft, none beyond. |
| `src/look/water.ts` | The great tank's mirror is drawn once per frame (not again in the AO pass), and only objects whose mirror image can fall on the tank from where you stand are drawn into it. Its resolution is capped near one texel per CSS pixel. The six smaller pools work out their reflections in the shader and need no extra pass. |
| `src/look/index.ts` | The sun's shadow map is drawn once per frame (three.js would otherwise redraw it for the AO pass). |
| `src/look/adaptive.ts` | Adaptive resolution: under ~48 fps it lowers the pixel ratio, at 1x it turns off AO, and below that it goes down to 0.65x; it creeps back up when there is headroom. `?fps` shows frame time and resolution; `?res=fixed` turns it off. |
| `src/look/quality.ts` | Four graphics levels, chosen in the toolbar's Graphics menu and remembered in localStorage (or `?quality=low|medium|high|ultra`). Auto picks low on phones, medium on computers. High and ultra raise shadow resolution and area, AO samples and buffer size, reflection resolution, texture size, crowd size and the LOD switch distances; ultra also supersamples. |
| `src/main.ts` | Shaders are compiled with `compileAsync` (parallel where the browser allows) before the first frame. |

## Profiling tips

- `?fps` on the live site for frame time and the current resolution.
- `?nobatch` turns the batcher off (and so LOD) to compare.
- Chrome DevTools > Performance, with "Screenshots" off, shows whether a slow
  frame is JavaScript (crowd and flag updates, LOD selection) or GPU.
- The test hook `window.sutro.settle()` (with `?static`) waits for the
  deferred work, so render scripts see the finished LODs and textures.
