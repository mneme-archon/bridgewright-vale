import { districts, settlements, spans } from './data.js';

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A small repeatable PRNG makes terrain, trees, and photographic staging stable.
export function randomGenerator(seed = 7) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function nearestPlace(position) {
  let best = settlements[0];
  let bestDistance = Infinity;
  for (const place of settlements) {
    const d = distance(position, place);
    if (d < bestDistance) {
      best = place;
      bestDistance = d;
    }
  }
  return { place: best, distance: bestDistance };
}

export function districtAt(x, z) {
  const row = clamp(Math.round(z / 118), 0, districts.length - 1);
  return districts[row];
}

// Bluffs have wide walkable tops, steep slate shoulders, and submerged beds.
// A nearest-island distance field cuts the two families of gorges.
export function terrainHeight(x, z) {
  const nearest = nearestPlace({ x, z });
  const radius = Math.hypot(
    (x - nearest.place.x) * 0.97,
    (z - nearest.place.z) * 1.03,
  );
  const top = nearest.place.elevation;
  if (radius < 36) {
    return top + Math.sin(x * 0.073) * Math.sin(z * 0.057) * 1.1;
  }
  if (radius < 48) {
    return lerp(top, -19, (radius - 36) / 12);
  }
  return -19 - Math.sin(x * 0.035 + z * 0.025) * 1.8;
}

export function closestPointOnSpan(position, span) {
  const a = settlements[span.a];
  const b = settlements[span.b];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = clamp(
    ((position.x - a.x) * dx + (position.z - a.z) * dz) / (dx * dx + dz * dz),
    0,
    1,
  );
  const point = {
    x: lerp(a.x, b.x, t),
    z: lerp(a.z, b.z, t),
    y: lerp(a.elevation, b.elevation, t) + 0.7,
  };
  return { ...point, t, distance: distance(position, point) };
}

export function nearbySpan(position, max = 33) {
  let result = null;
  let best = max;
  for (const span of spans) {
    const point = closestPointOnSpan(position, span);
    if (point.distance < best) {
      best = point.distance;
      result = { span, point };
    }
  }
  return result;
}

export function surfaceHeight(position, built) {
  let height = terrainHeight(position.x, position.z);
  for (const span of spans) {
    if (!built[span.id]?.complete) continue;
    const point = closestPointOnSpan(position, span);
    if (point.distance < 5.2) height = Math.max(height, point.y);
  }
  return height;
}

export function graph(built, options = {}) {
  const adjacency = settlements.map(() => []);
  for (const span of spans) {
    const entry = built[span.id];
    if (!options.all && !entry?.complete) continue;
    const penalty = options.cart && entry?.material === 'timber' ? 1.22 : 1;
    const weight = span.km * penalty;
    adjacency[span.a].push({ to: span.b, weight, span: span.id });
    adjacency[span.b].push({ to: span.a, weight, span: span.id });
  }
  return adjacency;
}

// Dijkstra is used by the world route, boards, tolls, and the score.
// Disconnected pairs remain Infinity, rather than inventing a ghost road.
export function route(built, origin, destination, options = {}) {
  const adjacency = graph(built, options);
  const distances = settlements.map(() => Infinity);
  const previous = settlements.map(() => null);
  const used = new Set();
  distances[origin] = 0;
  for (let step = 0; step < settlements.length; step++) {
    let node = -1;
    let best = Infinity;
    for (let i = 0; i < settlements.length; i++) {
      if (!used.has(i) && distances[i] < best) {
        node = i;
        best = distances[i];
      }
    }
    if (node < 0 || node === destination) break;
    used.add(node);
    for (const edge of adjacency[node]) {
      const candidate = distances[node] + edge.weight;
      if (candidate < distances[edge.to]) {
        distances[edge.to] = candidate;
        previous[edge.to] = { node, span: edge.span };
      }
    }
  }
  const nodes = [];
  const edges = [];
  if (Number.isFinite(distances[destination])) {
    let cursor = destination;
    nodes.push(cursor);
    while (cursor !== origin) {
      const parent = previous[cursor];
      if (!parent) break;
      edges.unshift(parent.span);
      nodes.unshift(parent.node);
      cursor = parent.node;
    }
  }
  return { distance: distances[destination], nodes, edges };
}

export function missingSpans(built, origin, destination) {
  // The shortest plan minimizes construction count first, then travel distance.
  const costs = settlements.map(() => Infinity);
  const parents = settlements.map(() => null);
  const pending = new Set(settlements.map((place) => place.id));
  costs[origin] = 0;
  while (pending.size) {
    let current = -1;
    let best = Infinity;
    for (const node of pending) {
      if (costs[node] < best) {
        current = node;
        best = costs[node];
      }
    }
    if (current < 0) break;
    pending.delete(current);
    for (const span of spans) {
      if (span.a !== current && span.b !== current) continue;
      const next = span.a === current ? span.b : span.a;
      const cost = costs[current] + (built[span.id]?.complete ? 0 : 10000) + span.km;
      if (cost < costs[next]) {
        costs[next] = cost;
        parents[next] = { node: current, span: span.id };
      }
    }
  }
  let cursor = destination;
  const missing = [];
  while (cursor !== origin && parents[cursor]) {
    const parent = parents[cursor];
    if (!built[parent.span]?.complete) missing.unshift(parent.span);
    cursor = parent.node;
  }
  return missing;
}

export function connectedPlaces(built, origin = 0) {
  const adjacency = graph(built);
  const seen = new Set([origin]);
  const queue = [origin];
  while (queue.length) {
    const current = queue.shift();
    for (const edge of adjacency[current]) {
      if (seen.has(edge.to)) continue;
      seen.add(edge.to);
      queue.push(edge.to);
    }
  }
  return [...seen];
}

export function valleyShrunk(built) {
  // An honest accessibility score: unreachable pairs have an overland detour
  // baseline. Every reachable route replaces that baseline with Dijkstra km.
  let baseline = 0;
  let actual = 0;
  for (let a = 0; a < settlements.length; a++) {
    for (let b = a + 1; b < settlements.length; b++) {
      const detour = distance(settlements[a], settlements[b]) / 36 * 4.6;
      const result = route(built, a, b);
      baseline += detour;
      actual += Math.min(detour, result.distance);
    }
  }
  return Math.round((1 - actual / baseline) * 100);
}

export function makeTerrain(seed = 7) {
  const rng = randomGenerator(seed);
  const triangles = [];
  const step = 16;
  for (let z = -96; z < 704; z += step) {
    for (let x = -96; x < 448; x += step) {
      const points = [
        { x, z, y: terrainHeight(x, z) },
        { x: x + step, z, y: terrainHeight(x + step, z) },
        { x: x + step, z: z + step, y: terrainHeight(x + step, z + step) },
        { x, z: z + step, y: terrainHeight(x, z + step) },
      ];
      const district = districtAt(x, z);
      triangles.push({ points: [points[0], points[1], points[2]], district, shade: rng() });
      triangles.push({ points: [points[0], points[2], points[3]], district, shade: rng() });
    }
  }
  const trees = [];
  for (let i = 0; i < 470; i++) {
    const x = rng() * 500 - 70;
    const z = rng() * 730 - 65;
    const near = nearestPlace({ x, z });
    const y = terrainHeight(x, z);
    if (y < 2 || near.distance < 14) continue;
    const onRoad = nearbySpan({ x, z }, 7);
    if (onRoad) continue;
    trees.push({ x, z, y, size: 3.8 + rng() * 5, district: near.place.district });
  }
  return { triangles, trees };
}
