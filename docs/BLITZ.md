# Billion Dollar Blitz

Play as Sue Holt in a timed race from the Legislature. The fastest run to spend exactly $1 billion wins. The routes, spending, props and 40 jokes are fictional. The map compresses Fredericton into one screen.

## Run locally

Run `npm ci`, then `npm run dev` and open `/blitz`. As with River Quest, Vite and Vercel serve both spellings with and without a trailing slash. The page has its own entry, stays out of the main navigation and sitemap, and requests no indexing.

For a standalone playtest, run `node tools/blitz-offline.mjs`. Open `dist/Billion-Dollar-Blitz.html` in a modern browser. An optional final argument sets the output path. Build the regular site first if using the same output folder, since Vite clears it. The file embeds the Three.js scene, Legislature, fonts, portrait, notices and fallback images. It uses local sound effects and makes no network requests.

## Play

1. Tap **Start run**. The clock includes time spent choosing.
2. Pick a building on the map, use the gold buttons or press **1**, **2** or **3**. The case runs the route for you.
3. Tap **Sprint** or press **Space** while the marker is green. One try each way. A hit makes the rest of that leg 2.5 times faster.
4. At the stop, tap **Run back** or press **Space**. Money counts on arrival at the Legislature. The last trip pays only the balance left.
5. Read the receipt and open **Question period** to catch every joke from the run. Replay to beat the best time stored in this browser.

| Key | Stop | Fictional payment | One way before sprint |
|---|---|---:|---:|
| 1 | Chancery Place · public workers’ union | $100 million | 1.95 s |
| 2 | Place 2000 · teachers’ union | $175 million | 3.15 s |
| 3 | Dr. Everett Chalmers Regional Hospital · nurses and beds | $250 million | 4.25 s |

**P** or **Escape** opens the pause menu. Switching tabs pauses play. **C** or **Street view** switches to the runner’s view on moving legs. The setting is also in Help, including on phones. Wine and slim cigarettes on the picnic table are optional 19+ scenery with no score effect. The game respects reduced motion and uses a still of the same map when WebGL is unavailable. Street view and picnic props require WebGL.

## Source and checks

- `src/blitz/run.ts` owns the timer, trips and scoring. `city.ts` builds the board. `main.ts` handles controls and screens.
- Keep `src/blitz/trips.json` in sync with `GTAfredericton/assets/blitz/trips.json`. Both versions share copy, timing, prices and jokes. The Godot arcade uses a rendered board in the boot menu under **Scenarios → Sue Holt**. Its best time is independent of the browser.
- The moving map piece is a budget case with sneakers. Sue’s still portrait, the MVTF Legislature and third-party notices are credited in `public/blitz/credits.txt`. The model pipeline record is `projects/sue-holt/README.md`.
- Run `npm run test:unit -- src/blitz` for scoring and control rules. Run `npm run build` and `node --test --test-name-pattern=Blitz test/build.test.mjs` for the separate entry and assets.
