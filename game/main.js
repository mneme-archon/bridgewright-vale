import { title, settlements, spans, commissions, landmarks } from './data.js';
import { nearestPlace, nearbySpan, terrainHeight, valleyShrunk, route } from './world.js';
import {
  createState,
  start,
  load,
  save,
  update,
  move,
  interact,
  beginBuild,
  completeBuild,
  takeCommission,
  deliverCommission,
  changeMode,
  restartDay,
  setTime,
  buildCosts,
  DAY_SECONDS,
} from './game.js';
import { Renderer } from './character.js';
import { HUD } from './hud.js';
import { AudioControl } from './audio.js';

const canvas = document.querySelector('#valley');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);
let state = (!shot && load()) || createState(seed);
const renderer = new Renderer(canvas, seed);
const hud = new HUD(renderer);
const audio = new AudioControl();
const keys = new Set();
let pointer = null;
let previousFrame = performance.now();
let visualClock = 0;
let frozen = Boolean(shot);

document.title = title;
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

function installSpan(id, material = 'stone', progress = 1) {
  const cost = buildCosts(spans[id], material);
  state.built[id] = {
    material,
    progress,
    complete: progress >= 1,
    seconds: cost.seconds,
    toll: cost.toll,
    day: 1,
    before: Infinity,
  };
}

function stage(mode) {
  state = createState(seed);
  start(state);
  const completed = [1, 2, 3, 6, 9, 12, 15, 18, 19, 22];
  for (const id of completed) installSpan(id, id % 3 ? 'stone' : 'timber');
  installSpan(0, 'timber', 0.48);
  state.timber = 24;
  state.stone = 18;
  state.coins = 86;
  state.todayTolls = 18;
  state.totalTolls = 63;
  state.time = 168;
  state.player = { x: 24, z: 1, y: 8.5, heading: 1.5, moving: false };
  state.camera.yaw = -1.02;
  state.camera.zoom = 0.86;
  state.shrunk = valleyShrunk(state.built);
  state.bannerTime = 0;
  state.screen = mode === 'map' ? 'map' : mode === 'title' ? 'title' : 'play';
  if (mode === 'map') {
    installSpan(0, 'stone');
    state.shrunk = valleyShrunk(state.built);
  }
  if (mode === 'dusk') {
    installSpan(0, 'stone');
    state.active = null;
    takeCommission(state, 0, true);
    deliverCommission(state, true);
    state.player = { x: 59, z: 0, y: 8.9, heading: 1.5, moving: false };
    state.mode = 'cart';
    state.camera.zoom = 0.94;
    setTime(state, DAY_SECONDS + 9);
    state.shrunk = valleyShrunk(state.built);
    state.summary = { day: 1, spans: Object.keys(state.built).length, tolls: state.todayTolls, delivered: 1, shrunk: state.shrunk };
    state.bannerTime = 30;
  }
  visualClock = mode === 'dusk' ? 26 : 12.7;
}

if (shot) stage(shot);

function action(value) {
  audio.start();
  if (value && typeof value === 'object' && value.select !== undefined) {
    state.selected = value.select;
    return;
  }
  switch (value) {
    case 'start':
    case 'continue':
      frozen = false;
      start(state);
      break;
    case 'new':
      state = createState(seed);
      frozen = false;
      start(state);
      break;
    case 'map':
      state.screen = state.screen === 'map' ? 'play' : 'map';
      break;
  }
}

function handleKey(event) {
  const name = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(name)) event.preventDefault();
  keys.add(name);
  audio.start();
  if (event.repeat) return;
  if (name === 'enter') {
    action(state.screen === 'title' ? 'start' : 'continue');
    return;
  }
  if (name === 'm') action('map');
  if (name === 'n') audio.toggle();
  if (state.screen !== 'play') return;
  if (name === 'e') interact(state);
  if (name === 'q') interact(state, true);
  if (name === 'f') changeMode(state);
  if (name === 'g') changeMode(state, 'glider');
  if (name === 'c') state.camera.survey = !state.camera.survey;
  if (name === 'p') state.paused = !state.paused;
  if (name === 'r') restartDay(state);
  if (name === '1' || name === '2') {
    const origin = nearestPlace(state.player).place.id;
    takeCommission(state, origin * 2 + Number(name) - 1);
  }
}

