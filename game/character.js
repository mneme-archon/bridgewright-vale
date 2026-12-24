// The bridgewright's tailored model and close-camera visibility rules.
// All surfaces still enter the software renderer's ordinary painter queue.
import { Renderer as ValleyRenderer } from './render.js';
import { distance, terrainHeight, nearestPlace, nearbySpan, randomGenerator } from './world.js';

export class Renderer extends ValleyRenderer {
  beam(a, b, width, color, height = width) {
    // Long road ribbons must be split: their average depth must not cover
    // a nearby actor with a distant piece of the same polygon.
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const pieces = Math.max(1, Math.ceil(length / 7));
    for (let i = 0; i < pieces; i++) {
      const t = i / pieces;
      const u = (i + 1) / pieces;
      const p = {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      };
      const q = {
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
        z: a.z + (b.z - a.z) * u,
      };
      super.beam(p, q, width, color, height);
    }
  }

  ground(state) {
    super.ground(state);
    const random = randomGenerator(state.seed + 37);
    for (let i = 0; i < 260; i++) {
      const x = random() * 470 - 60;
      const z = random() * 720 - 60;
      const y = terrainHeight(x, z);
      if (distance({ x, z }, state.player) > 230) continue;
      const near = nearestPlace({ x, z });
      if (y > 2 && near.distance > 24 && !nearbySpan({ x, z }, 7)) {
        const size = 0.7 + random() * 1.5;
        this.cone(x, y, z, size, size * 1.4, '#929d82', 5);
        this.cone(x + size, y, z + 0.6, size * 0.7, size, '#a3ac8d', 5);
      } else if (y < -5 && y > -14) {
        for (let reed = 0; reed < 3; reed++) {
          const tip = 2 + random() * 2;
          this.line(
            { x: x + reed * 0.6, y: -9.5, z },
            { x: x + reed * 0.6 + 0.3, y: -9.5 + tip, z: z + 0.2 },
            '#8b9f6d',
            1.3,
          );
        }
      }
    }
  }

  house(x, z, size, color, night, variant) {
    // Houses never stand between the chase lens and the player's silhouette.
    // The full settlement still exists in survey view and on approach.
    if (!this.state.camera.survey && distance({ x, z }, this.state.player) < 34) return;
    super.house(x, z, size, color, night, variant);
  }

  landmark(landmark, state) {
    super.landmark(landmark, state);
    const label = this.labels.find((item) => item.title === landmark.name);
    if (label && landmark.type === 'beacon') {
      // The beacon's roof can reach above the frame. Pin its sign to the shaft.
      label.y = Math.max(terrainHeight(landmark.x, landmark.z), 6) + 20;
    }
  }

  person(position, coat, time, scale = 1, load = false) {
    if (scale < 1.4) {
      super.person(position, coat, time, scale, load);
      return;
    }
    this.bridgewright(position, time, scale, load);
  }

