# Spike: hero cars, NPCs and animals in the street view

This note records a first pass at drawing selected 3D game models in the default Three.js street view, the same way mini Rob was brought in.

## What was done

- The Three.js street layer lazy-loads eleven small GLBs from `public/street/` after that view starts. MapLibre (`?renderer=maplibre`) and Canvas (`?renderer=canvas`) do not request those files.
- If any model fails to load, the existing box cars and box pedestrians stay in place.
- Pickup traffic and parked pickups use the modelled truck. Most other nearby cars use the Peugeot or the motorcycle, drawn larger than the box cars. The demo scenario puts the player in a Peugeot.
- A portion of pedestrians use Ruby, the grey-haired elder, or one of two Beach Goth dancers. The rest stay boxes. At most 8 hero cars and 8 hero pedestrians are drawn at once.
- The crow, songbird, dog and cat are gone. A flock of five gulls circles a fixed patch of river, one eagle circles high over downtown, and one moose and one bear roam grass near spawn. They keep to those homes and do not follow the player. The moose and bear are larger than a person.
- If the player walks close, the moose or bear charges and can hurt them. Hitting one with a car damages the car and stuns the animal. The eagle can swoop and take $20. Gulls scatter when the player comes through.
- Punching a pedestrian, the moose, or the bear cuts to a side-on fight. The fight code loads only when that happens. Punch, kick and block work from the buttons or J, K and L. A win pays cash. A loss costs health.
- People and animals play a walk clip when the source has one. Ruby has no clip, so she uses the same procedural stride as mini Rob.
- The web car model is still a four-wheel arcade car. The motorcycle can appear in traffic, parked, and as the car the player is driving, but it steers and leans like a car.

## Source files

All sources were read from `danfour649/GTAfredericton`. `danfour649/mvtf-model-pipeline` holds records and scripts, and no newer copy of these models. Nothing was pushed to either repo.

| Street file | Source | What it is |
| --- | --- | --- |
| `peugeot.glb` | `assets/vehicles/pack/peugeot_505.glb` | Maroon Peugeot 505 used by the Massey parked car and the fleet |
| `truck.glb` | `assets/vehicles/coachwork/pickup.glb` | The work pickup modelled on 2026-12-29, short cab and open bed. No file in the repo is named "old truck" |
| `motorcycle.glb` | `assets/vehicles/draft7_motorcycle.glb` | The white Draft to Assets #7 sport bike |
| `ruby.glb` | `assets/characters/players/ruby.glb` | Ruby, the Brass Beaver waitress |
| `elder.glb` | `assets/characters/locals/local_elder_woman.glb` | Grey-haired local used across the street cast |
| `goth-woman.glb` | `assets/characters/beach_goths/goth_woman_corset.glb` | Beach Goth Party dancer |
| `goth-man.glb` | `assets/characters/beach_goths/goth_man_hat_chains.glb` | Beach Goth Party dancer |
| `moose.glb` | `assets/wildlife/moose.glb` | Moose |
| `bear.glb` | `assets/wildlife/black_bear_tripo_rigged.glb` | Black bear with idle and walk clips |
| `eagle.glb` | `assets/wildlife/bald_eagle_player_tripo.glb` | Bald eagle |
| `gull.glb` | `assets/wildlife/herring_gull_player.glb` | Bird Mode herring gull, cloned for the flock. Shoulder, hand and primary bones stay so the wings can flap |

The goth dancers come from the Beach Goth Party models. The River Quest fishing video is a separate film and does not contain those dancers.

Rebuild with Blender from the web repo root:

```sh
blender -b -noaudio --python-exit-code 1 -P tools/prep-hero-assets.py
```

The script decimates meshes, keeps one base-colour map at 512 px or less, drops extra clips, and bakes the Meshy 0.01 armature scale up to 1. Without that bake, Three's clone path draws the elder and the goths as specks. The street loader is the plain GLTFLoader already used for mini Rob, so the files are ordinary GLB with JPEG textures. Draco, meshopt and KTX2 are not enabled in that loader.

## Sizes

| File | Bytes |
| --- | ---: |
| peugeot.glb | 330,072 |
| truck.glb | 280,816 |
| motorcycle.glb | 374,032 |
| ruby.glb | 727,244 |
| elder.glb | 818,984 |
| goth-woman.glb | 1,072,948 |
| goth-man.glb | 863,276 |
| crow.glb | 304,740 |
| songbird.glb | 348,284 |
| dog.glb | 274,376 |
| cat.glb | 279,176 |
| **Total** | **5,673,948** |

Every file is under 5 MB. Goth-woman is a little over the 1 MB aim because of the texture and the walk clip.

## What it looks like

From the phone street camera the pickup reads as a blue-grey truck with a cab and an open bed. The motorcycle reads as a small white bike. The Peugeot keeps its maroon body. Ruby, the elder and the goths are small figures; the elder's grey hair is visible from above. The dog or cat is visible in the downtown clip. The crow and songbird load and move, but they were easy to miss in that short clip. Most other traffic and pedestrians are still boxes.

## Performance

Measured on the production preview in headless Chrome with SwiftShader software WebGL, phone portrait 390 × 844, demo scenario, after the street view had started. These numbers are not a phone GPU result.

| | Before | After |
| --- | ---: | ---: |
| Median frame interval | 116.7 ms | 166.6 ms |
| 95th percentile | 149.9 ms | 183.4 ms |
| Three.js draw calls | not recorded from the renderer | 56 |
| Cold extra model bytes on the Three path | 1,981,776 (`rob.glb`) | 7,655,724 (`rob.glb` plus the eleven street files) |

