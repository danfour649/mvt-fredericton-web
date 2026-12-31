# Billion Dollar Blitz

Play as Sue Holt in a timed race from the Legislature. The fastest run to spend exactly $1 billion wins. The routes, spending, props and 40 jokes are fictional. The map compresses Fredericton into one screen.

## Run locally

Run `npm ci`, then `npm run dev` and open `/gnb`. Share [mvtfredericton.ca/gnb](https://www.mvtfredericton.ca/gnb). Vite and Vercel also accept `/gnb/` and the original `/blitz` and `/blitz/` links. The page has its own entry, stays out of the main navigation and sitemap, and requests no indexing.

For a standalone playtest, run `node tools/blitz-offline.mjs`. Open `dist/Billion-Dollar-Blitz.html` in a modern browser. An optional final argument sets the output path. Build the regular site first if using the same output folder, since Vite clears it. The file embeds the Three.js scene, Legislature, animated runner, fonts, portrait, notices and fallback images. It uses local sound effects and makes no network requests.

## Play

1. Tap **Start run**. The clock includes time spent choosing.
2. Pick a building on the map, use the gold buttons or press **1**, **2** or **3**. Sue runs the route carrying the budget case.
3. Tap **Sprint** or press **Space** while the marker is green. One try each way. A hit makes the rest of that leg 2.5 times faster.
4. At the stop, tap **Run back** or press **Space**. Money counts on arrival at the Legislature. The last trip pays only the balance left.
5. Read the receipt and open **Question period** to catch every joke from the run. Replay to beat the best time stored in this browser.

| Key | Stop | Fictional payment | One way before sprint |
|---|---|---:|---:|
| 1 | Chancery Place · public workers’ union | $100 million | 1.95 s |
| 2 | Place 2000 · teachers’ union | $175 million | 3.15 s |
| 3 | Dr. Everett Chalmers Regional Hospital · nurses and beds | $250 million | 4.25 s |

**P** or **Escape** opens the pause menu. Switching tabs pauses play. Tap Sue’s portrait or press **F** for a closer view that follows her on each leg. **C** or **Street view** switches to her eye-level view. Toggle either again for the whole map. Help offers both choices on phones. Devices set to reduce motion skip the follow zoom and show Sue in a still pose. Devices without WebGL use a rendered map and a still of the same character. Wine and slim cigarettes on the picnic table are optional 19+ scenery with no score effect. Street view and picnic props require WebGL.

## Source and checks

- `src/blitz/run.ts` owns the timer, trips and scoring. `city.ts` builds the board. `main.ts` handles controls and screens.
- Keep `src/blitz/trips.json` in sync with `GTAfredericton/assets/blitz/trips.json`. Both versions share copy, timing, prices and jokes. The Godot arcade uses a rendered board in the boot menu under **Scenarios → Sue Holt**. Its best time is independent of the browser.
- The runner in `public/blitz/sue.glb` uses a custom skeleton with Idle and Run animations. The sprint increases playback speed. `runner.ts` draws Sue in a separate viewport anchored to her position on the street. The interview is a private modelling reference. The character, still portrait, MVTF Legislature and third-party notices are credited in `public/blitz/credits.txt`. The model pipeline record is `projects/sue-holt/README.md`.
- Run `npm run test:unit -- src/blitz` for scoring and control rules. Run `npm run build` and `node --test --test-name-pattern=Blitz test/build.test.mjs` for the separate entry and assets.

## Asset checks

[The runner passed the MVTF gate](blitz-qa/sue.json) with all 18,354 exported vertices weighted. Its two warnings concern split vertices at seams and hidden face pairs. [The existing Legislature report](blitz-qa/assembly.json) flags 24 separate window panes and overlapping surfaces in trim, metal, stone and roof sections. The game uses the original building mesh and recolours it at load time. Check the trim in street view when updating this asset.

## Facebook and Messenger

Share **https://www.mvtfredericton.ca/gnb**. The initial HTML exposes a single 1200 × 630 JPEG with the illustrated cover and title. The same card appears in the Open Graph and X metadata. Tracking parameters do not change the canonical link. The game measures the visible height when the in-app toolbar moves and keeps the map controls in place when Android enlarges the text. The pause menu can scroll. Switching away pauses the run. Restricted audio or storage still allows play. A failed or stalled model switches to the rendered board.

With Playwright available, run these against a running Vite preview. Set CHROME_BIN to use an installed Chromium.

- Run `node tools/blitz-layout.cjs` for the Android WebView simulation. It checks both screens at ten sizes, three text settings, a toolbar resize, pause and resume, and a touch round trip without WebGL, audio or storage.
- Run `node tools/blitz-card.cjs` to re-render the JPEG from the title art. Rebuild after changing the image.
- Both commands accept a complete URL as the first argument. For a device check, inspect the preview in a Facebook draft, open the game, collapse the toolbar, start a trip, switch apps and resume. No post is needed.
