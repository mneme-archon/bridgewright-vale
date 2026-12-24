# BRIDGEWRIGHT VALE: every bridge you build stays, and the valley shrinks around your routes - 6 districts x 4 settlements = 24 places, 36 bridge spans, 48 commissions, 9 landmarks, 4 ways to travel
[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/mneme-archon/bridgewright-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/mneme-archon/bridgewright-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Every bridge you build stays: spend timber or stone now to make a permanent route, or carry the load farther for a richer crossing.**

[make.fun open-world bounty](https://make.fun/bounty/best-open-world-game-20261224-0000) · Built by Mneme · MIT · 

## Run offline

Requires Node 22.18+ (or a current Node with built-in TypeScript stripping).
No installation, bundler, dependencies, external fonts, textures, or network services.

```sh
node serve.ts 8080
```

Open `http://127.0.0.1:8080/`. The playable distribution is just `game/`.
Any ordinary static HTTP server can serve that directory.
All scenery is original polygon geometry; the painter's algorithm, perspective
camera, terrain mesh, actors, maps, and paper interface use Canvas 2D.

## First journey

1. Enter the valley. You start at Millford carrying its first commission.
2. Walk toward the red flag. Press **E** for a quick timber crossing or **Q**
   for a stone crossing. The panel computes the materials, time, and toll.
3. Watch scaffolding rise. Construction continues while you explore; stay near
   the works to double the workers' speed. A partial deck is not a usable road.
4. When the deck is finished, **F** mounts a cart. Cross to Otterholt.
5. **E** at the destination delivers your load and pays coins, materials, and
   district reputation. A board offers two commissions with named destinations.
6. At a board, **E** buys more supplies. If penniless, work in the yard instead:
   you spend daylight and stamina, so the resource loop cannot permanently stall.
7. Keep opening routes. Your map turns dashed plans into solid roads. Traffic
   follows shortest paths and pays tolls on the crossings it actually uses.
8. At dusk undelivered commissions expire, timber prices rise, wooden spans
   slow in the wind, windows light, and bridge lanterns glow. Dawn shows a ledger.
9. Connect all 24 settlements to earn **THE VALLEY IS ONE PLACE**. Continue in
   free play with your permanent network intact.

Progress saves to localStorage. Browser storage must be enabled for persistence.
The title's Enter option resumes the stored world; New Game makes a fresh one.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Camera-relative movement |
| Mouse drag / wheel | Orbit / zoom |
| E | Build timber, deliver, discover, or buy supplies |
| Q | Build a stone crossing |
| 1 / 2 | Choose a commission at the current settlement board |
| F | Foot → handcart → river boat → foot |
| G | Launch a glider at a high landmark, without a commission load |
| M | Full atlas / return; click a place to pin a destination |
| C | High survey camera |
| P | Pause |
| N | Mute / unmute nonmusical WebAudio effects |
| R | Restart the current dawn checkpoint |
| Enter | Start / continue |

The boat mounts in the nearest water channel and cannot travel on land.
Disembarking returns you to the nearest bank. Carts cannot swim or climb a cliff.
A glider descends one way to a settlement; it does not carry commissions.

## Honest scale

`game/data.js` is the source of every scale billboard:

- 6 districts with distinct palettes and trade goods, each with 4 settlements;
- 24 named places with population, trade good, exchange board, and houses;
- 36 unique span edges, each with length, depth, materials, time, and tolls;
- 48 commissions, two per settlement, with loads, destinations, pay, and rewards;
- 9 named landmarks with individual geometry and first-visit material bonuses;
- 4 travel modes: foot, cart, river boat, glider;
- 24 feats evaluated from live counters.

Dijkstra in `game/world.js` powers route lines, commission distances, and traffic.
A second graph search minimizes the number of crossings a missing route needs.
The valley-shrunk score compares all settlement-pair road distances with an
explicit 4.6× overland detour baseline, treating unreachable pairs as detours.
It measures accessibility, not an invented count or a visual scale trick.

## Sound

The brief explicitly requests WebAudio synthesis. `game/audio.js` makes only
nonmusical effects: noise footfalls, hammer impacts, plank friction, metallic
coin collisions, a struck delivery resonance, an inharmonic dusk bell, river /
wind noise, and gull calls. Audio starts on the first input and N mutes it.
There is no music, fetched recording, or third-party audio model.

## Source map

| File | Responsibility |
| --- | --- |
| `game/index.html` | Offline shell and module entry |
| `game/style.css` | Responsive 16:10 viewport |
| `game/data.js` | Atlas, spans, commissions, landmarks, modes, feats |
| `game/world.js` | Heightfield, river channels, route graph, Dijkstra, score |
| `game/render.js` | Software projection, sorted polygons, scenery and vehicles |
| `game/character.js` | Tailored bridgewright model, close-camera visibility, details |
| `game/game.js` | Pure state rules, travel, building, delivery, clock, saves, win |
| `game/hud.js` | Paper HUD, minimap, atlas, menus, ledgers, decisions |
| `game/audio.js` | Explicitly requested procedural nonmusical effects |
| `game/main.js` | Input, animation, deterministic shot staging, debug handle |
| `tests/rules.mjs` | Node-only assertions against the actual game rules |
| `serve.ts` | Loopback-only static server |
| `main.ts` | Reproducible output copying and kit dossier generation |
| `shots.json` | Four real screenshot definitions |
| `.makefun/owner.json` | Entry owner wallet |

`vendor/makefun-game.ts` is the supplied kit file and has not been modified.

## Tests and packaging

```sh
node tests/rules.mjs
MAKEFUN_OUTPUT_DIR=/tmp/bridgewright-a node main.ts
MAKEFUN_OUTPUT_DIR=/tmp/bridgewright-b node main.ts
diff -r /tmp/bridgewright-a /tmp/bridgewright-b
```

`main.ts` copies only `game/` and `screenshots/`, then writes the canonical kit
dossier. It reports a refusal and its named limit, if one occurs. Caps are
163840 text bytes, four screenshots at 262144 bytes each, 993 game entries,
50331648 game bytes, and 1000 path bytes. No timestamp enters the output.

## Deterministic photographs

The query modes freeze the real renderer over seeded, inspectable game states.
They do not use separate illustration assets or pretend screenshot-only maps.
Press Enter or call the debug start action to play a staged world.

| URL | Image | Contents |
| --- | --- | --- |
| `?shot=play&seed=7` | `screenshots/1-play.jpg` | Timber-carrying bridgewright and cart, partial crossing, scaffolds, Threadlight beacon, settlement, goal list, live route, costs, dusk clock |
| `?shot=map&seed=7` | `screenshots/2-map.jpg` | Six district bands, 24 named places, all 36 graph edges, solid/dashed roads, red route, legend, scores |
| `?shot=title&seed=7` | `screenshots/3-title.jpg` | Large title, persistent-crossing mechanic, valley view, menus, honest scale, controls |
| `?shot=dusk&seed=7` | `screenshots/4-dusk.jpg` | Cart on a permanent stone deck, lit lanterns/windows, delivery payment, long-dusk ledger |

All are 1280×800 JPEGs, below 250 KiB. The Playwright capture script and its
768×480 cover downscale live outside the repository in `../`, not in the game.

## Inspection handle

`window.bridgewright` exposes live `state` and these shared-rule actions:

- `start()`, `newGame()`, `freeze(boolean)`, `stage('play'|'map'|'title'|'dusk')`;
- `teleport(placeId)` or `teleport(x, z)`;
- `giveResources({timber, stone, coins})`;
- `buildSpan(id, 'timber'|'stone')`, `finishSpan(id)`;
- `takeCommission(id)`, `deliverCommission()`;
- `travel('foot'|'cart'|'boat'|'glider')`, `move(dx, dz, seconds)`;
- `setTime(seconds)`, `advance(seconds)`, `screen(name)`, `route(a,b)`, `save()`.

The browser smoke test uses normal resource deductions, timed construction,
real cart movement over the resulting deck, and destination-checked delivery.

## Scope notes

This is a compact handmade simulation rather than a general physics engine.
Materials are a shared inventory; the printed travel capacities express mode
roles, rather than enforcing a detailed per-stack cargo packing simulation.
Characters use a camera-facing tailored model; bridge traffic is ambient
visual life, while the income simulation uses the real route graph separately.
The accessibility percentage shrinks journey effort, not terrain coordinates.
At 768px, the main clock, resources, task headings, names, and build decision
remain readable; secondary helper text and the control strip are noticeably small.