MapLibre and Canvas downloaded none of the street GLBs, before or after. On this software renderer the hero models add about 50 ms to the median frame. A real phone still needs a check. The pool caps are there so a crowded block does not clone a skinned mesh for every pedestrian.

## Rights

- Peugeot 505: City Vehicles Pack, sold as the seller's royalty-free AI-generated fleet. The pack notes say the files carry no real-brand marks. Confirm that licence still covers a public web build before shipping.
- Motorcycle: Tripo "Draft to Assets #7", prepared for the 3D game. Confirm the Tripo terms for a public web derivative.
- Ruby, the elder, the goths, and the wildlife: project models made with Meshy or Tripo for MVT Fredericton. Same confirmation before a public deploy.
- The pickup is in-house coachwork from the 3D game.

## Phone defects and fixes

1. No fight, and the moose could waste the player. A moose or bear that reaches you now flashes FIGHT and opens the bout. A punch does the same. Street hits no longer drain health.
2. Charges had no leash. A chase lasts about 4.5 seconds or 14 metres, then the animal walks home and waits before it can charge again.
3. Models jittered. Hero cars and pedestrians now keep one model per entity, and turning is eased. The moose uses its walk clip.
4. Gulls, the eagle and the bear were easy to miss. They now start near spawn, and the eagle flies low enough to read at street zoom. The flock uses the Bird Mode herring gull. Each bird flaps at 3 Hz with the hand-wing folded on the upstroke, glides between bursts, and starts on its own phase. Gull and eagle scale was brought down so they stay readable without covering the top HUD.
5. Too many maroon Peugeots, and hero cars looked flat. Peugeot is a smaller share of traffic, each hero car takes the same paint colour as its box car, and the cars use lit materials under the tilted street camera.
6. The fight was a flat side view. It is now a night riverbank bout with lights, fog, shadows, posed fighters, hit sparks, round text, a timer, and a special button. It still loads only when a fight starts.

## Next steps

1. Phone play on Daniel's Android, including a punch and a charge.
2. Fight poses are procedural bone turns. Authored fight clips would read better.
3. Give the motorcycle its own handling, or keep it as a visual stand-in.
4. Add a walk clip for Ruby if the procedural stride reads poorly.
5. Merge materials on the Peugeot and the truck so each car is one draw.

## Clips (Google Drive)

- [Folder](https://drive.google.com/drive/folders/1AlwXj5SXVma1l7EftsN1z_yT_Hp2faCn)
- [Downtown clip, phone portrait](https://drive.google.com/file/d/1H_Uwk76CuYhIsIKhg1A4DfnY8U3D0fqI/view)
- [NPCs and animals still](https://drive.google.com/file/d/1K0S4YKxBjEllTIONA5pwtHTbQCcSOgzf/view)
- [Downtown still](https://drive.google.com/file/d/183NsEkHQilq_Hf39UGzVq8ps0PlBwIEg/view)
- [Walk still](https://drive.google.com/file/d/1Jlb-Vm5rwdIk55x4fH_Y8gDDinHHwr2W/view)
- [Later still](https://drive.google.com/file/d/1L5-6qd-rvnyneKCXLwDxM4Nc-xvGwnXQ/view)
- [SHA-256 manifest](https://drive.google.com/file/d/1GeDS-RN4fxvUjGWKTdLzt3lLbE5Q6lyG/view)

## Epic round clips (Google Drive)

- [Wildlife and a fight, phone portrait](https://drive.google.com/file/d/1hhUlwN7GvG7j1oU84srEKS3Z_CCeuB_j/view)
- [Wildlife still](https://drive.google.com/file/d/1oiIRgFt80qtVxE7sueag6Bs5iFoc4qj3/view)
- [Fighter, portrait](https://drive.google.com/file/d/1aoPlmXOuwKuBiOOhMOTSyq16Tl3dhqJl/view)
- [Fighter, landscape](https://drive.google.com/file/d/18AFdfyFuV1cPWze94egGNgBWlnM64P0j/view)
- [SHA-256 manifest](https://drive.google.com/file/d/1HGZyYshQYLClM9ptHYFKbaVp92G733W1/view)

## Defect round clips (Google Drive)

- [Street and fight from the default start](https://drive.google.com/file/d/12US_rJptFaYl5ptBhnbtbjgb5IlieP7r/view)
- [Default start with gulls and eagle](https://drive.google.com/file/d/1mMx_X-PovqOSpPBSQqO_XRP0lo6siZVM/view)
- [Bear](https://drive.google.com/file/d/16E3Tcn3CU-MdHUKllyukdFyMDXkV2Z2r/view)
- [Fighter, portrait](https://drive.google.com/file/d/1MmY9o8mQCRIFtFgcw7TL2yuE7HjqpDZB/view)
- [Fighter, landscape](https://drive.google.com/file/d/1DKDHMwtpT2BZAyFkeNkExnyfl4OgLyRu/view)
- [SHA-256 manifest](https://drive.google.com/file/d/1d67iGSW6ebY5xO0dn1Ez7hDOBBUg2LqA/view)

## Bird Mode gull swap clips (Jan 2, 2027)

- Flock flapping clip: https://drive.google.com/file/d/1YwRZO2ze3GfpRzbTAp_7j75lXlwVZT5k/view (sha256 8d3e9fca2ad27881ba6e69595ee7e41f47a89ac4f478aa074291cf4aa94540d7, 526,426 bytes)
- Close still: https://drive.google.com/file/d/1wkrGVimGWaEUApriCLkxjzQ0e5p3oLWi/view (sha256 fddade4f55375dfb55f8825afa4a282d2ebda6a15328f95231409aaafb2ad9c7, 417,980 bytes)
- Checksums: https://drive.google.com/file/d/1AfU_4aMUecE9vDzrpqRIxRiiHjRBeW2n/view
