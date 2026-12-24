import {
  districts,
  settlements,
  spans,
  commissions,
  landmarks,
  travelModes,
  feats,
} from './data.js';
import {
  clamp,
  distance,
  nearestPlace,
  nearbySpan,
  terrainHeight,
  surfaceHeight,
  route,
  connectedPlaces,
  valleyShrunk,
} from './world.js';

export const DAY_SECONDS = 420;
export const NIGHT_SECONDS = 36;
export const SAVE_KEY = 'bridgewright-vale-v1';

export function createState(seed = 7) {
  return {
    version: 1,
    seed,
    screen: 'title',
    paused: false,
    day: 1,
    time: 0,
    elapsed: 0,
    night: false,
    coins: 32,
    timber: 22,
    stone: 18,
    stamina: 100,
    mode: 'foot',
    player: { x: 19, z: 0, y: 8, heading: Math.PI / 2, moving: false },
    camera: { yaw: -0.93, zoom: 1, survey: false },
    built: {},
    active: null,
    completed: [],
    expired: [],
    reputation: districts.map(() => 0),
    visited: [0],
    discoveries: [],
    unlockedFeats: [],
    totalTolls: 0,
    todayTolls: 0,
    delivered: 0,
    distance: 0,
    cartDistance: 0,
    boatDistance: 0,
    gliderDistance: 0,
    glideRemaining: 0,
    tollTimer: 0,
    saveTimer: 0,
    shrunk: 0,
    selected: 1,
    won: false,
    summary: null,
    dayStart: null,
    banner: '',
    bannerTime: 0,
    status: 'Your first crossing is waiting. The valley remembers every bridge.',
  };
}

export function countBuilt(state) {
  return Object.values(state.built).filter((entry) => entry.complete).length;
}

export function announce(state, text, seconds = 6) {
  state.banner = text;
  state.bannerTime = seconds;
  state.status = text;
}

export function start(state) {
  state.screen = 'play';
  state.paused = false;
  if (!state.dayStart) state.dayStart = checkpoint(state);
  if (!state.active && !state.completed.length) {
    takeCommission(state, 0, true);
  }
  return state;
}

function checkpoint(state) {
  const copy = JSON.parse(JSON.stringify(state));
  copy.dayStart = null;
  return copy;
}

