# The 3D street and the fight

The default view is the real town drawn with Three.js, using the PC game's models, textures and animation. This replaces the notes from the first three spikes: [Three.js street](THREE-SPIKE.md), [mini Rob](MINI-ROB-SPIKE.md) and hero assets (in git history; its clips are in [Drive](https://drive.google.com/drive/folders/1AlwXj5SXVma1l7EftsN1z_yT_Hp2faCn)).

## Try it

| Path | What you get |
| --- | --- |
| `/` | The street, from the normal start |
| `/?scenario=moose` or `/?scenario=bear` | Rob on foot, a few steps from the animal |
| `/?scenario=demo` | A moving car on Queen Street |
| `/?renderer=maplibre` or `/?renderer=canvas` | The flat fallbacks. Animals are simple drawings; the fight is the same |

## The fight

Nothing starts a fight except you. The first tap on a moose, bear or person walks Rob up to them and stops. A second tap in reach throws the first punch. The animals never chase.

There are no fight buttons. The whole screen is the control:

| Touch | Keys (arrows work too) | Does |
| --- | --- | --- |
| Tap | J, Space or Enter | Jab, cross, hook |
| Swipe left or right | A, D | Slip a blow |
| Swipe down | S | Duck |
| Swipe up | W or K | Haymaker. With the GIV'ER bar full, the finisher |
| Hold | L or Shift | Guard. Takes most of the sting, costs stamina |
| Back off, top right | Esc | Walk away |

Every blow is shown before it lands. Slip it the right way and he is open for a moment, when punches count for more. The first time each blow comes, time stops until you make the right move. After that it does not. Below half health he gets mad and speeds up. If he knocks you down, tap eight times within seven seconds to get up. A gamepad works too.

`src/fight/rules.ts` is the whole fight with no drawing in it, and has the tests. `foes.ts` holds each opponent's health, blows and timing, so balance changes belong there.

## Where things are

| Path | Job |
| --- | --- |
| `src/render/three/ThreeStreet.ts` | Draws a frame, from above or from a fight camera |
| `ground.ts`, `blocks.ts`, `surfaces.ts` | Roads, kerbs and yards; buildings; the shared material |
| `crowd.ts`, `fleet.ts`, `animals.ts`, `trees.ts` | People, cars, wildlife and trees |
| `light.ts`, `backdrop.ts` | Sun and shadow; sky and hills for the fight |
| `overview.ts`, `plan.ts` | The zoomed-out map, in the same colours |
| `src/fight/` | The fight, loaded only when one starts |

The ground is painted in 72 m sheets as the view reaches them. Past 240 m across, the street hands over to the map.

## Models

`tools/assets/build.sh` rebuilds `public/street` and `public/fight` from a GTAfredericton checkout. It needs Blender 5. Both folders together are 6.0 MB; the fight's share (3.7 MB) is fetched one opponent at a time.

| Files | Source in GTAfredericton |
| --- | --- |
| `car`, `hatch`, `wagon`, `sport`, `pickup`, `van`, `police` | `assets/vehicles/coachwork/` |
| `peugeot`, `motorcycle` | `assets/vehicles/pack/peugeot_505.glb`, `assets/vehicles/draft7_motorcycle.glb` |
| `ruby`, `elder`, `parka`, `student`, `coat` | `assets/characters/players/`, `assets/characters/locals/` |
| `goth-woman`, `goth-man` | `assets/characters/beach_goths/` |
| `rob` | `public/riverquest/rob.glb` in this repo |
| `moose`, `bear`, `eagle`, `gull` | `assets/wildlife/`. The bear is re-skinned by `tools/assets/bear.py` because its source legs tore when it stood |
| `surfaces.webp` | `assets/textures/` |

Walks and punches are retargeted from `AnimationLibrary_Godot_Standard.glb` and `assets/characters/fight/fight_library.glb`.

## Before a commercial release

- The moose is CC BY. Keep its credit in the README.
- Confirm that the Peugeot's royalty-free licence covers a public web build.
- Confirm the Tripo and Meshy terms for the motorcycle, people, bear and birds.
- `fight_library.json` in the PC repo says to verify the terms of the punch clips.

## Not measured

Frame rate on a phone. In headless Chrome the street takes 26 to 47 draw calls and 41,000 to 152,000 triangles, and the fight 40 to 53 calls and 91,000 to 160,000 triangles.
