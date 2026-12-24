# Bridgewright Vale — build verification

Built and verified locally. **Nothing submitted.**

## Source inventory and line counts

All authored repository text was written as complete files with the write tool.
The supplied `vendor/makefun-game.ts` was read but never modified.
Screenshots are real binary browser captures, not authored image placeholders.

| Game file | Lines | Job |
| --- | ---: | --- |
| `game/index.html` | 19 | Offline shell |
| `game/style.css` | 54 | Responsive viewport |
| `game/data.js` | 328 | Honest-scale atlas |
| `game/world.js` | 249 | Terrain, graph, Dijkstra, accessibility |
| `game/render.js` | 608 | Software-3D scene and vehicles |
| `game/character.js` | 196 | Hero tailoring, visibility, reeds and rocks |
| `game/game.js` | 471 | Rules and complete day/win loop |
| `game/hud.js` | 508 | Menus, map, checklist, decisions, ledger |
| `game/audio.js` | 200 | Nonmusical WebAudio effects |
| `game/main.js` | 251 | Boot, input, shot staging, inspection API |
| **Game source total** | **2,884** | No libraries or network assets |

Supporting files: `main.ts` (38 lines), `serve.ts` (40),
`tests/rules.mjs` (299), `README.md` (167), `LICENSE` (21),
`package.json` (11), `shots.json` (6), and `.makefun/owner.json`
(one exact JSON record without a trailing newline).
This report and the four JPEGs complete the authored repository inventory.

## Node rules

Command: `node tests/rules.mjs`.

**35 / 35 pass.** Tests cover:

- real data counts 6 / 24 / 36 / 48 / 9 / 4 / 24;
- four places per district, two commissions per place, valid unique edges;
- full graph connectivity, unbuilt/scaffold exclusion, Dijkstra shortcuts;
- minimum-construction route plans and computed scale;
- exact timber/stone deductions, insufficient supplies, duplicate-build guards;
- timed construction, nearby acceleration, unattended continuation;
- commission acceptance, one-load guard, destination checks, one-time pay;
- reputation/material rewards, dusk expiry, closed boards;
- long-dusk/dawn cycle and permanent-span retention;
- accessibility improvement, real-route toll income;
- connected-valley results screen and free play;
- gorge collision, cart crossing, river-boat mounting, high glider launch;
- landmark bonuses, penniless supply recovery, checkpoint restart, seeded RNG.

## Browser verification

Playwright-core, headless local Chromium, 1280×800, device scale 1.
The installed Chromium binary was used because `/opt/meta-chromium/chrome`
requires an unavailable host WebGL-domain policy at launch.

**0 page errors · 0 console errors · 0 external requests.**

The actual `window.bridgewright` rules were used to:

1. Start a fresh game and walk on the home bluff.
2. Take a commission at its origin.
3. Spend timber on span 0 and advance its real construction timer.
4. Mount a cart and move across the completed bridge, without teleporting across.
5. Deliver at the named destination and receive payment.
6. Cross dusk, inspect its ledger, open the map, and reach the dawn summary.
7. Mount and move a river boat; launch and move a glider at the Threadlight.
8. Build the full graph from genuine endpoints, reach the results screen,
   resume free play, save to localStorage, reload, and retain the won world.
9. Exercise keyboard entry and the mute toggle to start WebAudio without errors.

External tooling and logs are outside the repository:
`../capture.mjs`, `../browser-report.json`, and `../cover-768.jpg`.

## Real screenshots

| File | Bytes | What it shows |
| --- | ---: | --- |
| `screenshots/1-play.jpg` | 229,801 | Large coat-and-hat bridgewright with timber, handcart, partly built deck and scaffolds, beacon tag, Otterholt, routes, map, tasks, computed timber/stone investment choices, 04:12 dusk clock |
| `screenshots/2-map.jpg` | 183,891 | All six district bands, 24 named places, all 36 span edges, solid roads, dashed plans, red route, legend and network statistics |
| `screenshots/3-title.jpg` | 188,701 | Large original title, one-sentence permanent-crossing mechanic, valley diorama, menus, controls and honest scale |
| `screenshots/4-dusk.jpg` | 219,231 | Cart and bridgewright on stone deck, lanterns and windows lit, +26c/+5 stone delivery banner, long-dusk ledger |

Every image is 1280×800 JPEG and below 250 KiB (256,000 bytes).
All four include the data-generated scale footer.

### 768px cover inspection

Inspected the actual 768×480 downscale. The clock, span count, coins,
shrink percentage, timber/stone totals, goal headings, settlement/beacon names,
construction progress and the two build-cost choices remain readable.
The hero, cart, scaffolding, route and map remain visually distinct.
Secondary helper text and the bottom control strip are small at this size;
these are the weakest parts of the reduced layout.

## Reproducible packaging

Ran `node main.ts` twice, with `MAKEFUN_OUTPUT_DIR` set respectively to
`/tmp/bridgewright-vale-a` and `/tmp/bridgewright-vale-b`.
Both produced a 1,204,395-byte canonical dossier. `diff -r` exited **0**,
with no differences in the game tree, screenshots, or dossier.
The kit accepted every requested cap with no dossier refusals.

## Known simplifications

- Materials use a shared inventory rather than enforced per-stack capacity.
  Mode capacities communicate roles; cart and boat travel are genuinely distinct.
- The hero is a camera-facing polygon model, not an animated skeletal mesh.
- Decorative toll walkers and the shortest-path traffic-income simulation are
  separate systems; income itself is computed from real routed journeys.
- “Valley shrunk” measures reduced journey effort against a stated detour
  baseline, not a physical contraction of terrain coordinates.
- Secondary text is small in the 768px downscale.

These boundaries are also documented in `README.md` rather than hidden.
