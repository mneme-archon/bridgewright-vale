import { districts, settlements, spans, commissions, landmarks, travelModes, feats, scaleLine } from './data.js';
import { clamp, distance, nearestPlace, nearbySpan, route, missingSpans, connectedPlaces, valleyShrunk } from './world.js';
import { countBuilt, buildCosts, counters, DAY_SECONDS } from './game.js';

const C = { ink: '#173e43', paper: '#f7eed5', pale: '#e8dbb7', brass: '#b18b47', red: '#b84f36', teal: '#287b70', muted: '#486258', light: '#fff5db' };
function text(c, value, x, y, size = 20, color = C.ink, weight = 700, align = 'left') {
  c.font = `${weight} ${size}px Arial, sans-serif`; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = color; c.fillText(value, x, y);
}
function line(c, x, y, xx, yy, color = C.brass, width = 1) {
  c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x, y); c.lineTo(xx, yy); c.stroke();
}
function panel(c, x, y, w, h, fill = C.paper, border = true) {
  c.fillStyle = 'rgba(20,42,36,0.25)'; c.fillRect(x + 3, y + 4, w, h); c.fillStyle = fill; c.fillRect(x, y, w, h);
  if (border) { c.strokeStyle = C.ink; c.lineWidth = 1.5; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  c.fillStyle = C.brass; for (const dx of [5, w - 7]) { c.beginPath(); c.arc(x + dx, y + 5, 1.3, 0, Math.PI * 2); c.fill(); }
}
function wrap(c, value, x, y, width, size = 20, color = C.ink, leading = 27) {
  c.font = `700 ${size}px Arial, sans-serif`; let current = '', row = y;
  for (const word of value.split(' ')) {
    const next = current ? `${current} ${word}` : word;
    if (current && c.measureText(next).width > width) { text(c, current, x, row, size, color); row += leading; current = word; } else current = next;
  }
  if (current) text(c, current, x, row, size, color); return row + leading;
}
function strip(c, label, x, y, w, fill = C.teal) { c.fillStyle = fill; c.fillRect(x, y, w, 29); text(c, label, x + 12, y + 21, 18, C.light); }
function clock(state) {
  const remaining = Math.max(0, DAY_SECONDS - state.time);
  return `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(Math.floor(remaining % 60)).padStart(2, '0')}`;
}

export class HUD {
  constructor(renderer) { this.renderer = renderer; this.ctx = renderer.ctx; this.buttons = []; this.mapBounds = null; this.comparison = null; }
  button(label, x, y, w, h, action, primary = false) {
    panel(this.ctx, x, y, w, h, primary ? C.ink : C.paper); text(this.ctx, label, x + w / 2, y + h / 2 + 7, 21, primary ? C.light : C.ink, 800, 'center'); this.buttons.push({ x, y, w, h, action });
  }
  click(x, y) {
    const b = this.buttons.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (b) return b.action;
    if (this.mapBounds) for (const n of this.mapBounds.nodes) if (Math.hypot(x - n.x, y - n.y) < 40) return { select: n.id };
    return null;
  }
  footer() { this.ctx.fillStyle = C.ink; this.ctx.fillRect(0, 771, 1280, 29); text(this.ctx, scaleLine, 640, 791, 17, C.light, 700, 'center'); }
  header(state) {
    const c = this.ctx; panel(c, 16, 12, 1248, 74, C.ink);
    text(c, 'BRIDGEWRIGHT', 32, 43, 23, C.light, 800); text(c, 'V A L E', 32, 70, 20, '#e7cf97');
    text(c, `DUSK IN ${clock(state)}`, 286, 48, 34, '#ffdc97', 800);
    text(c, state.night ? 'THE LONG DUSK · WIND RISING' : `DAY ${state.day} · MAKE A WAY HOME`, 288, 73, 17, C.light);
    line(c, 638, 27, 638, 72, '#72978a'); text(c, `${countBuilt(state)}/${spans.length} SPANS`, 661, 45, 24, C.light);
    text(c, `${state.shrunk}% VALLEY SHRUNK`, 661, 72, 18, '#e5cf99'); text(c, `${state.coins} COINS`, 901, 45, 24, '#ffdc97');
    text(c, `+${state.todayTolls} TOLLS TODAY`, 901, 72, 18, C.light); text(c, 'M', 1218, 46, 28, '#ffdc97', 800, 'center'); text(c, 'ATLAS', 1218, 72, 17, C.light, 700, 'center');
  }
  beforeAfter(state, x = 18, y = 104, w = 286) {
    const c = this.ctx, near = nearbySpan(state.player, 80), span = near?.span || spans.find(s => state.built[s.id]?.complete) || spans[0];
    const signature = `${span.id}:` + spans.map(s => state.built[s.id]?.complete ? '1' : '0').join('');
    if (this.comparison?.signature !== signature) {
      const before = { ...state.built }; delete before[span.id];
      const after = { ...before, [span.id]: { ...state.built[span.id], complete: true, material: state.built[span.id]?.material || 'timber' } };
      this.comparison = { signature, before: route(before, span.a, span.b).distance, after: route(after, span.a, span.b).distance, empty: valleyShrunk({}), current: valleyShrunk(state.built) };
    }
    const v = this.comparison, km = n => Number.isFinite(n) ? `${n.toFixed(1)}km` : 'NO ROUTE';
    panel(c, x, y, w, 96); strip(c, 'WITHOUT → FINISH PREVIEW', x, y, w);
    text(c, `${km(v.before)} → ${km(v.after)}`, x + 13, y + 59, 27, C.teal, 800);
    text(c, `VALLEY ${v.empty}% → ${v.current}% SHRUNK`, x + 13, y + 84, 19);
  }
  goals(state) {
    const c = this.ctx, v = counters(state); panel(c, 18, 214, 286, 159); strip(c, 'THE BRIDGEWRIGHT’S LEDGER', 18, 214, 286);
    [[v.connected >= 4, `Connect places · ${v.connected}/${settlements.length}`], [state.delivered > 0, `First delivery · ${state.delivered}`], [v.stoneBuilt > 0, `Stone crossing · ${v.stoneBuilt}`], [state.discoveries.length > 0, 'Find the Threadlight']].forEach(([done, label], i) => {
      const y = 268 + i * 29; c.strokeStyle = done ? C.teal : C.brass; c.lineWidth = 2; c.strokeRect(32, y - 14, 15, 15);
      if (done) text(c, '✓', 32, y, 19, C.teal); text(c, label, 57, y, 20);
    });
  }
  load(state) {
    const c = this.ctx; panel(c, 1012, 356, 250, state.active ? 161 : 133);
    text(c, `LOAD  ${state.timber} timber`, 1026, 384, 21); text(c, `${state.stone} stone · ${state.coins} coins`, 1026, 412, 21);
    const mode = travelModes.find(m => m.id === state.mode); text(c, `F  ${mode.name.toUpperCase()}`, 1026, 441, 21, C.teal);
    text(c, `STAMINA ${Math.round(state.stamina)}%`, 1026, 469, 18);
    if (state.active) text(c, `→ ${settlements[commissions[state.active.id].destination].name}  +${state.active.pay}c`, 1026, 500, 21, C.red);
  }
  map(state, x, y, w, h, full = false) {
    const c = this.ctx; panel(c, x, y, w, h); if (!full) strip(c, 'YOUR ROUTE  /  M ATLAS', x, y, w);
    const margin = full ? 85 : 28, top = full ? 35 : 46, ix = x + margin, iy = y + top, iw = w - margin * 2, ih = h - top - (full ? 76 : 38);
    const mp = p => ({ x: ix + p.x / 336 * iw, y: iy + p.z / 590 * ih });
    for (const d of districts) {
      const ry = iy + d.id / 5 * ih; c.fillStyle = d.map; c.fillRect(x + 7, ry - 11, w - 14, ih / 5 + 1);
      if (full) text(c, d.short, x + 12, ry + 5, 14, C.ink);
    }
    // Meandering channels, bank shadows, tree groves and roof symbols form a living atlas.
    for (let col = 0; col < 3; col++) {
      const rx = ix + (col + 0.5) / 3 * iw;
      c.beginPath(); c.moveTo(rx, iy - 10);
      for (let i = 0; i <= 12; i++) c.lineTo(rx + Math.sin(i * 1.6) * (full ? 12 : 3), iy + i / 12 * (ih + 10));
      c.strokeStyle = '#87b5a3'; c.lineWidth = full ? 24 : 7; c.stroke(); c.strokeStyle = '#b1d3bf'; c.lineWidth = full ? 13 : 3; c.stroke();
    }
    if (full) for (const place of settlements) {
      const p = mp(place);
      for (let i = 0; i < 9; i++) {
        const xx = p.x - 36 + i * 9, yy = p.y - 14 - Math.sin(i * 1.8) * 7;
        c.fillStyle = '#6e9271'; c.beginPath(); c.moveTo(xx - 4, yy); c.lineTo(xx, yy - 11); c.lineTo(xx + 4, yy); c.fill();
      }
      for (const side of [-1, 1]) {
        const xx = p.x + side * 15; c.fillStyle = '#eee0ad'; c.fillRect(xx - 4, p.y - 10, 8, 7);
        c.fillStyle = '#ad7049'; c.beginPath(); c.moveTo(xx - 6, p.y - 10); c.lineTo(xx, p.y - 16); c.lineTo(xx + 6, p.y - 10); c.fill();
      }
    }
    const origin = nearestPlace(state.player).place.id, destination = state.active ? commissions[state.active.id].destination : state.selected;
    const path = route(state.built, origin, destination), planned = path.edges.length ? path.edges : missingSpans(state.built, origin, destination);
    for (const s of spans) {
      const a = mp(settlements[s.a]), b = mp(settlements[s.b]), built = state.built[s.id]?.complete;
      c.setLineDash(built ? [] : [5, 4]); line(c, a.x, a.y, b.x, b.y, built ? C.ink : '#7c8b7a', full ? 4 : 2);
      if (planned.includes(s.id)) line(c, a.x, a.y, b.x, b.y, '#d15c37', full ? 6 : 4); c.setLineDash([]);
      if (full && built) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        line(c, mx - 6, my - 5, mx + 6, my + 5, '#e9d7a3', 3); line(c, mx - 6, my + 5, mx + 6, my - 5, '#e9d7a3', 3);
      }
    }
    const connected = connectedPlaces(state.built), nodes = [];
    for (const place of settlements) {
      const p = mp(place); nodes.push({ ...p, id: place.id }); c.beginPath(); c.arc(p.x, p.y, full ? 6 : 4, 0, Math.PI * 2); c.fillStyle = connected.includes(place.id) ? C.ink : C.paper; c.fill(); c.strokeStyle = C.ink; c.lineWidth = 1.5; c.stroke();
      if (full) { c.font = '700 18px Arial'; const width = c.measureText(place.name).width + 12; c.fillStyle = C.paper; c.fillRect(p.x - width / 2, p.y + 9, width, 25); text(c, place.name, p.x, p.y + 29, 18, C.ink, 700, 'center'); }
    }
    for (const l of landmarks) { const p = mp(l); if (p.x >= x + 8 && p.y >= y + 20 && p.x <= x + w - 8 && p.y <= y + h - 8) text(c, '◆', p.x, p.y, full ? 15 : 10, C.brass, 800, 'center'); }
    const p = mp(state.player); c.beginPath(); c.arc(p.x, p.y, full ? 9 : 6, 0, Math.PI * 2); c.fillStyle = C.red; c.fill(); c.strokeStyle = C.light; c.lineWidth = 2; c.stroke();
    text(c, Number.isFinite(path.distance) ? `ROUTE ${path.distance.toFixed(1)}km` : `${planned.length} CROSSINGS TO BUILD`, x + 12, y + h - 12, full ? 21 : 18);
    if (full) this.mapBounds = { nodes };
  }
  tags(state) {
    const labels = this.renderer.labels.filter(l => distance(l, state.player) < 150).map(l => ({ ...l, screen: this.renderer.project(l) })).filter(l => l.screen).sort((a, b) => distance(a, state.player) - distance(b, state.player));
    const places = labels.filter(l => l.kind === 'place').slice(0, 2);
    if (places.length < 2) places.push(...labels.filter(l => l.kind === 'landmark').slice(0, 2 - places.length));
    const connected = connectedPlaces(state.built);
    places.forEach((l, i) => {
      const x = i ? 746 : 321, y = 101, p = settlements.find(p => p.name === l.title), status = p ? connected.includes(p.id) ? 'LINKED' : 'ISOLATED' : 'DISCOVER';
      panel(this.ctx, x, y, 260, 57); text(this.ctx, l.title.toUpperCase(), x + 12, y + 24, 21); text(this.ctx, `${Math.round(distance(l, state.player))}m · ${status}`, x + 12, y + 47, 18, C.teal);
      line(this.ctx, x + 130, y + 57, clamp(l.screen.x, 321, 1000), clamp(l.screen.y, 165, 234), C.paper, 1.5);
    });
  }
  decision(state) {
    const c = this.ctx, near = nearbySpan(state.player, 28), nearest = nearestPlace(state.player), entry = near ? state.built[near.span.id] : null;
    panel(c, 18, 604, 1244, 137); c.fillStyle = C.red; c.fillRect(18, 604, 7, 137);
    if (near && !entry?.complete) {
      const s = near.span, timber = buildCosts(s, 'timber'), stone = buildCosts(s, 'stone');
      text(c, `${s.name.toUpperCase()} · ${s.km.toFixed(1)}km CROSSING`, 39, 631, 23, C.ink, 800);
      text(c, entry ? `BUILDING ${Math.round(entry.progress * 100)}% · ~${Math.ceil((1 - entry.progress) * entry.seconds / 2)}s NEARBY` : `GORGE ${s.depth}m · CHOOSE YOUR CROSSING`, 1238, 631, 20, C.red, 800, 'right');
      line(c, 640, 643, 640, 712, '#b9ac86', 1.5);
      text(c, 'E  TIMBER', 40, 667, 28); text(c, `${timber.timber} timber · ${timber.seconds} seconds`, 40, 697, 27);
      text(c, `${timber.toll} coin toll · quick to raise · sways in wind`, 40, 717, 19, C.muted);
      text(c, 'Q  STONE', 666, 667, 28, C.teal); text(c, `${stone.stone} stone + ${stone.timber} timber · ${stone.seconds}s`, 666, 697, 27);
      text(c, `${stone.toll} coin toll · steady in wind · cart-safe`, 666, 717, 19, C.muted);
      if (!entry) text(c, 'BUILD NOW, OR HAUL MORE MATERIAL? YOUR CROSSING STAYS.', 640, 736, 17, C.red, 800, 'center'); return;
    }
    if (nearest.distance < 33) {
      const p = nearest.place; text(c, `${p.name.toUpperCase()} EXCHANGE · CHOOSE A COMMISSION`, 40, 634, 25);
      commissions.filter(v => v.origin === p.id).forEach((v, i) => {
        const x = 40 + i * 620, dest = settlements[v.destination], path = route(state.built, p.id, dest.id);
        text(c, `${i + 1}  ${v.quantity} ${v.cargo.toUpperCase()}`, x, 670, 27); text(c, `→ ${dest.name} · +${v.pay} coins`, x, 701, 26, C.teal);
        text(c, Number.isFinite(path.distance) ? `${path.distance.toFixed(1)}km on your roads · due by dusk` : `Build ${missingSpans(state.built, p.id, dest.id).length} crossings · due by dusk`, x, 726, 20, C.red);
      }); return;
    }
    text(c, 'EVERY BRIDGE YOU BUILD STAYS.', 40, 643, 30);
    wrap(c, state.active ? `Deliver to ${settlements[commissions[state.active.id].destination].name}. Follow your red route on the map.` : 'Walk to a red crossing flag. Choose timber or stone. Turn an empty gorge into a road.', 40, 677, 1160, 24, C.teal, 29);
    text(c, 'E supplies / interact · F foot / cart / boat · G glider at a high perch', 40, 727, 21);
  }
  controls() {
    this.ctx.fillStyle = C.paper; this.ctx.fillRect(18, 745, 1244, 25);
    text(this.ctx, 'WASD MOVE   ·   DRAG ORBIT / WHEEL ZOOM   ·   E / Q BUILD   ·   F TRAVEL   ·   G GLIDER   ·   M MAP   ·   C SURVEY   ·   P PAUSE', 640, 763, 17, C.ink, 800, 'center');
  }
  play(state) {
    this.header(state); this.tags(state); this.beforeAfter(state); this.goals(state); this.map(state, 1012, 104, 250, 239); this.load(state); this.decision(state); this.controls();
    if (state.bannerTime > 0 && state.banner && !state.night) { panel(this.ctx, 325, 558, 675, 34); text(this.ctx, state.banner.length > 72 ? state.banner.slice(0, 69) + '…' : state.banner, 338, 582, 17); }
    if (state.night && state.summary) this.duskSummary(state);
    if (state.paused) { panel(this.ctx, 410, 240, 460, 150); text(this.ctx, 'The valley can wait.', 640, 300, 32, C.ink, 800, 'center'); text(this.ctx, 'P TO CONTINUE', 640, 347, 24, C.teal, 800, 'center'); }
  }
  fullMap(state) {
    const c = this.ctx; c.fillStyle = 'rgba(23,62,67,0.45)'; c.fillRect(0, 0, 1280, 771); this.header(state);
    panel(c, 18, 98, 1244, 39, C.ink); text(c, 'THE VALLEY, IN YOUR HANDS', 30, 126, 28, C.light); text(c, 'A dashed promise. A solid road.', 1245, 125, 22, '#e6cc91', 700, 'right');
    this.map(state, 20, 143, 898, 589, true); panel(c, 936, 143, 326, 589); strip(c, 'THE MAP IS THE SCORE', 936, 143, 326);
    text(c, `${connectedPlaces(state.built).length}/${settlements.length} PLACES`, 955, 221, 32); text(c, `${countBuilt(state)}/${spans.length} SPANS STANDING`, 955, 263, 24); text(c, `${state.shrunk}% VALLEY SHRUNK`, 955, 304, 24, C.teal);
    const origin = nearestPlace(state.player).place, dest = settlements[state.active ? commissions[state.active.id].destination : state.selected], path = route(state.built, origin.id, dest.id);
    line(c, 955, 330, 1243, 330); text(c, 'YOUR NEXT JOURNEY', 955, 367, 19, C.muted); text(c, origin.name, 955, 404, 29); text(c, `→ ${dest.name}`, 955, 441, 29);
    wrap(c, Number.isFinite(path.distance) ? `${path.distance.toFixed(1)}km via ${path.edges.length} open spans` : `Build ${missingSpans(state.built, origin.id, dest.id).length} crossings to connect.`, 955, 481, 280, 22, C.red, 30);
    line(c, 955, 537, 1000, 537, C.ink, 5); text(c, 'Standing / tolls', 1014, 544, 20); c.setLineDash([6, 5]); line(c, 955, 577, 1000, 577, '#7a8a7b', 4); c.setLineDash([]); text(c, 'Unbuilt / no crossing', 1014, 584, 20);
    line(c, 955, 617, 1000, 617, C.red, 5); text(c, 'Your route', 1014, 624, 20); text(c, `${landmarks.length} WONDERS · ${state.unlockedFeats.length}/${feats.length} FEATS`, 955, 662, 20, C.teal);
    this.button('M  RETURN TO THE ROAD', 950, 681, 298, 38, 'map'); text(c, 'Click a named place to pin a destination. Dashed roads are plans, not open crossings.', 25, 758, 20, C.light);
  }
  title(state) {
    const c = this.ctx; panel(c, 18, 14, 1244, 75, C.ink); text(c, 'BRIDGEWRIGHT VALE', 39, 60, 34, C.light, 800); text(c, 'AN OPEN WORLD YOU STITCH TOGETHER', 1238, 58, 23, '#f5d496', 700, 'right');
    panel(c, 18, 105, 286, 151); text(c, 'Every bridge', 34, 144, 32); text(c, 'you build stays.', 34, 182, 32); wrap(c, 'A living valley. Your roads.', 34, 216, 257, 22, C.teal, 26);
    this.beforeAfter(state, 18, 270, 286); this.map(state, 1012, 104, 250, 239);
    panel(c, 1012, 356, 250, 113); strip(c, `${travelModes.length} WAYS TO TRAVEL`, 1012, 356, 250); text(c, 'FOOT / CART', 1028, 418, 24); text(c, 'BOAT / GLIDER', 1028, 450, 24, C.teal);
    panel(c, 18, 646, 1244, 95); text(c, 'HAUL THE LOAD. RAISE THE CROSSING.', 39, 678, 29);
    this.button('ENTER THE VALLEY  /  ↵', 40, 691, 428, 38, 'start', true); this.button('NEW GAME', 486, 691, 210, 38, 'new');
    text(c, 'Carry a promise before the long dusk.', 733, 685, 22, C.teal); text(c, 'WASD move · E timber · Q stone · M atlas', 733, 721, 20); this.controls();
  }
  duskSummary(state) {
    const c = this.ctx; panel(c, 18, 214, 286, 222, '#ecd3a1'); strip(c, 'THE LONG DUSK', 18, 214, 286, C.red);
    text(c, 'Your roads endure.', 33, 276, 25); text(c, `${countBuilt(state)} spans standing`, 33, 312, 23); text(c, `+${state.todayTolls} coins in tolls`, 33, 344, 23, C.teal); text(c, `${state.delivered} deliveries`, 33, 376, 23); wrap(c, 'Wind slows timber. Stone holds steady.', 33, 404, 256, 18, C.muted, 23);
  }
  summary(state, won = false) {
    const c = this.ctx; panel(c, 220, 120, 840, 552); strip(c, won ? 'THE BRIDGEWRIGHT’S LEGACY' : `DAWN / DAY ${state.day}`, 220, 120, 840);
    text(c, won ? 'THE VALLEY IS ONE PLACE.' : 'A new day. The same bridges.', 640, 232, 43, C.ink, 800, 'center'); text(c, 'What your hands made yesterday is still there.', 640, 292, 27, C.teal, 700, 'center');
    [[countBuilt(state), 'SPANS'], [`${state.totalTolls}c`, 'TOLLS'], [state.delivered, 'DELIVERIES'], [`${state.shrunk}%`, 'SHRUNK']].forEach(([v, label], i) => { text(c, String(v), 330 + i * 207, 402, 46, C.teal, 800, 'center'); text(c, label, 330 + i * 207, 441, 21, C.ink, 800, 'center'); });
    text(c, `${connectedPlaces(state.built).length}/${settlements.length} PLACES CONNECTED · ${state.unlockedFeats.length}/${feats.length} FEATS`, 640, 506, 25, C.ink, 700, 'center');
    const ledger = state.summary; text(c, ledger?.day ? `LAST DAY · +${ledger.tolls}c TOLLS · ${ledger.delivered} DELIVERIES` : 'The map is your score. Every crossing opens a possibility.', 640, 548, 23, C.muted, 700, 'center');
    this.button(won ? 'KEEP BUILDING / FREE PLAY' : 'CONTINUE TO THE ROAD', 380, 588, 520, 55, 'continue', true);
  }
  draw(state) {
    this.buttons = []; this.mapBounds = null;
    if (state.screen === 'title') this.title(state); else if (state.screen === 'map') this.fullMap(state); else if (state.screen === 'summary') this.summary(state); else if (state.screen === 'results') this.summary(state, true); else this.play(state);
    this.footer();
  }
}
