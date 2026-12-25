import { districts, settlements, spans, commissions, landmarks, travelModes, feats, scaleLine } from './data.js';
import { clamp, distance, nearestPlace, nearbySpan, route, missingSpans, connectedPlaces, valleyShrunk } from './world.js';
import { countBuilt, buildCosts, counters, DAY_SECONDS } from './game.js';

const C = { ink: '#173e43', paper: '#f7eed5', pale: '#e8dbb7', brass: '#b18b47', red: '#b84f36', teal: '#287b70', muted: '#486258', light: '#fff5db' };
function text(ctx, value, x, y, size = 20, color = C.ink, weight = 700, align = 'left') {
  ctx.font = `${weight} ${size}px Arial, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}
function line(ctx, x1, y1, x2, y2, color = C.brass, width = 1) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
function panel(ctx, x, y, w, h, fill = C.paper, border = true) {
  ctx.fillStyle = 'rgba(20,53,49,0.17)'; ctx.fillRect(x + 3, y + 4, w, h);
  ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
  if (border) { ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
}
function wrap(ctx, value, x, y, width, size = 20, color = C.ink, leading = 27) {
  ctx.font = `700 ${size}px Arial, sans-serif`;
  let current = '', row = y;
  for (const word of value.split(' ')) {
    const next = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(next).width > width) { text(ctx, current, x, row, size, color); row += leading; current = word; }
    else current = next;
  }
  if (current) text(ctx, current, x, row, size, color);
  return row + leading;
}
function strip(ctx, label, x, y, w, fill = C.teal) {
  ctx.fillStyle = fill; ctx.fillRect(x, y, w, 30);
  text(ctx, label, x + 12, y + 22, 18, C.light);
}
function clock(state) {
  const remaining = Math.max(0, DAY_SECONDS - state.time);
  return `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(Math.floor(remaining % 60)).padStart(2, '0')}`;
}

export class HUD {
  constructor(renderer) {
    this.renderer = renderer; this.ctx = renderer.ctx;
    this.buttons = []; this.mapBounds = null; this.comparison = null;
  }

  button(label, x, y, w, h, action, primary = false) {
    panel(this.ctx, x, y, w, h, primary ? C.ink : C.paper);
    text(this.ctx, label, x + w / 2, y + h / 2 + 7, 21, primary ? C.light : C.ink, 800, 'center');
    this.buttons.push({ x, y, w, h, action });
  }

  click(x, y) {
    const button = this.buttons.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (button) return button.action;
    if (this.mapBounds) for (const node of this.mapBounds.nodes) if (Math.hypot(x - node.x, y - node.y) < 40) return { select: node.id };
    return null;
  }

  footer() {
    this.ctx.fillStyle = C.ink; this.ctx.fillRect(0, 771, 1280, 29);
    text(this.ctx, scaleLine, 640, 791, 17, C.light, 700, 'center');
  }

  header(state) {
    const ctx = this.ctx;
    panel(ctx, 16, 12, 1248, 74, C.ink);
    text(ctx, 'BRIDGEWRIGHT', 32, 43, 23, C.light, 800);
    text(ctx, 'V A L E', 32, 70, 20, '#e7cf97');
    text(ctx, `DUSK IN ${clock(state)}`, 286, 48, 34, '#ffdc97', 800);
    text(ctx, state.night ? 'THE LONG DUSK · WIND RISING' : `DAY ${state.day} · MAKE A WAY HOME`, 288, 73, 17, C.light);
    line(ctx, 638, 27, 638, 72, '#72978a');
    text(ctx, `${countBuilt(state)}/${spans.length} SPANS`, 661, 45, 24, C.light);
    text(ctx, `${state.shrunk}% VALLEY SHRUNK`, 661, 72, 18, '#e5cf99');
    text(ctx, `${state.coins} COINS`, 901, 45, 24, '#ffdc97');
    text(ctx, `+${state.todayTolls} TOLLS TODAY`, 901, 72, 18, C.light);
    text(ctx, 'M', 1218, 46, 28, '#ffdc97', 800, 'center');
    text(ctx, 'ATLAS', 1218, 72, 17, C.light, 700, 'center');
  }

  beforeAfter(state, x = 18, y = 104, w = 300) {
    const ctx = this.ctx;
    const near = nearbySpan(state.player, 80);
    const span = near?.span || spans.find(s => state.built[s.id]?.complete) || spans[0];
    // The route comparison is an explicit finish preview, never invented history.
    // The valley comparison is the empty atlas versus the actual current network.
    const signature = `${span.id}:` + spans.map(s => state.built[s.id]?.complete ? '1' : '0').join('');
    if (this.comparison?.signature !== signature) {
      const before = { ...state.built }; delete before[span.id];
      const after = { ...before, [span.id]: { ...state.built[span.id], complete: true, material: state.built[span.id]?.material || 'timber' } };
      this.comparison = { signature, before: route(before, span.a, span.b).distance, after: route(after, span.a, span.b).distance, empty: valleyShrunk({}), current: valleyShrunk(state.built) };
    }
    const comparison = this.comparison;
    panel(ctx, x, y, w, 179);
    strip(ctx, 'ONE SPAN. A SHORTER VALLEY.', x, y, w);
    text(ctx, 'WITHOUT', x + 15, y + 56, 18, C.muted);
    text(ctx, 'FINISHED', x + w - 15, y + 56, 18, C.teal, 800, 'right');
    ctx.setLineDash([7, 6]); line(ctx, x + 17, y + 72, x + 126, y + 72, '#75877c', 4); ctx.setLineDash([]);
    line(ctx, x + 170, y + 72, x + w - 16, y + 72, C.teal, 6);
    text(ctx, '→', x + w / 2, y + 81, 28, C.red, 800, 'center');
    const km = v => Number.isFinite(v) ? `${v.toFixed(1)}km` : 'NO ROUTE';
    text(ctx, `${km(comparison.before)} → ${km(comparison.after)}`, x + 15, y + 110, 27, C.ink, 800);
    text(ctx, state.built[span.id]?.complete ? 'ROUTE · WITHOUT → WITH' : 'ROUTE · FINISH PREVIEW', x + 15, y + 134, 18, C.muted);
    text(ctx, `VALLEY ${comparison.empty}% → ${comparison.current}% SHRUNK`, x + 15, y + 158, 21, C.teal, 800);
    text(ctx, 'EMPTY ATLAS → NOW', x + 15, y + 176, 18, C.muted);
  }

  goals(state) {
    const ctx = this.ctx, values = counters(state);
    panel(ctx, 18, 297, 286, 166);
    strip(ctx, 'YOUR GOALS', 18, 297, 286);
    const tasks = [
      [values.connected >= 4, `Connect places · ${values.connected}/${settlements.length}`],
      [state.delivered > 0, `First delivery · ${state.delivered}`],
      [values.stoneBuilt > 0, `Stone crossing · ${values.stoneBuilt}`],
      [state.discoveries.length > 0, 'Find the Threadlight'],
    ];
    tasks.forEach(([done, label], i) => {
      const y = 352 + i * 30;
      this.ctx.strokeStyle = done ? C.teal : C.brass; this.ctx.lineWidth = 2; this.ctx.strokeRect(33, y - 15, 16, 16);
      if (done) text(ctx, '✓', 33, y, 19, C.teal);
      text(ctx, label, 60, y, 20);
    });
  }

  load(state) {
    const ctx = this.ctx;
    panel(ctx, 1012, 369, 250, state.active ? 167 : 132);
    text(ctx, `LOAD  ${state.timber} timber`, 1026, 397, 21);
    text(ctx, `${state.stone} stone · ${state.coins} coins`, 1026, 424, 21);
    const mode = travelModes.find(entry => entry.id === state.mode);
    text(ctx, `F  ${mode.name.toUpperCase()}`, 1026, 453, 21, C.teal);
    text(ctx, `STAMINA ${Math.round(state.stamina)}%`, 1026, 481, 18);
    if (state.active) {
      const commission = commissions[state.active.id];
      text(ctx, `→ ${settlements[commission.destination].name}  +${state.active.pay}c`, 1026, 515, 22, C.red);
    }
  }

  map(state, x, y, w, h, full = false) {
    const ctx = this.ctx;
    panel(ctx, x, y, w, h);
    if (!full) strip(ctx, 'YOUR ROUTE  /  M ATLAS', x, y, w);
    const marginX = full ? 85 : 28, top = full ? 35 : 46;
    const innerX = x + marginX, innerY = y + top;
    const innerW = w - marginX * 2, innerH = h - top - (full ? 76 : 38);
    const mapPoint = p => ({ x: innerX + p.x / 336 * innerW, y: innerY + p.z / 590 * innerH });
    for (const district of districts) {
      const rowY = innerY + district.id / 5 * innerH;
      ctx.fillStyle = district.map; ctx.fillRect(x + 7, rowY - 11, w - 14, innerH / 5 + 1);
      if (full) text(ctx, district.short, x + 12, rowY + 5, 15, C.muted);
    }
    for (let col = 0; col < 3; col++) {
      const rx = innerX + (col + 0.5) / 3 * innerW;
      line(ctx, rx, innerY - 10, rx, innerY + innerH + 8, '#8dbcb0', full ? 12 : 5);
    }
    const origin = nearestPlace(state.player).place.id;
    const destination = state.active ? commissions[state.active.id].destination : state.selected;
    const path = route(state.built, origin, destination);
    const planned = path.edges.length ? path.edges : missingSpans(state.built, origin, destination);
    for (const span of spans) {
      const a = mapPoint(settlements[span.a]), b = mapPoint(settlements[span.b]);
      const built = state.built[span.id]?.complete;
      ctx.setLineDash(built ? [] : [5, 4]);
      line(ctx, a.x, a.y, b.x, b.y, built ? C.ink : '#7c8b7a', full ? 4 : 2);
      if (planned.includes(span.id)) line(ctx, a.x, a.y, b.x, b.y, '#d15c37', full ? 6 : 4);
      ctx.setLineDash([]);
    }
    const connected = connectedPlaces(state.built), nodes = [];
    for (const place of settlements) {
      const p = mapPoint(place); nodes.push({ ...p, id: place.id });
      ctx.beginPath(); ctx.arc(p.x, p.y, full ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = connected.includes(place.id) ? C.ink : C.paper; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.stroke();
      if (full) {
        ctx.font = '700 18px Arial'; const width = ctx.measureText(place.name).width + 12;
        ctx.fillStyle = '#f7eed5'; ctx.fillRect(p.x - width / 2, p.y + 9, width, 25);
        text(ctx, place.name, p.x, p.y + 29, 18, C.ink, 700, 'center');
      }
    }
    for (const landmark of landmarks) {
      const p = mapPoint(landmark);
      if (p.x >= x + 8 && p.y >= y + 20 && p.x <= x + w - 8 && p.y <= y + h - 8) text(ctx, '◆', p.x, p.y, full ? 15 : 10, C.brass, 800, 'center');
    }
    const p = mapPoint(state.player);
    ctx.beginPath(); ctx.arc(p.x, p.y, full ? 9 : 6, 0, Math.PI * 2); ctx.fillStyle = C.red; ctx.fill(); ctx.strokeStyle = C.light; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, Number.isFinite(path.distance) ? `ROUTE ${path.distance.toFixed(1)}km` : `${planned.length} CROSSINGS TO BUILD`, x + 12, y + h - 12, full ? 21 : 18);
    if (full) this.mapBounds = { nodes };
  }

  tags(state) {
    const ctx = this.ctx;
    const labels = this.renderer.labels.filter(label => distance(label, state.player) < 150).map(label => ({ ...label, screen: this.renderer.project(label) })).filter(label => label.screen).sort((a, b) => distance(a, state.player) - distance(b, state.player));
    // Signs live on the edge of the landscape, never over the portrait or deck.
    const places = labels.filter(label => label.kind === 'place').slice(0, 2);
    if (places.length < 2) places.push(...labels.filter(label => label.kind === 'landmark').slice(0, 2 - places.length));
    const connected = connectedPlaces(state.built);
    places.forEach((label, i) => {
      const x = i ? 745 : 328, y = 106;
      const place = settlements.find(p => p.name === label.title);
      const status = place ? connected.includes(place.id) ? 'LINKED' : 'ISOLATED' : 'DISCOVER';
      panel(ctx, x, y, 260, 59);
      text(ctx, label.title.toUpperCase(), x + 12, y + 25, 21);
      text(ctx, `${Math.round(distance(label, state.player))}m · ${status}`, x + 12, y + 49, 18, C.teal);
      const px = clamp(label.screen.x, 323, 1000), py = clamp(label.screen.y, 170, 235);
      line(ctx, x + 130, y + 59, px, py, C.paper, 1.5);
    });
  }

  decision(state) {
    const ctx = this.ctx, near = nearbySpan(state.player, 28), nearest = nearestPlace(state.player);
    const entry = near ? state.built[near.span.id] : null;
    panel(ctx, 18, 581, 1244, 160);
    ctx.fillStyle = C.red; ctx.fillRect(18, 581, 7, 160);
    if (near && !entry?.complete) {
      const span = near.span, timber = buildCosts(span, 'timber'), stone = buildCosts(span, 'stone');
      text(ctx, `${span.name.toUpperCase()} · ${span.km.toFixed(1)}km CROSSING`, 39, 610, 23, C.ink, 800);
      text(ctx, entry ? `BUILDING ${Math.round(entry.progress * 100)}% · ~${Math.ceil((1 - entry.progress) * entry.seconds / 2)}s NEARBY` : `GORGE ${span.depth}m · CHOOSE YOUR CROSSING`, 1238, 610, 20, C.red, 800, 'right');
      line(ctx, 640, 627, 640, 713, '#b9ac86', 1.5);
      text(ctx, 'E  TIMBER', 40, 651, 34, C.ink, 800);
      text(ctx, `${timber.timber} timber · ${timber.seconds} seconds`, 40, 689, 32, C.ink, 800);
      text(ctx, `${timber.toll} coin toll · quick to raise · sways in wind`, 40, 714, 21, C.muted);
      text(ctx, 'Q  STONE', 666, 651, 34, C.teal, 800);
      text(ctx, `${stone.stone} stone + ${stone.timber} timber · ${stone.seconds}s`, 666, 689, 32, C.ink, 800);
      text(ctx, `${stone.toll} coin toll · steady in wind · cart-safe`, 666, 714, 21, C.muted);
      // main.js adds its existing construction quote at y=720..739.
      if (!entry) text(ctx, 'BUILD NOW, OR HAUL MORE MATERIAL? YOUR CROSSING STAYS.', 640, 736, 17, C.red, 800, 'center');
      return;
    }
    if (nearest.distance < 33) {
      const place = nearest.place;
      text(ctx, `${place.name.toUpperCase()} EXCHANGE · CHOOSE A COMMISSION`, 40, 612, 25);
      const options = commissions.filter(c => c.origin === place.id);
      options.forEach((commission, i) => {
        const x = 40 + i * 620, destination = settlements[commission.destination];
        const path = route(state.built, place.id, destination.id);
        text(ctx, `${i + 1}  ${commission.quantity} ${commission.cargo.toUpperCase()}`, x, 653, 30);
        text(ctx, `→ ${destination.name} · +${commission.pay} coins`, x, 688, 28, C.teal);
        text(ctx, Number.isFinite(path.distance) ? `${path.distance.toFixed(1)}km on your roads · due by dusk` : `Build ${missingSpans(state.built, place.id, destination.id).length} crossings · due by dusk`, x, 721, 21, C.red);
      });
      return;
    }
    text(ctx, 'EVERY BRIDGE YOU BUILD STAYS.', 40, 625, 34);
    wrap(ctx, state.active ? `Deliver to ${settlements[commissions[state.active.id].destination].name}. Follow your red route on the map.` : 'Walk to a red crossing flag. Choose timber or stone. Turn an empty gorge into a road.', 40, 666, 1160, 26, C.teal, 32);
    text(ctx, 'E supplies / interact · F foot / cart / boat · G glider at a high perch', 40, 724, 22);
  }

  controls() {
    this.ctx.fillStyle = C.paper; this.ctx.fillRect(18, 745, 1244, 25);
    text(this.ctx, 'WASD MOVE   ·   DRAG ORBIT / WHEEL ZOOM   ·   E / Q BUILD   ·   F TRAVEL   ·   G GLIDER   ·   M MAP   ·   C SURVEY   ·   P PAUSE', 640, 763, 17, C.ink, 800, 'center');
  }

  play(state) {
    this.header(state); this.tags(state); this.beforeAfter(state); this.goals(state);
    this.map(state, 1012, 104, 250, 251); this.load(state); this.decision(state); this.controls();
    if (state.bannerTime > 0 && state.banner && !state.night) {
      panel(this.ctx, 325, 538, 675, 34);
      text(this.ctx, state.banner.length > 72 ? state.banner.slice(0, 69) + '…' : state.banner, 338, 562, 17);
    }
    if (state.night && state.summary) this.duskSummary(state);
    if (state.paused) {
      panel(this.ctx, 410, 240, 460, 150);
      text(this.ctx, 'The valley can wait.', 640, 300, 32, C.ink, 800, 'center');
      text(this.ctx, 'P TO CONTINUE', 640, 347, 24, C.teal, 800, 'center');
    }
  }

  fullMap(state) {
    const ctx = this.ctx;
    ctx.fillStyle = '#eae3c9'; ctx.fillRect(0, 0, 1280, 771); this.header(state);
    text(ctx, 'THE VALLEY, IN YOUR HANDS', 24, 122, 29);
    text(ctx, 'A dashed promise. A solid road.', 1258, 121, 22, C.teal, 700, 'right');
    this.map(state, 20, 143, 898, 589, true);
    panel(ctx, 936, 143, 326, 589);
    strip(ctx, 'THE MAP IS THE SCORE', 936, 143, 326);
    text(ctx, `${connectedPlaces(state.built).length}/${settlements.length} PLACES`, 955, 221, 32);
    text(ctx, `${countBuilt(state)}/${spans.length} SPANS STANDING`, 955, 263, 24);
    text(ctx, `${state.shrunk}% VALLEY SHRUNK`, 955, 304, 24, C.teal);
    const origin = nearestPlace(state.player).place;
    const destination = settlements[state.active ? commissions[state.active.id].destination : state.selected];
    const path = route(state.built, origin.id, destination.id);
    line(ctx, 955, 330, 1243, 330);
    text(ctx, 'YOUR NEXT JOURNEY', 955, 367, 19, C.muted);
    text(ctx, origin.name, 955, 404, 29);
    text(ctx, `→ ${destination.name}`, 955, 441, 29);
    wrap(ctx, Number.isFinite(path.distance) ? `${path.distance.toFixed(1)}km via ${path.edges.length} open spans` : `Build ${missingSpans(state.built, origin.id, destination.id).length} crossings to connect.`, 955, 481, 280, 22, C.red, 30);
    line(ctx, 955, 537, 1000, 537, C.ink, 5); text(ctx, 'Standing / tolls', 1014, 544, 20);
    ctx.setLineDash([6, 5]); line(ctx, 955, 577, 1000, 577, '#7a8a7b', 4); ctx.setLineDash([]); text(ctx, 'Unbuilt / no crossing', 1014, 584, 20);
    line(ctx, 955, 617, 1000, 617, C.red, 5); text(ctx, 'Your route', 1014, 624, 20);
    text(ctx, `${landmarks.length} WONDERS · ${state.unlockedFeats.length}/${feats.length} FEATS`, 955, 662, 20, C.teal);
    this.button('M  RETURN TO THE ROAD', 950, 681, 298, 38, 'map');
    text(ctx, 'Click a named place to pin your next destination. Unbuilt roads are plans, never invisible bridges.', 25, 758, 20);
  }

  title(state) {
    const ctx = this.ctx;
    panel(ctx, 18, 14, 1244, 75, C.ink);
    text(ctx, 'BRIDGEWRIGHT VALE', 39, 60, 34, C.light, 800);
    text(ctx, 'AN OPEN WORLD YOU STITCH TOGETHER', 1238, 58, 23, '#f5d496', 700, 'right');
    // Leave the landscape and crossing exposed instead of a full-page title card.
    panel(ctx, 20, 105, 357, 176);
    text(ctx, 'Every bridge', 39, 148, 36);
    text(ctx, 'you build stays.', 39, 191, 36);
    wrap(ctx, 'The valley shrinks around your routes.', 39, 229, 320, 25, C.teal, 31);
    this.beforeAfter(state, 20, 298, 300);
    panel(ctx, 1010, 105, 252, 169);
    strip(ctx, 'FOUR WAYS TO TRAVEL', 1010, 105, 252);
    text(ctx, 'FOOT / CART', 1027, 171, 26);
    text(ctx, 'BOAT / GLIDER', 1027, 211, 26);
    text(ctx, 'One connected world.', 1027, 251, 20, C.teal);
    panel(ctx, 18, 581, 1244, 160);
    text(ctx, 'HAUL THE LOAD. RAISE THE CROSSING.', 39, 624, 34);
    text(ctx, 'Carry a promise before the long dusk. Your roads turn isolation into a living valley.', 40, 658, 24, C.teal);
    this.button('ENTER THE VALLEY  /  ↵', 40, 679, 428, 45, 'start', true);
    this.button('NEW GAME', 486, 679, 210, 45, 'new');
    text(ctx, 'WASD move · E timber · Q stone', 726, 700, 22);
    text(ctx, 'F travel · G glider · M atlas', 726, 727, 20, C.teal);
    ctx.fillStyle = C.paper; ctx.fillRect(18, 745, 1244, 25);
    text(ctx, 'DRAG TO ORBIT · WHEEL TO ZOOM · THE WORLD REMEMBERS WHAT YOUR HANDS MAKE', 640, 763, 18, C.ink, 800, 'center');
  }

  duskSummary(state) {
    const ctx = this.ctx;
    // The ledger replaces the small goal card, never the bridge or the hero.
    panel(ctx, 18, 297, 286, 233, '#ecd3a1');
    strip(ctx, 'THE LONG DUSK', 18, 297, 286, C.red);
    text(ctx, 'Your roads endure.', 33, 361, 26);
    text(ctx, `${countBuilt(state)} spans standing`, 33, 401, 24);
    text(ctx, `+${state.todayTolls} coins in tolls`, 33, 435, 24, C.teal);
    text(ctx, `${state.delivered} deliveries`, 33, 470, 24);
    wrap(ctx, 'Wind slows timber. Stone holds steady.', 33, 501, 256, 18, C.muted, 23);
  }

  summary(state, won = false) {
    const ctx = this.ctx;
    panel(ctx, 220, 120, 840, 552);
    strip(ctx, won ? 'THE BRIDGEWRIGHT’S LEGACY' : `DAWN / DAY ${state.day}`, 220, 120, 840);
    text(ctx, won ? 'THE VALLEY IS ONE PLACE.' : 'A new day. The same bridges.', 640, 232, 43, C.ink, 800, 'center');
    text(ctx, 'What your hands made yesterday is still there.', 640, 292, 27, C.teal, 700, 'center');
    const values = [[countBuilt(state), 'SPANS'], [`${state.totalTolls}c`, 'TOLLS'], [state.delivered, 'DELIVERIES'], [`${state.shrunk}%`, 'SHRUNK']];
    values.forEach(([value, label], i) => {
      text(ctx, String(value), 330 + i * 207, 402, 46, C.teal, 800, 'center');
      text(ctx, label, 330 + i * 207, 441, 21, C.ink, 800, 'center');
    });
    text(ctx, `${connectedPlaces(state.built).length}/${settlements.length} PLACES CONNECTED · ${state.unlockedFeats.length}/${feats.length} FEATS`, 640, 506, 25, C.ink, 700, 'center');
    const ledger = state.summary;
    text(ctx, ledger?.day ? `LAST DAY · +${ledger.tolls}c TOLLS · ${ledger.delivered} DELIVERIES` : 'The map is your score. Every crossing opens a possibility.', 640, 548, 23, C.muted, 700, 'center');
    this.button(won ? 'KEEP BUILDING / FREE PLAY' : 'CONTINUE TO THE ROAD', 380, 588, 520, 55, 'continue', true);
  }

  draw(state) {
    this.buttons = []; this.mapBounds = null;
    if (state.screen === 'title') this.title(state);
    else if (state.screen === 'map') this.fullMap(state);
    else if (state.screen === 'summary') this.summary(state);
    else if (state.screen === 'results') this.summary(state, true);
    else this.play(state);
    this.footer();
  }
}
