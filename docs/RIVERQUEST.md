# River Quest

Open `/riverquest` or `/riverquest/` after `npm run dev`. The Vite build emits a separate page. Keep it out of the main navigation, preloads and sitemap. The Fishing mode v3 section at `/3d/#fishing-mode-v3` links directly to the game and the game links back to that section. The robots meta tag requests exclusion from indexing. Anyone with the URL can still play a deployed build or download its assets.

## Playing

Hold the gold button and release in the green band. If you wait between casts, Rob turns, taps his boot, checks his watch and points to the button. After the first catch or a miss, he waits about eight seconds before turning and repeats every twenty seconds. Aim or cast to interrupt him. Reduced motion skips the routine. From bass onward, tap the jumping fish or aim with the arrow keys before you cast. The distance cycles while you hold. Tap when “Strike!” appears. Hold to reel and let go on runs. Keep the tension marker between the red ends. Space or T controls the same sequence. Pause opens the instructions.

| Level | Water | Fish | Position | Tackle | Range | Strike window |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Killarney Lake | Yellow perch | Dock | Worm and float | 4–14 m | 1.75 s |
| 2 | Grand Lake | Smallmouth bass | Dock | Crankbait | 6–19 m | 1.35 s |
| 3 | Nashwaak River | Atlantic salmon | Wading | Black Dose fly | 7–20 m | 0.97 s |
| 4 | Saint John River | Atlantic sturgeon | Canoe | Bottom rig with roe | 9–24 m | 0.86 s |
| 5 | Bay of Fundy | Blue shark | Offshore boat | Wire leader and mackerel | 12–30 m | 0.76 s |

Perch accept any cast. The other species have progressively smaller landing zones and stronger runs. Eagles go after bass and sturgeon, a bear goes after salmon and an [orca hunts the blue shark](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/prionace-glauca/).

When Save Fish appears, lift your finger and tap once as the white marker crosses the green band. The target shifts on every encounter. The touch window shrinks from about 670 ms for bass to 260 ms for shark. On keyboard, press Space in green or release it in green if already reeling. Releasing early leaves time to press again. The keyboard window is wider, about 450 ms for shark. Holding through the whole encounter, tapping or pressing outside green loses the fish. A stolen fish earns no points.

Landing a fish scores points for level, relative weight, power, accuracy and wildlife defence. Release it to move on, or tap Keep to cook it with Rob. During the meal, Recipe PDF opens a one-page recipe with a photo from that level. Continue advances when you are ready. Both choices count the same landing. Landing the shark awards a Master Angler trophy and a badge on the catch photo and in Pause. After the shark, keep fishing or choose an unlocked spot from Pause between casts. Every visit starts at the lake. The badge, unlocked spots, heaviest fish and the personal high score persist in this browser when local storage is available. Score and catch count last for the current session.

After a catch, Rob celebrates and the fish wriggles in his hands. Tap Photo within 22 seconds for your first catch and 14 seconds for subsequent catches. Taking a photo stops the countdown. Pause, the FM panel, browser backgrounding and open dialogs suspend gameplay. If the fish gets loose, it returns to the water and you keep your catch, score and unlocked level. The fish icon counts landings, the star shows points and the trophy shows the high score.

Tap Photo before Keep or Release for a 1080 × 1350 JPEG. The photo includes Rob, his gear, the catch, wildlife, location, cast distance, fight time, score, personal record and the local date. It is generated on the device. Use Save / Share on browsers that support file sharing, Download photo or press and hold the image. If the Facebook browser blocks these, use Copy catch link and paste it into Safari or Chrome. The URL fragment encodes the visible catch details and date, with no image upload. The destination renders a new pose for the same catch. Opening a card never grants progress or saves a score.

Optional 19+ breaks alternate between Alpine and Player’s after releasing a fish or continuing from a meal. They are off by default and require an explicit choice each session. Tap in the green band to add a stamp to later photos, or skip. Breaks never affect scoring, difficulty or access to fishing spots. Disable them in Pause to clear the stamps. The brand appearances are fictional and imply no endorsement.

## MVTF FM and sound

Pause stops FM. Resume restarts it only if it was playing before the pause. Open FM to change station, skip, pause or toggle fishing sounds. The game uses the site's shared radio engine. River Quest cues CFHA 91.7 and “One More Cast” on entry. The engine tries autoplay and retries on the first gesture, including the end of a touch hold. It respects the site mute and music volume. Other pages keep their regular startup behaviour. The song is a mobile MP3 transcode of the project's `GTAfredericton/assets/radio/cfha_one_more_cast.ogg`.

