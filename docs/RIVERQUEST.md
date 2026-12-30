# River Quest

Open `/riverquest` or `/riverquest/` after `npm run dev`. The Vite build emits a separate page. Keep it out of the main navigation, preloads and sitemap. The Fishing mode v2 section at `/3d/#fishing-mode-v2` links directly to the game and the game links back to that section. The robots meta tag requests exclusion from indexing. Anyone with the URL can still play a deployed build or download its assets.

## Playing

Hold the gold button to set distance, release to cast and wait for the float to dip. Tap when “Strike!” appears. Hold to reel and let go on runs. Keep the tension marker between the red ends. Space or T controls the same sequence. Pause opens the instructions. Sound effects are opt-in.

| Level | Water | Fish | Strike window |
| --- | --- | --- | --- |
| 1 | Killarney Lake | Yellow perch | 1.85 s |
| 2 | Grand Lake | Smallmouth bass | 1.55 s |
| 3 | Nashwaak River | Atlantic salmon | 1.3 s |
| 4 | Saint John River | Atlantic sturgeon | 1.1 s |
| 5 | Bay of Fundy | Blue shark | 0.95 s |

Landing a fish scores points for level, relative weight and cast power. Releasing it advances to the next spot. After the shark, keep fishing or choose a spot from Pause between casts. Every visit starts at the lake. Unlocked spots and best weight persist when storage is available. Score and catch count last for the current session.

Tap Photo before releasing for a 1080 × 1350 PNG of Rob with the catch. The image includes level, species, location, weight, catch number, points, score and the device's local date. It is generated on the device. Use Download photo or try pressing and holding the image in browsers with limited support for downloads.

## Art sources

The two web derivatives come from GTAfredericton at `9f9a9cb3` and live under `public/riverquest/`. Before public deployment, confirm distribution clearance for both derivatives. Keep high-resolution sources in the game repository.

- `assets/characters/fishing_rob/fishing_rob.glb` retains the 65-joint skeleton. The web copy uses 42,447 triangles and JPEG textures up to 1024 pixels. The web pose solver controls casting, grip, reeling and the catch without shipping the game animation library.
- `assets/wildlife/atlantic_salmon_tripo.glb` retains its 4,906 triangles with textures limited to 512 pixels.
- Offline preparation used glTF Transform 4.5.1 for welding, deduplication and pruning, meshoptimizer 1.3.0 for character simplification and sharp 0.35.6 for JPEG conversion at quality 84. The web build consumes the prepared files directly.
- Perch, bass, sturgeon, shark, water, skyline, fishing gear, lighting and pier are procedural. The rod and head poses use the existing skeleton. The entrance respects reduced motion and casting interrupts it. Font and Three.js licences accompany the page in `public/riverquest/notices.txt`.

## Verification

Run `npm test` for the production build, route isolation checks and simulation tests. For a physical phone pass, check portrait, landscape, rotation during a catch, interrupted holds, pause, return from background, both loss conditions and a full cast through release. Measure sustained frame times and cold load on the target device.

### Embedded mobile browsers

River Quest uses 2D Play’s `hudTextScale` and a 100 px text probe. The title and controls compensate for font inflation. Readouts can grow until space runs out. The visible viewport and measured control height set the available space for the catch panel. A missing script leaves browser guidance, and a 20-second stall offers a retry while allowing the download to finish. The GLBs load from the same origin in full. The 3D film page’s workaround for video byte ranges does not apply.

With Playwright available to Node, run `node tools/riverquest-layout.cjs` against `npm run preview`, or supply the full page URL as the first argument. Set `CHROME_BIN` if using an installed Chromium. The audit sets a Facebook Android browser identifier, exercises ten viewport sizes at 100%, 170% and 200% text sizes, and checks the 56 px control and 12 px spacing rules. This simulates WebView constraints. Device acceptance still needs the actual Facebook app.

## Round 3 Facebook playtest

[Round 2](https://github.com/danfour649/mvt-fredericton-web/pull/116) is the baseline. Open [River Quest](https://www.mvtfredericton.ca/riverquest) inside the Facebook app.

- Check Rob’s entrance and the cast controls with the Facebook toolbar visible and hidden.
- Switch away during a fight, then return and resume. Check that the reel responds to a fresh touch.
- Save a catch photo before releasing the fish. Compare the score and weight with the game and check that the file appears on the phone.
- Release the catch and check that the next spot opens. Try returning to an unlocked spot from Pause.

For a reproducible report, include the phone and browser, screen orientation, what you did, and what happened. For layout issues, note whether the browser toolbar was visible and whether text size was enlarged.