  bridgewright(position, time, scale, load) {
    const s = scale * 1.08;
    const eye = this.camera.eye;
    const dx = eye.x - position.x;
    const dz = eye.z - position.z;
    const length = Math.hypot(dx, dz) || 1;
    const front = { x: dx / length, z: dz / length };
    const right = { x: front.z, z: -front.x };
    const local = (x, y, z) => ({
      x: position.x + (right.x * x + front.x * z) * s,
      y: position.y + y * s,
      z: position.z + (right.z * x + front.z * z) * s,
    });
    const poly = (points, color, stroke = '#243f43', width = 0.8) => {
      this.polygon(points.map(([x, y, z]) => local(x, y, z)), color, stroke, width);
    };
    const block = (x, y, z, w, h, d, colors) => {
      const left = x - w / 2;
      const rightEdge = x + w / 2;
      const back = z - d / 2;
      const forward = z + d / 2;
      const top = y + h;
      const [face, side, cap] = Array.isArray(colors) ? colors : [colors, colors, colors];
      poly([
        [left, y, forward],
        [rightEdge, y, forward],
        [rightEdge, top, forward],
        [left, top, forward],
      ], face);
      poly([
        [left, y, back],
        [left, y, forward],
        [left, top, forward],
        [left, top, back],
      ], side);
      poly([
        [rightEdge, y, forward],
        [rightEdge, y, back],
        [rightEdge, top, back],
        [rightEdge, top, forward],
      ], side);
      poly([
        [left, top, back],
        [left, top, forward],
        [rightEdge, top, forward],
        [rightEdge, top, back],
      ], cap);
    };
    const walking = this.state.player.moving;
    const swing = walking ? Math.sin(time * 7) * 0.6 : 0;
    this.disc(position.x, position.y + 0.15, position.z, 3.7, '#526e58');

    // Broad boots, turned-up trouser cuffs, and two independent walking legs.
    block(-0.83, 0.2, 0.4 + swing, 1.35, 0.9, 2.1, ['#374c47', '#293f3f', '#51635b']);
    block(0.83, 0.2, 0.4 - swing, 1.35, 0.9, 2.1, ['#374c47', '#293f3f', '#51635b']);
    block(-0.8, 1, swing, 1.05, 2.2, 1.25, ['#496966', '#324e4e', '#5e7e74']);
    block(0.8, 1, -swing, 1.05, 2.2, 1.25, ['#496966', '#324e4e', '#5e7e74']);
    block(-0.8, 1, swing + 0.04, 1.1, 0.36, 1.32, '#87997e');
    block(0.8, 1, -swing + 0.04, 1.1, 0.36, 1.32, '#87997e');

    // The pack sits behind the shoulders: the coat and face remain legible.
    if (load) {
      block(0.7, 3.1, -1.6, 4.2, 3.8, 2.2, ['#9b7d4f', '#796b47', '#bea16b']);
      for (let i = 0; i < 4; i++) {
        block(0.5 + i * 0.68, 4.6, -1.8, 0.55, 5 + i % 2 * 0.7, 0.7, ['#cbb17c', '#a28959', '#e3c996']);
      }
      block(1.4, 6.1, -0.55, 3.2, 0.48, 0.3, '#58644b');
    }

    // A fitted ochre coat has a flared hem, dark seams, and a brass buckle.
    poly([
      [-2, 2.7, 1.1],
      [2, 2.7, 1.1],
      [1.65, 6.7, 0.9],
      [-1.65, 6.7, 0.9],
    ], '#d1a05b', '#40564c', 1.1);
    poly([
      [-2, 2.7, 1.1],
      [-1.75, 2.7, -0.9],
      [-1.6, 6.7, -0.8],
      [-1.65, 6.7, 0.9],
    ], '#ac8049');
    poly([
      [2, 2.7, 1.1],
      [1.75, 2.7, -0.9],
      [1.6, 6.7, -0.8],
      [1.65, 6.7, 0.9],
    ], '#b58a50');
    block(0, 3.7, 1.14, 3.8, 0.48, 0.16, '#6f6346');
    block(0.1, 3.69, 1.3, 0.7, 0.5, 0.14, '#d9bf7b');
    block(0.05, 4.5, 1.12, 0.14, 1.7, 0.1, '#a37b45');
    block(-1.2, 4.2, 1.15, 0.8, 0.62, 0.12, '#b0864c');
    block(1.1, 4.2, 1.15, 0.8, 0.62, 0.12, '#b0864c');

    // One hand rests by a lit work lantern; the other balances the load.
    block(-2.05, 3.8, 0.1 - swing, 0.8, 2.6, 1, ['#c49554', '#a77e47', '#d7ae69']);
    block(2.05, 4, 0.1 + swing, 0.8, 2.5, 1, ['#c49554', '#a77e47', '#d7ae69']);
    block(-2.05, 3.05, 0.2 - swing, 0.7, 0.85, 0.85, '#dfb17f');
    block(2.05, 3.25, 0.2 + swing, 0.7, 0.85, 0.85, '#dfb17f');
    block(-2.3, 1.7, 0.4, 1.05, 1.35, 1.05, ['#efcc7f', '#c99a51', '#f7dda0']);
    block(-2.3, 1.55, 0.4, 1.22, 0.2, 1.2, '#405951');
    block(-2.3, 3.05, 0.4, 1.22, 0.2, 1.2, '#405951');

    // A weathered face, russet scarf, broad brim and a distinctive brass pin.
    block(0, 6.4, 0, 1.3, 0.8, 1.3, '#ba8a5d');
    block(0, 6.55, 0.2, 2.8, 0.68, 2, '#b65f3f');
    block(1.05, 5.55, 1, 0.7, 1.5, 0.24, '#c16e44');
    block(0, 7.15, 0.15, 1.9, 1.8, 1.65, ['#e0b282', '#bf9065', '#dfb381']);
    block(-0.5, 7.9, 1.02, 0.18, 0.23, 0.12, '#304d48');
    block(0.5, 7.9, 1.02, 0.18, 0.23, 0.12, '#304d48');
    block(0.03, 7.45, 1.06, 0.7, 0.15, 0.13, '#8e6c51');
    block(0, 8.82, 0, 4.7, 0.38, 3.6, ['#416557', '#304c45', '#769373']);
    block(0, 9.2, -0.1, 2.75, 1.2, 2.45, ['#547663', '#3c5c50', '#7b9975']);
    block(0, 9.22, 1.16, 2.8, 0.28, 0.13, '#b89554');
    block(0.77, 9.23, 1.27, 0.35, 0.4, 0.16, '#efce7c');
  }
}
