# River Quest

Open `/riverquest` or `/riverquest/` after `npm run dev`. The Vite build emits a separate page. Keep it out of the main navigation, preloads and sitemap. The robots meta tag requests exclusion from indexing. Anyone with the URL can still play a deployed build or download its assets.

## Playing

Hold the gold button to set distance, release to cast and wait for the float to dip. Strike within one second. Hold to reel and let go on runs. Keep the tension marker between the red ends. Release the salmon to cast again. Space or T controls the same sequence. Pause opens the instructions. Sound effects are opt-in. Best weight persists in browser storage when available.

## Art sources

The two web derivatives come from GTAfredericton at `9f9a9cb3` and live under `public/riverquest/`. Before public deployment, confirm distribution clearance for both derivatives. Keep high-resolution sources in the game repository.

- `assets/characters/fishing_rob/fishing_rob.glb` retains the 65-joint skeleton. The web copy uses 42,447 triangles and JPEG textures up to 1024 pixels. The web pose solver controls casting, grip, reeling and the catch without shipping the game animation library.
- `assets/wildlife/atlantic_salmon_tripo.glb` retains its 4,906 triangles with textures limited to 512 pixels.
- Offline preparation used glTF Transform 4.5.1 for welding, deduplication and pruning, meshoptimizer 1.3.0 for character simplification and sharp 0.35.6 for JPEG conversion at quality 84. The web build consumes the prepared files directly.
- Water, skyline, fishing gear, lighting and pier are procedural. Font and Three.js licences accompany the page in `public/riverquest/notices.txt`.

## Verification

Run `npm test` for the production build, route isolation checks and simulation tests. For a physical phone pass, check portrait, landscape, rotation during a catch, interrupted holds, pause, return from background, both loss conditions and a full cast through release. Measure sustained frame times and cold load on the target device.
