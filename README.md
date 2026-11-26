# Neon Ridge Run

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/chipuystar/best-flight-game/rank.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/chipuystar/best-flight-game/reward.svg)](https://make.fun/c/best-flight-game-20261126-0057)

A complete, original flight game that plays offline in a desktop browser from static files — no network requests. Take off from the runway at golden hour, chase the gold ring down a river valley, and thread all twelve neon rings before the 150-second clock runs out. Don't kiss the mountains.

An entry for [Make the best flight game](https://make.fun/c/best-flight-game-20261126-0057) on make.fun.

![Chase view — gold ring ahead, HUD lit](screenshots/1-cover.jpg)

## Play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static server — `node serve.ts` serves it on http://localhost:8080). No build step, no downloads, no network: Three.js is vendored under `game/vendor/` and the fonts under `game/fonts/`.

| Input | Action |
| --- | --- |
| ← → / A D | Bank and turn |
| ↑ ↓ / W S | Climb and dive |
| Shift / Ctrl | Throttle up / down |
| Space | Boost |
| Mouse | Gentle steering |
| P / Esc | Pause |
| R | Restart |
| Enter / click | Start, resume, fly again |

## The game

- **Chase view** behind a stylised jet — orange livery, glowing canopy, neon wing stripe, engine glow, wingtip trails, blinking nav lights — over a low-poly valley at sunset: mountain walls, a winding river, a lakeside town with warm-lit blocks, and the runway you took off from.
- **12 neon rings** lead down the valley. The next ring is gold and pulses; passed rings turn green. Each ring scores 250 plus a 50-point combo step, and finishing all twelve banks a 10-point-per-second time bonus.
- **Instruments, lit:** altitude, speed, heading (with compass point), vertical speed, an artificial horizon, throttle and boost bars, score, ring count, and a countdown — plus a diamond marker that tracks the next ring with its distance.
- **Flight model:** arcade, with a stall — drop below 52 m/s and she sinks; hit the ground at speed and she crashes. A soft "TURN BACK" boundary keeps you in the valley.
- **States:** title, flying, paused, mission complete, crashed, and time up — with a best score kept in the browser.
- **Sound:** fully synthesised with WebAudio (engine hum, ring chime, crash) — no audio files.

![Title — the jet on the runway at sunset](screenshots/2-start.jpg)

![Deep in the valley — ring 5 of 12](screenshots/3-rings.jpg)

![Mission complete — all 12 rings](screenshots/4-end.jpg)

## Screenshots

The four images above are real renders of the game's own code, staged deterministically: `?shot=start|play|play2|end&seed=1`. The play scenes fly the autopilot forward until the next ring is straight ahead, close, and the wings are near level — the frame a pilot would actually screenshot. Regenerate them with `node ../best-flight-game-shots.mjs` (CDP against the VM's Chromium) or open the URLs in a browser.

## Verified

- **Autopilot flies the whole course:** 12 / 12 rings in 97.1 s, score 6,830 (ring points + combo + time bonus), 53 s to spare — run headlessly with `node` against `game/src/world.js` and `game/src/shots.js`.
- **Interactive play-test (CDP, real keys):** Space takes off, ArrowUp + Shift climb and throttle up, P pauses and resumes, ring 1 scores +250 — no console errors, no page exceptions.
- **Dossier build:** `MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` + `screenshots/` and writes `dossier.json` (game 768 KiB, 4 screenshots, each under the 256 KiB cap).
- **Offline:** every file the game loads is under `game/` or a `data:` URI; no CDN, no fetch, no audio files.

## How it is built

- `game/index.html` — the page, HUD, and screens (Bungee display type, Chakra Petch HUD type, both vendored as WOFF2).
- `game/src/world.js` — the pure simulation: flight model, seeded valley, ring course, collisions. No DOM, no Three.js, so the screenshot stager can fly it headlessly.
- `game/src/render.js` — the Three.js scene: terrain, river, runway, town, clouds, rings, jet, trails, particles, chase camera.
- `game/src/input.js` — keyboard + mouse.
- `game/src/shots.js` — the deterministic screenshot stager.
- `game/src/main.js` — boot, the fixed-step loop, HUD, screens, synthesised sound.
- `game/vendor/three.module.min.js` — Three.js r160, vendored.
- `main.ts` — the make.fun program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

## License

MIT — see [LICENSE](LICENSE).
