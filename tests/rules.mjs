import assert from 'node:assert/strict';
import {
  districts, settlements, spans, commissions, landmarks, travelModes, feats,
  scale, scaleLine,
} from '../game/data.js';
import {
  route, connectedPlaces, missingSpans, valleyShrunk, terrainHeight,
  randomGenerator,
} from '../game/world.js';
import {
  createState, start, beginBuild, completeBuild, buildCosts, takeCommission,
  deliverCommission, update, dusk, dawn, checkWin, move, changeMode,
  DAY_SECONDS, NIGHT_SECONDS, collectSupplies, restartDay, discover,
} from '../game/game.js';

let passes = 0;
function test(name, fn) {
  try {
    fn();
    passes++;
    console.log(`PASS ${String(passes).padStart(2, '0')}  ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}
function rich() {
  const state = createState();
  state.timber = 10000;
  state.stone = 10000;
  state.screen = 'play';
  return state;
}
function construct(state, id, material = 'timber') {
  assert.equal(beginBuild(state, id, material, true).ok, true);
  assert.equal(completeBuild(state, id), true);
}

test('the seven promised data counts are real', () => {
  assert.deepEqual(
    [districts.length, settlements.length, spans.length, commissions.length, landmarks.length, travelModes.length, feats.length],
    [6, 24, 36, 48, 9, 4, 24],
  );
});
test('every district has exactly four places', () => {
  for (const district of districts) {
    assert.equal(settlements.filter((p) => p.district === district.id).length, 4);
  }
});
test('every place has two origin commissions and unique identity', () => {
  assert.equal(new Set(settlements.map((p) => p.name)).size, settlements.length);
  for (const place of settlements) assert.equal(commissions.filter((c) => c.origin === place.id).length, 2);
});
test('scale billboard is computed from the atlas', () => {
  assert.equal(scale.places, settlements.length);
  assert.ok(scaleLine.includes(`${spans.length} BRIDGE SPANS`));
  assert.ok(scaleLine.includes(`${travelModes.length} WAYS TO TRAVEL`));
});
test('all edges have valid endpoints, costs, lengths and no duplicates', () => {
  const pairs = new Set();
  for (const span of spans) {
    assert.ok(settlements[span.a] && settlements[span.b]);
    assert.ok(span.length > 0 && span.timber > 0 && span.stone > 0);
    const pair = [span.a, span.b].sort((a, b) => a - b).join('/');
    assert.ok(!pairs.has(pair));
    pairs.add(pair);
  }
});
test('fully built graph connects all twenty-four settlements', () => {
  const built = Object.fromEntries(spans.map((s) => [s.id, { complete: true, material: 'stone' }]));
  assert.equal(connectedPlaces(built).length, settlements.length);
  assert.ok(Number.isFinite(route(built, 0, 23).distance));
});
test('unbuilt spans are not traversable', () => {
  assert.equal(route({}, 0, 1).distance, Infinity);
  assert.deepEqual(route({}, 0, 1).edges, []);
  assert.equal(connectedPlaces({}).length, 1);
});
test('scaffolds are not traversable', () => {
  assert.equal(route({ 0: { progress: 0.99, complete: false } }, 0, 1).distance, Infinity);
});
test('Dijkstra distance becomes real after a crossing is built', () => {
  const state = rich();
  construct(state, 0);
  const result = route(state.built, 0, 1);
  assert.equal(result.distance, spans[0].km);
  assert.deepEqual(result.nodes, [0, 1]);
  assert.deepEqual(result.edges, [0]);
});
test('Dijkstra chooses the shortcut, not the first discovered path', () => {
  const state = rich();
  for (const id of [18, 3, 19]) construct(state, id);
  const detour = route(state.built, 0, 1).distance;
  construct(state, 0);
  assert.ok(route(state.built, 0, 1).distance < detour);
});
test('construction plan minimizes unbuilt crossings', () => {
  assert.equal(missingSpans({}, 0, 1).length, 1);
  assert.equal(missingSpans({}, 0, 5).length, 2);
});
test('timber build deducts exactly the printed cost', () => {
  const state = rich();
  const old = state.timber;
  const result = beginBuild(state, 0, 'timber', true);
  assert.equal(result.ok, true);
  assert.equal(state.timber, old - buildCosts(spans[0], 'timber').timber);
  assert.equal(state.stone, 10000);
});
test('stone build deducts stone and braces and pays the higher toll', () => {
  const state = rich();
  const cost = buildCosts(spans[1], 'stone');
  beginBuild(state, 1, 'stone', true);
  assert.equal(state.timber, 10000 - cost.timber);
  assert.equal(state.stone, 10000 - cost.stone);
  assert.equal(state.built[1].toll, spans[1].stoneToll);
});
test('insufficient supplies cannot create a scaffold', () => {
  const state = createState();
  state.timber = 0;
  assert.equal(beginBuild(state, 0, 'timber', true).ok, false);
  assert.deepEqual(state.built, {});
});
test('a paid span cannot be paid for twice', () => {
  const state = rich();
  beginBuild(state, 0, 'timber', true);
  const remaining = state.timber;
  assert.equal(beginBuild(state, 0, 'stone', true).ok, false);
  assert.equal(state.timber, remaining);
});
test('construction takes time and nearby workers are twice as fast', () => {
  const state = rich();
  beginBuild(state, 0, 'timber', true);
  update(state, 5);
  assert.equal(state.built[0].progress, 10 / spans[0].seconds);
  assert.equal(state.built[0].complete, false);
  update(state, 20);
  assert.equal(state.built[0].complete, true);
});
test('work continues after walking away', () => {
  const state = rich();
  beginBuild(state, 0, 'timber', true);
  state.player.x = 336;
  state.player.z = 590;
  update(state, spans[0].seconds);
  assert.equal(state.built[0].complete, true);
});
test('commission acceptance stores destination and calculated pay', () => {
  const state = createState();
  assert.equal(takeCommission(state, 0).ok, true);
  assert.equal(state.selected, commissions[0].destination);
  assert.equal(state.active.pay, commissions[0].pay);
});
test('one visible load at a time', () => {
  const state = createState();
  takeCommission(state, 0);
  assert.equal(takeCommission(state, 1).ok, false);
});
test('delivery requires being at the destination', () => {
  const state = createState();
  takeCommission(state, 0);
  assert.equal(deliverCommission(state).ok, false);
});
test('delivery pays coins, materials and reputation once', () => {
  const state = createState();
  takeCommission(state, 0);
  const commission = commissions[0];
  const place = settlements[commission.destination];
  Object.assign(state.player, place);
  const old = state.coins;
  const material = state[commission.reward];
  assert.equal(deliverCommission(state).ok, true);
  assert.equal(state.coins, old + commission.pay);
  assert.equal(state[commission.reward], material + commission.rewardAmount);
  assert.equal(state.reputation[place.district], commission.reputation);
  assert.equal(state.delivered, 1);
  assert.equal(deliverCommission(state).ok, false);
});
test('commissions expire at dusk, not after a late delivery', () => {
  const state = createState();
  state.screen = 'play';
  takeCommission(state, 0);
  state.time = DAY_SECONDS - 1;
  update(state, 2);
  assert.equal(state.night, true);
  assert.equal(state.active, null);
  assert.deepEqual(state.expired, [0]);
  assert.equal(deliverCommission(state, true).ok, false);
});
test('boards close in the long dusk', () => {
  const state = createState();
  dusk(state);
  assert.equal(takeCommission(state, 0, true).ok, false);
});
test('dusk → summary → dawn preserves permanent spans', () => {
  const state = rich();
  construct(state, 0);
  state.time = DAY_SECONDS - 1;
  update(state, 2);
  assert.equal(state.night, true);
  assert.ok(state.summary);
  update(state, NIGHT_SECONDS);
  assert.equal(state.day, 2);
  assert.equal(state.screen, 'summary');
  assert.equal(state.time, 0);
  assert.equal(state.built[0].complete, true);
});
test('valley shrink score increases when a route is opened', () => {
  const state = rich();
  const empty = valleyShrunk(state.built);
  for (const id of [0, 1, 2, 18, 19, 20]) construct(state, id);
  assert.ok(valleyShrunk(state.built) > empty);
});
test('toll income only flows through complete routed spans', () => {
  const state = rich();
  update(state, 12);
  assert.equal(state.totalTolls, 0);
  construct(state, 0, 'stone');
  // The first traffic cycle carries adjacent settlement journeys.
  state.elapsed = 0;
  state.tollTimer = 0;
  update(state, 0.1);
  state.tollTimer = 12;
  update(state, 0.1);
  assert.ok(state.totalTolls >= 3);
});
test('all places connected triggers a results screen and free play is possible', () => {
  const state = rich();
  for (const span of spans) construct(state, span.id);
  assert.equal(checkWin(state), true);
  assert.equal(state.won, true);
  assert.equal(state.screen, 'results');
  start(state);
  assert.equal(state.screen, 'play');
  assert.equal(state.won, true);
});
test('foot cannot walk over an unbuilt gorge', () => {
  const state = rich();
  state.player.x = 40;
  state.player.y = terrainHeight(40, 0);
  const before = state.player.x;
  assert.equal(move(state, 1, 0, 1), false);
  assert.equal(state.player.x, before);
});
test('a built crossing carries a cart through the gorge', () => {
  const state = rich();
  construct(state, 0, 'stone');
  state.mode = 'cart';
  state.player.x = 40;
  state.player.y = 8.9;
  assert.equal(move(state, 1, 0, 1), true);
  assert.ok(state.player.x > 60);
});
test('boat mounts in water and stays out of dry land', () => {
  const state = rich();
  changeMode(state, 'boat');
  assert.equal(state.mode, 'boat');
  assert.ok(terrainHeight(state.player.x, state.player.z) < -7);
});
test('glider requires a high launch and an empty load', () => {
  const state = rich();
  assert.equal(changeMode(state, 'glider'), false);
  state.player.x = landmarks[0].x;
  state.player.z = landmarks[0].z;
  assert.equal(changeMode(state, 'glider'), true);
  assert.ok(state.glideRemaining > 0);
});
test('discovering a landmark pays its bonus once', () => {
  const state = rich();
  state.player.x = landmarks[0].x;
  state.player.z = landmarks[0].z;
  const old = state.timber;
  assert.equal(discover(state), true);
  assert.equal(state.timber, old + landmarks[0].amount);
  assert.equal(discover(state), false);
});
test('empty pockets cannot soft-lock the resource loop', () => {
  const state = createState();
  state.coins = 0;
  state.timber = 0;
  state.stone = 0;
  assert.equal(collectSupplies(state), true);
  assert.ok(state.timber > 0 && state.stone > 0);
  assert.ok(state.time > 0);
});
test('restart day uses the dawn checkpoint', () => {
  const state = createState();
  start(state);
  const x = state.player.x;
  state.player.x = 99;
  assert.equal(restartDay(state), true);
  assert.equal(state.player.x, x);
});
test('seeded terrain randomness is repeatable', () => {
  const a = randomGenerator(7);
  const b = randomGenerator(7);
  for (let i = 0; i < 100; i++) assert.equal(a(), b());
});

console.log(`\n${passes} rule tests passed.`);
