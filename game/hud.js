import {
  districts,
  settlements,
  spans,
  commissions,
  landmarks,
  travelModes,
  feats,
  scaleLine,
} from './data.js';
import {
  clamp,
  distance,
  nearestPlace,
  nearbySpan,
  route,
  missingSpans,
  connectedPlaces,
} from './world.js';
import { countBuilt, buildCosts, counters, DAY_SECONDS } from './game.js';

const C = {
  ink: '#193e46',
  paper: '#f3edda',
  pale: '#e4debf',
  brass: '#b18b47',
  red: '#b94d38',
  teal: '#277b79',
  muted: '#52695f',
  light: '#fff8e5',
};

function text(ctx, value, x, y, size = 18, color = C.ink, weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px ${size >= 36 ? 'Georgia, serif' : 'Arial, sans-serif'}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function line(ctx, x1, y1, x2, y2, color = C.brass, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function panel(ctx, x, y, w, h, fill = C.paper, border = true) {
  ctx.fillStyle = 'rgba(18,49,53,0.18)';
  ctx.fillRect(x + 4, y + 5, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  if (border) {
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
}

function wrap(ctx, value, x, y, width, size = 18, color = C.ink, leading = 25) {
  ctx.font = `600 ${size}px Arial, sans-serif`;
  const words = value.split(' ');
  let current = '';
  let row = y;
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > width && current) {
      text(ctx, current, x, row, size, color);
      row += leading;
      current = word;
    } else current = candidate;
  }
  if (current) text(ctx, current, x, row, size, color);
  return row + leading;
}

function pill(ctx, label, x, y, width, fill = C.teal) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, width, 24);
  text(ctx, label, x + width / 2, y + 17, 12, C.light, 700, 'center');
}

function key(ctx, label, x, y) {
  ctx.fillStyle = C.ink;
  ctx.fillRect(x, y - 16, 25, 23);
  text(ctx, label, x + 12.5, y + 1, 15, C.light, 700, 'center');
}