window.addEventListener('keydown', handleKey);
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('beforeunload', () => { if (!shot) save(state); });

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  pointer = { x: event.clientX, y: event.clientY, moved: false };
});
canvas.addEventListener('pointermove', (event) => {
  if (!pointer) return;
  const dx = event.clientX - pointer.x;
  if (Math.abs(dx) > 1) pointer.moved = true;
  if (state.screen === 'play' || state.screen === 'title') state.camera.yaw += dx * 0.006;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});
canvas.addEventListener('pointerup', (event) => {
  if (pointer && !pointer.moved) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 1280;
    const y = (event.clientY - rect.top) / rect.height * 800;
    const clicked = hud.click(x, y);
    if (clicked) action(clicked);
  }
  pointer = null;
});
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  state.camera.zoom = Math.max(0.55, Math.min(2, state.camera.zoom + event.deltaY * 0.001));
}, { passive: false });

function movement(dt) {
  const forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const right = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const yaw = state.camera.yaw;
  const dx = -Math.sin(yaw) * forward + Math.cos(yaw) * right;
  const dz = -Math.cos(yaw) * forward - Math.sin(yaw) * right;
  move(state, dx, dz, dt);
}

function constructionQuote() {
  // Keep the investment choice visible even while the workers are busy.
  if (state.screen !== 'play') return;
  const near = nearbySpan(state.player, 28);
  if (!near || !state.built[near.span.id] || state.built[near.span.id].complete) return;
  const timber = buildCosts(near.span, 'timber');
  const stone = buildCosts(near.span, 'stone');
  const ctx = renderer.ctx;
  ctx.fillStyle = '#f3edda';
  ctx.fillRect(37, 720, 1205, 19);
  ctx.fillStyle = '#193e46';
  ctx.font = '700 16px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`E TIMBER: −${timber.timber} TIMBER · ${timber.seconds}s · TOLL ${timber.toll}c · SWAYS IN WIND`, 40, 735);
  ctx.fillText(`Q STONE: −${stone.stone} STONE −${stone.timber} TIMBER · ${stone.seconds}s · TOLL ${stone.toll}c · CART-SAFE`, 660, 735);
}

function frame(now) {
  const dt = Math.min(0.05, (now - previousFrame) / 1000);
  previousFrame = now;
  if (!frozen) {
    movement(dt);
    update(state, dt);
    if (!state.paused && state.screen !== 'map') visualClock += dt;
  }
  renderer.render(state, visualClock);
  hud.draw(state);
  constructionQuote();
  requestAnimationFrame(frame);
}

// Deliberately explicit, inspectable actions. These call the same rules as input.
window.bridgewright = {
  get state() { return state; },
  start: () => { frozen = false; return start(state); },
  newGame: () => { state = createState(seed); frozen = false; return start(state); },
  teleport: (idOrX, z) => {
    const destination = z === undefined ? settlements[idOrX] : { x: idOrX, z };
    if (!destination) return false;
    state.player.x = destination.x;
    state.player.z = destination.z;
    state.player.y = Math.max(terrainHeight(destination.x, destination.z), 8);
    return true;
  },
  giveResources: (resources) => {
    for (const name of ['timber', 'stone', 'coins']) {
      if (Number.isFinite(resources[name])) state[name] += resources[name];
    }
  },
  buildSpan: (id, material = 'timber') => beginBuild(state, id, material),
  finishSpan: (id) => completeBuild(state, id),
  takeCommission: (id) => takeCommission(state, id),
  deliverCommission: () => deliverCommission(state),
  setTime: (seconds) => setTime(state, seconds),
  advance: (seconds) => update(state, seconds),
  move: (x, z, seconds) => move(state, x, z, seconds),
  travel: (mode) => changeMode(state, mode),
  screen: (name) => { state.screen = name; },
  route: (a, b) => route(state.built, a, b),
  stage: (name) => { frozen = true; stage(name); },
  freeze: (value = true) => { frozen = value; },
  save: () => save(state),
  landmarks,
};

requestAnimationFrame(frame);
