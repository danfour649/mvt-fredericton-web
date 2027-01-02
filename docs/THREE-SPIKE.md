# Three.js street rendering spike

> Superseded by [STREET-3D.md](STREET-3D.md). Kept as the record of the first spike.

**Recommendation** — continue with an optional street renderer. The existing simulation can drive real meshes. Keep MapLibre as the default until phone testing establishes a performance budget and the street visuals justify the extra download.

## Try it

Run `npm run dev` and append one of these paths to the local origin. All three views run the same game, including its normal save behaviour.

| Path | What to check |
| --- | --- |
| `/?renderer=three` | Tap through the city overview, walk, enter a car and use Follow. Pinch out and back. |
| `/?renderer=three&scenario=demo` | Start in a moving car with police, a mission and the pager. |
| `/?scenario=demo` | Compare the same scenario on the default MapLibre renderer. |
| `/?renderer=canvas&scenario=demo` | Compare the original Canvas sprites and oblique roofs. |

The existing 3D video tab is independent. Inspect `#map canvas` in the spike to see `data-street` switch between `overview`, `three` and `canvas`.

## What the experiment proves

- `src/core` needed no changes. The game still owns movement, traffic, collisions, camera, missions, saves, input and radio. The new code reads the existing world and frame data. There is no second game loop.
- The new layer renders local GeoNB footprints with triangulated roofs, walls, windows, parapets and roof equipment. It uses the collision grid to find buildings and retains up to 96 meshes or the current visible set, whichever is larger. Instanced primitives represent vehicles, pedestrians and trees. The assets are placeholders.
- The orthographic camera looks down from the south. Scaling its vertical range by the cosine of the tilt keeps ground points at the exact pixels used by touch, Follow and markers. Roof heights preserve the existing visual extrusion cap. Foreground buildings lower when a sightline crosses the footprint. This view is designed for north-up controls. A chase camera would require ray-to-ground picking, camera-relative input, reprojected markers and a new occlusion strategy.
- Canvas still draws streets, water, bridge rails, shadows and skids. It composites the transparent WebGL surface once, then draws pickups, effects and badges. The DOM handles HUD and controls. A missing or lost WebGL2 context falls back to Canvas sprites. Three.js resumes on context restoration.
- The first full-city Canvas attempt stalled on the opening descent. Beyond 240 m along either viewport axis the spike now uses a cached, simplified plan of the city with live actors and markers. The atlas has a 2048 px longest side. The street WebGL buffer is capped at 1.1 million pixels and 2× pixel density. These are experimental limits. The full Canvas backing store and preprocessing of all 11,643 roofs still cost memory and startup time.

## Measurements

Run `npm test` and then `npm run preview`. With Playwright available to Node, run the following against the production build.

```sh
CHROME_BIN=/usr/bin/chromium node tools/three-spike.cjs http://127.0.0.1:4173/
```

One local run used Chromium with SwiftShader, 390 × 844 CSS pixels, DPR 1, an Android Facebook user agent and external requests blocked. The script discarded five animation intervals and measured the next 30 per demo. Lower is better.

| Renderer | Median interval | 95th percentile |
| --- | ---: | ---: |
| MapLibre | 133.3 ms | 200.1 ms |
| Canvas | 133.3 ms | 216.6 ms |
| Three.js hybrid | 133.2 ms | 216.6 ms |

The shared software renderer is slow across all three. These samples establish that the paths run, with no evidence of a speed win. They cannot predict mobile GPU performance. The script also checks rotation, zoom transitions, WebGL loss and recovery, unavailable WebGL at boot, and that neither existing game path requests the Three.js modules.

Vite reports about **157 kB gzipped** for the optional Three.js module, street layer and overview combined on a cold cache. The site already uses Three.js in River Quest. The normal game still bundles MapLibre, including when a player requests the experiment.

## Next decision

1. Run the same route on iPhone and midrange Android in the Facebook app and in Safari or Chrome. Include a cold start, downtown driving, the Westmorland bridge, pinch zoom, a payphone mission and returning from the background. Check registration of taps and occlusion at high speed.
2. Compare frame intervals over at least a minute, time to first controllable frame and memory after repeated zooms. A proposed gate for expanding the prototype is sustained 30 fps with no worse stability or input accuracy than the default.
3. If compositing is costly, compare a stacked WebGL canvas against the current per-frame copy. If startup dominates, defer Canvas roof segmentation and move MapLibre behind its own import. Resolve the abrupt overview transition and cutaway popping before expanding content.
4. If the mobile budget holds, replace one vehicle and a recognizable landmark with optimized project models, then assess moving the ground and bridge decks into the same depth buffer. Keep the current renderer selectable throughout.
