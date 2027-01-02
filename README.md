# MVT Fredericton Web

**▶ Play it live: [mvtfredericton.ca](https://www.mvtfredericton.ca/)** — free in your browser, no download. [About the game](https://www.mvtfredericton.ca/about/) · [Bam Bam music video](https://www.mvtfredericton.ca/3d/)

A minimalist, web-playable, top-down (GTA 1 style) take on **MVT Fredericton** —
drive and walk the real streets of downtown Fredericton, New Brunswick, in your
browser. Real building footprints and real roads, sprites not dots, pursuing
police, payphone missions, and a score to chase.

This is **Route A** of the web plan: browser-native, built on the
[maps-of-nb](https://github.com/danfour649/maps-of-nb) data stack (GeoNB open
data, baked PMTiles, MapLibre). It is a fresh repo — not a fork of the desktop
Godot game — and it is architected so **Route C** (a standalone Canvas 2D
renderer with no map library at all) can replace the rendering layer later
without touching the game simulation. See [ARCHITECTURE.md](ARCHITECTURE.md).

## Play (dev)

```sh
npm install
npm run dev        # http://localhost:5173
```

- **WASD / arrows** — walk, or drive when in a car
- **E** — answer a ringing payphone, interact, enter/exit a car
- **Space** — handbrake (drift!)
- **R / F** — new run / keep freeroaming on the end screens
- **Touch (v0.21)**: default is a floating **analog stick** (thumb down
  anywhere on the left half — horizontal = proportional steering, push
  up = gas, pull down = brake/reverse) plus big GAS/BRK pedals, DRIFT
  and E on the right. A **Drag-steer** scheme (hold and drag; the car
  steers toward your thumb and drives itself) and the legacy **Buttons**
  scheme are switchable in the `?` overlay and remembered. **Gamepads**
  work too: left stick steers, RT/LT are the pedals, A = E, X/Y =
  handbrake. **Haptics** (Vibration API, Android/Chrome) tick on E,
  thump on collisions, and play patterns for payphones, mission
  complete, BUSTED and WASTED — toggle in the `?` overlay.
- `?renderer=canvas` swaps the MapLibre renderer for the Route C canvas
  adapter — same game, same data. `?scenario=demo` boots into a scripted
  live-gameplay state (used for screenshots).
- The [3D street](docs/STREET-3D.md) is the default. `?renderer=maplibre` loads the old MapLibre map.
  `?scenario=demo` starts in a moving car on Queen Street; `?scenario=moose` and
  `?scenario=bear` start Rob a few steps from the animal.

### Playtest MVTF 99.9

Open [the FM audition](http://localhost:5173/?fm=MVTF#radio) on the dev
server and press **Play**. Switch to **2D** and use the header radio to
skip ahead. The opening story, **The Jam Line**, should continue through
the tab change.
On touch screens you can also open the in-game radio above the E button.
Ordinary visits keep the usual station and session behavior. Pick preset
**12** to tune in from there.

The station runs for about 13 minutes 51 seconds before repeating. Each
rotation includes 18 stories, three breaking news reports, three forecasts
and three time signals. One or two stories play between breaks. The breaks
reshuffle as **Lost and Found** ends. The playlist shows the upcoming order.
Each MP3 has a second of trailing silence for the player's early handoff.

Four of the stories are **The Garden Line**, a gardening call-in with
Garden Society expert Marjorie Bell: aphids on a caller's cannabis plant,
squirrels versus tulip bulbs, drunk waxwings on a mountain ash, and a
very large caller from Odell Park. They were produced with ElevenLabs
voices through fal.ai (host Sarah, Marjorie Lily, a new caller voice per
episode) rather than the Kokoro stock voices below; the squirrel episode's
rant turn is a Google Gemini voice via fal, after two other checkers
declined it.

The tones are part of the jokes and play between stories, independent of
the hour. The FM display shows the current time in Fredericton during each
signal, using the device clock and Atlantic daylight saving rules.

The show is a fictional news parody with stock Kokoro voices. The host
uses `af_heart`. Vivienne (`af_bella`) and a neighbour (`am_michael`) read
two verbatim Qwen2.5 0.5B replies from a controlled Godot playtest of
[the in-game LLM spike](https://github.com/danfour649/GTAfredericton/pull/2164).
The river, patios and bridge reports are the same three authored stories
as the Godot audition. The extra sketches and breaks are scripted. The
recordings play locally from `public/audio/mvtf/`.
No live news, player chat collection or model server is involved.

## Polish pass (2026-11-23) — desktop, radio, 3D page, models

A quality pass after a run of fast content drops:

- **Desktop framing fixed.** The street camera's metres used to span
  the viewport WIDTH — right on a portrait phone, but a 1440×900
  monitor showed 18.75 m top to bottom (a car filled a fifth of the
  screen). They now span the SHORT side (portrait phones unchanged),
  with up to 25 % more ground on big screens (`Game.setViewportSize`,
  tested in `game.test.ts`).
- **One header everywhere.** `public/site.css` is shared by `/` and
  `/3d/` (their copies had drifted); one 60 px row from 760 px
  wide, SVG tab icons instead of emoji.
- **The game pauses under the Models / FM / Maps panels** (no
  simulation, map redraws or engine hum while you read).
- **FM** is a real head unit: amber VFD with ghosted segments, an
  88–108 MHz scale whose needle tunes, LED presets, seekable progress,
  lock-screen controls (Media Session), remembered volume; a fresh
  page opens on CHSR, cued to Harmony Corruption.
- **The radio plays on everywhere.** One engine (`public/radio.js`)
  drives both the FM tab and a mini player in the header (radio pill
  → popover with play/skip/stations), on every view and on the
  standalone `/3d/` page. While it plays, `body.fm-on` silences
  the game's synthesized car radio.
- **3D** is an in-app tab now: it frames `/3d/?embed=1`, so the
  radio survives it. Video and radio pause each other (postMessage),
  and leaving the tab pauses the video. `/3d/` itself stays a
  standalone page for share links: tappable scene chapters (stills
  in `public/3d/scenes/`), `#t=84` deep links.
- **Models**: grouped cards, a render lightbox, and the **F-22** from
  MVTF6 as renders (`public/models/f22/`, 204 KB). It is a CGTrader
  royalty-free model, so its GLB is deliberately NOT published.
  model-viewer is pinned (4.4.0) and only loads when Models opens;
  on touch screens GLBs load on "Tap to spin", not on scroll.

## What's new in v0.33 — Stage 1: the city beyond downtown

Zoom out and the city used to end at the downtown pavement: the
playable extract was one bbox (219 roads, 1,225 buildings). Stage 1
backports the MVTF6 (desktop) game's street coverage *sensibly* —
not its 25 MB full-municipality bake, but an expansion of this
repo's own GeoNB/NBRN pipeline (`tools/build_downtown.py`) to the
districts the desktop game proved playable: **Northside / Devon
across both bridges, College Hill / UNB, Forest Hill, wider
east-west along the river**. Now **1,478 roads and 11,643
buildings** over ~5.5 × 5.4 km; 99.4% of roads form a single
routing component, and the bridge derivation rails **15 decks**
including the 590 m Princess Margaret Bridge (its NBRN segment
11045395 — the south bbox edge, 45.938, is set by that deck).
The file is 4.11 MB / 579 KB gzipped (coordinates at 5dp, ~1 m).

The prerequisite that shipped first: a **spatial grid over the
colliders** (`world.colliderGrid`), so the 180 Hz physics collision
path tests a handful of nearby buildings instead of the whole
city — 3.8 µs vs 129.6 µs per query on the expanded dataset,
results identical to the brute-force scan (seeded equivalence
sweep in `src/core/spatial.test.ts`).

## What's new in v0.28 — the river, and a GTA 1 art pass

**#1: "Where's the fucking river?"** Fair cop — it was never in the
data. Neither source carried open water: the PMTiles stack has exactly
four layers (buildings, contours, roads, wetlands) and the downtown
extract had buildings + roads. Worse, the thing painted as "water"
was GeoNB's *regulated wetlands* inventory (marshes/bogs) — the Saint
John River's channel is **hydrography**, a dataset nobody had baked.
v0.28 pulls water bodies from GeoNB's NBHN hydrographic network
(`GeoNB_DNR_NBHN` layer 13) in `tools/build_downtown.py` — clipped to
a padded bbox and simplified, since the river polygons are
province-scale — and loads them into the core world model
(`world.water`). Both renderers draw the river in layer order (over
grass, under pavement/roads/buildings) with a pale bank line and a
dark waterline; ~**1.85 km²** of Saint John River is baked for the
extract, spanning the southern edge along Waterloo Row /
Pointe-Sainte-Anne and cutting diagonally past the east end of
downtown. Trees no longer spawn in it.

**#2: "Still looks nothing like GTA 1."** v0.23's muted grit was an
overcorrection. The v0.28 palette goes back to the refs
(`gta1-a/gta1-c`): **bold flat colour, hard edges** — dark blue-grey
slate asphalt, chunky saturated-yellow centre dashes, warm light
stone slabs with stronger seams, saturated brick/slate/teal
parapets, deep recessive green, darker building shadows and heavier
outlines — plus the refs' signature **window-grid roof texture** for
mid/large buildings, and a bold flat GTA blue for the river.

## What's new in v0.27 — steering for actual thumbs

v0.25's rig proved the steering chain correct for synthetic points
teleported to full deflection — and a real thumb still couldn't
drive. The v0.27 rig reproduced it like a human: a thumb mostly
ROLLS on glass (~24 px of centroid travel, not a 48+ px slide), and
the old linear map at radius 48 turned that into steerIn 0.50 → **53%
of the wheel angle** (0.141 rad vs 0.264 rad measured at ~50 km/h;
speed-normalized yaw ratio 0.64). Fixes (`src/platform/stickMath.ts`):

- **Steer response curve** |s|^0.7 in the input merge — endpoints 0
  and ±1 exact (full lock and the v0.21 drive metrics untouched),
  mid-range amplified (0.5 → 0.62, 0.75 → 0.82).
- **Stick radius 48 → 32 px, deadzone 0.07 → 0.04**, and the stick
  origin now chases the thumb past the rim instead of pinning.
- A 24 px roll now reaches raw 0.75 → steerIn 0.82 after the curve
  (measured post-fix on the rig: steerIn 0.50 → 0.82, speed-normalized
  yaw ratio 0.64 → 0.89, target ≥0.70).

Also shipped: an **Input readout** toggle in the `?` overlay (live
STEER / THR / WHEEL° / km/h) and a `window.__mvtInputLog()` pointer
ring buffer — if a real device still misbehaves, one screenshot of
that readout shows the actual input values. An audio on/off A/B in
the rig exonerated the v0.26 sound layer (frame-time medians
identical, 249.9 vs 250.0 ms on the rig host).

## What's new in v0.26 — the game has a voice

The v0.25 audit's one GAP was total silence; v0.26 closes it with a
WebAudio synth layer (`src/platform/audio.ts`, zero audio assets):
engine hum pitched off your speed, a two-tone cop siren that swells
as they close in, tyre skid on the same slip that lays the marks,
and one-shots (door thunks, collision thuds, payphone beeps,
mission stings, BUSTED/WASTED) mirroring the haptics table. Sound
starts on your first tap/keypress (browser autoplay rules) and has
its own toggle beside Haptics in the `?` overlay.

## What's new in v0.24 — the cold start is alive

Through v0.23, opening the plain link could drop you on an **empty
street**: cars were scattered over the whole extract (the nearest car
to spawn was 156 m away) and every proof screenshot used the staged
`?scenario=demo`, which masked it. v0.24 fixes the first frame:

- **Alive spawn:** ≥5 parked cars kerbside within 60 m of spawn and a
  traffic stream already rolling on the spawn street (measured on the
  real dataset: 0 → 5 parked ≤60 m, 0 → 6 traffic ≤150 m; nearest car
  156 m → 4.7 m).
- **Population bubble:** wherever you go, ~10 traffic cars are kept
  within 220 m and a few untouched parked cars within 150 m. Cars are
  recycled only from outside the bubble to spots inside it but beyond
  the current view, so nothing ever pops in on screen.
- **On-foot framing** tightens 50 m → 30 m across, and a soft pulsing
  anchor ring sits under the player until your first car entry
  (persisted in the save), then never returns.

## What's new in v0.23 — the visual rebuild (GTA 1 school)

v0.22 rendered a *map*: flat colour at satellite distance. v0.23 is a
ground-up visual pass against actual GTA 1 frames (`gta1-ref/` study
frames: a traffic street, a downtown canyon):

- **Camera.** Framing is now by view **width**: 30 m across on foot,
  50 m at a driving crawl, pulling out with speed to at most 85 m at
  top speed (iteration 4 retune against GTA 1 gameplay footage —
  the earlier 130 m frame shrank the car to ~3 % of frame width and
  read slow). Zoom responsiveness is unchanged.
- **Texture everywhere.** Procedural, seeded, tileable textures
  generated once at load (`src/render/textures.ts`): grainy dark
  asphalt, GTA's big 1.5 m sidewalk slabs, three tar/gravel roof
  variants, mottled dark grass, water. Zero flat fills left. Canvas
  adapter scales pattern transforms so features hold true world size
  at any zoom; MapLibre GL patterns are screen-space, so Route A
  textures are authored to land at world scale mid-zoom-range and
  breathe slightly with zoom — the one honest compromise.
- **Buildings are mass.** SE drop shadows, parapet rims, textured
  roofs with the v0.22 shade steps, and deterministic rooftop clutter
  (AC boxes, vents, skylights). The palette is brick / slate /
  concrete / tar / brownstone — the candy colours, including the
  purple slab, are gone.
- **Sprites have weight.** Inked outlines, windshield glare, roof
  highlight, and a soft south-east drop shadow under every car and
  pedestrian.
- **Street dressing.** Kerbs, worn-yellow centre dashes, zebra
  crosswalks at junctions (positions from the v0.21 routing graph),
  and ~200 street trees with canopy shadows scattered along
  sidewalks.

## What's new in v0.22 — giant roofs, GTA scale

The scale audit against GTA 1 (one cube = 4.5 m = one car length) found
the car and streets already match; the mismatch was real-data building
giants (max footprint 197 m ≈ 45 car lengths — GTA 1's hand-built city
never exceeds ~30 m). v0.22 segments the *roof treatment* of any
footprint with a long side over 35 m (or area over 1,100 m²) into
~20 m GTA-scale pieces along its principal axis — per-piece inset roofs
and shade steps so a slab reads as a row of attached buildings. True
outlines are untouched; 125 of 1,225 buildings segment. See
`src/render/segment.ts`.

## What's new in v0.21 — driving feel + input

- **Real GTA 1 vehicle physics.** The v0.20 velocity-lerp hack (measured
  0–100 km/h: **16.6 s**) is gone. Cars are now a 2D rigid body with
  four approximate tyres, exactly the model from Pat Kerr's 1996
  prototype that became GTA 1's handling: per-tyre velocity split into
  forward/sideways, grip forces at the contact patches, torque for
  free. Standard car: 113 km/h top speed, 0–100 in 5.6 s, ~9° of
  visible slip in a full-lock 50 km/h turn, handbrake 180° in ~1.3 s.
  Three classes (standard / fast / police), and traffic + cops run the
  same physics as you. Full before/after table:
  [tools/drive-metrics.md](tools/drive-metrics.md).
- **Paved city.** Roads get pavement ribbons with sidewalk margins and
  every building sits on a pavement apron — downtown reads as city,
  not lawns. Green is open ground; the wetlands stay blue.
- **Traffic circulates.** A junction graph over the road network means
  traffic turns at intersections (preferring to continue its line,
  U-turning only at dead ends) instead of ping-ponging at road ends.
- **Feedback.** Fading rear-tyre skid marks while you slide, and a
  small screen shake on hard impacts. Camera zoom now tracks speed
  tightly (~0.3 s) with velocity-vector lookahead.

## The game (v0.20 — the GTA 1 loop)

- **Score IS money.** One meter, top-left, with a **×N multiplier chip**.
  Completing a mission raises the multiplier (×1 → ×2 → …) and *everything*
  you earn is multiplied. District goal: **$250,000** (gold hairline bar at
  the very top of the screen), then drive to the **EXIT** point to clear
  downtown. Desktop mission payouts ($150–$400) are awarded as score ×100,
  GTA-1-points style; fines and fees are literal dollars.
- **Payphone missions** — they ring (green ☎ badges). Walk up, press E, the
  brief arrives on the pager. Four missions: the two ported from the desktop
  game (**Queen Street Errand** $150, **Wheels for The Cap** $250) plus
  **Downtown Burner** ($400, *timed*: 80 s to steal a car and cross downtown)
  and **George Street Drop** ($300, on foot). Failed missions ring again.
- **Police** scale with your stars (up to 4 pursuit cars, flashing
  lightbars). They ram. Sit stopped next to one for 3 s in a car — or let
  one hold you for 2 s on foot — and you're **BUSTED**: full-screen stamp,
  $1,000 fine, multiplier halved, car impounded. Wanted decays when no cop
  is close.
- **Queen St Respray** (blue S badge): drive in hot and it costs
  $500 × stars, clears your heat and repaints the car.
- **Pedestrians** stroll the sidewalks, flee fast cars, and go down for
  +$100 ×multiplier (and a star — monster).
- **Damage & lives**: hard hits wreck cars (you're ejected) and hurt you;
  health 0 = **WASTED** (hospital fee $500, lose a life). 5 lives ♥,
  then GAME OVER. Car theft is +$500 ×multiplier and a star.
- Freeroam crime pays petty cash; missions are how you actually progress —
  just like 1997.

## Rendering

- **Sprites, not dots.** Player, cars, cops and peds are drawn from
  generated sprite canvases (car = body + roof + windshield + headlights,
  ~4.4 × 1.9 m; person ~0.6 m with a direction cue; police get a flashing
  lightbar) on a canvas overlay synced to the map — see ARCHITECTURE.md
  for why this replaced the v0 GeoJSON approach.
- **Bright GTA-1 palette**: green ground, light asphalt with dark casing
  and dashed centrelines, saturated buildings with dark outlines and
  inset roofs faking height. Camera is north-up, follows with velocity
  lookahead, and **zooms out as your speed rises**.
- Downtown dataset (`public/data/downtown.json`, ~0.5 MB): **1,225 GeoNB
  buildings** with LiDAR heights, **219 roads** with names, lanes,
  speed limits and traffic-flow direction, and the **Saint John River**
  (NBHN water bodies, ~1.85 km² in the extract). Full-city context from
  `public/fredericton.pmtiles` (7.7 MB, the maps-of-nb bake).
- HUD is game chrome, not a panel: slim top strip (score, multiplier,
  lives, stars, speed), a pager that only appears when it has something
  to say, transient toasts, full-screen BUSTED/WASTED stamps, and a
  one-line corner credit.

## Tests & build

```sh
npm test           # build + dist output checks + unit tests
npm run test:unit  # vitest: geo, missions, world, game systems
npm run build      # tsc + vite build -> dist/
npm run preview    # serve the production build locally
```

Unit tests cover the geo conversion (against the desktop game's own
constants: `mvtGridToLngLat(0, ~27)` lands on Queen St beside City Hall),
the mission state machine incl. the timed failure path, multiplier
application, the BUSTED penalty, respray cost/heat, and the district
goal trigger. v0.21 adds **scripted drive-metrics tests** (top speed,
0–100, turn slip/radius, handbrake behaviour, coast/brake, pivot —
`src/core/physics.test.ts`, table in tools/drive-metrics.md) and
**junction-routing tests** (a traffic car simulated for 120 s crosses
onto other road segments; dead ends U-turn).

## Data pipeline

```sh
python3 tools/build_downtown.py   # re-pull GeoNB -> public/data/downtown.json
```

Stdlib-only; queries GeoNB's public ArcGIS services in a 3×3 grid.
`fredericton.pmtiles` is copied from the maps-of-nb repo
(`web/public/fredericton.pmtiles`).

## Attribution

- **Buildings, roads, LiDAR heights, water bodies (NBHN):** © GeoNB /
  Service New Brunswick, distributed under the
  [Open Government Licence – New Brunswick](https://www2.gnb.ca/content/gnb/en/departments/government_services.html).
- **Mission & spawn coordinates:** from MVT Fredericton (desktop), whose map
  frame derives from © OpenStreetMap contributors, licensed under the
  [ODbL](https://opendatacommons.org/licenses/odbl/).
- **Rendering:** [MapLibre GL JS](https://maplibre.org) (BSD-3) and
  [PMTiles](https://github.com/protomaps/PMTiles) (BSD-3), and
  [three.js](https://threejs.org) (MIT).
- **Moose:** "[Low Poly Moose](https://sketchfab.com/3d-models/low-poly-moose-ad0d58f8668f43d5b362d529371a7f6d)"
  by Nioma van der Steen (fromthestone), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified: smoothed,
  rescaled, and given new antlers and a dewlap.
- **Street textures:** [Poly Haven](https://polyhaven.com) (CC0). **Walks:** Quaternius
  Universal Animation Library (CC0).
- Other models come from the PC game; see [docs/STREET-3D.md](docs/STREET-3D.md).

## Layout

```
src/core/            renderer-agnostic simulation (no DOM/MapLibre/canvas)
src/render/maplibre/ Route A adapter (MapLibre statics + sprite overlay)
src/render/canvas/   Route C adapter (same sprites, plain Canvas 2D)
src/render/three/    the 3D street (default), drawn under the canvas badges
src/fight/           the fight, loaded when one starts
src/render/sprites.ts generated top-down sprites shared by both adapters
src/render/groundwork.ts pavement geometry + skid tracks (both adapters)
src/platform/        haptics (Vibration API) + audio (WebAudio synth) — platform layer, not core
src/main.ts          boot, input (keyboard/touch/gamepad), HUD wiring
public/data/         downtown.json (GeoNB extract)
public/              fredericton.pmtiles (full-city context, from maps-of-nb)
tools/               build_downtown.py — the GeoNB data pull
tools/assets/        rebuilds public/street and public/fight from the PC game
```