function clock(state) {
  const remaining = Math.max(0, DAY_SECONDS - state.time);
  const minutes = Math.floor(remaining / 60);
  const seconds = Math.floor(remaining % 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export class HUD {
  constructor(renderer) {
    this.renderer = renderer;
    this.ctx = renderer.ctx;
    this.buttons = [];
    this.mapBounds = null;
  }

  button(label, x, y, w, h, action, primary = false) {
    const ctx = this.ctx;
    panel(ctx, x, y, w, h, primary ? C.ink : C.paper);
    text(ctx, label, x + w / 2, y + h / 2 + 7, 20, primary ? C.light : C.ink, 700, 'center');
    this.buttons.push({ x, y, w, h, action });
  }

  click(x, y) {
    const button = this.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (button) return button.action;
    if (this.mapBounds) {
      for (const node of this.mapBounds.nodes) {
        if (Math.hypot(x - node.x, y - node.y) < 40) return { select: node.id };
      }
    }
    return null;
  }

  footer() {
    const ctx = this.ctx;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 772, 1280, 28);
    text(ctx, scaleLine, 640, 791, 14, C.light, 700, 'center');
  }

  header(state) {
    const ctx = this.ctx;
    panel(ctx, 16, 14, 1248, 65, C.ink);
    text(ctx, 'BRIDGEWRIGHT', 34, 41, 22, C.light, 800);
    text(ctx, 'V A L E  /  FIELD JOURNAL', 35, 62, 12, '#c5d5b9', 700);
    line(ctx, 263, 28, 263, 65, '#6d8a83');
    text(ctx, state.night ? 'THE LONG DUSK' : `DUSK IN ${clock(state)}`, 288, 45, 26, state.night ? '#f0bc79' : '#f2d292', 700);
    text(ctx, `DAY ${String(state.day).padStart(2, '0')} · ${state.night ? 'WIND RISING / LANTERNS LIT' : 'A VALLEY MADE OF POSSIBILITIES'}`, 289, 65, 11, '#d1dcc7', 700);
    text(ctx, `${countBuilt(state)}/${spans.length}`, 661, 45, 27, C.light, 700);
    text(ctx, 'SPANS STANDING', 660, 64, 11, '#d1dcc7');
    text(ctx, `${state.coins}c`, 831, 45, 27, '#f2d292', 700);
    text(ctx, `TOLLS +${state.todayTolls}c TODAY`, 830, 64, 11, '#d1dcc7');
    text(ctx, `${state.shrunk}%`, 1038, 45, 27, C.light, 700);
    text(ctx, 'VALLEY SHRUNK', 1037, 64, 11, '#d1dcc7');
    text(ctx, 'M', 1222, 44, 24, '#f2d292', 700, 'center');
    text(ctx, 'MAP', 1222, 64, 11, '#d1dcc7', 700, 'center');
  }

  goals(state) {
    const ctx = this.ctx;
    const values = counters(state);
    panel(ctx, 20, 112, 245, 235);
    pill(ctx, 'THE WORK OF YOUR HANDS', 20, 112, 245, C.teal);
    text(ctx, 'Thread the valley.', 36, 164, 24, C.ink, 700);
    const tasks = [
      [values.connected >= 4, `Connect Reedwater`, `${values.connected}/${settlements.length} places in your network`],
      [state.delivered > 0, 'Deliver the first load', state.active ? `To ${settlements[commissions[state.active.id].destination].name} · +${state.active.pay}c` : `${state.delivered} commissions delivered`],
      [values.stoneBuilt > 0, 'Raise a stone crossing', `${values.stoneBuilt} cart-safe spans`],
      [state.discoveries.length > 0, 'Find the Threadlight', 'A beacon, a view, a wing launch'],
    ];
    for (let i = 0; i < tasks.length; i++) {
      const [done, title, subtitle] = tasks[i];
      const y = 194 + i * 43;
      ctx.strokeStyle = done ? C.teal : C.brass;
      ctx.strokeRect(36, y - 12, 13, 13);
      if (done) text(ctx, '✓', 36, y, 15, C.teal, 700);
      text(ctx, title, 59, y, 15, C.ink, 700);
      text(ctx, subtitle, 59, y + 17, 11, C.muted, 600);
    }
    panel(ctx, 20, 359, 245, 66, '#dfd6ae');
    text(ctx, 'YOUR ROUTES ARE THE SCORE', 35, 382, 12, C.ink, 800);
    text(ctx, 'Dashed spans become roads.', 35, 404, 16, C.ink, 600);
  }

  load(state) {
    const ctx = this.ctx;
    panel(ctx, 1014, 343, 246, 208);
    pill(ctx, 'THE BRIDGEWRIGHT’S LOAD', 1014, 343, 246, C.teal);
    text(ctx, `${state.timber}`, 1031, 399, 29, C.ink, 800);
    text(ctx, 'TIMBER', 1091, 398, 15, C.ink, 700);
    text(ctx, `${state.stone}`, 1031, 434, 29, C.ink, 800);
    text(ctx, 'STONE', 1091, 433, 15, C.ink, 700);
    line(ctx, 1031, 448, 1242, 448);
    const mode = travelModes.find((entry) => entry.id === state.mode);
    text(ctx, `${mode.name.toUpperCase()}  /  F`, 1031, 474, 18, C.ink, 800);
    text(ctx, mode.hint, 1031, 494, 12, C.muted);
    text(ctx, 'STAMINA', 1031, 520, 12, C.ink, 700);
    ctx.fillStyle = '#d4cdb0';
    ctx.fillRect(1100, 510, 140, 9);
    ctx.fillStyle = C.teal;
    ctx.fillRect(1100, 510, state.stamina * 1.4, 9);
    if (state.active) {
      const commission = commissions[state.active.id];
      panel(ctx, 1014, 561, 246, 59, C.ink);
      text(ctx, `${commission.quantity} ${commission.cargo.toUpperCase()}`, 1028, 584, 14, '#f4d194', 700);
      text(ctx, `→ ${settlements[commission.destination].name} · +${state.active.pay}c`, 1028, 606, 15, C.light, 700);
    }
  }

  map(state, x, y, w, h, full = false) {
    const ctx = this.ctx;
    panel(ctx, x, y, w, h);
    const top = full ? 38 : 29;
    if (!full) {
      pill(ctx, 'YOUR NETWORK  /  M TO EXPAND', x, y, w, C.teal);
    }
    const marginX = full ? 74 : 30;
    const marginY = full ? 27 : 9;
    const innerX = x + marginX;
    const innerY = y + top + marginY;
    const innerW = w - marginX * 2;
    const innerH = h - top - marginY * 2 - (full ? 16 : 11);
    const mapPoint = (p) => ({
      x: innerX + p.x / 336 * innerW,
      y: innerY + p.z / 590 * innerH,
    });
    // The full atlas is a cartographic projection of the same world graph.
    for (const district of districts) {
      const rowY = innerY + district.id / 5 * innerH;
      ctx.fillStyle = district.map;
      ctx.fillRect(x + 8, rowY - (full ? 35 : 13), w - 16, full ? 76 : 27);
      if (full) text(ctx, district.short, x + 16, rowY - 22, 11, C.muted, 800);
    }
    ctx.strokeStyle = '#83b5ac';
    ctx.lineWidth = full ? 10 : 4;
    for (let col = 0; col < 3; col++) {
      const rx = innerX + (col + 0.5) / 3 * innerW;
      ctx.beginPath();
      ctx.moveTo(rx, y + top);
      ctx.bezierCurveTo(rx - 15, y + h * 0.3, rx + 12, y + h * 0.7, rx, y + h - 8);
      ctx.stroke();
    }
    const origin = nearestPlace(state.player).place.id;
    const destination = state.active ? commissions[state.active.id].destination : state.selected;
    const path = route(state.built, origin, destination);
    const planned = path.edges.length ? path.edges : missingSpans(state.built, origin, destination);
    for (const span of spans) {
      const a = mapPoint(settlements[span.a]);
      const b = mapPoint(settlements[span.b]);
      const built = state.built[span.id]?.complete;
      ctx.setLineDash(built ? [] : full ? [6, 5] : [3, 3]);
      line(ctx, a.x, a.y, b.x, b.y, built ? C.ink : '#8c9987', full ? 4 : 2);
      if (planned.includes(span.id)) {
        ctx.setLineDash(built ? [] : [7, 4]);
        line(ctx, a.x, a.y, b.x, b.y, '#cd6444', full ? 5 : 3);
      }
      ctx.setLineDash([]);
      if (full && state.built[span.id] && !built) {
        text(ctx, `${Math.round(state.built[span.id].progress * 100)}%`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 7, 12, C.red, 700, 'center');
      }
    }
    const nodes = [];
    for (const place of settlements) {
      const p = mapPoint(place);
      nodes.push({ ...p, id: place.id });
      ctx.beginPath();
      ctx.arc(p.x, p.y, full ? 6 : 3.4, 0, Math.PI * 2);
      ctx.fillStyle = connectedPlaces(state.built).includes(place.id) ? C.ink : '#f6eed3';
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (full) {
        const labelWidth = 155;
        ctx.fillStyle = 'rgba(246,239,214,0.93)';
        ctx.fillRect(p.x - labelWidth / 2, p.y + 8, labelWidth, 23);
        text(ctx, place.name, p.x, p.y + 25, 15, C.ink, 700, 'center');
      }
    }
    for (const landmark of landmarks) {
      const p = mapPoint(landmark);
      if (!full && (p.x < x + 10 || p.y > y + h - 10)) continue;
      text(ctx, '◆', p.x, p.y, full ? 13 : 8, C.brass, 700, 'center');
    }
    const player = mapPoint(state.player);
    ctx.beginPath();
    ctx.arc(player.x, player.y, full ? 9 : 5, 0, Math.PI * 2);
    ctx.fillStyle = C.red;
    ctx.fill();
    ctx.strokeStyle = C.light;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (!full) {
      text(ctx, 'N ↑', x + w - 22, y + 47, 11, C.ink, 700, 'center');
      text(ctx, path.edges.length ? `ROUTE ${path.distance.toFixed(1)}km` : `BUILD ${planned.length} SPAN${planned.length === 1 ? '' : 'S'} TO CONNECT`, x + 12, y + h - 10, 11, C.ink, 800);
    }
    if (full) this.mapBounds = { nodes };
  }

  tags(state) {
    const ctx = this.ctx;
    const labels = this.renderer.labels
      .filter((label) => distance(label, state.player) < 190)
      .map((label) => ({ ...label, screen: this.renderer.project(label) }))
      .filter((label) => label.screen && label.screen.x > 280 && label.screen.x < 1000 && label.screen.y > 145 && label.screen.y < 530)
      .sort((a, b) => a.screen.depth - b.screen.depth);
    const occupied = [];
    for (const label of labels.slice(0, 5)) {
      let x = clamp(label.screen.x, 395, 860);
      let y = label.screen.y;
      for (const previous of occupied) {
        if (Math.abs(previous.x - x) < 230 && Math.abs(previous.y - y) < 55) y = previous.y + 59;
      }
      if (y > 480) continue;
      occupied.push({ x, y });
      const width = Math.max(194, label.title.length * 9 + 24);
      line(ctx, x, y + 40, label.screen.x, label.screen.y + 57, C.light, 1.5);
      panel(ctx, x - width / 2, y, width, 45, label.kind === 'landmark' ? '#f1dfb4' : '#f4eedb');
      text(ctx, label.title.toUpperCase(), x, y + 20, 16, C.ink, 800, 'center');
      text(ctx, label.subtitle, x, y + 36, 10, C.muted, 700, 'center');
    }
  }

  decision(state) {
    const ctx = this.ctx;
    const near = nearbySpan(state.player, 28);
    const nearest = nearestPlace(state.player);
    const entry = near ? state.built[near.span.id] : null;
    panel(ctx, 20, 634, 1240, 106);
    ctx.fillStyle = C.red;
    ctx.fillRect(20, 634, 5, 106);
    if (near && (!entry || !entry.complete)) {
      const span = near.span;
      text(ctx, `${span.name.toUpperCase()}  /  ${span.km.toFixed(1)}km · GORGE ${span.depth}m`, 39, 659, 17, C.ink, 800);
      if (entry) {
        const remaining = Math.ceil((1 - entry.progress) * entry.seconds / 2);
        pill(ctx, `BUILDING ${Math.round(entry.progress * 100)}%`, 1018, 643, 223, C.red);
        text(ctx, `WORK CONTINUES WITHOUT YOU · STAY NEARBY: 2× FASTER · ~${remaining}s HERE`, 40, 691, 20, C.ink, 700);
        ctx.fillStyle = '#d8d0ae';
        ctx.fillRect(40, 708, 920, 10);
        ctx.fillStyle = C.teal;
        ctx.fillRect(40, 708, 920 * entry.progress, 10);
        text(ctx, 'NEXT: STONE OR TIMBER?', 984, 721, 15, C.red, 800);
      } else {
        const timber = buildCosts(span, 'timber');
        const stone = buildCosts(span, 'stone');
        key(ctx, 'E', 40, 691);
        text(ctx, `TIMBER SPAN · −${timber.timber} TIMBER · ${timber.seconds}s · TOLL ${timber.toll}c`, 76, 692, 20, C.ink, 800);
        text(ctx, 'A quick crossing. Sways in the dusk wind.', 76, 718, 16, C.muted);
        line(ctx, 644, 675, 644, 725, '#bcb591');
        key(ctx, 'Q', 666, 691);
        text(ctx, `STONE · −${stone.stone} STONE −${stone.timber} TIMBER · ${stone.seconds}s`, 702, 692, 19, C.ink, 800);
        text(ctx, `Permanent · cart-safe · toll ${stone.toll}c. Haul further, or build now?`, 702, 718, 16, C.muted);
      }
      return;
    }
    if (nearest.distance < 33) {
      const place = nearest.place;
      text(ctx, `${place.name.toUpperCase()} EXCHANGE · POP. ${place.population} · ${place.good.toUpperCase()}`, 39, 659, 17, C.ink, 800);
      const options = commissions.filter((commission) => commission.origin === place.id);
      for (let i = 0; i < options.length; i++) {
        const commission = options[i];
        const x = 40 + i * 620;
        const destination = settlements[commission.destination];
        const path = route(state.built, place.id, destination.id);
        const missing = missingSpans(state.built, place.id, destination.id).length;
        key(ctx, String(i + 1), x, 691);
        text(ctx, `${commission.quantity} ${commission.cargo.toUpperCase()} → ${destination.name.toUpperCase()} · +${commission.pay}c`, x + 36, 691, 17, C.ink, 800);
        text(ctx, Number.isFinite(path.distance) ? `${path.distance.toFixed(1)}km via your roads · ${i ? 'Fast' : 'Heavy: −30% speed'} · due by dusk` : `NO ROUTE — BUILD ${missing} SPANS FIRST · due by dusk`, x + 36, 718, 15, C.red, 700);
      }
      return;
    }
    text(ctx, 'EVERY BRIDGE YOU BUILD STAYS.', 40, 666, 23, C.ink, 800);
    text(ctx, state.active ? `Carry your load to ${settlements[commissions[state.active.id].destination].name}. Follow the red thread on the map.` : 'Walk to a red crossing flag, visit a commission board, or discover a high landmark.', 40, 699, 19, C.ink, 600);
    text(ctx, 'E interact / supplies · F foot → cart → river boat · G launch wings at a high landmark', 40, 725, 15, C.muted);
  }

  controls() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(242,235,210,0.95)';
    ctx.fillRect(20, 746, 1240, 22);
    text(ctx, 'WASD / ARROWS move    DRAG orbit · WHEEL zoom    E / Q build    1 / 2 commission    F travel    G glider    M map    C survey    P pause    N mute    R restart day', 640, 762, 12, C.ink, 700, 'center');
  }

  play(state) {
    const ctx = this.ctx;
    this.header(state);
    text(ctx, 'Every bridge you build stays. The valley shrinks around your routes.', 640, 101, 18, C.ink, 800, 'center');
    this.tags(state);
    this.goals(state);
    this.map(state, 1014, 112, 246, 219);
    this.load(state);
    this.decision(state);
    this.controls();
    if (state.bannerTime > 0 && state.banner) {
      panel(ctx, 286, 574, 708, 46, '#f1dfb3');
      wrap(ctx, state.banner, 301, 593, 680, 12, C.ink, 17);
    }
    if (state.night && state.summary) this.duskSummary(state);
    if (state.paused) {
      panel(ctx, 438, 290, 404, 150);
      text(ctx, 'The valley can wait.', 640, 346, 32, C.ink, 700, 'center');
      text(ctx, 'PAUSED · P TO CONTINUE', 640, 390, 18, C.teal, 800, 'center');
    }
  }

  fullMap(state) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(231,226,204,0.96)';
    ctx.fillRect(0, 0, 1280, 772);
    this.header(state);
    text(ctx, 'THE VALLEY, IN YOUR HANDS', 32, 116, 29, C.ink, 700);
    text(ctx, 'A dashed promise. A solid road. A red thread to follow.', 1260, 112, 16, C.muted, 600, 'right');
    this.map(state, 22, 135, 902, 583, true);
    const x = 948;
    panel(ctx, x, 135, 312, 583);
    pill(ctx, 'THE MAP IS THE SCORE', x, 135, 312, C.teal);
    text(ctx, `${connectedPlaces(state.built).length} / ${settlements.length}`, x + 20, 207, 40, C.ink, 700);
    text(ctx, 'PLACES IN ONE NETWORK', x + 20, 233, 16, C.ink, 800);
    text(ctx, `${countBuilt(state)} / ${spans.length} SPANS STANDING`, x + 20, 272, 20, C.ink, 800);
    text(ctx, `${state.shrunk}% VALLEY SHRUNK`, x + 20, 304, 20, C.teal, 800);
    line(ctx, x + 20, 326, x + 292, 326);
    const origin = nearestPlace(state.player).place;
    const destination = settlements[state.active ? commissions[state.active.id].destination : state.selected];
    const path = route(state.built, origin.id, destination.id);
    text(ctx, 'YOUR NEXT JOURNEY', x + 20, 353, 13, C.muted, 800);
    text(ctx, origin.name, x + 20, 385, 25, C.ink, 700);
    text(ctx, `→ ${destination.name}`, x + 20, 416, 25, C.ink, 700);
    wrap(ctx, Number.isFinite(path.distance) ? `${path.distance.toFixed(1)}km · shortest open route through ${path.edges.length} spans` : `No route yet. Build ${missingSpans(state.built, origin.id, destination.id).length} crossings first.`, x + 20, 447, 270, 17, C.red, 23);
    line(ctx, x + 20, 493, x + 292, 493);
    line(ctx, x + 22, 522, x + 62, 522, C.ink, 4);
    text(ctx, 'Standing / traffic earns tolls', x + 75, 527, 14, C.ink);
    ctx.setLineDash([6, 4]);
    line(ctx, x + 22, 553, x + 62, 553, '#8c9987', 3);
    ctx.setLineDash([]);
    text(ctx, 'Unbuilt / cannot cross', x + 75, 558, 14, C.ink);
    line(ctx, x + 22, 584, x + 62, 584, C.red, 4);
    text(ctx, 'Your route / construction plan', x + 75, 589, 14, C.ink);
    text(ctx, '◆', x + 37, 622, 20, C.brass, 700, 'center');
    text(ctx, `${landmarks.length} wonders / launch & discover`, x + 75, 622, 14, C.ink);
    text(ctx, `${state.unlockedFeats.length}/${feats.length} FEATS · ${state.totalTolls}c LIFETIME TOLLS`, x + 20, 660, 14, C.teal, 800);
    this.button('M  RETURN TO THE ROAD', x + 16, 675, 280, 32, 'map');
    text(ctx, 'Click a place to pin a destination. Grey roads are plans, never invisible bridges.', 32, 750, 17, C.ink, 700);
  }

  title(state) {
    const ctx = this.ctx;
    panel(ctx, 27, 26, 1226, 61, C.ink);
    text(ctx, 'THE VALE ATLAS', 46, 63, 24, C.light, 800);
    text(ctx, 'AN OPEN WORLD YOU STITCH TOGETHER', 1228, 62, 18, '#edcd8b', 700, 'right');
    panel(ctx, 38, 122, 700, 498, '#f0e8cf');
    pill(ctx, 'A PERSISTENT CROSSING-BUILDING ADVENTURE', 60, 143, 430, C.teal);
    text(ctx, 'BRIDGEWRIGHT', 61, 235, 65, C.ink, 700);
    text(ctx, 'VALE', 57, 321, 98, C.ink, 700);
    line(ctx, 64, 346, 706, 346, C.brass, 2);
    text(ctx, 'Every bridge you build stays.', 64, 390, 29, C.ink, 700);
    text(ctx, 'The valley shrinks around your routes.', 64, 426, 24, C.teal, 700);
    wrap(ctx, 'Haul the load. Raise the crossing. Carry a promise before the long dusk. Watch your roads turn isolation into a living valley.', 64, 465, 618, 19, C.muted, 27);
    this.button('ENTER THE VALLEY  /  ↵', 62, 551, 389, 47, 'start', true);
    this.button('NEW GAME', 470, 551, 244, 47, 'new');
    panel(ctx, 38, 637, 1203, 117);
    text(ctx, 'YOUR HANDS', 58, 664, 13, C.teal, 800);
    text(ctx, 'WASD / arrows move · drag orbit · wheel zoom · E timber / interact · Q stone · 1 / 2 choose commission', 58, 692, 18, C.ink, 700);
    text(ctx, 'F cart / boat · G glider at a high perch · M map · C survey · P pause · N mute · R restart day', 58, 724, 18, C.ink, 700);
    panel(ctx, 855, 180, 361, 100, C.ink);
    text(ctx, 'ONE METAPHOR. A WHOLE WORLD.', 872, 208, 15, '#efcf8b', 800);
    text(ctx, 'The map remembers', 872, 241, 27, C.light, 700);
    text(ctx, 'what your hands make.', 872, 266, 22, C.light, 700);
    panel(ctx, 855, 451, 361, 152);
    text(ctx, 'FOOT  /  CART  /  BOAT  /  WING', 873, 481, 17, C.teal, 800);
    wrap(ctx, `${settlements.length} named places. ${spans.length} permanent crossings. ${commissions.length} commissions. ${landmarks.length} wonders. ${feats.length} feats. No invisible walls between your ambitions.`, 873, 515, 318, 18, C.ink, 25);
  }

  duskSummary(state) {
    const ctx = this.ctx;
    panel(ctx, 292, 139, 420, 178, '#e9d6ac');
    pill(ctx, 'THE LONG DUSK / DAY LEDGER', 292, 139, 420, C.red);
    text(ctx, 'Lanterns along your roads.', 309, 194, 27, C.ink, 700);
    text(ctx, `${countBuilt(state)} SPANS · +${state.todayTolls}c TOLLS`, 309, 231, 22, C.ink, 800);
    text(ctx, `${state.delivered} DELIVERIES · ${state.shrunk}% VALLEY SHRUNK`, 309, 262, 19, C.teal, 800);
    text(ctx, 'Wind slows timber. Stone holds steady. Dawn comes.', 309, 294, 14, C.muted);
  }

  summary(state, won = false) {
    const ctx = this.ctx;
    panel(ctx, 250, 124, 780, 537);
    pill(ctx, won ? 'THE BRIDGEWRIGHT’S LEGACY' : `DAWN / DAY ${state.day}`, 250, 124, 780, C.teal);
    text(ctx, won ? 'THE VALLEY IS' : 'A new day,', 640, 228, 52, C.ink, 700, 'center');
    text(ctx, won ? 'ONE PLACE.' : 'the same bridges.', 640, 292, 55, C.ink, 700, 'center');
    text(ctx, 'What your hands made yesterday is still there.', 640, 338, 22, C.muted, 600, 'center');
    const summary = state.summary || {};
    const items = [
      [`${countBuilt(state)}`, 'SPANS STANDING'],
      [`${state.totalTolls}c`, 'TOLLS EARNED'],
      [`${state.delivered}`, 'PROMISES KEPT'],
      [`${state.shrunk}%`, 'VALLEY SHRUNK'],
    ];
    for (let i = 0; i < items.length; i++) {
      const x = 356 + i * 190;
      text(ctx, items[i][0], x, 415, 37, C.teal, 700, 'center');
      text(ctx, items[i][1], x, 445, 12, C.ink, 800, 'center');
    }
    text(ctx, `${state.day} DAYS · ${state.unlockedFeats.length}/${feats.length} FEATS · ${connectedPlaces(state.built).length}/${settlements.length} PLACES CONNECTED`, 640, 496, 18, C.ink, 800, 'center');
    text(ctx, summary.day ? `Last day: +${summary.tolls}c tolls · ${summary.delivered} commissions · ${summary.shrunk}% shrunk` : 'The map is your score. Every new crossing is a new possibility.', 640, 529, 18, C.muted, 600, 'center');
    this.button(won ? 'KEEP BUILDING / FREE PLAY' : 'CONTINUE TO THE ROAD', 390, 570, 500, 53, 'continue', true);
  }

  draw(state) {
    this.buttons = [];
    this.mapBounds = null;
    if (state.screen === 'title') this.title(state);
    else if (state.screen === 'map') this.fullMap(state);
    else if (state.screen === 'summary') this.summary(state);
    else if (state.screen === 'results') this.summary(state, true);
    else this.play(state);
    this.footer();
  }
}
