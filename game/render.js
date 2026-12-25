import { settlements, spans, landmarks } from './data.js';
import { lerp, clamp, distance, terrainHeight, makeTerrain, nearbySpan } from './world.js';

const INK = '#244b4b';
const point = (x, y, z) => ({ x, y, z });
const subtract = (a, b) => point(a.x - b.x, a.y - b.y, a.z - b.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => point(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const normalize = (a) => {
  const n = Math.hypot(a.x, a.y, a.z) || 1;
  return point(a.x / n, a.y / n, a.z / n);
};

export function tint(hex, factor) {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${[value >> 16 & 255, value >> 8 & 255, value & 255].map(v => clamp(Math.round(v * factor), 0, 255)).join(',')})`;
}

export class Renderer {
  constructor(canvas, seed = 7) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.width = 1280;
    this.height = 800;
    this.terrain = makeTerrain(seed);
    this.faces = [];
    this.labels = [];
    this.camera = null;
    this.state = null;
    this.clock = 0;
  }

  resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(rect.width * ratio);
    this.canvas.height = Math.round(rect.height * ratio);
    this.ctx.setTransform(this.canvas.width / 1280, 0, 0, this.canvas.height / 800, 0, 0);
  }

  setupCamera(state) {
    const p = state.player;
    const survey = state.camera.survey;
    // A side-on chase lens reveals the crossing, rather than looking down its deck.
    const yaw = state.camera.yaw + 1.15;
    const reach = (survey ? 230 : 123) * state.camera.zoom;
    const eye = point(p.x + Math.sin(yaw) * reach, p.y + (survey ? 160 : 62) * state.camera.zoom, p.z + Math.cos(yaw) * reach);
    const target = point(p.x + (survey ? 25 : 10), p.y + 7, p.z);
    const forward = normalize(subtract(target, eye));
    const right = normalize(cross(forward, point(0, 1, 0)));
    this.camera = { eye, forward, right, up: cross(right, forward), focal: 900 };
  }

  project(p) {
    const c = this.camera;
    const relative = subtract(p, c.eye);
    const depth = dot(relative, c.forward);
    if (depth <= 2) return null;
    return { x: 640 + dot(relative, c.right) * c.focal / depth, y: 432 - dot(relative, c.up) * c.focal / depth, depth, scale: c.focal / depth };
  }

  polygon(points, color, outline = INK, lineWidth = 0.7) {
    const projected = points.map(p => this.project(p));
    if (projected.some(p => !p)) return;
    if (projected.every(p => p.x < -300) || projected.every(p => p.x > 1580) || projected.every(p => p.y < -400) || projected.every(p => p.y > 1200)) return;
    this.faces.push({ points: projected, color, outline, lineWidth, depth: projected.reduce((sum, p) => sum + p.depth, 0) / projected.length });
  }

  line(a, b, color, width = 2) {
    const pa = this.project(a), pb = this.project(b);
    if (pa && pb) this.faces.push({ points: [pa, pb], color: null, outline: color, lineWidth: width, depth: (pa.depth + pb.depth) / 2 });
  }

  box(x, y, z, w, h, d, color, outline = INK) {
    const a = point(x - w / 2, y, z - d / 2), b = point(x + w / 2, y, z - d / 2);
    const c = point(x + w / 2, y, z + d / 2), e = point(x - w / 2, y, z + d / 2);
    const top = p => point(p.x, p.y + h, p.z);
    this.polygon([a, b, top(b), top(a)], tint(color, 0.86), outline);
    this.polygon([b, c, top(c), top(b)], tint(color, 0.76), outline);
    this.polygon([c, e, top(e), top(c)], color, outline);
    this.polygon([e, a, top(a), top(e)], tint(color, 0.94), outline);
    this.polygon([top(a), top(b), top(c), top(e)], tint(color, 1.12), outline);
  }

  cone(x, y, z, radius, height, color, sides = 6) {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2, b = (i + 1) / sides * Math.PI * 2;
      this.polygon([point(x + Math.sin(a) * radius, y, z + Math.cos(a) * radius), point(x + Math.sin(b) * radius, y, z + Math.cos(b) * radius), point(x, y + height, z)], tint(color, 0.85 + i / sides * 0.26), null);
    }
  }

  beam(a, b, width, color, height = width) {
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / length * width / 2, nz = (b.x - a.x) / length * width / 2;
    const aa = point(a.x + nx, a.y, a.z + nz), ab = point(a.x - nx, a.y, a.z - nz);
    const ba = point(b.x + nx, b.y, b.z + nz), bb = point(b.x - nx, b.y, b.z - nz);
    const top = p => point(p.x, p.y + height, p.z);
    this.polygon([top(aa), top(ab), top(bb), top(ba)], color);
    this.polygon([aa, ba, top(ba), top(aa)], tint(color, 0.73));
    this.polygon([ab, bb, top(bb), top(ab)], tint(color, 0.88));
  }

  disc(x, y, z, radius, color, sides = 12) {
    this.polygon(Array.from({ length: sides }, (_, i) => point(x + Math.sin(i / sides * Math.PI * 2) * radius, y, z + Math.cos(i / sides * Math.PI * 2) * radius)), color, null);
  }

  flag(x, y, z, color = '#ce633f', size = 1) {
    this.box(x, y, z, 0.3, 7 * size, 0.3, '#6c6649');
    const wave = Math.sin(this.clock * 2 + x) * 0.5;
    this.polygon([point(x, y + 7 * size, z), point(x + 4 * size, y + 6.5 * size, z + wave), point(x + 3 * size, y + 4 * size, z + wave), point(x, y + 4.5 * size, z)], color);
  }

  lamp(x, y, z, on = false) {
    this.box(x, y, z, 0.4, 5, 0.4, '#3e5951');
    this.box(x, y + 4.8, z, 1.3, 1.7, 1.3, on ? '#ffe0a0' : '#d9b66e');
    this.cone(x, y + 6.5, z, 1, 0.7, '#34554f', 4);
  }

  sky(state) {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, 0, 0, 800);
    gradient.addColorStop(0, state.night ? '#324f65' : '#b3d4cf');
    gradient.addColorStop(0.6, state.night ? '#d79e78' : '#f6e8bf');
    gradient.addColorStop(1, '#8caf9c');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1280, 800);
    ctx.fillStyle = '#fff0bc';
    ctx.beginPath(); ctx.arc(907, 164, 43, 0, Math.PI * 2); ctx.fill();
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = ['#9fbbb2', '#81a89f', '#648d89'][layer];
      ctx.beginPath(); ctx.moveTo(0, 600);
      for (let x = 0; x <= 1320; x += 30) ctx.lineTo(x, 225 + layer * 48 + Math.sin(x * 0.008 + layer) * 44 + Math.sin(x * 0.022 + layer * 3) * 16);
      ctx.lineTo(1280, 800); ctx.lineTo(0, 800); ctx.fill();
    }
    ctx.strokeStyle = '#5a807a'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const x = (i * 197 + this.clock * 5) % 1280, y = 157 + Math.sin(i * 1.8) * 34;
      ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.quadraticCurveTo(x - 4, y - 7, x, y); ctx.quadraticCurveTo(x + 4, y - 7, x + 8, y); ctx.stroke();
    }
  }

  ground(state) {
    this.polygon([point(-300, -12, -300), point(700, -12, -300), point(700, -12, 950), point(-300, -12, 950)], state.night ? '#427c80' : '#65a69f', null);
    for (const triangle of this.terrain.triangles) {
      if (distance(triangle.points[0], state.player) > 570) continue;
      const average = triangle.points.reduce((sum, p) => sum + p.y, 0) / 3;
      if (average < -12) continue;
      const cliff = triangle.points.some(p => p.y < 0);
      this.polygon(triangle.points, tint(cliff ? '#67877d' : triangle.district.color, (state.night ? 0.73 : 1) + triangle.shade * 0.08), null);
    }
    for (let i = 0; i < 110; i++) {
      const x = (i * 57.47) % 470 - 65, z = (i * 89.13 + this.clock * 1.4) % 720 - 60;
      if (terrainHeight(x, z) < -12) this.line(point(x, -11.7, z), point(x + 4 + i % 8, -11.7, z), '#b5d5bb', 1.3);
    }
  }

  tree(tree) {
    const { x, y, z, size } = tree;
    this.box(x, y, z, size * 0.14, size, size * 0.14, '#7a7153', null);
    this.cone(x, y + size * 0.4, z, size * 0.55, size * 1.35, '#4f8069');
    this.cone(x, y + size, z, size * 0.38, size, '#71967a');
  }

  house(x, z, size, color, night, variant = 0) {
    const y = terrainHeight(x, z);
    if (y < 0) return;
    this.box(x, y, z, size, size * 0.7, size * 0.8, '#e2d9b3');
    const roof = y + size * 0.7;
    this.polygon([point(x - size * 0.6, roof, z - size * 0.5), point(x - size * 0.6, roof, z + size * 0.5), point(x, roof + size * 0.5, z + size * 0.5), point(x, roof + size * 0.5, z - size * 0.5)], color);
    this.polygon([point(x + size * 0.6, roof, z - size * 0.5), point(x + size * 0.6, roof, z + size * 0.5), point(x, roof + size * 0.5, z + size * 0.5), point(x, roof + size * 0.5, z - size * 0.5)], tint(color, 0.8));
    this.box(x, y + 1, z + size * 0.41, size * 0.18, size * 0.4, 0.2, '#3c655e');
    for (const side of [-1, 1]) this.box(x + side * size * 0.3, y + size * 0.38, z + size * 0.41, size * 0.15, size * 0.18, 0.2, night ? '#ffe0a0' : '#578680');
    if (variant % 2 === 0) this.box(x + size * 0.25, roof, z, 1.5, size * 0.5, 1.5, '#92795b');
  }

  settlement(place, state) {
    if (distance(place, state.player) > 440) return;
    for (const [i, dx, dz] of [[0, -16, -16], [1, 12, -18], [2, 18, 16]]) this.house(place.x + dx, place.z + dz, 8 + i, ['#c38a52', '#af7049', '#bc985d'][i], state.night, i);
    this.disc(place.x, place.elevation + 0.1, place.z, 9, '#c1bc8b');
    this.flag(place.x + 6, place.elevation, place.z - 7, '#ca6340', 0.8);
    this.labels.push({ x: place.x, y: place.elevation + 16, z: place.z, title: place.name, subtitle: `${Math.round(distance(place, state.player))}m · BOARD / SUPPLIES`, kind: 'place' });
  }

  bridge(span, state) {
    const a = settlements[span.a], b = settlements[span.b];
    if (Math.min(distance(a, state.player), distance(b, state.player)) > 460) return;
    const entry = state.built[span.id];
    const nx = -(b.z - a.z) / span.length, nz = (b.x - a.x) / span.length;
    const at = (t, side = 0, up = 0) => point(lerp(a.x, b.x, t) + nx * side, lerp(a.elevation, b.elevation, t) + 0.9 + up, lerp(a.z, b.z, t) + nz * side);
    this.beam(at(0), at(0.29), 9, '#c8bd8b', 0.15);
    this.beam(at(0.71), at(1), 9, '#c8bd8b', 0.15);
    if (!entry) {
      for (let t = 0.3; t < 0.7; t += 0.06) {
        this.line(at(t, -4), at(t + 0.03, -4), '#b7c4ba', 3);
        this.line(at(t, 4), at(t + 0.03, 4), '#b7c4ba', 3);
      }
      for (const t of [0.28, 0.72]) { const p = at(t, 6); this.flag(p.x, p.y, p.z); }
      return;
    }
    const stone = entry.material === 'stone';
    const progress = entry.complete ? 1 : entry.progress;
    const deck = stone ? '#d9d4af' : '#d7ad6b';
    // Only genuinely finished deck sections are solid. The unfinished gap stays dashed.
    for (let i = 0; i < 32; i++) {
      const t = i / 32, u = (i + 1) / 32;
      if (t > progress && t > 0.29 && t < 0.71) {
        if (i % 2 === 0) this.line(at(t), at(u), '#d4dcd0', 4);
        continue;
      }
      this.beam(at(t), at(u), 9, i % 2 ? deck : (stone ? '#c4c4a6' : '#bc9358'), stone ? 1.4 : 0.8);
      for (const side of [-1, 1]) {
        this.beam(at(t, side * 4.5, 3.1), at(u, side * 4.5, 3.1), 0.4, '#f1d79c', 0.45);
        if (i % 2 === 0) this.beam(at(t, side * 4.5, 1), at(t, side * 4.5, 3.4), 0.45, '#5a6955');
      }
    }
    // Two monumental portals and a catenary make a bridge-shaped silhouette.
    // The portals are construction infrastructure even while the deck is incomplete.
    for (const t of [0.3, 0.7]) {
      for (const side of [-1, 1]) {
        const p = at(t, side * 5.2);
        this.box(p.x, -12, p.z, stone ? 3 : 1.5, p.y + 12 + 21, stone ? 3.5 : 1.8, stone ? '#b4b79b' : '#896f46');
        this.box(p.x, p.y + 20, p.z, stone ? 4.2 : 2.7, 1.3, stone ? 4.5 : 3, '#e0c184');
      }
      this.beam(at(t, -6, 17), at(t, 6, 17), 1.2, stone ? '#c7c5a2' : '#b69861', 2);
    }
    for (const side of [-1, 1]) {
      const cable = t => {
        if (t < 0.3) return 4 + t / 0.3 * 17;
        if (t > 0.7) return 21 - (t - 0.7) / 0.3 * 17;
        return 6 + 15 * Math.pow((t - 0.5) / 0.2, 2);
      };
      for (let i = 0; i < 40; i++) {
        const t = i / 40, u = (i + 1) / 40;
        this.line(at(t, side * 5.2, cable(t)), at(u, side * 5.2, cable(u)), '#344f49', 2.7);
        if (i % 2 === 0 && t >= 0.3 && t <= 0.7) this.line(at(t, side * 5.2, 2), at(t, side * 5.2, cable(t)), '#607563', 1.6);
      }
    }
    for (const t of [0.3, 0.7]) { const p = at(t, -5.2, 22); this.flag(p.x, p.y, p.z, '#d36a43', 0.65); }
    if (!entry.complete) {
      const p = at(clamp(progress, 0.3, 0.7), -2, 1);
      this.person(p, '#daab59', this.clock, 0.6, false);
    } else {
      for (const t of [0.32, 0.68]) { const p = at(t, -4); this.lamp(p.x, p.y, p.z, state.night); }
      this.person(at((this.clock * 0.018 + span.id * 0.13) % 1, 1, 1.4), '#ad7850', this.clock, 0.5, false);
    }
  }

  landmark(landmark, state) {
    const { x, z, type, height } = landmark;
    if (distance(landmark, state.player) > 460) return;
    const y = Math.max(terrainHeight(x, z), 6);
    if (type === 'beacon' || type === 'bell' || type === 'perch') {
      this.box(x, y, z, 8, height - 6, 8, '#c9c5a0');
      this.box(x, y + height - 7, z, 10, 1.5, 10, '#708a77');
      this.box(x, y + height - 5.5, z, 5, 4, 5, state.night ? '#ffe19b' : '#e6cd8a');
      this.cone(x, y + height - 1.5, z, 7, 5, '#a67c4f', 4);
      for (let h = 5; h < height - 9; h += 9) this.box(x - 4.1, y + h, z, 0.2, 3, 1.7, '#466e63');
    } else if (type === 'mill') {
      this.box(x, y, z, 9, 19, 9, '#d6c6a0'); this.cone(x, y + 19, z, 7, 7, '#b18453', 4);
      for (let i = 0; i < 4; i++) { const a = this.clock * 0.14 + i * Math.PI / 2; this.line(point(x, y + 18, z + 5), point(x + Math.cos(a) * 14, y + 18 + Math.sin(a) * 14, z + 5), '#f1e2ba', 6); }
    } else if (type === 'pine') this.tree({ x, y, z, size: 25 });
    else if (type === 'jetty') { this.box(x, -10, z, 23, 2, 8, '#b99c67'); this.boat(point(x, -9, z + 9), false); }
    else if (type === 'crane') { this.box(x, y, z, 2, 28, 2, '#9c8455'); this.box(x - 4, y + 25, z, 29, 2, 2, '#c6a363'); this.line(point(x - 17, y + 25, z), point(x - 17, y + 5, z), INK, 2); }
    else for (let i = 0; i < 5; i++) { this.box(x + i * 8, y, z, 3, type === 'stones' ? 8 : 18, 5, '#acb49a'); if (type === 'aqueduct') this.box(x + i * 8, y + 17, z, 9, 2, 5, '#c7c7a5'); }
    this.labels.push({ x, y: y + Math.min(height, 22), z, title: landmark.name, subtitle: `${Math.round(distance(landmark, state.player))}m · ${landmark.high ? 'GLIDER PERCH' : 'DISCOVER / E'}`, kind: 'landmark' });
  }

  person(p, coat, time, scale = 1, load = false) {
    const s = scale, swing = Math.sin(time * 7) * 0.4 * s;
    for (const side of [-1, 1]) {
      this.box(p.x + side * s * 0.7, p.y, p.z + side * swing, s, 3 * s, s, '#355954');
      this.box(p.x + side * s * 1.7, p.y + 3 * s, p.z, s * 0.7, 3 * s, s, coat);
    }
    this.box(p.x, p.y + 2.7 * s, p.z, 3 * s, 3.8 * s, 2 * s, coat);
    this.box(p.x, p.y + 6.5 * s, p.z, 1.8 * s, 2 * s, 1.8 * s, '#e4b783');
    this.box(p.x, p.y + 8.3 * s, p.z, 4 * s, 0.5 * s, 3 * s, '#3c6658');
    this.box(p.x, p.y + 8.8 * s, p.z, 2.4 * s, s, 2 * s, '#64836a');
    if (load) this.box(p.x, p.y + 4 * s, p.z - 2 * s, 4 * s, 4 * s, 2 * s, '#b79b63');
  }

  cart(p, loaded = true) {
    this.box(p.x, p.y + 2, p.z, 6, 1, 8, '#c9a56b');
    for (const side of [-1, 1]) {
      this.box(p.x + side * 3, p.y + 3, p.z, 0.5, 2, 8, '#a58451');
      this.beam(point(p.x + side * 2, p.y + 2, p.z + 3), point(p.x + side * 2, p.y + 2, p.z + 10), 0.4, '#a58451');
      const rim = Array.from({ length: 12 }, (_, i) => point(p.x + side * 3.5, p.y + 2 + Math.cos(i / 12 * Math.PI * 2) * 2.2, p.z + Math.sin(i / 12 * Math.PI * 2) * 2.2));
      this.polygon(rim, '#36574d', INK, 2);
    }
    if (loaded) for (let i = 0; i < 5; i++) this.box(p.x - 2 + i, p.y + 3, p.z, 0.8, 1.4 + i % 2, 9, '#dfbd7e');
  }

  boat(p, player = true) {
    this.polygon([point(p.x - 3, p.y, p.z - 5), point(p.x, p.y, p.z - 9), point(p.x + 3, p.y, p.z - 5), point(p.x + 3, p.y, p.z + 5), point(p.x, p.y, p.z + 8), point(p.x - 3, p.y, p.z + 5)], '#c59b61', INK, 2);
    this.box(p.x, p.y, p.z, 5, 1.5, 8, '#b38a52');
    this.beam(point(p.x - 5, p.y + 2, p.z + 4), point(p.x + 5, p.y + 2, p.z - 4), 0.4, '#eed29a');
    if (player) for (let i = 0; i < 4; i++) this.line(point(p.x - 3 - i, p.y, p.z + 9 + i * 2), point(p.x + 3 + i, p.y, p.z + 9 + i * 2), '#c5dfc7', 2);
  }

  actor(state) {
    const p = state.player, phase = p.moving ? this.clock : 0;
    if (state.mode === 'boat') this.boat(p);
    if (state.mode === 'cart' || state.mode === 'foot') this.cart(point(p.x + 10, p.y, p.z - 5), true);
    this.person(point(p.x, p.y + (state.mode === 'boat' ? 1.5 : 0), p.z), '#dfa958', phase, 2.35, state.mode !== 'boat');
    if (state.mode === 'glider') {
      this.polygon([point(p.x - 17, p.y + 25, p.z + 3), point(p.x, p.y + 29, p.z - 6), point(p.x + 17, p.y + 25, p.z + 3), point(p.x, p.y + 23, p.z)], '#f1dfad', INK, 2);
      for (const side of [-1, 1]) this.line(point(p.x + side * 12, p.y + 25, p.z), point(p.x + side * 3, p.y + 8, p.z), '#475c4b', 2);
    }
  }

  flush() {
    const ctx = this.ctx;
    this.faces.sort((a, b) => b.depth - a.depth);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const face of this.faces) {
      ctx.beginPath(); ctx.moveTo(face.points[0].x, face.points[0].y);
      for (const p of face.points.slice(1)) ctx.lineTo(p.x, p.y);
      if (face.color) { ctx.closePath(); ctx.fillStyle = face.color; ctx.fill(); }
      if (face.outline) { ctx.strokeStyle = face.outline; ctx.lineWidth = face.lineWidth; ctx.stroke(); }
    }
  }

  render(state, clock) {
    this.state = state; this.clock = clock;
    this.faces.length = 0; this.labels.length = 0;
    this.setupCamera(state); this.sky(state); this.ground(state);
    for (const tree of this.terrain.trees) if (distance(tree, state.player) < 350 && distance(tree, state.player) > 29 && !nearbySpan(tree, 10)) this.tree(tree);
    for (const place of settlements) this.settlement(place, state);
    for (const landmark of landmarks) this.landmark(landmark, state);
    for (const span of spans) this.bridge(span, state);
    this.flush(); this.faces.length = 0;
    // The close actor pass keeps terrain triangles from clipping the face and load.
    this.actor(state); this.flush();
  }
}
