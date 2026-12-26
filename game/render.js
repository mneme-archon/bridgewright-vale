import { settlements, spans, landmarks } from './data.js';
import { lerp, clamp, distance, terrainHeight, makeTerrain, nearbySpan } from './world.js';

const INK = '#294c47';
const point = (x, y, z) => ({ x, y, z });
const subtract = (a, b) => point(a.x - b.x, a.y - b.y, a.z - b.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => point(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const normalize = a => { const n = Math.hypot(a.x, a.y, a.z) || 1; return point(a.x / n, a.y / n, a.z / n); };
export function tint(hex, factor) {
  const v = Number.parseInt(hex.slice(1), 16);
  return `rgb(${[v >> 16 & 255, v >> 8 & 255, v & 255].map(c => clamp(Math.round(c * factor), 0, 255)).join(',')})`;
}

export class Renderer {
  constructor(canvas, seed = 7) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false }); this.width = 1280; this.height = 800;
    this.terrain = makeTerrain(seed); this.faces = []; this.labels = []; this.camera = null; this.state = null; this.clock = 0;
  }
  resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1), rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(rect.width * ratio); this.canvas.height = Math.round(rect.height * ratio);
    this.ctx.setTransform(this.canvas.width / 1280, 0, 0, this.canvas.height / 800, 0, 0);
  }
  setupCamera(state) {
    const p = state.player, survey = state.camera.survey, yaw = state.camera.yaw + 3.9;
    // The south-bank lens exposes the actual populated atlas beyond the crossing.
    const reach = (survey ? 230 : 132) * state.camera.zoom;
    const eye = point(p.x + Math.sin(yaw) * reach, p.y + (survey ? 160 : 58) * state.camera.zoom, p.z + Math.cos(yaw) * reach);
    const target = point(p.x + (survey ? 25 : 0), p.y + 7, p.z + 12);
    const forward = normalize(subtract(target, eye)), right = normalize(cross(forward, point(0, 1, 0)));
    this.camera = { eye, forward, right, up: cross(right, forward), focal: 900 };
  }
  project(p) {
    const c = this.camera, relative = subtract(p, c.eye), depth = dot(relative, c.forward);
    if (depth <= 2) return null;
    return { x: 640 + dot(relative, c.right) * c.focal / depth, y: 432 - dot(relative, c.up) * c.focal / depth, depth, scale: c.focal / depth };
  }
  polygon(points, color, outline = INK, lineWidth = 0.7) {
    const ps = points.map(p => this.project(p));
    if (ps.some(p => !p) || ps.every(p => p.x < -300) || ps.every(p => p.x > 1580) || ps.every(p => p.y < -400) || ps.every(p => p.y > 1200)) return;
    const depth = ps.reduce((s, p) => s + p.depth, 0) / ps.length;
    this.faces.push({ points: ps, color, outline: depth > 245 ? null : outline, lineWidth, depth });
  }
  line(a, b, color, width = 2) {
    const pa = this.project(a), pb = this.project(b);
    if (pa && pb) this.faces.push({ points: [pa, pb], color: null, outline: color, lineWidth: width, depth: (pa.depth + pb.depth) / 2 });
  }
  box(x, y, z, w, h, d, color, outline = INK) {
    const a = point(x - w / 2, y, z - d / 2), b = point(x + w / 2, y, z - d / 2), c = point(x + w / 2, y, z + d / 2), e = point(x - w / 2, y, z + d / 2);
    const top = p => point(p.x, p.y + h, p.z);
    this.polygon([a, b, top(b), top(a)], tint(color, 0.94), outline); this.polygon([b, c, top(c), top(b)], tint(color, 0.72), outline);
    this.polygon([c, e, top(e), top(c)], tint(color, 0.83), outline); this.polygon([e, a, top(a), top(e)], color, outline);
    this.polygon([top(a), top(b), top(c), top(e)], tint(color, 1.12), outline);
  }
  cone(x, y, z, radius, height, color, sides = 6) {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2, b = (i + 1) / sides * Math.PI * 2;
      this.polygon([point(x + Math.sin(a) * radius, y, z + Math.cos(a) * radius), point(x + Math.sin(b) * radius, y, z + Math.cos(b) * radius), point(x, y + height, z)], tint(color, 0.79 + i / sides * 0.28), null);
    }
  }
  beam(a, b, width, color, height = width) {
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / length * width / 2, nz = (b.x - a.x) / length * width / 2;
    const aa = point(a.x + nx, a.y, a.z + nz), ab = point(a.x - nx, a.y, a.z - nz), ba = point(b.x + nx, b.y, b.z + nz), bb = point(b.x - nx, b.y, b.z - nz);
    const top = p => point(p.x, p.y + height, p.z);
    this.polygon([top(aa), top(ab), top(bb), top(ba)], color); this.polygon([aa, ba, top(ba), top(aa)], tint(color, 0.72)); this.polygon([ab, bb, top(bb), top(ab)], tint(color, 0.86));
  }
  disc(x, y, z, radius, color, sides = 12) {
    this.polygon(Array.from({ length: sides }, (_, i) => point(x + Math.sin(i / sides * Math.PI * 2) * radius, y, z + Math.cos(i / sides * Math.PI * 2) * radius)), color, null);
  }
  shadow(x, y, z, size) {
    this.polygon([point(x - size * 0.5, y + 0.16, z - size * 0.4), point(x + size * 0.5, y + 0.16, z - size * 0.4), point(x + size * 1.5, y + 0.16, z + size), point(x + size * 0.2, y + 0.16, z + size * 1.3)], this.state.night ? '#3c5d59' : '#587953', null);
  }
  flag(x, y, z, color = '#ce633f', size = 1) {
    this.box(x, y, z, 0.3, 7 * size, 0.3, '#6c6649'); const wave = Math.sin(this.clock * 2 + x) * 0.5;
    this.polygon([point(x, y + 7 * size, z), point(x + 4 * size, y + 6.5 * size, z + wave), point(x + 3 * size, y + 4 * size, z + wave), point(x, y + 4.5 * size, z)], color);
  }
  lamp(x, y, z, on = false) {
    this.box(x, y, z, 0.4, 5, 0.4, '#3e5951'); if (on) this.disc(x, y + 0.2, z, 3.3, '#b5a164');
    this.box(x, y + 4.8, z, 1.3, 1.7, 1.3, on ? '#ffe5a0' : '#d9b66e'); this.cone(x, y + 6.5, z, 1, 0.7, '#34554f', 4);
  }
  sky(state) {
    const c = this.ctx, g = c.createLinearGradient(0, 0, 0, 800);
    g.addColorStop(0, state.night ? '#293e5a' : '#83b7b6'); g.addColorStop(0.5, state.night ? '#d49573' : '#eddfb6'); g.addColorStop(1, '#789785'); c.fillStyle = g; c.fillRect(0, 0, 1280, 800);
    const glow = c.createRadialGradient(925, 135, 10, 925, 135, 190); glow.addColorStop(0, '#fff2bc'); glow.addColorStop(1, 'rgba(255,232,164,0)'); c.fillStyle = glow; c.fillRect(730, 0, 390, 340);
    c.fillStyle = '#fff0ba'; c.beginPath(); c.arc(925, 135, 32, 0, Math.PI * 2); c.fill();
    for (let l = 0; l < 4; l++) {
      c.fillStyle = ['#96b5b0', '#7b9e99', '#608681', '#4c746c'][l]; c.beginPath(); c.moveTo(-20, 800);
      for (let x = -20; x < 1321; x += 20) c.lineTo(x, 170 + l * 43 + Math.sin(x * 0.007 + l) * 53 + Math.sin(x * 0.027 + l) * 17);
      c.lineTo(1320, 800); c.fill();
      if (l > 1) for (let i = 0; i < 50; i++) {
        const x = i * 27 + l * 5, y = 170 + l * 43 + Math.sin(x * 0.007 + l) * 53 + Math.sin(x * 0.027 + l) * 17;
        c.beginPath(); c.moveTo(x - 6, y + 6); c.lineTo(x, y - 14); c.lineTo(x + 6, y + 6); c.fill();
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = (i * 213 + 40 + this.clock * 0.7) % 1400 - 60, y = 96 + i % 3 * 31;
      c.fillStyle = state.night ? '#bca99c' : '#cbd8c9'; c.beginPath(); c.ellipse(x, y + 8, 69, 13, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = state.night ? '#dec6ad' : '#f6edcf';
      for (let j = 0; j < 3; j++) { c.beginPath(); c.ellipse(x - 40 + j * 32, y - j % 2 * 10, 31, 15 + j % 2 * 8, 0, 0, Math.PI * 2); c.fill(); }
    }
    c.strokeStyle = '#456960'; c.lineWidth = 1.8;
    for (let i = 0; i < 11; i++) {
      const x = (i * 107 + this.clock * 3) % 1250, y = 170 + Math.sin(i * 1.8) * 47;
      c.beginPath(); c.moveTo(x - 6, y); c.quadraticCurveTo(x - 3, y - 5, x, y); c.quadraticCurveTo(x + 3, y - 5, x + 6, y); c.stroke();
    }
    const x = 680 + Math.sin(this.clock * 0.05) * 35, y = 181;
    c.fillStyle = '#edce88'; c.strokeStyle = '#4c6656'; c.beginPath(); c.moveTo(x - 42, y + 4); c.lineTo(x, y - 11); c.lineTo(x + 42, y + 4); c.lineTo(x, y + 1); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x - 23, y + 1); c.lineTo(x, y + 20); c.lineTo(x + 23, y + 1); c.stroke(); c.fillStyle = '#3d5e53'; c.fillRect(x - 2, y + 13, 4, 10);
  }
  ground(state) {
    this.polygon([point(-900, -12, -900), point(1400, -12, -900), point(1400, -12, 1900), point(-900, -12, 1900)], state.night ? '#376b73' : '#519c9a', null);
    for (const t of this.terrain.triangles) {
      if (distance(t.points[0], state.player) > 760) continue;
      const avg = t.points.reduce((s, p) => s + p.y, 0) / 3; if (avg < -12) continue;
      this.polygon(t.points, tint(t.points.some(p => p.y < 0) ? '#7b8170' : t.district.color, (state.night ? 0.66 : 0.94) + t.shade * 0.025), null);
    }
    for (const p of settlements) {
      if (distance(p, state.player) > 300) continue;
      for (let tier = 0; tier < 3; tier++) {
        const radius = 39 + tier * 2.7, y = lerp(p.elevation, -19, (radius - 36) / 12);
        for (let i = 0; i < 18; i++) {
          const a = i / 18 * Math.PI * 2, b = (i + 0.87) / 18 * Math.PI * 2;
          this.line(point(p.x + Math.sin(a) * radius / 0.97, y, p.z + Math.cos(a) * radius / 1.03), point(p.x + Math.sin(b) * radius / 0.97, y, p.z + Math.cos(b) * radius / 1.03), tier % 2 ? '#96967b' : '#637769', 1.1);
        }
      }
    }
    for (let i = 0; i < 100; i++) {
      const x = i * 57.47 % 600 - 100, z = (i * 89.13 + this.clock * 0.8) % 850 - 110;
      if (terrainHeight(x, z) < -12) this.line(point(x, -11.7, z), point(x + 5 + i % 9, -11.7, z), state.night ? '#739b9c' : '#a4cec0', 1.2);
    }
    const boat = point(55 + Math.sin(this.clock * 0.06) * 8, -10.7, 58);
    this.boat(boat, true); this.person(point(boat.x, boat.y + 1.2, boat.z), '#cd754d', 0, 0.5, false);
  }
  tree({ x, y, z, size }) {
    this.shadow(x, y, z, size * 0.75); this.box(x, y, z, size * 0.13, size * 0.8, size * 0.13, '#79684b', null);
    this.cone(x, y + size * 0.3, z, size * 0.53, size * 1.25, '#315f50'); this.cone(x, y + size * 0.8, z, size * 0.39, size, '#487b5c'); this.cone(x, y + size * 1.25, z, size * 0.25, size * 0.7, '#68916a');
  }
  house(x, z, size, color, night, variant = 0) {
    const y = terrainHeight(x, z); if (y < 0) return;
    const close = distance({ x, z }, this.state.player) < 240;
    this.shadow(x, y, z, size * 1.15); this.box(x, y, z, size, size * 0.8, size * 0.8, variant % 3 ? '#e5d5a9' : '#cdbd91');
    const roof = y + size * 0.8;
    for (const side of [-1, 1]) {
      this.polygon([point(x + side * size * 0.6, roof, z - size * 0.5), point(x + side * size * 0.6, roof, z + size * 0.5), point(x, roof + size * 0.48, z + size * 0.5), point(x, roof + size * 0.48, z - size * 0.5)], tint(color, side < 0 ? 1 : 0.72));
      this.polygon([point(x - size * 0.5, roof, z + side * size * 0.4), point(x + size * 0.5, roof, z + side * size * 0.4), point(x, roof + size * 0.43, z + side * size * 0.4)], '#e4cf9f');
      if (close) this.box(x, y, z + side * size * 0.405, size * 0.18, size * 0.45, 0.14, '#42645a');
      for (const wx of [-0.31, 0.31]) this.box(x + wx * size, y + size * 0.36, z + side * size * 0.415, size * 0.17, size * 0.22, 0.18, night ? '#ffdb83' : '#58857a', null);
    }
    if (close) {
      for (const dx of [-0.49, 0.49]) this.box(x + dx * size, y, z, 0.22, size * 0.8, size * 0.82, '#796b4d', null);
      this.beam(point(x, roof + size * 0.49, z - size * 0.53), point(x, roof + size * 0.49, z + size * 0.53), 0.35, '#e1b075');
      this.box(x + size * 0.25, roof, z + 1, 1.4, size * 0.65, 1.5, '#8c7760');
      if (variant % 3 === 0) for (let i = 0; i < 3; i++) {
        const sx = x + size * 0.25 + i * 0.75 + Math.sin(this.clock + i) * 0.3, sy = roof + size * 0.7 + i * 1.8;
        this.polygon(Array.from({ length: 8 }, (_, k) => point(sx + Math.cos(k / 8 * Math.PI * 2) * (0.8 + i * 0.3), sy + Math.sin(k / 8 * Math.PI * 2) * 0.8, z + 1 + i * 0.2)), night ? '#9caaa0' : '#d7dfc9', null);
      }
    }
  }
  stall(x, z, color) {
    const y = terrainHeight(x, z); if (y < 0) return;
    this.shadow(x, y, z, 4); this.box(x, y, z, 5, 2.4, 2.5, '#b68b54');
    for (const dx of [-2.6, 2.6]) for (const dz of [-1.8, 1.8]) this.box(x + dx, y, z + dz, 0.22, 5.5, 0.22, '#786344');
    for (let i = 0; i < 6; i++) this.polygon([point(x - 3 + i, y + 5.6, z - 2.3), point(x - 2 + i, y + 5.6, z - 2.3), point(x - 2 + i, y + 5, z + 2.3), point(x - 3 + i, y + 5, z + 2.3)], i % 2 ? '#f1dba5' : color);
    for (let i = 0; i < 4; i++) this.box(x - 1.8 + i * 1.1, y + 2.4, z, 0.8, 0.7, 1.6, i % 2 ? '#c77c44' : '#acb657', null);
  }
  settlement(place, state) {
    const d = distance(place, state.player); if (d > 730) return;
    const roofs = ['#bb633e', '#a97845', '#bd8b4d', '#647d6b'];
    const lots = [[-21, -15], [-9, -24], [8, -24], [22, -15], [-24, 3], [24, 4], [-18, 21], [-3, 25], [15, 22]];
    lots.slice(0, d > 300 ? 5 : 9).forEach(([dx, dz], i) => this.house(place.x + dx, place.z + dz, 7 + i % 3, roofs[(i + place.id) % roofs.length], state.night, i));
    this.disc(place.x, place.elevation + 0.2, place.z, 10, '#b9b180');
    for (const [dx, dz] of [[34, 0], [-34, 0], [0, 34], [0, -34]]) for (let i = 0; i < 7; i++) {
      const a = point(place.x + dx * i / 7, 0, place.z + dz * i / 7), b = point(place.x + dx * (i + 1) / 7, 0, place.z + dz * (i + 1) / 7);
      a.y = terrainHeight(a.x, a.z) + 0.3; b.y = terrainHeight(b.x, b.z) + 0.3; this.beam(a, b, 3.5, '#c6b884', 0.08);
    }
    if (d < 290) {
      this.stall(place.x - 6, place.z - 6, '#c46440'); this.stall(place.x + 6, place.z + 6, '#4f897e');
      for (let i = 0; i < 6; i++) {
        const x = place.x - 12 + i * 4.6, z = place.z + Math.sin(this.clock * 0.25 + i) * 4;
        this.person(point(x, terrainHeight(x, z) + 0.4, z), ['#c87547', '#567b8b', '#c5ab5d', '#7d685f'][i % 4], this.clock + i, 0.55 + i % 2 * 0.09, i % 2 === 0);
      }
      const fx = place.x - 12, fz = place.z + 11, fy = terrainHeight(fx, fz);
      this.box(fx, fy + 0.2, fz, 10, 0.15, 7, '#8b8351', null);
      for (let i = 0; i < 5; i++) this.beam(point(fx - 4 + i * 2, fy + 0.5, fz - 3), point(fx - 4 + i * 2, fy + 0.5, fz + 3), 0.8, i % 2 ? '#bdba63' : '#6c9656', 0.5);
      for (let i = 0; i < 5; i++) {
        const x = fx - 5 + i * 2.5; this.box(x, fy, fz + 4.5, 0.3, 2, 0.3, '#bda779');
        if (i) this.beam(point(x - 2.5, fy + 1.4, fz + 4.5), point(x, fy + 1.4, fz + 4.5), 0.2, '#bda779');
      }
      if (place.id % 3 === 0) {
        const x = place.x + 30, z = place.z + 14, y = terrainHeight(x, z);
        this.person(point(x, y, z), '#bd9055', 0, 0.65, false); this.line(point(x, y + 4, z), point(x + 7, y + 9, z + 4), '#705c41', 1.4);
        this.line(point(x + 7, y + 9, z + 4), point(x + 10, -11.5, z + 10), '#d8ceb2', 0.8);
      }
    }
    for (const dx of [-11, 11]) this.lamp(place.x + dx, terrainHeight(place.x + dx, place.z - 8), place.z - 8, state.night);
    this.flag(place.x + 7, place.elevation, place.z - 8, '#cc633e', 0.7);
    this.labels.push({ x: place.x, y: place.elevation + 16, z: place.z, title: place.name, subtitle: `${Math.round(d)}m · BOARD / SUPPLIES`, kind: 'place' });
  }
  bridge(span, state) {
    const a = settlements[span.a], b = settlements[span.b]; if (Math.min(distance(a, state.player), distance(b, state.player)) > 730) return;
    const entry = state.built[span.id], nx = -(b.z - a.z) / span.length, nz = (b.x - a.x) / span.length;
    const at = (t, side = 0, up = 0) => point(lerp(a.x, b.x, t) + nx * side, lerp(a.elevation, b.elevation, t) + 0.9 + up, lerp(a.z, b.z, t) + nz * side);
    this.beam(at(0), at(0.29), 9, '#c6b887', 0.15); this.beam(at(0.71), at(1), 9, '#c6b887', 0.15);
    if (!entry) {
      for (let t = 0.3; t < 0.7; t += 0.08) for (const side of [-4, 4]) this.line(at(t, side), at(t + 0.035, side), '#a8b7a8', 1.2);
      for (const t of [0.28, 0.72]) { const p = at(t, 6); this.flag(p.x, p.y, p.z, '#c76640', 0.65); } return;
    }
    const stone = entry.material === 'stone', hero = span.id === 0, progress = entry.complete ? 1 : entry.progress;
    const steps = distance(a, state.player) > 240 ? 12 : 32;
    for (let i = 0; i < steps; i++) {
      const t = i / steps, u = (i + 1) / steps;
      if (t > progress && t > 0.29 && t < 0.71) { if (i % 2 === 0) this.line(at(t), at(u), '#cfdbcb', 3); continue; }
      this.beam(at(t), at(u), 9, stone ? (i % 2 ? '#c9c5a5' : '#d7cfad') : (i % 2 ? '#cda568' : '#b58c55'), stone ? 1.4 : 0.8);
      for (const side of [-1, 1]) {
        this.beam(at(t, side * 4.5, 3), at(u, side * 4.5, 3), stone ? 0.8 : 0.35, '#e4ce96', stone ? 1.1 : 0.4);
        if (i % 2 === 0) this.beam(at(t, side * 4.5, 1), at(t, side * 4.5, 3.5), 0.5, '#68735a');
      }
    }
    if (hero || !stone) {
      const tower = hero ? 21 : 10;
      for (const t of [0.3, 0.7]) {
        for (const side of [-1, 1]) {
          const p = at(t, side * 5.2); this.box(p.x, -12, p.z, stone ? 3 : 1.5, p.y + 12 + tower, stone ? 3.5 : 1.8, stone ? '#aeb299' : '#876a43'); this.box(p.x, p.y + tower, p.z, 3, 1.1, 3, '#e2bc7b');
        }
        this.beam(at(t, -6, tower - 4), at(t, 6, tower - 4), 1, '#ba9d66', 1.6); const p = at(t, -5.2, tower + 1); this.flag(p.x, p.y, p.z, '#cc6440', 0.6);
      }
      for (const side of [-1, 1]) {
        const cable = t => t < 0.3 ? 3 + t / 0.3 * (tower - 3) : t > 0.7 ? tower - (t - 0.7) / 0.3 * (tower - 3) : 4 + (tower - 4) * Math.pow((t - 0.5) / 0.2, 2);
        for (let i = 0; i < 40; i++) {
          const t = i / 40, u = (i + 1) / 40; this.line(at(t, side * 5.2, cable(t)), at(u, side * 5.2, cable(u)), '#345248', hero ? 2.4 : 1.4);
          if (i % 2 === 0 && t >= 0.3 && t <= 0.7) this.line(at(t, side * 5.2, 2), at(t, side * 5.2, cable(t)), '#61765c', 1.1);
        }
      }
    } else if (span.id % 2) {
      for (const side of [-4, 4]) for (let i = 0; i < 14; i++) {
        const t = 0.27 + i / 14 * 0.46, u = 0.27 + (i + 1) / 14 * 0.46, arch = t => -17 + 15 * Math.sin((t - 0.27) / 0.46 * Math.PI);
        this.polygon([at(t, side, -0.2), at(u, side, -0.2), at(u, side, arch(u)), at(t, side, arch(t))], i % 2 ? '#a6aa91' : '#bdbaa0');
      }
    } else {
      for (const side of [-4.6, 4.6]) for (let i = 0; i < 8; i++) {
        const t = 0.28 + i * 0.055, u = t + 0.055; this.beam(at(t, side, 1), at(u, side, 8), 0.55, '#627c70'); this.beam(at(t, side, 8), at(u, side, 1), 0.55, '#627c70'); this.beam(at(t, side, 8), at(u, side, 8), 0.6, '#a3a780');
      }
    }
    const sa = at(0.34), sb = at(0.69); this.beam(point(sa.x + 5, -11.8, sa.z + 7), point(sb.x + 5, -11.8, sb.z + 7), 7, '#458381', 0.01);
    if (entry.complete) {
      for (const t of [0.32, 0.68]) { const p = at(t, -4); this.lamp(p.x, p.y, p.z, state.night); }
      if (distance(a, state.player) < 290) for (const t of [0.27, 0.61, 0.79]) this.person(at((t + this.clock * 0.003) % 1, 1.5, 1.4), '#a87650', this.clock, 0.55, true);
      if (hero || span.id === 1) this.cart(at(0.36, -1, 1.5), true);
    } else this.person(at(clamp(progress, 0.3, 0.7), -2, 1), '#d4a453', this.clock, 0.6, false);
  }
  landmark(l, state) {
    const { x, z, type, height } = l; if (distance(l, state.player) > 730) return;
    const y = Math.max(terrainHeight(x, z), 6); this.shadow(x, y, z, 10);
    if (['beacon', 'bell', 'perch'].includes(type)) {
      this.box(x, y, z, 8, height - 6, 8, '#c9c5a0'); this.box(x, y + height - 7, z, 10, 1.5, 10, '#68816e'); this.box(x, y + height - 5.5, z, 5, 4, 5, state.night ? '#ffe19b' : '#dec382'); this.cone(x, y + height - 1.5, z, 7, 5, '#ac7650', 4);
      for (let h = 5; h < height - 9; h += 9) for (const side of [-1, 1]) this.box(x, y + h, z + side * 4.1, 1.7, 3, 0.2, '#466e63');
    } else if (type === 'mill') {
      this.box(x, y, z, 9, 19, 9, '#d6c6a0'); this.cone(x, y + 19, z, 7, 7, '#a96744', 4);
      for (let i = 0; i < 4; i++) { const a = this.clock * 0.14 + i * Math.PI / 2; this.line(point(x, y + 18, z - 5), point(x + Math.cos(a) * 14, y + 18 + Math.sin(a) * 14, z - 5), '#eee0b3', 5); }
    } else if (type === 'pine') this.tree({ x, y, z, size: 25 });
    else if (type === 'jetty') { this.box(x, -10, z, 23, 2, 8, '#b99c67'); this.boat(point(x, -9, z + 9), false); }
    else if (type === 'crane') { this.box(x, y, z, 2, 28, 2, '#9c8455'); this.box(x - 4, y + 25, z, 29, 2, 2, '#c6a363'); this.line(point(x - 17, y + 25, z), point(x - 17, y + 5, z), INK, 2); }
    else for (let i = 0; i < 5; i++) { this.box(x + i * 8, y, z, 3, type === 'stones' ? 8 : 18, 5, '#acb49a'); if (type === 'aqueduct') this.box(x + i * 8, y + 17, z, 9, 2, 5, '#c7c7a5'); }
    this.labels.push({ x, y: y + Math.min(height, 22), z, title: l.name, subtitle: `${Math.round(distance(l, state.player))}m · ${l.high ? 'GLIDER PERCH' : 'DISCOVER / E'}`, kind: 'landmark' });
  }
  person(p, coat, time, scale = 1, load = false) {
    const s = scale, swing = Math.sin(time * 7) * 0.4 * s; this.shadow(p.x, p.y, p.z, 2 * s);
    for (const side of [-1, 1]) {
      this.box(p.x + side * s * 0.7, p.y, p.z + side * swing, s, 3 * s, s, '#355954'); this.box(p.x + side * s * 1.7, p.y + 3 * s, p.z, s * 0.7, 3 * s, s, coat);
    }
    this.box(p.x, p.y + 2.7 * s, p.z, 3 * s, 3.8 * s, 2 * s, coat); this.box(p.x, p.y + 6.5 * s, p.z, 1.8 * s, 2 * s, 1.8 * s, '#e4b783');
    this.box(p.x, p.y + 8.3 * s, p.z, 3.6 * s, 0.5 * s, 3 * s, '#49614c'); this.box(p.x, p.y + 8.8 * s, p.z, 2.4 * s, s, 2 * s, coat);
    if (load) this.box(p.x, p.y + 4 * s, p.z + 2 * s, 3.6 * s, 4 * s, 2 * s, '#b79b63');
  }
  cart(p, loaded = true) {
    this.box(p.x, p.y + 2, p.z, 6, 1, 8, '#c9a56b');
    for (const side of [-1, 1]) {
      this.box(p.x + side * 3, p.y + 3, p.z, 0.5, 2, 8, '#a58451'); this.beam(point(p.x + side * 2, p.y + 2, p.z + 3), point(p.x + side * 2, p.y + 2, p.z + 10), 0.4, '#a58451');
      const rim = Array.from({ length: 12 }, (_, i) => point(p.x + side * 3.5, p.y + 2 + Math.cos(i / 12 * Math.PI * 2) * 2.2, p.z + Math.sin(i / 12 * Math.PI * 2) * 2.2));
      this.polygon(rim, '#36574d', INK, 2); for (let i = 0; i < 4; i++) this.line(point(p.x + side * 3.6, p.y + 2, p.z), rim[i * 3], '#c6ad77', 1);
    }
    if (loaded) for (let i = 0; i < 5; i++) this.box(p.x - 2 + i, p.y + 3, p.z, 0.8, 1.4 + i % 2, 9, '#dfbd7e');
  }
  boat(p, player = true) {
    this.polygon([point(p.x - 3, p.y, p.z - 5), point(p.x, p.y, p.z - 9), point(p.x + 3, p.y, p.z - 5), point(p.x + 3, p.y, p.z + 5), point(p.x, p.y, p.z + 8), point(p.x - 3, p.y, p.z + 5)], '#c59b61', INK, 2);
    this.box(p.x, p.y, p.z, 5, 1.5, 8, '#b38a52'); this.beam(point(p.x - 5, p.y + 2, p.z + 4), point(p.x + 5, p.y + 2, p.z - 4), 0.4, '#eed29a');
    if (player) for (let i = 0; i < 5; i++) this.line(point(p.x - 3 - i, p.y, p.z + 9 + i * 2), point(p.x + 3 + i, p.y, p.z + 9 + i * 2), '#c5dfc7', 1.8);
  }
  actor(state) {
    const p = state.player, phase = p.moving ? this.clock : 0;
    if (state.mode === 'boat') this.boat(p); if (state.mode === 'cart' || state.mode === 'foot') this.cart(point(p.x + 10, p.y, p.z - 5), true);
    this.person(point(p.x, p.y + (state.mode === 'boat' ? 1.5 : 0), p.z), '#dfa958', phase, 2.35, state.mode !== 'boat');
    if (state.mode === 'glider') {
      this.polygon([point(p.x - 17, p.y + 25, p.z + 3), point(p.x, p.y + 29, p.z - 6), point(p.x + 17, p.y + 25, p.z + 3), point(p.x, p.y + 23, p.z)], '#f1dfad', INK, 2);
      for (const side of [-1, 1]) this.line(point(p.x + side * 12, p.y + 25, p.z), point(p.x + side * 3, p.y + 8, p.z), '#475c4b', 2);
    }
  }
  flush() {
    const c = this.ctx; this.faces.sort((a, b) => b.depth - a.depth); c.lineJoin = 'round'; c.lineCap = 'round';
    const haze = this.state.night ? [102, 127, 138] : [162, 186, 166], colors = new Map();
    const atmospheric = (color, depth) => {
      const strength = Math.min(0.52, Math.max(0, depth - 210) / 900), bucket = Math.floor(strength * 12), key = `${color}:${bucket}`;
      if (!bucket) return color; if (colors.has(key)) return colors.get(key);
      const rgb = color.startsWith('#') ? [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)] : color.match(/\d+/g).map(Number);
      const mixed = `rgb(${rgb.map((v, i) => Math.round(lerp(v, haze[i], bucket / 12))).join(',')})`; colors.set(key, mixed); return mixed;
    };
    for (const f of this.faces) {
      c.beginPath(); c.moveTo(f.points[0].x, f.points[0].y); for (const p of f.points.slice(1)) c.lineTo(p.x, p.y);
      if (f.color) { c.closePath(); c.fillStyle = atmospheric(f.color, f.depth); c.fill(); }
      if (f.outline) { c.strokeStyle = atmospheric(f.outline, f.depth); c.lineWidth = f.lineWidth; c.stroke(); }
    }
  }
  render(state, clock) {
    this.state = state; this.clock = clock; this.faces.length = 0; this.labels.length = 0; this.setupCamera(state); this.sky(state); this.ground(state);
    for (const p of settlements) {
      for (let i = 0; i < (distance(p, state.player) > 300 ? 8 : 15); i++) {
        const a = i * 2.399 + p.id, r = 27 + i % 4 * 2, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, y = terrainHeight(x, z);
        if (y > 0 && distance({ x, z }, state.player) > 26 && !nearbySpan({ x, z }, 7)) this.tree({ x, y, z, size: 4 + i % 4 });
      }
      this.settlement(p, state);
    }
    for (const t of this.terrain.trees) if (distance(t, state.player) < 400 && distance(t, state.player) > 29 && !nearbySpan(t, 10)) this.tree(t);
    for (const l of landmarks) this.landmark(l, state); for (const s of spans) this.bridge(s, state);
    this.flush(); this.faces.length = 0; this.actor(state); this.flush();
    const c = this.ctx, vignette = c.createRadialGradient(640, 380, 260, 640, 400, 820);
    vignette.addColorStop(0, 'rgba(17,43,42,0)'); vignette.addColorStop(1, state.night ? 'rgba(15,30,49,0.48)' : 'rgba(24,48,39,0.22)'); c.fillStyle = vignette; c.fillRect(0, 0, 1280, 800);
  }
}