export function save(state) {
  if (typeof localStorage === 'undefined') return false;
  try {
    const copy = checkpoint(state);
    localStorage.setItem(SAVE_KEY, JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

export function load() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (data?.version !== 1 || !data.player || !data.built) return null;
    const state = Object.assign(createState(data.seed), data);
    state.screen = 'title';
    state.dayStart = checkpoint(state);
    return state;
  } catch {
    return null;
  }
}

export function restartDay(state) {
  if (!state.dayStart) return false;
  const old = state.dayStart;
  Object.assign(state, JSON.parse(JSON.stringify(old)));
  state.screen = 'play';
  state.dayStart = checkpoint(state);
  announce(state, 'DAY RESTARTED · permanent routes restored to this dawn');
  return true;
}

export function buildCosts(span, material) {
  if (material === 'stone') {
    return { timber: span.braces, stone: span.stone, seconds: span.seconds + 20, toll: span.stoneToll };
  }
  return { timber: span.timber, stone: 0, seconds: span.seconds, toll: span.timberToll };
}

export function beginBuild(state, spanId, material = 'timber', remote = false) {
  const span = spans[spanId];
  if (!span || state.built[spanId]) return { ok: false, reason: 'Already standing or under construction.' };
  if (!remote) {
    const nearA = distance(state.player, settlements[span.a]);
    const nearB = distance(state.player, settlements[span.b]);
    if (Math.min(nearA, nearB) > 41) {
      return { ok: false, reason: 'Stand at a crossing flag to build.' };
    }
  }
  const cost = buildCosts(span, material);
  if (state.timber < cost.timber || state.stone < cost.stone) {
    announce(state, 'NOT ENOUGH MATERIAL · collect supplies at a settlement board');
    return { ok: false, reason: 'Not enough material.' };
  }
  state.timber -= cost.timber;
  state.stone -= cost.stone;
  state.built[spanId] = {
    material,
    progress: 0,
    complete: false,
    seconds: cost.seconds,
    toll: cost.toll,
    day: state.day,
    before: route(state.built, span.a, span.b).distance,
  };
  announce(state, `SCAFFOLD RAISED · ${span.name.toUpperCase()} · stay nearby for 2× work`);
  return { ok: true, cost };
}

export function completeBuild(state, spanId) {
  const entry = state.built[spanId];
  if (!entry || entry.complete) return false;
  entry.progress = 1;
  entry.complete = true;
  const span = spans[spanId];
  const after = route(state.built, span.a, span.b).distance;
  const before = Number.isFinite(entry.before) ? `${entry.before.toFixed(1)}km` : 'NO ROUTE';
  state.shrunk = valleyShrunk(state.built);
  announce(
    state,
    `SPAN BUILT: ${span.name.toUpperCase()} · ${before} → ${after.toFixed(1)}km · ${countBuilt(state)}/${spans.length} STANDING`,
    9,
  );
  checkWin(state);
  save(state);
  return true;
}

export function takeCommission(state, id, remote = false) {
  const commission = commissions[id];
  if (!commission) return { ok: false, reason: 'Unknown commission.' };
  if (state.active) return { ok: false, reason: 'Deliver the current load first.' };
  if (state.completed.includes(id)) return { ok: false, reason: 'Already delivered today.' };
  if (state.night) return { ok: false, reason: 'The board reopens at dawn.' };
  if (!remote && distance(state.player, settlements[commission.origin]) > 32) {
    return { ok: false, reason: 'Visit the origin board.' };
  }
  const rep = state.reputation[settlements[commission.origin].district];
  state.active = {
    id,
    acceptedDay: state.day,
    due: DAY_SECONDS,
    pay: commission.pay + Math.floor(rep / 3) * 2,
  };
  state.selected = commission.destination;
  announce(state, `LOAD TAKEN · ${commission.quantity} ${commission.cargo.toUpperCase()} → ${settlements[commission.destination].name.toUpperCase()}`);
  return { ok: true, commission };
}

export function deliverCommission(state, remote = false) {
  if (!state.active) return { ok: false, reason: 'No commission on board.' };
  const commission = commissions[state.active.id];
  if (state.night || state.active.acceptedDay !== state.day) {
    return { ok: false, reason: 'Expired at dusk.' };
  }
  if (!remote && distance(state.player, settlements[commission.destination]) > 25) {
    return { ok: false, reason: 'Carry the load to its named destination.' };
  }
  const pay = state.active.pay;
  state.coins += pay;
  state[commission.reward] += commission.rewardAmount;
  state.reputation[settlements[commission.destination].district] += commission.reputation;
  state.completed.push(commission.id);
  state.delivered++;
  state.active = null;
  announce(state, `COMMISSION COMPLETE · +${pay}c · +${commission.rewardAmount} ${commission.reward.toUpperCase()} · ${settlements[commission.destination].name.toUpperCase()}`, 10);
  save(state);
  return { ok: true, pay };
}

export function collectSupplies(state) {
  const { place, distance: d } = nearestPlace(state.player);
  if (d > 32) return false;
  const discount = Math.min(3, Math.floor(state.reputation[place.district] / 3));
  const price = (state.night ? 9 : 6) - discount;
  if (state.coins < price) {
    // Labour is the soft-lock escape: time and stamina, never free infinite money.
    state.time += 22;
    state.stamina = Math.max(10, state.stamina - 12);
    state.timber += 4;
    state.stone += 3;
    announce(state, 'YARD WORK · +4 TIMBER +3 STONE · 22s spent');
  } else {
    state.coins -= price;
    state.timber += 10;
    state.stone += 8;
    announce(state, `YARD SUPPLIES · −${price}c · +10 TIMBER +8 STONE`);
  }
  return true;
}

export function discover(state) {
  for (const landmark of landmarks) {
    if (distance(state.player, landmark) > 23) continue;
    if (state.discoveries.includes(landmark.id)) continue;
    state.discoveries.push(landmark.id);
    state[landmark.resource] += landmark.amount;
    announce(state, `${landmark.name.toUpperCase()} DISCOVERED · ${landmark.bonus.toUpperCase()}`);
    return true;
  }
  return false;
}

export function interact(state, stone = false) {
  if (state.active) {
    const delivery = deliverCommission(state);
    if (delivery.ok) return delivery;
  }
  if (discover(state)) return { ok: true };
  const near = nearbySpan(state.player, 20);
  if (near && !state.built[near.span.id]) {
    return beginBuild(state, near.span.id, stone ? 'stone' : 'timber');
  }
  return { ok: collectSupplies(state) };
}

export function changeMode(state, desired = null) {
  if (desired === 'glider') {
    const perch = landmarks.find((landmark) => landmark.high && distance(state.player, landmark) < 28);
    if (!perch) {
      announce(state, 'GLIDER · launch at a high landmark; look for the wing symbol');
      return false;
    }
    if (state.active) {
      announce(state, 'GLIDER · deliver your load first; wings carry no cargo');
      return false;
    }
    state.mode = 'glider';
    state.glideRemaining = 13;
    state.player.y += 32;
  } else {
    const next = desired || (state.mode === 'foot' ? 'cart' : state.mode === 'cart' ? 'boat' : 'foot');
    if (!travelModes.some((mode) => mode.id === next)) return false;
    if (next === 'boat') {
      // Put the hull in the nearest river channel, never on dry land.
      const place = nearestPlace(state.player).place;
      state.player.x = place.x + 51;
      state.player.z = place.z + 10;
      state.player.y = -9;
    }
    if (state.mode === 'boat' && next === 'foot') {
      const place = nearestPlace(state.player).place;
      state.player.x = place.x + 28;
      state.player.z = place.z;
      state.player.y = place.elevation;
    }
    state.mode = next;
  }
  announce(state, `TRAVEL · ${travelModes.find((mode) => mode.id === state.mode).name.toUpperCase()}`);
  return true;
}

export function move(state, dx, dz, seconds) {
  if (state.screen !== 'play' || state.paused) return false;
  if (!dx && !dz) {
    state.player.moving = false;
    state.stamina = Math.min(100, state.stamina + seconds * 8);
    return false;
  }
  const length = Math.hypot(dx, dz);
  dx /= length;
  dz /= length;
  const mode = travelModes.find((entry) => entry.id === state.mode);
  const cargo = state.active ? commissions[state.active.id] : null;
  let speed = mode.speed * (cargo?.speed || 1);
  if (state.stamina < 12 && state.mode === 'foot') speed *= 0.65;
  const near = nearbySpan(state.player, 7);
  if (near && state.night && state.built[near.span.id]?.material === 'timber') speed *= 0.6;
  const proposed = {
    x: clamp(state.player.x + dx * speed * seconds, -62, 400),
    z: clamp(state.player.z + dz * speed * seconds, -62, 660),
  };
  const height = surfaceHeight(proposed, state.built);
  if (state.mode === 'boat') {
    if (terrainHeight(proposed.x, proposed.z) > -7) return false;
    proposed.y = -9;
  } else if (state.mode === 'glider') {
    state.glideRemaining -= seconds;
    proposed.y = Math.max(height + 2, state.player.y - seconds * 3.5);
    if (state.glideRemaining <= 0 || proposed.y <= height + 2.1) {
      const landing = nearestPlace(proposed).place;
      proposed.x = landing.x;
      proposed.z = landing.z;
      proposed.y = landing.elevation;
      state.mode = 'foot';
      announce(state, `GLIDER LANDED · ${landing.name.toUpperCase()}`);
    }
  } else {
    if (height < -3 || (state.mode === 'cart' && Math.abs(height - state.player.y) > 4)) {
      announce(state, 'GORGE AHEAD · build the crossing, or take the river boat', 2);
      return false;
    }
    proposed.y = height;
  }
  const travelled = distance(state.player, proposed);
  Object.assign(state.player, proposed);
  state.player.heading = Math.atan2(dx, dz);
  state.player.moving = true;
  state.distance += travelled;
  if (state.mode !== 'foot') state[`${state.mode}Distance`] += travelled;
  state.stamina = Math.max(0, state.stamina - seconds * (state.mode === 'foot' ? 1.5 : 0.3));
  const nearest = nearestPlace(state.player);
  if (nearest.distance < 28 && !state.visited.includes(nearest.place.id)) state.visited.push(nearest.place.id);
  return true;
}

export function setTime(state, seconds) {
  state.time = clamp(seconds, 0, DAY_SECONDS + NIGHT_SECONDS);
  state.night = state.time >= DAY_SECONDS;
}

export function dusk(state) {
  state.night = true;
  if (state.active) {
    state.expired.push(state.active.id);
    state.active = null;
  }
  state.summary = {
    day: state.day,
    spans: countBuilt(state),
    tolls: state.todayTolls,
    delivered: state.completed.length,
    shrunk: state.shrunk,
  };
  announce(state, 'THE LONG DUSK · letters expire · timber prices rise · wind on wooden spans', 12);
}

export function dawn(state) {
  state.day++;
  state.time = 0;
  state.night = false;
  state.todayTolls = 0;
  state.completed = [];
  state.expired = [];
  state.stamina = 100;
  state.screen = 'summary';
  state.dayStart = checkpoint(state);
  save(state);
}

export function checkWin(state) {
  if (connectedPlaces(state.built).length === settlements.length && !state.won) {
    state.won = true;
    state.screen = 'results';
    announce(state, 'THE VALLEY IS ONE PLACE · every route is yours', 20);
  }
  return state.won;
}

export function counters(state) {
  const connected = connectedPlaces(state.built);
  return {
    built: countBuilt(state),
    stoneBuilt: Object.values(state.built).filter((entry) => entry.complete && entry.material === 'stone').length,
    delivered: state.delivered,
    totalTolls: state.totalTolls,
    distance: state.distance,
    cartDistance: state.cartDistance,
    boatDistance: state.boatDistance,
    gliderDistance: state.gliderDistance,
    visited: state.visited.length,
    landmarks: state.discoveries.length,
    day: state.day,
    connected: connected.length,
    districts: districts.filter((district) => settlements.filter((p) => p.district === district.id).every((p) => connected.includes(p.id))).length,
  };
}

export function update(state, seconds) {
  if (state.screen !== 'play' || state.paused) return;
  const wasNight = state.night;
  state.time += seconds;
  state.elapsed += seconds;
  state.bannerTime = Math.max(0, state.bannerTime - seconds);
  for (const span of spans) {
    const entry = state.built[span.id];
    if (!entry || entry.complete) continue;
    const nearby = nearbySpan(state.player, 32)?.span.id === span.id;
    entry.progress += seconds * (nearby ? 2 : 1) / entry.seconds;
    if (entry.progress >= 1) completeBuild(state, span.id);
  }
  state.tollTimer += seconds;
  if (state.tollTimer >= 12) {
    state.tollTimer %= 12;
    // Traffic chooses real routes; a span earns only when a routed journey uses it.
    const trip = Math.floor(state.elapsed / 12);
    for (let origin = 0; origin < settlements.length; origin++) {
      const destination = (origin + 1 + trip % 4) % settlements.length;
      const path = route(state.built, origin, destination);
      for (const edge of path.edges) {
        const income = state.built[edge].toll;
        state.coins += income;
        state.totalTolls += income;
        state.todayTolls += income;
      }
    }
  }
  if (!wasNight && state.time >= DAY_SECONDS) dusk(state);
  if (state.time >= DAY_SECONDS + NIGHT_SECONDS) dawn(state);
  const values = counters(state);
  for (const feat of feats) {
    if (values[feat.counter] >= feat.target && !state.unlockedFeats.includes(feat.id)) {
      state.unlockedFeats.push(feat.id);
    }
  }
  state.saveTimer += seconds;
  if (state.saveTimer > 8) {
    state.saveTimer = 0;
    save(state);
  }
}
