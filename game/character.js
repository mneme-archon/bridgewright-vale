import { Renderer as ValleyRenderer } from './render.js';
import { distance } from './world.js';

// The scenic layer has a soft illustrated finish; the portrait and HUD stay crisp.
export class Renderer extends ValleyRenderer {
  render(state, clock) {
    if (!this.scenery) {
      this.scenery = document.createElement('canvas'); this.scenery.width = 960; this.scenery.height = 600;
      this.sceneryContext = this.scenery.getContext('2d', { alpha: false }); this.sceneryContext.setTransform(0.75, 0, 0, 0.75, 0, 0);
    }
    const output = this.ctx;
    this.ctx = this.sceneryContext; this.sceneryPass = true;
    try { super.render(state, clock); } finally { this.ctx = output; this.sceneryPass = false; }
    output.imageSmoothingEnabled = true; output.imageSmoothingQuality = 'high'; output.drawImage(this.scenery, 0, 0, 1280, 800);
    this.faces.length = 0; this.actor(state); this.flush();
  }
  actor(state) { if (!this.sceneryPass) super.actor(state); }
  beam(a, b, width, color, height = width) {
    const pieces = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 6));
    const at = t => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
    for (let i = 0; i < pieces; i++) super.beam(at(i / pieces), at((i + 1) / pieces), width, color, height);
  }
  ground(state) { super.ground(state); }
  house(x, z, size, color, night, variant) {
    if (!this.state.camera.survey && distance({ x, z }, this.state.player) < 17) return;
    super.house(x, z, size, color, night, variant);
  }
  landmark(landmark, state) { super.landmark(landmark, state); }
  person(position, coat, time, scale = 1, load = false) {
    if (scale < 1.4) super.person(position, coat, time, scale, load);
    else this.bridgewright(position, time, scale, load);
  }
  bridgewright(position, time, scale, load) {
    const s = scale, dx = this.camera.eye.x - position.x, dz = this.camera.eye.z - position.z;
    const length = Math.hypot(dx, dz) || 1, front = { x: dx / length, z: dz / length }, right = { x: front.z, z: -front.x };
    const local = (x, y, z = 0) => ({ x: position.x + (right.x * x + front.x * z) * s, y: position.y + y * s, z: position.z + (right.z * x + front.z * z) * s });
    const poly = (coords, color, z = 0, stroke = '#294d46', width = 1) => this.polygon(coords.map(([x, y]) => local(x, y, z)), color, stroke, width);
    const ellipse = (x, y, rx, ry, color, z = 0, stroke = '#294d46') => poly(Array.from({ length: 18 }, (_, i) => [x + Math.cos(i / 18 * Math.PI * 2) * rx, y + Math.sin(i / 18 * Math.PI * 2) * ry]), color, z, stroke);
    const stripe = (coords, color, z = 0, width = 1.5) => {
      for (let i = 1; i < coords.length; i++) this.line(local(...coords[i - 1], z), local(...coords[i], z), color, width);
    };
    const swing = this.state.player.moving ? Math.sin(time * 7) * 0.45 : 0;
    this.shadow(position.x, position.y, position.z, 4.2 * s); this.disc(position.x, position.y + 0.15, position.z, 2.7 * s, '#637f58');
    if (load) {
      poly([[-1.9, 3.1], [2.7, 3.1], [2.9, 7.6], [-1.8, 7.8]], '#987b4e', -1.4);
      for (let i = 0; i < 4; i++) {
        const x = 0.4 + i * 0.68, top = 10.1 + i % 2 * 0.8;
        poly([[x, 5], [x + 0.54, 5], [x + 0.54, top], [x, top + 0.1]], '#e2c48a', -1.2); stripe([[x + 0.15, 6], [x + 0.15, top - 0.3]], '#ab8c56', -1.1, 1);
      }
      poly([[0.3, 6.5], [3.1, 6.5], [3.1, 7], [0.3, 7]], '#55705a', -0.9);
    }
    for (const side of [-1, 1]) {
      const x = side * 0.8, step = side * swing;
      poly([[x - 0.6, 0.6 + step], [x + 0.6, 0.6 + step], [x + 0.5, 3.5], [x - 0.5, 3.5]], '#3e6861', 0.2);
      poly([[x - 0.7, 0.15 + step], [x + 0.8, 0.15 + step], [x + 0.8, 0.65 + step], [x + 0.4, 1.1 + step], [x - 0.6, 1.1 + step]], '#2c4842', 0.7); stripe([[x - 0.6, 0.3 + step], [x + 0.7, 0.3 + step]], '#b8ad7e', 0.75, 1.5);
    }
    poly([[-2.1, 2.8], [2.1, 2.8], [1.8, 6.4], [1.1, 7.1], [-1.1, 7.1], [-1.8, 6.4]], '#e4b565', 0.5, '#355b4c', 1.5);
    poly([[-2.1, 2.8], [-1.4, 2.8], [-1.25, 6.9], [-1.8, 6.4]], '#ba8847', 0.56, null);
    for (const side of [-1, 1]) {
      poly([[side * 1.5, 6.5], [side * 2.1, 6.6], [side * 2.6, 5.5], [side * 2.4, 3.7], [side * 1.7, 3.8]], '#ce9a51', 0.6);
      ellipse(side * 2.1, 3.5 + side * swing * 0.2, 0.4, 0.55, '#edc297', 0.8); stripe([[side * 1.2, 6.6], [side * 1.1, 4]], '#66714c', 0.8, 4);
    }
    poly([[-2, 3.8], [2, 3.8], [2, 4.2], [-2, 4.2]], '#6f6442', 0.9); poly([[-0.3, 3.75], [0.4, 3.75], [0.4, 4.25], [-0.3, 4.25]], '#f4d28b', 1);
    poly([[-1.35, 4.55], [-0.5, 4.55], [-0.5, 5.2], [-1.35, 5.2]], '#c18e47', 0.9); stripe([[0.1, 4.3], [0.1, 6.6]], '#99713d', 0.95, 1.5);
    ellipse(0, 7.8, 1.1, 1.28, '#edc195', 0.8); ellipse(-1.08, 7.8, 0.23, 0.38, '#dba97e', 0.85); ellipse(1.08, 7.8, 0.23, 0.38, '#dba97e', 0.85);
    for (const side of [-1, 1]) {
      ellipse(side * 0.44, 8, 0.23, 0.21, '#fff3d7', 1.65, null); ellipse(side * 0.43, 7.98, 0.105, 0.15, '#274c45', 1.7, null); stripe([[side * 0.2, 8.4], [side * 0.7, 8.35]], '#725c42', 1.7, 2);
    }
    poly([[-0.12, 7.95], [0.2, 7.65], [-0.1, 7.58]], '#cc9367', 1.75, null); stripe([[-0.4, 7.34], [-0.08, 7.22], [0.32, 7.35]], '#82563c', 1.7, 2);
    poly([[-1.4, 6.6], [0.1, 6.25], [1.45, 6.7], [1.25, 7.2], [0, 6.85], [-1.2, 7.2]], '#c9603e', 1.8); poly([[0.9, 6.8], [1.5, 6.6], [1.25, 5.2], [0.65, 5.4]], '#db7950', 1.85);
    ellipse(0, 8.95, 2.5, 0.4, '#527760', 1.8); poly([[-1.45, 8.95], [1.45, 8.95], [1.22, 10.1], [0.65, 10.45], [-0.95, 10.3]], '#6b8b67', 0.95);
    poly([[-1.4, 8.98], [1.4, 8.98], [1.35, 9.32], [-1.35, 9.32]], '#baa067', 1.65); ellipse(0.8, 9.15, 0.2, 0.2, '#f6da8a', 1.8);
    poly([[-2.8, 1.5], [-1.6, 1.5], [-1.6, 3], [-2.8, 3]], '#ffe1a0', 1.2);
    for (const y of [1.5, 3]) poly([[-2.95, y], [-1.45, y], [-1.45, y + 0.2], [-2.95, y + 0.2]], '#395a4b', 1.3);
    stripe([[-2.7, 3.2], [-2.7, 3.55], [-1.7, 3.55], [-1.7, 3.2]], '#395a4b', 1.3, 2);
    poly([[1.25, 3.3], [1.65, 3.3], [1.65, 4.5], [1.25, 4.5]], '#d5c58d', 1.2); stripe([[1.7, 2.7], [2, 4.8]], '#455e55', 1.3, 3); poly([[1.45, 4.6], [2.65, 4.6], [2.65, 5], [1.45, 5]], '#a9b4a0', 1.4);
  }
}
