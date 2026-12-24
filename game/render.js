import { districts, settlements, spans, landmarks } from './data.js';
import {
  lerp,
  clamp,
  distance,
  terrainHeight,
  nearestPlace,
  makeTerrain,
  randomGenerator,
} from './world.js';

const INK = '#243f43';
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
  const r = clamp(Math.round(((value >> 16) & 255) * factor), 0, 255);
  const g = clamp(Math.round(((value >> 8) & 255) * factor), 0, 255);
  const b = clamp(Math.round((value & 255) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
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
    const yaw = state.camera.yaw;
    const zoom = state.camera.zoom;
    const survey = state.camera.survey;
    const reach = (survey ? 180 : 76) * zoom;
    const eye = point(
      p.x + Math.sin(yaw) * reach,
      p.y + (survey ? 145 : 42) * zoom,
      p.z + Math.cos(yaw) * reach,
    );
    const target = point(p.x + 22, p.y + 3, p.z - 1);
    const forward = normalize(subtract(target, eye));
    const right = normalize(cross(forward, point(0, 1, 0)));
    const up = cross(right, forward);
    this.camera = { eye, forward, right, up, focal: 840 };
  }

  project(p) {
    const c = this.camera;
    const relative = subtract(p, c.eye);
    const depth = dot(relative, c.forward);
    if (depth <= 2) return null;
    return {
      x: 640 + dot(relative, c.right) * c.focal / depth,
      y: 380 - dot(relative, c.up) * c.focal / depth,
      depth,
      scale: c.focal / depth,
    };
  }

  polygon(points, color, outline = INK, lineWidth = 0.6) {
    const projected = points.map((p) => this.project(p));
    if (projected.some((p) => !p)) return;
    if (projected.every((p) => p.x < -200 || p.x > 1480 || p.y < -400 || p.y > 1200)) return;
    const depth = projected.reduce((sum, p) => sum + p.depth, 0) / projected.length;
    this.faces.push({ points: projected, color, outline, lineWidth, depth });
  }

  line(a, b, color, width = 2) {
    const pa = this.project(a);
    const pb = this.project(b);
    if (!pa || !pb) return;
    this.faces.push({ points: [pa, pb], color: null, outline: color, lineWidth: width, depth: (pa.depth + pb.depth) / 2 });
  }

  box(x, y, z, w, h, d, color, outline = INK) {
    const a = point(x - w / 2, y, z - d / 2);
    const b = point(x + w / 2, y, z - d / 2);
    const c = point(x + w / 2, y, z + d / 2);
    const e = point(x - w / 2, y, z + d / 2);
    const top = (p) => point(p.x, p.y + h, p.z);
    this.polygon([a, b, top(b), top(a)], tint(color, 0.81), outline);
    this.polygon([b, c, top(c), top(b)], tint(color, 0.71), outline);
    this.polygon([c, e, top(e), top(c)], color, outline);
    this.polygon([e, a, top(a), top(e)], tint(color, 0.91), outline);
    this.polygon([top(a), top(b), top(c), top(e)], tint(color, 1.12), outline);
  }

  cone(x, y, z, radius, height, color, sides = 6) {
    for (let i = 0; i < sides; i++) {
      const angle = i / sides * Math.PI * 2;
      const next = (i + 1) / sides * Math.PI * 2;
      this.polygon([
        point(x + Math.sin(angle) * radius, y, z + Math.cos(angle) * radius),
        point(x + Math.sin(next) * radius, y, z + Math.cos(next) * radius),
        point(x, y + height, z),
      ], tint(color, 0.78 + i / sides * 0.4), INK, 0.45);
    }
  }

  beam(a, b, width, color, height = width) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz) || 1;
    const nx = -dz / length * width / 2;
    const nz = dx / length * width / 2;
    const aa = point(a.x + nx, a.y, a.z + nz);
    const ab = point(a.x - nx, a.y, a.z - nz);
    const ba = point(b.x + nx, b.y, b.z + nz);
    const bb = point(b.x - nx, b.y, b.z - nz);
    const top = (p) => point(p.x, p.y + height, p.z);
    this.polygon([top(aa), top(ab), top(bb), top(ba)], color);
    this.polygon([aa, ba, top(ba), top(aa)], tint(color, 0.73));
    this.polygon([ab, bb, top(bb), top(ab)], tint(color, 0.88));
  }

  disc(x, y, z, radius, color, sides = 10) {
    const ring = [];
    for (let i = 0; i < sides; i++) {
      const angle = i / sides * Math.PI * 2;
      ring.push(point(x + Math.sin(angle) * radius, y, z + Math.cos(angle) * radius));
    }
    this.polygon(ring, color, null);
  }

  flag(x, y, z, color = '#c9573c', size = 1) {
    this.box(x, y, z, 0.35, 7 * size, 0.35, '#675d45');
    const wave = Math.sin(this.clock * 2 + x) * 0.5;
    this.polygon([
      point(x, y + 7 * size, z),
      point(x + 4 * size, y + 6 * size, z + wave),
      point(x + 3.6 * size, y + 3.8 * size, z + wave),
      point(x, y + 4.8 * size, z),
    ], color);
  }

  lamp(x, y, z, on = false) {
    this.box(x, y, z, 0.45, 5.6, 0.45, '#4d5144');
    this.box(x, y + 5.1, z, 1.3, 1.5, 1.3, on ? '#ffd67a' : '#bdab72');
    this.cone(x, y + 6.6, z, 1.2, 0.9, '#304b4b', 4);
    if (on) this.disc(x, y + 0.1, z, 3.3, '#c9af67');
  }

  sky(state) {
    const ctx = this.ctx;
    const night = state.night;
    const gradient = ctx.createLinearGradient(0, 0, 0, 800);
    gradient.addColorStop(0, night ? '#344d64' : '#a8c9c5');
    gradient.addColorStop(0.48, night ? '#c89877' : '#e7dfba');
    gradient.addColorStop(1, night ? '#637e79' : '#bad2b5');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1280, 800);
    ctx.fillStyle = night ? '#f4d8a1' : '#f6e8b8';
    ctx.beginPath();
    ctx.arc(870, 149, night ? 26 : 46, 0, Math.PI * 2);
    ctx.fill();
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = ['#88aaa6', '#729996', '#5b8382'][layer];
      if (night) ctx.fillStyle = ['#7d8e91', '#697b80', '#536e75'][layer];
      ctx.beginPath();
      ctx.moveTo(0, 345);
      for (let x = 0; x <= 1320; x += 40) {
        const y = 210 + layer * 35 + Math.sin(x * 0.008 + layer) * 35 + Math.sin(x * 0.023 + layer * 4) * 22;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(1280, 650);
      ctx.lineTo(0, 650);
      ctx.fill();
    }
    // Air currents and birds are drawn in ink, not texture assets.
    ctx.strokeStyle = night ? '#e5c8a1' : '#4e7877';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const x = (i * 173 + this.clock * 9) % 1330;
      const y = 125 + Math.sin(i * 1.8) * 37 + i % 3 * 20;
      ctx.beginPath();
      ctx.moveTo(x - 7, y + 2);
      ctx.quadraticCurveTo(x - 4, y - 5, x, y);
      ctx.quadraticCurveTo(x + 4, y - 5, x + 8, y + 1);
      ctx.stroke();
    }
  }

  ground(state) {
    this.polygon([
      point(-180, -10, -180),
      point(540, -10, -180),
      point(540, -10, 820),
      point(-180, -10, 820),
    ], state.night ? '#3e7779' : '#4f9995', null);
    for (const triangle of this.terrain.triangles) {
      const center = triangle.points[0];
      if (distance(center, state.player) > 580) continue;
      const average = triangle.points.reduce((sum, p) => sum + p.y, 0) / 3;
      if (average < -10) continue;
      const cliff = triangle.points.some((p) => p.y < 0);
      const base = cliff ? '#667e78' : triangle.district.color;
      const shade = (state.night ? 0.69 : 0.91) + triangle.shade * 0.16;
      this.polygon(triangle.points, tint(base, shade), cliff ? '#536c68' : null, 0.35);
    }
    // Reflections follow the channel grid; water never paints over a bluff.
    for (let i = 0; i < 170; i++) {
      const x = ((i * 59.47) % 470) - 65;
      const z = ((i * 89.13 + this.clock * 1.4) % 720) - 60;
      if (terrainHeight(x, z) > -12) continue;
      this.line(point(x, -9.7, z), point(x + 3 + i % 8, -9.7, z), '#94c7b5', 1.2);
    }
  }

  tree(tree) {
    const { x, y, z, size, district } = tree;
    this.box(x, y, z, size * 0.16, size * 0.85, size * 0.16, '#76674c');
    if (district === 3) {
      this.cone(x, y + size * 0.5, z, size * 0.7, size, '#83955b', 7);
      this.cone(x + 1, y + size, z, size * 0.5, size * 0.4, '#a8af67', 6);
      this.box(x - 1.8, y + size, z + 1.3, 0.65, 0.65, 0.65, '#cc7851');
    } else {
      this.cone(x, y + size * 0.45, z, size * 0.55, size * 1.15, '#426d5c');
      this.cone(x, y + size, z, size * 0.4, size * 0.9, '#557c61');
      this.cone(x, y + size * 1.4, z, size * 0.24, size * 0.7, '#709572');
    }
  }

  house(x, z, size, color, night, variant = 0) {
    const y = terrainHeight(x, z);
    if (y < 0) return;
    const w = size;
    const d = size * 0.8;
    const h = size * 0.72;
    this.box(x, y, z, w + 0.9, 1, d + 0.9, '#899080');
    this.box(x, y + 1, z, w, h, d, '#e0d6ae');
    const roofY = y + h + 1;
    const a = point(x - w * 0.62, roofY, z - d * 0.6);
    const b = point(x + w * 0.62, roofY, z - d * 0.6);
    const c = point(x + w * 0.62, roofY, z + d * 0.6);
    const e = point(x - w * 0.62, roofY, z + d * 0.6);
    const peakA = point(x, roofY + size * 0.53, z - d * 0.6);
    const peakB = point(x, roofY + size * 0.53, z + d * 0.6);
    this.polygon([a, b, peakA], '#cabb90');
    this.polygon([e, c, peakB], '#d8caa2');
    this.polygon([a, peakA, peakB, e], color);
    this.polygon([b, peakA, peakB, c], tint(color, 0.77));
    this.box(x + w * 0.22, roofY + 1, z - d * 0.17, 1.6, size * 0.57, 1.6, '#8d7a62');
    this.box(x, y + 1, z + d / 2 + 0.1, w * 0.19, h * 0.65, 0.25, '#52655d');
    const window = night ? '#ffd479' : '#567e7b';
    for (const side of [-1, 1]) {
      this.box(x + side * w * 0.29, y + h * 0.55, z + d / 2 + 0.2, w * 0.16, h * 0.29, 0.18, window);
      this.box(x - w / 2 - 0.12, y + h * 0.5, z + side * d * 0.25, 0.16, h * 0.3, d * 0.2, window);
    }
    if (variant % 2 === 0) {
      for (let i = 0; i < 3; i++) {
        const t = (this.clock * 0.5 + i) % 3;
        this.cone(x + w * 0.22 + t * 0.9, roofY + size * 0.57 + t * 2, z, 0.8 + t * 0.5, 1.2, '#c2c3ad', 5);
      }
    }
  }

  settlement(place, state) {
    if (distance(place, state.player) > 460) return;
    const colors = ['#bd884b', '#a56d43', '#c49d5b', '#b76644'];
    const offsets = [
      [-17, -13, 10],
      [0, -20, 12],
      [16, -14, 9],
      [-19, 14, 8],
      [12, 18, 10],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const [dx, dz, size] = offsets[i];
      this.house(place.x + dx, place.z + dz, size, colors[(i + place.id) % colors.length], state.night, i);
    }
    const y = place.elevation;
    this.disc(place.x, y + 0.2, place.z, 11, '#b4ad7e');
    this.box(place.x - 7, y, place.z + 6, 0.7, 6, 0.7, '#665f47');
    this.box(place.x - 2, y, place.z + 6, 0.7, 6, 0.7, '#665f47');
    this.box(place.x - 4.5, y + 3.1, place.z + 6, 6.5, 3.7, 0.5, '#8c6946');
    this.box(place.x - 4.5, y + 3.7, place.z + 6.4, 4.8, 2.5, 0.1, '#e3d8ac');
    this.box(place.x + 7, y, place.z + 4, 3, 3, 3, '#ae8c54');
    this.box(place.x + 10.5, y, place.z + 5, 2.4, 2.1, 2.4, '#c1a26b');
    this.flag(place.x + 5, y, place.z - 5, '#c7533a', 0.9);
    this.lamp(place.x - 10, y, place.z + 7, state.night);
    this.labels.push({
      x: place.x,
      y: y + 18,
      z: place.z,
      title: place.name,
      subtitle: `${Math.round(distance(place, state.player))}m · BOARD / SUPPLIES`,
      kind: 'place',
    });
  }

  bridge(span, state) {
    const a = settlements[span.a];
    const b = settlements[span.b];
    if (Math.min(distance(a, state.player), distance(b, state.player)) > 500) return;
    const entry = state.built[span.id];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const nx = -dz / span.length;
    const nz = dx / span.length;
    const at = (t, side = 0, up = 0) => point(
      lerp(a.x, b.x, t) + nx * side,
      lerp(a.elevation, b.elevation, t) + 0.9 + up,
      lerp(a.z, b.z, t) + nz * side,
    );
    // A road ribbon leads into every crossing, even before its deck exists.
    this.beam(at(0), at(0.30), 8, '#c6bb8c', 0.12);
    this.beam(at(0.70), at(1), 8, '#c6bb8c', 0.12);
    if (!entry) {
      for (let t = 0.31; t < 0.71; t += 0.055) {
        this.line(at(t), at(t + 0.025), '#eadba8', 2.5);
      }
      this.flag(at(0.28, 6).x, at(0.28).y, at(0.28, 6).z);
      this.flag(at(0.72, -6).x, at(0.72).y, at(0.72, -6).z);
      return;
    }
    const stone = entry.material === 'stone';
    const progress = entry.complete ? 1 : entry.progress;
    const sections = 24;
    for (let i = 0; i < sections; i++) {
      const t = i / sections;
      if (t > progress && t > 0.28 && t < 0.72) continue;
      const p = at(t);
      const q = at((i + 1) / sections);
      if (!stone && state.night) {
        p.y += Math.sin(t * 8 + this.clock * 2) * 0.25;
        q.y += Math.sin(t * 8 + this.clock * 2) * 0.25;
      }
      this.beam(p, q, stone ? 10 : 8, stone ? '#b7baa0' : (i % 2 ? '#b4935d' : '#c6a875'), stone ? 1.5 : 0.7);
      if (i % 3 === 0) {
        for (const side of [-1, 1]) {
          const rail = at(t, side * (stone ? 4.5 : 3.6), 1);
          this.box(rail.x, rail.y, rail.z, 0.5, 3, 0.5, stone ? '#8d9d91' : '#786d4e');
          this.beam(at(t, side * 3.6, 3.5), at(Math.min(1, t + 0.125), side * 3.6, 3.5), 0.35, '#777457');
        }
      }
    }
    // Piers descend to the water; stone buttresses have a broad foot.
    for (const t of [0.31, 0.47, 0.63, 0.71]) {
      const p = at(t);
      if (stone) {
        this.box(p.x, -12, p.z, 4.8, p.y + 12, 5.5, '#82968b');
        this.box(p.x, -10, p.z, 7, 2, 8, '#70897f');
      } else {
        for (const side of [-1, 1]) {
          const q = at(t, side * 3);
          this.box(q.x, -12, q.z, 0.8, q.y + 12, 0.8, '#8b7851');
        }
        this.line(at(t, -3, -18), at(t, 3, -1), '#6b6249', 2);
      }
    }
    if (!entry.complete) {
      // Scaffolds are deliberately taller and wider than the final bridge.
      for (const t of [0.32, 0.46, 0.60, 0.70]) {
        for (const side of [-1, 1]) {
          const p = at(t, side * 7);
          this.box(p.x, -10, p.z, 0.65, p.y + 17, 0.65, '#8b7852');
          this.flag(p.x, p.y + 7, p.z, '#d45a3d', 0.75);
        }
        this.beam(at(t, -7, 6), at(t, 7, 6), 0.5, '#a68e5e');
        this.line(at(t, -7, -15), at(t, 7, 6), '#a48c5c', 1.5);
      }
      const worker = at(Math.max(0.31, progress - 0.04), -2, 1);
      this.person(worker, '#cda452', this.clock, 0.62, false);
      const dust = at(Math.max(0.31, progress), 0, 2);
      for (let i = 0; i < 4; i++) {
        const t = (this.clock + i * 0.4) % 2;
        this.cone(dust.x + i - 2, dust.y + t * 1.5, dust.z, 0.6 + t, 1, '#d2c89c', 4);
      }
    } else {
      for (const t of [0.32, 0.69]) {
        const p = at(t, -5);
        this.lamp(p.x, p.y, p.z, state.night);
      }
      for (let i = 0; i < 3; i++) {
        const t = (this.clock * 0.018 + i / 3 + span.id * 0.13) % 1;
        this.person(at(t, (i % 2 ? -1 : 1) * 1.7, 1.5), '#9c7251', this.clock + i, 0.45, false);
      }
    }
  }

  landmark(landmark, state) {
    const { x, z, type, height } = landmark;
    if (distance(landmark, state.player) > 480) return;
    const y = Math.max(terrainHeight(x, z), 6);
    if (type === 'beacon' || type === 'bell') {
      this.box(x, y, z, 11, 3, 11, '#9eaa94');
      this.box(x, y + 3, z, 7.5, height - 9, 7.5, '#d1c79e');
      for (let h = 8; h < height - 5; h += 8) {
        this.box(x, y + h, z, 8.3, 1, 8.3, '#8b9a85');
        this.box(x - 3.85, y + h + 2, z, 0.2, 3, 1.6, '#486b68');
      }
      this.box(x, y + height - 6, z, 10.5, 1.3, 10.5, '#647b70');
      this.box(x, y + height - 5, z, 6, 4, 6, state.night ? '#ffd583' : '#e5cc83');
      this.cone(x, y + height - 1, z, 7, 6, '#a56b45', 4);
      this.flag(x, y + height + 5, z, '#d15a3c', 0.9);
    } else if (type === 'mill') {
      this.box(x, y, z, 10, 19, 10, '#c4b68e');
      this.cone(x, y + 19, z, 8, 8, '#a67345', 4);
      const a = this.clock * 0.14;
      for (let i = 0; i < 4; i++) {
        const theta = a + i * Math.PI / 2;
        const bx = x + Math.cos(theta) * 14;
        const by = y + 18 + Math.sin(theta) * 14;
        this.line(point(x, y + 18, z + 6), point(bx, by, z + 6), '#e7d7ad', 8);
      }
    } else if (type === 'aqueduct') {
      for (let i = 0; i < 5; i++) {
        this.box(x + i * 9, y, z, 3.8, 18 - i % 2 * 3, 6, '#a4ad96');
        if (i < 3) this.box(x + i * 9 + 4, y + 16, z, 10, 3, 6, '#b8b99a');
      }
    } else if (type === 'stones') {
      for (let i = 0; i < 9; i++) {
        const angle = i / 9 * Math.PI * 2;
        this.box(x + Math.sin(angle) * 11, y, z + Math.cos(angle) * 11, 3.4, 7 + i % 3 * 2, 3, '#9aa48b');
      }
    } else if (type === 'pine') {
      this.tree({ x, y, z, size: 25, district: 1 });
    } else if (type === 'crane') {
      this.box(x, y, z, 2, 29, 2, '#8e754b');
      this.box(x - 4, y + 25, z, 29, 2, 2, '#b79a58');
      this.line(point(x - 17, y + 25, z), point(x - 17, y + 7, z), '#344f4b', 2);
      this.box(x - 17, y + 5, z, 5, 4, 5, '#a1a58f');
      this.line(point(x - 4, y + 29, z), point(x - 18, y + 25, z), '#344f4b', 2);
    } else if (type === 'jetty') {
      this.box(x, -7, z, 23, 1.4, 8, '#b29761');
      this.boat({ x: x + 3, y: -9, z: z + 8 }, false);
      this.lamp(x - 9, -6, z, true);
    } else if (type === 'perch') {
      this.box(x, y, z, 6, 24, 6, '#a9ad92');
      this.box(x, y + 24, z, 19, 1.5, 13, '#b49565');
      this.flag(x - 7, y + 25, z, '#c4523d', 1.4);
    }
    this.labels.push({
      x,
      y: y + height + 8,
      z,
      title: landmark.name,
      subtitle: `${Math.round(distance(landmark, state.player))}m · ${landmark.high ? 'GLIDER PERCH' : 'DISCOVER / E'}`,
      kind: 'landmark',
    });
  }

  person(p, coat, time, scale = 1, load = false) {
    const { x, y, z } = p;
    const s = scale;
    const swing = Math.sin(time * 7) * 0.7 * s;
    this.disc(x, y + 0.15, z, 2.4 * s, '#536b58');
    this.box(x - s * 0.7, y + 0.2, z + swing, 0.9 * s, 3.2 * s, 1.3 * s, '#334f50');
    this.box(x + s * 0.7, y + 0.2, z - swing, 0.9 * s, 3.2 * s, 1.3 * s, '#334f50');
    this.box(x - s * 0.7, y, z + swing + 0.4 * s, 1.1 * s, 0.8 * s, 1.9 * s, '#384c43');
    this.box(x + s * 0.7, y, z - swing + 0.4 * s, 1.1 * s, 0.8 * s, 1.9 * s, '#384c43');
    this.box(x, y + 2.7 * s, z, 3.5 * s, 4 * s, 2.3 * s, coat);
    this.box(x, y + 3.8 * s, z + 1.2 * s, 3.6 * s, 0.6 * s, 0.3 * s, '#8d6d48');
    this.box(x, y + 6.4 * s, z, 1.8 * s, 2.1 * s, 1.8 * s, '#dcad79');
    this.box(x, y + 8.3 * s, z, 4.2 * s, 0.5 * s, 3.5 * s, '#41564c');
    this.box(x, y + 8.7 * s, z, 2.7 * s, 1.2 * s, 2.3 * s, '#597360');
    this.box(x - 2.1 * s, y + 3.4 * s, z - swing, 0.9 * s, 2.9 * s, 1.2 * s, coat);
    this.box(x + 2.1 * s, y + 3.4 * s, z + swing, 0.9 * s, 2.9 * s, 1.2 * s, coat);
    this.box(x - 2.1 * s, y + 2.6 * s, z - swing, 0.8 * s, 1 * s, 1 * s, '#dfad78');
    this.box(x + 2.1 * s, y + 2.6 * s, z + swing, 0.8 * s, 1 * s, 1 * s, '#dfad78');
    if (load) {
      this.box(x, y + 3.7 * s, z + 2 * s, 3.7 * s, 3.4 * s, 2 * s, '#9c7d4e');
      for (let i = 0; i < 4; i++) {
        this.box(x - 1.9 * s + i * s, y + 4 * s, z + 2.5 * s, 0.7 * s, (5.4 + i % 2) * s, 0.8 * s, '#d2b77b');
      }
      this.box(x, y + 5 * s, z + 3 * s, 4.4 * s, 0.55 * s, 0.3 * s, '#6a7152');
      this.box(x + 2.4 * s, y + 1.4 * s, z + 0.7 * s, 1 * s, 1.8 * s, 1 * s, '#edc577');
    }
  }

  cart(p, loaded = true) {
    const { x, y, z } = p;
    this.box(x, y + 2, z, 6, 1, 8, '#b69962');
    for (const side of [-1, 1]) {
      this.box(x + side * 3, y + 2.5, z, 0.5, 2.5, 8.5, '#ac8b55');
      this.box(x + side * 2.2, y + 2.1, z + 6, 0.45, 0.45, 8, '#9a7c4f');
      // Wheels are vertical ink polygons with brass hubs.
      const rim = [];
      for (let i = 0; i < 10; i++) {
        const angle = i / 10 * Math.PI * 2;
        rim.push(point(x + side * 3.7, y + 2 + Math.cos(angle) * 2.2, z + Math.sin(angle) * 2.2));
      }
      this.polygon(rim, '#344b44', '#203e3f', 1.2);
      this.box(x + side * 3.9, y + 1.6, z, 0.5, 0.8, 0.8, '#d1ad61');
    }
    if (loaded) {
      for (let i = 0; i < 5; i++) {
        this.box(x - 2 + i, y + 3, z, 0.8, 1.2 + i % 2, 9.5, '#d0b27b');
      }
      this.box(x, y + 4.5, z + 1, 5, 0.3, 0.7, '#6f7453');
    }
  }

  boat(p, player = true) {
    const { x, y, z } = p;
    const hull = [
      point(x - 3, y, z - 4),
      point(x, y, z - 8),
      point(x + 3, y, z - 4),
      point(x + 3, y, z + 5),
      point(x, y, z + 8),
      point(x - 3, y, z + 5),
    ];
    this.polygon(hull, '#b68a51', INK, 1.2);
    this.box(x, y, z, 5, 1.7, 8, '#a77b46');
    this.box(x, y + 1.7, z, 4, 0.4, 1.5, '#d4b883');
    this.beam(point(x - 5, y + 1, z + 4), point(x + 4, y + 2, z - 5), 0.4, '#d3b37a');
    if (player) {
      for (let i = 0; i < 5; i++) {
        const t = (this.clock * 3 + i * 2) % 12;
        this.line(point(x - 3 - t * 0.3, y - 0.2, z + 8 + t), point(x + 3 + t * 0.3, y - 0.2, z + 8 + t), '#bbd6bc', 1.5);
      }
    }
  }

  actor(state) {
    const p = state.player;
    const phase = p.moving ? this.clock : 0.18;
    if (state.mode === 'boat') {
      this.boat(p, true);
      this.person(point(p.x, p.y + 1.5, p.z), '#d4a25a', phase, 1.1, false);
    } else {
      const hero = state.mode === 'glider' ? point(p.x, p.y, p.z) : p;
      this.person(hero, '#d5a85e', phase, 1.45, true);
      if (state.mode === 'cart') this.cart(point(p.x + 6, p.y, p.z + 5), true);
      else if (state.mode === 'foot') this.cart(point(p.x + 10, p.y, p.z + 6), true);
      if (state.mode === 'glider') {
        this.polygon([
          point(p.x - 16, p.y + 14, p.z + 3),
          point(p.x, p.y + 17, p.z - 6),
          point(p.x + 16, p.y + 14, p.z + 3),
          point(p.x, p.y + 13, p.z + 1),
        ], '#ded2a1', INK, 1.4);
        this.line(point(p.x, p.y + 14, p.z), point(p.x - 3, p.y + 6, p.z), '#594f3f', 2);
        this.line(point(p.x, p.y + 14, p.z), point(p.x + 3, p.y + 6, p.z), '#594f3f', 2);
      }
    }
  }

  flush() {
    const ctx = this.ctx;
    this.faces.sort((a, b) => b.depth - a.depth);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const face of this.faces) {
      ctx.beginPath();
      ctx.moveTo(face.points[0].x, face.points[0].y);
      for (let i = 1; i < face.points.length; i++) ctx.lineTo(face.points[i].x, face.points[i].y);
      if (face.color) {
        ctx.closePath();
        ctx.fillStyle = face.color;
        ctx.fill();
      }
      if (face.outline) {
        ctx.strokeStyle = face.outline;
        ctx.lineWidth = face.lineWidth;
        ctx.stroke();
      }
    }
  }

  render(state, clock) {
    this.state = state;
    this.clock = clock;
    this.faces.length = 0;
    this.labels.length = 0;
    this.setupCamera(state);
    this.sky(state);
    this.ground(state);
    for (const tree of this.terrain.trees) {
      if (distance(tree, state.player) < 400) this.tree(tree);
    }
    for (const span of spans) this.bridge(span, state);
    for (const place of settlements) this.settlement(place, state);
    for (const landmark of landmarks) this.landmark(landmark, state);
    this.actor(state);
    this.flush();
    // A slight paper grain made of deterministic translucent pinpricks.
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(39,62,56,0.025)';
    for (let i = 0; i < 1800; i++) {
      ctx.fillRect((i * 47.391) % 1280, (i * 73.177) % 800, 1, 1);
    }
  }
}