The 13 clips under `public/riverquest/audio` were generated with [ElevenLabs Sound Effects v2 via fal.ai](https://fal.ai/models/fal-ai/elevenlabs/sound-effects/v2), trimmed, levelled and encoded offline as mono MP3. The cast layers the rod and outgoing line. The drink layers a can opening and a sip. Effects use Web Audio separately from the FM media elements. No generation requests or service keys are needed during play.

## Art sources

The two web derivatives come from GTAfredericton at `9f9a9cb3` and live under `public/riverquest/`. Before public deployment, confirm distribution clearance for both derivatives. Keep high-resolution sources in the game repository.

- `assets/characters/fishing_rob/fishing_rob.glb` retains the 65-joint skeleton. The web copy uses 42,447 triangles and JPEG textures up to 1024 pixels. The web pose solver controls casting, grip, reeling and the catch without shipping the game animation library.
- `assets/wildlife/atlantic_salmon_tripo.glb` retains its 4,906 triangles with textures limited to 512 pixels.
- Offline preparation used glTF Transform 4.5.1 for welding, deduplication and pruning, meshoptimizer 1.3.0 for character simplification and sharp 0.35.6 for JPEG conversion at quality 84. The web build consumes the prepared files directly.
- Perch, bass, sturgeon, shark, black bear, bald eagle, orca, puffin, water, skyline, fishing gear, boats, lighting and pier are procedural. Rob uses his knees, spine and arms to lift the rod and wind down. The canoe and offshore boat move with Rob and his gear while the horizon stays level. Reduced motion skips the swell, body pump, puffin flyby and entrance. Font and Three.js licences accompany the page in `public/riverquest/notices.txt`.

## Verification

Run `npm test` for the production build, route isolation checks and simulation tests. For a physical phone pass, check portrait, landscape, rotation during a catch, interrupted holds, pause, return from background, both loss conditions and a full cast through release. Measure sustained frame times and cold load on the target device.

### Embedded mobile browsers

River Quest uses 2D Play’s `hudTextScale` and a 100 px text probe. The title and controls compensate for font inflation. Readouts can grow until space runs out. The visible viewport and measured control height set the available space for the catch panel. A missing script leaves browser guidance, and a 20-second stall offers a retry while allowing the download to finish. The GLBs load from the same origin in full. The 3D film page’s workaround for video byte ranges does not apply.

With Playwright available to Node, run `node tools/riverquest-layout.cjs` against `npm run preview`, or supply the full page URL as the first argument. Set `CHROME_BIN` if using an installed Chromium. The audit sets a Facebook Android browser identifier, exercises ten viewport sizes at 100%, 170% and 200% text sizes, and checks the 56 px control and 12 px spacing rules. This simulates WebView constraints. Device acceptance still needs the actual Facebook app.

## Share image and prop variations

The link preview uses a static 1200 × 630 JPEG, framed from the Grand Lake 1.40 kg bass catch with the corrected hand poses. It omits the personal score, date and optional break stamps. Both social cards use the canonical production URL, so a protected preview deployment can only be checked for the HTML tags and local asset.

The three can wraps and three pack designs are original period-inspired drawings. The mountain lettering draws on [Moosehead’s Alpine artwork](https://moosehead.ca/brands/alpine-lager/), and the sailor badge and stripes draw on a [Canadian Player’s billboard](https://commons.wikimedia.org/wiki/File:Players_pack_on_billboard.jpg). Individual releases and dates are unverified. Each prop picks a different design the next time it appears. Only the previous design index for each prop is saved locally. If storage is blocked, variation works within the current page.

## Round 5 Facebook playtest

[Round 4](https://github.com/danfour649/mvt-fredericton-web/pull/118) is the baseline. Open [River Quest](https://www.mvtfredericton.ca/riverquest) inside the Facebook app.

- Paste the game link into a Facebook draft and check that the preview shows Rob holding the bass. There’s no need to publish the post.
- Wait for Rob to point, then hold Cast. Check that the first gesture starts the music when autoplay is blocked. Pause the song, toggle fishing sounds and confirm the music stays paused.
- Let a fish slip free. Check that the count rises only once. Take a photo of another fish and wait past the deadline before releasing. Compare the fish count and points with Pause.
- Check Rob’s entrance and the cast controls with the Facebook toolbar visible and hidden.
- Tap a rising fish and release in the green band. Note the species and distance if the cast lands somewhere unexpected.
- During a wildlife encounter, check whether there is enough time to lift your finger and tap Save Fish in the green band. Check an early tap and a late tap too.
- Switch away during a fight, then return and resume. Check that the reel responds to a fresh touch.
- Save a catch photo before releasing the fish. Compare the score and weight with the game and check that the file appears on the phone. Also open the copied link in a different browser and compare the restored card.
- Try Keep at each level and check the recipe and photo match the species. On the last level, check for the trophy before the photo timer starts and the badge in Pause after refreshing.
- Decline the optional breaks and confirm release advances immediately. If eligible, test opt-in, skip and disabling them in Pause.
- Inspect the belly and tail grips on the catch screen and saved PNG. During optional breaks, check finger contact at rest, halfway up and at the mouth. Check that the same design stays in place through the motion and changes the next time that prop appears.
- Try returning to an unlocked spot from Pause. Reload and verify that the high score persists while the current score resets.

For a reproducible report, include the phone and browser, screen orientation, what you did, and what happened. For layout issues, note whether the browser toolbar was visible and whether text size was enlarged.
