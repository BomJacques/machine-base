// How the house looks: the sky, the kitchen above ground, the earth below, the household things with the mishaps
// that befall them, Professor Quill, the cat and Dennis the orb. Everything upstairs is drawn to one scale: people
// about 1.2 tall under a 2.9 ceiling, so that the machines below tower over them. All from the machine's own state,
// so takes play back the same.
import { TAU } from './geom.js';
import { ITEMS, ITEM_TYPES, FLOWS, RANGE, inletsOf, SOCKET } from './appliances.js';
import { serving, feeds, status } from './houselinks.js';
import { footprint } from './supports.js';

const WOOD = '#b98a55'; const DARKWOOD = '#7a5a36'; const IRON = '#5d6572'; const STEEL = '#8f9bab'; const BRASS = '#d3a03c'; const CREAM = '#efe6cf'; const COPPER = '#c8703f'; const RED = '#cf4a3c';
/** The kitchen's inside: left and right walls, and the height of its ceiling above the floor. */
export const KITCHEN = { x0: -7.5, x1: 7.5, tall: 2.9 };
/** How large people and animals are drawn. */
export const FOLK = 0.62;
const COUNTER = { x0: -4.6, x1: 4.45, top: 0.78 };
const BULB = { x: ITEMS.h_light.x, y: 2.2 };
const QUILL_X = -5.15; const CAT_X = -7.0; const ORB = { x: 4.9, y: 2.38 };

const find = (sim, type) => { for (const P of sim.parts.values()) if (P.part.type === type) return P; return null; };
const bulbLit = (L) => (L && L.h.broken <= 0 && L.h.power >= RANGE.power.min ? Math.min(1.6, L.h.power / 1.2) : 0);
const flat = (p) => p.pal.flat || p.look.style === 'ink' || p.look.style === 'blueprint';
const rnd = (n) => { const v = Math.sin(n * 91.17) * 43758.5453; return v - Math.floor(v); };
/** How long the mishap now happening to a thing has been going on, or Infinity if none is. */
function since(P) {
  const left = Math.max(P.h.broken, P.h.flying);
  if (left <= 0) return Infinity;
  const flying = P.h.flying > 0;
  // what was set running is the shortest of its mishaps of that sort that still covers the time left
  const full = Object.values(ITEMS[P.part.type].over).filter(([what]) => (what === 'plate' || what === 'launch') === flying).map(([, time]) => time).sort((a, b) => a - b).find((time) => time >= left - 0.01) ?? left;
  return Math.max(0, full - left);
}
const freshest = (sim) => ITEM_TYPES.reduce((best, t) => { const P = find(sim, t); return P ? Math.min(best, since(P)) : best; }, Infinity);
/** How the picture jolts when something has just gone off. */
export function shake(sim) {
  const u = freshest(sim); if (u > 0.5) return [0, 0];
  const k = 0.09 * (1 - u / 0.5); return [Math.sin(sim.t * 97) * k, Math.cos(sim.t * 83) * k * 0.7];
}

/** Everything behind the machines: sky, house and earth. */
export function drawHouseBack(p, sim) {
  const { ground: G, width, height: H } = sim.world; const W = width / 2; const c = p.ctx; const plain = flat(p);
  const fill = (col) => p.fill(col);
  // sky
  if (!plain) { const g = c.createLinearGradient(0, H, 0, G); g.addColorStop(0, '#a9cfee'); g.addColorStop(1, '#e4f1f7'); c.fillStyle = g; c.fillRect(-W, G, width, H - G); }
  if (!plain) for (const [x, y, k] of [[-W + 1.7, G + 3.9, 0.8], [W - 2.2, G + 3.7, 0.6], [0.6 - W / 2, G + 4.1, 0.45]]) for (const [dx, r] of [[0, 0.42], [0.42, 0.3], [-0.42, 0.26]]) p.disc(x + dx * k, y, r * k, '#ffffff', null);
  // the earth under the floor, cleared into a workshop
  p.rect(0, (G - 0.15) / 2, width, G - 0.15, plain ? null : '#d9c6a2', 0, null);
  if (!plain) for (let i = 0; i < 70; i++) p.disc(-W + 0.3 + rnd(i + 1) * (width - 0.6), 0.4 + rnd(i + 101) * (G - 1.2), 0.04 + rnd(i + 201) * 0.09, '#c6ae84', null);
  c.save(); c.globalAlpha = 0.35; for (let x = -W + 1; x < W; x += 2) p.line(x, 0, x, G - 0.15, p.pal.line, p.lw * 0.5); c.restore();
  // floor boards and joists, with turf outside the walls
  p.rect(0, G - 0.075, width, 0.15, fill(DARKWOOD), 0);
  for (let x = -W + 0.6; x < W; x += 1.2) p.rect(x, G - 0.22, 0.14, 0.14, fill('#5f4429'), 0.02);
  for (const [a, b] of [[-W, -W + 0.25], [W - 0.25, W]]) p.rect((a + b) / 2, G + 0.06, b - a, 0.16, fill('#6aa56a'), 0.05);
  // the house: a shell with rooms either side still boarded up
  const left = -W + 0.25; const right = W - 0.25; const { x0, x1, tall } = KITCHEN; const top = G + tall; const mid = (left + right) / 2;
  p.rect(mid, (G + top) / 2, right - left, tall, fill('#caa987'), 0);
  p.rect(4.2, top + 0.62, 0.4, 0.8, fill('#8f5a47'), 0.02); p.rect(4.2, top + 1.05, 0.54, 0.12, fill(DARKWOOD), 0.02);
  p.shape([[left - 0.22, top], [mid, H - 0.1], [right + 0.22, top]], fill('#a4503c'));
  for (let i = 1; i < 5; i++) { const y = top + ((H - 0.1 - top) * i) / 5; const half = ((right - left) / 2 + 0.22) * (1 - i / 5); p.line(mid - half, y, mid + half, y, p.pal.line, p.lw * 0.5); }
  for (const [a, b, name] of [[left + 0.08, x0 - 0.08, 'BATH'], [x1 + 0.08, right - 0.08, 'PARLOUR']]) {
    const m = (a + b) / 2; p.rect(m, G + tall / 2, b - a, tall - 0.16, fill('#8d7a68'), 0.03);
    for (const y of [0.55, 1.15, 1.75]) p.shape([[a + 0.06, G + y], [b - 0.06, G + y + 0.24], [b - 0.06, G + y + 0.37], [a + 0.06, G + y + 0.13]], fill(WOOD));
    p.rect(m, G + 2.5, b - a - 0.06, 0.34, fill(CREAM), 0.04); p.text(name, m, G + 2.54, 0.14, p.pal.line, 800, b - a - 0.14); p.text('later', m, G + 2.4, 0.1, p.pal.line, 600);
  }
  // the kitchen
  p.rect((x0 + x1) / 2, G + tall / 2, x1 - x0, tall, fill('#f3e3c3'), 0);
  c.save(); c.globalAlpha = 0.4; for (let x = x0 + 0.3; x < x1; x += 0.42) p.line(x, G + 1.3, x, top - 0.04, plain ? p.pal.line : '#d8b98a', p.lw * 1.2); c.restore();
  for (let i = 0; i < Math.round((x1 - x0) / 0.3); i++) for (let j = 0; j < 2; j++) p.rect(x0 + 0.15 + i * 0.3, G + COUNTER.top + 0.1 + j * 0.19, 0.29, 0.18, fill((i + j) % 2 ? '#bfe0d8' : '#eef6f1'), 0.015, p.pal.line, p.lw * 0.25);
  p.line(x0, top, x1, top, p.pal.line, p.lw * 1.4); for (const x of [x0, x1]) p.line(x, G, x, top, p.pal.line, p.lw * 1.4);
  // window, clock and a shelf of jars
  const wx = -2.65;
  p.rect(wx, G + 1.95, 1.0, 0.8, plain ? null : '#bfe3f5', 0.03); if (!plain) p.disc(wx + 0.25, G + 2.12, 0.11, '#ffe58a', null);
  p.rect(wx, G + 1.95, 1.0, 0.8, null, 0.03, fill(DARKWOOD), 0.07); p.line(wx, G + 1.55, wx, G + 2.35, fill(DARKWOOD), 0.035); p.line(wx - 0.5, G + 1.95, wx + 0.5, G + 1.95, fill(DARKWOOD), 0.035); p.rect(wx, G + 1.52, 1.16, 0.07, fill('#8c6a44'), 0.015);
  p.disc(0.0, G + 2.35, 0.24, fill(CREAM)); p.line(0, G + 2.35, 0, G + 2.51, p.pal.line, p.lw * 1.3); const turn = sim.t * 0.5; p.line(0, G + 2.35, Math.sin(turn) * 0.12, G + 2.35 + Math.cos(turn) * 0.12, p.pal.line, p.lw);
  p.rect(2.3, G + 1.85, 1.2, 0.07, fill('#8c6a44'), 0.015); for (const [x, col, h] of [[1.9, '#8fc0b6', 0.26], [2.25, '#d9b26a', 0.34], [2.62, '#c98a8a', 0.22]]) { p.rect(x, G + 1.89 + h / 2, 0.22, h, fill(col), 0.05); p.rect(x, G + 1.9 + h, 0.16, 0.05, fill(DARKWOOD), 0.01); }
  // the counter the smaller things stand on
  const cm = (COUNTER.x0 + COUNTER.x1) / 2; const cw = COUNTER.x1 - COUNTER.x0;
  p.rect(cm, G + (COUNTER.top - 0.08) / 2, cw, COUNTER.top - 0.08, fill('#3f8f83'), 0.03); p.rect(cm, G + COUNTER.top - 0.04, cw + 0.14, 0.09, fill(WOOD), 0.02);
  for (let x = COUNTER.x0 + 0.38; x < COUNTER.x1 - 0.2; x += 0.76) { p.rect(x, G + 0.34, 0.64, 0.54, null, 0.025, p.pal.line, p.lw * 0.5); p.disc(x + 0.2, G + 0.4, 0.025, fill(BRASS)); }
}

/** A cable or pipe run from the inlet under the floor up to the thing it serves. */
export function riser(p, pts, colour, width) { for (const [col, w] of [[p.pal.line, width + p.lw], [colour, width]]) for (let i = 0; i + 1 < pts.length; i++) p.line(...pts[i], ...pts[i + 1], col, w); }
export const socket = (p, label, w, h, at = 0, room = w - 0.2) => { p.rect(0, 0, w, h, p.fill('#4d5560'), 0.08); p.rect(0, 0, w - 0.1, h - 0.1, null, 0.06, p.fill(BRASS), 0.025); for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const y of [-h / 2 + 0.08, h / 2 - 0.08]) p.disc(x, y, 0.022, p.fill(STEEL), p.pal.line, p.lw * 0.4); if (label) p.text(label, at, h / 2 - 0.15, 0.14, p.pal.flat || p.look.style === 'ink' || p.look.style === 'blueprint' ? p.pal.line : '#fff', 800, room); };

const value = (s, need) => Math.max(0, Math.min(1, s[need] / RANGE[need].full));
/** The socket under the floor: its name, and for each inlet a tag in the colour of what goes in, filling as it arrives. */
function plate(p, P, type) {
  const item = ITEMS[type]; const two = item.needs.length === 2;
  socket(p, item.name.toUpperCase(), SOCKET.w, SOCKET.h, 0, two ? 0.5 : SOCKET.w - 0.2);
  p.rect(0, SOCKET.h / 2 - 0.02, SOCKET.w - 0.3, 0.06, p.fill(item.colour), 0.02);
  for (const q of inletsOf(type)) {
    const f = FLOWS[q.need]; const have = P.h[q.need] >= RANGE[q.need].min; const much = P.h[q.need] > RANGE[q.need].max;
    if (q.need !== 'turn') p.disc(q.x, q.y, 0.14, p.fill(f.colour));
    const x = q.x; const y = -SOCKET.h / 2 - 0.15; const w = two ? 0.76 : 1.0;
    p.rect(x, y, w, 0.22, p.fill(CREAM), 0.06);
    const k = value(P.h, q.need); if (k > 0.02) p.rect(x - w / 2 + (w * k) / 2, y, w * k, 0.2, much ? RED : p.fill(f.colour), 0.05, null);
    p.rect(x, y, w, 0.22, null, 0.06, p.fill(f.colour), 0.035);
    p.text(`${f.short}${have ? ' ✓' : ''}`, x, y, 0.13, p.pal.flat ? p.pal.text : '#1c1c20', 800, w - 0.06);
  }
}
/** The runs from a socket up to its household thing, each in the colour of what it carries. */
function risers(p, P, type, dy, ends, t) {
  inletsOf(type).forEach((q, i) => {
    const f = FLOWS[q.need]; const [tx, ty] = ends[i]; const live = P.h[q.need] >= RANGE[q.need].min;
    riser(p, [[q.x, q.need === 'turn' ? 0.27 : 0.16], [q.x * 0.5, dy - 0.2], [tx, dy], [tx, ty]], p.fill(f.colour), 0.06);
    if (live) for (let u = (t * 0.8) % 0.3; u < ty - dy - 0.04; u += 0.3) p.disc(tx, dy + u, 0.022, '#ffffff', p.pal.line, p.lw * 0.3);
  });
}
const puffs = (p, t, x, y, rise, size, colour, n = 6, strength = 0.6) => { if (!p.look.effects) return; for (let i = 0; i < n; i++) { const u = (t * 0.7 + i / n) % 1; p.ctx.globalAlpha = (1 - u) * strength; p.disc(x + Math.sin(i * 3.1 + u * 5) * size * 2 * u, y + u * rise, size * 0.6 + u * size * 1.6, colour, null); p.ctx.globalAlpha = 1; } };
const burst = (p, x, y, k, word) => { const pts = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; const r = (i % 2 ? 0.34 : 0.8) * (0.6 + k); pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8]); } p.ctx.save(); p.ctx.globalAlpha = Math.max(0, 1 - k); p.shape(pts, '#ffb02e'); p.text(word, x, y, 0.3, '#7a1f10', 900); p.ctx.restore(); };
const slice = (p, x, y, w, colour, turn = 0) => { p.ctx.save(); p.ctx.translate(x, y); p.ctx.rotate(turn); p.rect(0, 0, w, w * 0.8, colour, w * 0.25); p.rect(0, 0, w * 0.68, w * 0.52, null, w * 0.15, p.pal.line, p.lw * 0.4); p.ctx.restore(); };

/** Each thing upstairs, drawn from the middle of its socket; dy is how far above that the floor is. */
const THINGS = {
  h_light(p, P, { dy, t }) {
    const h = P.h; const lit = bulbLit(P); const dead = h.broken > 0; const by = dy + BULB.y; const roof = dy + KITCHEN.tall;
    riser(p, [[0, 0.16], [0.34, dy - 0.2], [0.34, roof - 0.05], [0, roof - 0.05]], p.fill(FLOWS.power.colour), 0.05);
    if (lit) for (let u = (t * 0.8) % 0.3; u < roof - dy - 0.1; u += 0.3) p.disc(0.34, dy + u, 0.02, '#fff7b0', p.pal.line, p.lw * 0.3);
    p.rect(0.34, dy + 1.25, 0.17, 0.25, p.fill(CREAM), 0.035); p.rect(0.34, dy + (lit ? 1.3 : 1.2), 0.05, 0.09, p.fill(IRON), 0.015);
    p.line(0, roof, 0, by + 0.17, p.pal.line, p.lw * 1.4); p.rect(0, by + 0.15, 0.13, 0.13, p.fill(IRON), 0.02);
    if (dead) {
      p.shape([[-0.1, by + 0.09], [-0.07, by - 0.03], [-0.02, by + 0.05], [0.035, by - 0.05], [0.1, by + 0.09]], p.fill('#dfe7ea'));
      const u = 6 - h.broken; if (u < 1 && p.look.effects) for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; const r = 0.15 + u * 1.2; p.line(Math.cos(a) * r, by + Math.sin(a) * r, Math.cos(a) * (r + 0.13), by + Math.sin(a) * (r + 0.13), '#ffb02e', p.lw * 1.4); }
    } else { p.disc(0, by, 0.14, lit ? '#fff1b0' : p.fill('#c9d3d8')); p.line(-0.05, by, 0.05, by, p.pal.line, p.lw * 0.7); }
  },
  h_micro(p, P, { dy, t, bodies }) {
    const h = P.h; const dead = h.broken > 0; const cooking = P.active; const turn = bodies.drive.a; const base = dy + COUNTER.top; const y = base + 0.34;
    risers(p, P, 'h_micro', dy, [[-0.28, base], [0.28, base]], t);
    p.rect(0, y, 1.08, 0.66, p.fill(dead ? '#8a8078' : '#e5e0d2'), 0.07);
    p.rect(-0.15, y, 0.68, 0.5, dead ? '#2a211c' : cooking ? '#ffe3a1' : p.fill('#59616d'), 0.04);
    if (h.flying <= 0 && !dead) {
      const w = 0.27 * (0.35 + 0.65 * Math.abs(Math.cos(turn)));
      p.ctx.beginPath(); p.ctx.ellipse(-0.15, y - 0.13, 0.28, 0.05, 0, 0, TAU); p.finish(p.fill('#cfe7ee'));
      p.shape([[-0.15 - w * 0.62, y - 0.11], [-0.15 + w * 0.62, y - 0.11], [-0.15 + w * 0.3, y + 0.01], [-0.15 - w * 0.3, y + 0.01]], p.fill(h.char > 0.2 ? '#2e2420' : h.flash > 0 ? '#d9883d' : '#d9b26a'));
      p.disc(-0.15 + Math.sin(turn) * 0.19, y - 0.12, 0.02, p.fill(RED), p.pal.line, p.lw * 0.4);
    }
    p.rect(-0.15, y, 0.68, 0.5, null, 0.04, p.pal.line, p.lw * 1.4);
    if (dead) { p.ctx.save(); p.ctx.translate(-0.52, y - 0.22); p.ctx.rotate(0.8); p.rect(-0.18, 0.16, 0.38, 0.32, p.fill('#b9b2a4'), 0.03); p.ctx.restore(); }
    p.rect(0.37, y + 0.18, 0.23, 0.13, '#20352c', 0.015); p.text(dead ? 'ERR' : h.flash > 0 ? 'DING' : cooking ? `${Math.round(h.cook * 100)}%` : '0:00', 0.37, y + 0.18, 0.075, '#8ff0b0', 800, 0.21);
    for (const [oy, v] of [[0, h.heat / 3], [-0.17, h.turn / 100]]) { p.disc(0.37, y + oy - 0.01, 0.065, p.fill(CREAM)); const a = Math.PI * 1.25 - Math.min(1, v) * Math.PI * 1.5; p.line(0.37, y + oy - 0.01, 0.37 + Math.cos(a) * 0.05, y + oy - 0.01 + Math.sin(a) * 0.05, p.pal.accent, p.lw); }
    if (h.flying > 0) { const u = (5 - h.flying) * 0.85; if (u < 2.2) { p.ctx.save(); p.ctx.translate(-0.15 - u * 1.3, y + u * 1.1 - u * u * 0.75); p.ctx.rotate(u * 8); p.ctx.beginPath(); p.ctx.ellipse(0, 0, 0.24, 0.07, 0, 0, TAU); p.finish(p.fill('#cfe7ee')); p.disc(0.03, 0.06, 0.07, p.fill('#d9b26a')); p.ctx.restore(); } }
    if (dead || h.char > 0.15 || (cooking && h.heat > RANGE.heat.good)) puffs(p, t, -0.15, y + 0.3, dead ? 1.4 : 1.0, 0.09, dead ? '#3d3833' : '#8d857c', 8, dead ? 0.8 : 0.5);
    if (dead && h.broken > 6) burst(p, -0.1, y, 7 - h.broken, 'BANG');
    if (h.flash > 0 && !dead) p.text('DING!', 0, y + 0.55 + (4 - h.flash) * 0.04, 0.22, p.pal.accent, 900);
  },
  h_toaster(p, P, { dy, t, bodies }) {
    const h = P.h; const dead = h.broken > 0; const on = P.active; const base = dy + COUNTER.top; const y = base + 0.22;
    risers(p, P, 'h_toaster', dy, [[-0.17, base], [0.17, base]], t);
    const up = h.flash > 0 ? Math.min(0.22, (4 - h.flash) * 1.4) : on ? 0 : 0.07;
    if (h.flying <= 0 && !dead) for (const x of [-0.14, 0.14]) slice(p, x, y + 0.16 + up, 0.22, p.fill(h.flash > 0 ? '#b9772f' : '#e7c27a'));
    p.rect(0, y, 0.66, 0.4, p.fill(dead ? '#7d756c' : '#c9d1da'), 0.14);
    for (const x of [-0.14, 0.14]) p.rect(x, y + 0.2, 0.2, 0.045, h.power >= RANGE.power.min && !dead ? '#ff7a2a' : p.fill(IRON), 0.015);
    const lever = y + 0.07 - (on ? 0.13 : 0); p.line(0.36, y - 0.12, 0.36, y + 0.12, p.pal.line, p.lw * 1.4); p.rect(0.38, lever, 0.1, 0.055, p.fill(RED), 0.015);
    p.ctx.save(); p.ctx.translate(-0.17, y - 0.06); p.ctx.rotate(bodies.drive.a); p.disc(0, 0, 0.07, p.fill(BRASS)); p.line(-0.06, 0, 0.06, 0, p.pal.line, p.lw); p.ctx.restore();
    p.disc(0.12, y - 0.07, 0.04, on ? '#4fdc70' : p.fill(IRON));
    if (h.flying > 0) { const u = Math.min(1, (5 - h.flying) * 1.6); for (const [x, d] of [[-0.14, -0.5], [0.14, 0.35]]) slice(p, x + d * u, y + 0.2 + (dy + KITCHEN.tall - y - 0.3) * Math.sin((u * Math.PI) / 2), 0.22, p.fill('#c98b3c'), u * (d < 0 ? 5 : -4)); if (u < 0.5) burst(p, 0, y + 0.5, u, 'TWANG'); }
    if (dead) { puffs(p, t, 0, y + 0.24, 1.5, 0.1, '#2e2a27', 9, 0.85); if (h.broken > 3 && p.look.effects) for (let i = 0; i < 4; i++) { const x = -0.22 + i * 0.15; const f = 0.16 + Math.abs(Math.sin(t * 13 + i * 2)) * 0.2; p.shape([[x - 0.07, y + 0.18], [x, y + 0.18 + f], [x + 0.07, y + 0.18]], i % 2 ? '#ffb02e' : '#ff6a2a', null); } }
    if (h.flash > 0 && !dead) p.text('POP!', 0, y + 0.7, 0.2, p.pal.accent, 900);
  },
  h_kettle(p, P, { dy, t }) {
    const h = P.h; const dead = h.broken > 0; const base = dy + COUNTER.top; const y = base + 0.24;
    risers(p, P, 'h_kettle', dy, [[-0.16, base], [0.16, base]], t);
    const jig = h.heat >= RANGE.heat.min && !dead ? Math.sin(t * 31) * 0.008 * Math.min(2, h.heat) : 0;
    p.rect(0, base + 0.03, 0.56, 0.06, p.fill(h.heat >= RANGE.heat.min ? '#ff8a3d' : IRON), 0.015);
    p.ctx.save(); p.ctx.translate(jig, 0);
    p.ctx.beginPath(); p.ctx.arc(0, y + 0.13, 0.19, 0.25, Math.PI - 0.25); p.finish(null, p.pal.line, p.lw * 2.8);
    p.shape([[0.19, y - 0.02], [0.42, y + 0.17], [0.38, y + 0.2], [0.15, y + 0.08]], p.fill(COPPER));
    p.shape([[-0.25, base + 0.06], [0.25, base + 0.06], [0.2, y + 0.12], [0, y + 0.18], [-0.2, y + 0.12]], p.fill(dead ? '#8a6a55' : COPPER));
    p.disc(0, y + 0.2, 0.035, p.fill(DARKWOOD)); p.disc(-0.08, y - 0.03, 0.05, h.power >= RANGE.power.min && !dead ? '#4fdc70' : p.fill(IRON));
    p.ctx.restore();
    if (h.heat >= RANGE.heat.min && !dead) puffs(p, t, 0.43, y + 0.2, 0.4 + Math.min(1.2, h.cook), 0.05, '#ffffff', 6, 0.75);
    if (h.flash > 0 && !dead) p.text('TWEEE!', 0.1, y + 0.75, 0.2, p.pal.accent, 900);
    if (dead && h.broken > 2) {
      const zap = h.power > RANGE.power.max * 0.9;
      if (zap && p.look.effects) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.floor(t * 14); const pts = [[0, y], [Math.cos(a) * 0.3, y + Math.sin(a) * 0.3 + 0.08], [Math.cos(a + 0.3) * 0.45, y + Math.sin(a + 0.3) * 0.45], [Math.cos(a) * 0.7, y + Math.sin(a) * 0.7]]; for (let k = 0; k < 3; k++) p.line(...pts[k], ...pts[k + 1], '#ffe14a', p.lw * 2); }
      if (!zap) { const top = dy + KITCHEN.tall - 0.05; p.ctx.save(); p.ctx.globalAlpha = 0.85; p.shape([[-0.07, y + 0.15], [0.07, y + 0.15], [0.2 + Math.sin(t * 23) * 0.06, top], [-0.2 + Math.cos(t * 19) * 0.06, top]], '#7fc4f0', null); p.ctx.restore(); for (let i = 0; i < 16; i++) { const u = (t * 1.4 + i / 16) % 1; p.disc((rnd(i + 5) - 0.5) * 1.6 * u, top - u * u * 1.7, 0.035, '#7fc4f0', p.pal.line, p.lw * 0.3); } }
    }
  },
  h_sink(p, P, { dy, t }) {
    const h = P.h; const base = dy + COUNTER.top; const flowing = h.water >= RANGE.water.min;
    risers(p, P, 'h_sink', dy, [[0, base - 0.36]], t);
    p.rect(0, base - 0.13, 1.0, 0.3, p.fill('#e9eef2'), 0.09);
    const fillTo = h.flash > 0 || h.broken > 0 ? 1 : h.cook; if (fillTo > 0.02) p.rect(0, base - 0.27 + 0.12 * fillTo, 0.9, 0.24 * fillTo, p.pal.flat ? p.pal.paper : '#7fc4f0', 0.04, null);
    p.rect(0, base - 0.13, 1.0, 0.3, null, 0.09); p.rect(0, base + 0.02, 1.1, 0.05, p.fill(STEEL), 0.02);
    p.line(0.28, base, 0.28, base + 0.42, p.pal.line, p.lw * 3.6); p.line(0.28, base, 0.28, base + 0.42, p.fill(STEEL), p.lw * 2); p.line(0.28, base + 0.42, 0.02, base + 0.42, p.pal.line, p.lw * 3.6); p.line(0.28, base + 0.42, 0.02, base + 0.42, p.fill(STEEL), p.lw * 2); p.disc(0.28, base + 0.46, 0.045, p.fill(RED));
    if (flowing) { const w = 0.035 + Math.min(0.2, h.water * 0.04); p.ctx.save(); p.ctx.globalAlpha = 0.85; p.rect(0.02 + Math.sin(t * 40) * 0.006, base + 0.2, w, 0.42, '#7fc4f0', w / 2, null); p.ctx.restore(); if (p.look.effects) for (let i = 0; i < 6; i++) { const u = (t * 2 + i / 6) % 1; p.disc((i % 2 ? 1 : -1) * u * 0.3, base + 0.04 + Math.sin(u * Math.PI) * 0.1, 0.022, '#d6ecff', p.pal.line, p.lw * 0.25); } }
    if (h.flash > 0) { for (let i = 0; i < 3; i++) p.disc(-0.3 + i * 0.16, base + 0.08 + (i % 2) * 0.07, 0.07, '#ffffff', p.pal.line, p.lw * 0.5); p.text('SPARKLE!', -0.05, base + 0.75, 0.18, p.pal.accent, 900); }
  },
  h_fridge(p, P, { dy, t, bodies }) {
    const h = P.h; const iced = h.broken > 0 && h.cold > RANGE.cold.max * 0.8; const walking = h.broken > 0 && !iced;
    risers(p, P, 'h_fridge', dy, [[-0.26, dy + 0.1], [0.26, dy + 0.1]], t);
    p.ctx.save();
    if (walking) { const k = Math.min(1, (5 - h.broken) / 1.2, h.broken / 1.2); p.ctx.translate(-0.55 * k, Math.abs(Math.sin(t * 16)) * 0.09); p.ctx.rotate(Math.sin(t * 16) * 0.09); }
    const y = dy + 0.94;
    for (const x of [-0.32, 0.32]) p.rect(x, dy + 0.04 + (walking ? Math.max(0, Math.sin(t * 16 + x * 10)) * 0.08 : 0), 0.14, 0.09, p.fill(IRON), 0.02);
    p.rect(0, y, 0.95, 1.72, p.fill('#eef3f0'), 0.12); p.line(-0.475, y + 0.34, 0.475, y + 0.34, p.pal.line, p.lw * 1.2);
    p.rect(0.32, y + 0.58, 0.07, 0.3, p.fill(STEEL), 0.03); p.rect(0.32, y - 0.05, 0.07, 0.5, p.fill(STEEL), 0.03);
    p.rect(-0.14, y + 0.62, 0.34, 0.16, '#20352c', 0.02); p.text(h.broken > 0 ? '!!' : h.flash > 0 ? 'COLD' : h.cold >= RANGE.cold.min ? `${Math.round(18 - h.cook * 14)}°` : '18°', -0.14, y + 0.62, 0.1, '#8ff0b0', 800, 0.3);
    p.disc(-0.24, y + 0.06, 0.05, p.fill(RED)); p.rect(-0.02, y - 0.12, 0.2, 0.16, p.fill('#ffd15c'), 0.01);
    p.ctx.save(); p.ctx.translate(-0.2, y - 0.6); p.disc(0, 0, 0.17, p.fill('#59616d')); p.ctx.rotate(bodies.drive.a); for (let i = 0; i < 4; i++) { p.ctx.rotate(TAU / 4); p.shape([[0, 0], [0.14, 0.02], [0.09, 0.1]], p.fill(STEEL), p.pal.line, p.lw * 0.4); } p.ctx.restore();
    p.ctx.restore();
    if (h.cold >= RANGE.cold.min && h.broken <= 0) puffs(p, t, 0.1, y - 0.8, -0.2, 0.09, '#dff6ff', 6, 0.7);
    if (iced) { const k = Math.min(1, (7 - h.broken) * 2.4); p.ctx.save(); p.ctx.globalAlpha = 0.72; p.shape([[-0.8 * k, dy], [-0.66 * k, dy + 1.1 * k], [-0.34, dy + 2.15 * k], [0.05, dy + 1.75 * k], [0.4, dy + 2.3 * k], [0.62 * k, dy + 1.2 * k], [0.74 * k, dy]], '#bfe9ff'); p.ctx.restore(); for (const [x, ly] of [[-0.45, 1.2], [0.25, 1.5], [0, 0.7]]) p.line(x, dy + ly * k, x + 0.12, dy + (ly + 0.25) * k, '#ffffff', p.lw * 1.6); if (7 - h.broken < 0.7) burst(p, 0, y, 7 - h.broken, 'KRRK'); }
    if (h.flash > 0 && h.broken <= 0) p.text('BRRR!', -0.05, y + 1.08, 0.2, p.pal.accent, 900);
    if (h.wrong && h.cold < 0.05 && h.broken <= 0) { p.ctx.save(); p.ctx.globalAlpha = 0.7; p.rect(-0.1, dy + 0.02, 1.2, 0.04, '#7fc4f0', 0.02, null); p.ctx.restore(); }
  },
};

export function houseArt() {
  return Object.fromEntries(ITEM_TYPES.map((type) => [type, (p, s, { home, sim }) => {
    home(() => { const dy = sim.world.ground - s.part.y; THINGS[type](p, s.P, { dy, t: sim.t, bodies: s.bodies }); plate(p, s.P, type); });
  }]));
}

/** Professor Quill, standing with feet at (x, y): wild hair, goggles, a long striped dressing gown. Drawn full size. */
export function quill(p, x, y, t, mood, soot = 0) {
  const c = p.ctx; const bob = Math.sin(t * 1.7) * 0.02; const gown = '#8e5aa8';
  c.save(); c.translate(x, y);
  for (const dx of [-0.17, 0.17]) p.rect(dx, 0.07, 0.3, 0.14, p.fill(RED), 0.07);
  p.shape([[-0.42, 0.12], [0.42, 0.12], [0.24, 1.18 + bob], [-0.24, 1.18 + bob]], p.fill(gown));
  for (const dx of [-0.22, 0, 0.22]) p.line(dx * 1.5, 0.15, dx * 0.8, 1.1 + bob, p.fill('#c99bd8'), 0.045);
  p.rect(0, 0.62, 0.66, 0.1, p.fill(BRASS), 0.04);
  const hand = mood === 'shock' ? 1.55 : 0.78 + Math.sin(t * 2.3) * 0.04;
  p.line(-0.22, 1.0 + bob, -0.55, mood === 'shock' ? 1.55 : 0.72, p.fill(gown), 0.14); p.line(0.22, 1.0 + bob, 0.55, hand, p.fill(gown), 0.14);
  p.disc(-0.55, mood === 'shock' ? 1.57 : 0.7, 0.08, p.fill('#e5b48d')); p.disc(0.55, hand, 0.08, p.fill('#e5b48d'));
  if (mood !== 'shock') p.rect(0.66, hand + 0.07, 0.17, 0.16, p.fill(CREAM), 0.03);
  const hy = 1.48 + bob;
  for (let i = 0; i < 9; i++) { const a = -0.4 + (i / 8) * (Math.PI + 0.8); const r = 0.36 + (i % 2) * 0.1 + (mood === 'shock' ? 0.09 : 0); p.disc(Math.cos(a) * r * 0.85, hy + Math.sin(a) * r * 0.75, 0.13, p.fill(soot > 1 ? '#8b8b93' : '#e8e8ee')); }
  p.disc(0, hy, 0.3, p.fill('#e5b48d'));
  if (soot) { c.save(); c.globalAlpha = Math.min(0.8, 0.3 + soot * 0.15); for (const [dx, dy, r] of [[-0.16, -0.12, 0.1], [0.14, 0.17, 0.08], [0.17, -0.14, 0.07]]) p.disc(dx, hy + dy, r, '#2e2a27', null); c.restore(); }
  for (const dx of [-0.12, 0.12]) { p.disc(dx, hy + 0.04, 0.11, p.fill(BRASS)); p.disc(dx, hy + 0.04, 0.075, '#dff3fa'); p.disc(dx, hy + 0.04, mood === 'shock' ? 0.045 : 0.022, '#1c1c20', null); }
  p.line(-0.02, hy + 0.04, 0.02, hy + 0.04, p.pal.line, p.lw * 1.4);
  if (mood === 'shock') p.disc(0, hy - 0.15, 0.065, '#5a2a22'); else { c.beginPath(); c.arc(0, hy - 0.08, 0.09, Math.PI * (mood === 'happy' ? 1.1 : 1.3), Math.PI * (mood === 'happy' ? 1.9 : 1.7)); p.finish(null, p.pal.line, p.lw * 1.3); }
  c.restore();
}

/** The kitchen cat: dozes until something goes off, then leaps with every hair on end. u is seconds since the bang. */
export function kitten(p, x, y, t, u) {
  const c = p.ctx; const up = u < 1.4; const jump = up ? Math.sin((u / 1.4) * Math.PI) * 1.1 : 0; const coat = p.fill('#d9883d');
  c.save(); c.translate(x, y + jump);
  if (up) for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; p.line(Math.cos(a) * 0.22, 0.2 + Math.sin(a) * 0.13, Math.cos(a) * 0.34, 0.2 + Math.sin(a) * 0.23, p.pal.line, p.lw); }
  for (const [col, w] of [[p.pal.line, 0.08 + p.lw], [coat, 0.08]]) { c.beginPath(); c.moveTo(0.18, 0.14); c.quadraticCurveTo(0.42, 0.14, 0.36, up ? 0.55 : 0.22 + Math.sin(t * 1.4) * 0.05); p.finish(null, col, w); }
  c.beginPath(); c.ellipse(0, 0.16, 0.24, up ? 0.15 : 0.13, 0, 0, TAU); p.finish(coat);
  const hx = -0.18; const hy = up ? 0.33 : 0.18;
  for (const d of [-1, 1]) p.shape([[hx + d * 0.12, hy + 0.03], [hx + d * 0.09, hy + 0.19], [hx + d * 0.02, hy + 0.09]], coat);
  p.disc(hx, hy, 0.12, coat); for (const d of [-0.045, 0.045]) { if (up) { p.disc(hx + d, hy + 0.015, 0.03, '#e9d24a'); p.disc(hx + d, hy + 0.015, 0.011, '#111111', null); } else p.line(hx + d - 0.022, hy + 0.01, hx + d + 0.022, hy + 0.01, p.pal.line, p.lw * 0.8); }
  if (up) p.text('!!', 0.05, 0.7, 0.24, p.pal.accent, 900);
  c.restore();
}

/** Dennis: a floating orb with opinions. */
export function dennis(p, x, y, t) {
  const c = p.ctx;
  if (!p.pal.flat) { const g = c.createRadialGradient(x, y, 0.1, x, y, 0.95); g.addColorStop(0, 'rgba(120,235,255,.55)'); g.addColorStop(1, 'rgba(120,235,255,0)'); p.disc(x, y, 0.95, g, null); }
  p.disc(x, y, 0.34, p.fill('#6fdcf0')); p.disc(x - 0.11, y + 0.13, 0.08, 'rgba(255,255,255,.8)', null);
  const blink = (t % 4.2) > 4.05; for (const dx of [-0.11, 0.11]) { if (blink) p.line(x + dx - 0.05, y, x + dx + 0.05, y, p.pal.line, p.lw * 1.2); else { p.disc(x + dx, y + 0.01, 0.05, '#10323c', null); p.disc(x + dx + 0.015, y + 0.03, 0.016, '#fff', null); } }
  c.beginPath(); c.arc(x, y - 0.08, 0.09, Math.PI * 1.15, Math.PI * 1.85); p.finish(null, p.pal.line, p.lw * 1.1);
  c.save(); c.translate(x, y); c.rotate(Math.sin(t * 0.8) * 0.25); c.beginPath(); c.ellipse(0, 0, 0.55, 0.13, 0, 0.15, Math.PI - 0.15); p.finish(null, p.fill(BRASS), p.lw * 1.6); c.restore();
}
const scaled = (p, x, y, k, fn) => { p.ctx.save(); p.ctx.translate(x, y); p.ctx.scale(k, k); fn(); p.ctx.restore(); };

/** What mishaps leave behind: scorch marks, broken crockery, toast on the ceiling, puddles and ice. They stay until Reset. */
function leftovers(p, sim) {
  const G = sim.world.ground; const top = G + KITCHEN.tall; const mess = (t) => find(sim, t)?.h.mess || 0; const x = (t) => ITEMS[t].x; const c = p.ctx;
  const scorch = (cx, cy, k) => { c.save(); for (let i = 0; i < 9; i++) { c.globalAlpha = 0.16 * Math.min(1, k); p.disc(cx + (rnd(i + cx) - 0.5) * 0.9, cy + (rnd(i + 31) - 0.3) * 0.8, 0.12 + rnd(i + 62) * 0.22, '#1f1a16', null); } c.restore(); };
  const shards = (cx, n, colour) => { for (let i = 0; i < Math.min(14, n * 5); i++) { const px = cx + (rnd(i * 3 + cx) - 0.5) * 1.5; const a = rnd(i * 7 + 2) * TAU; p.shape([[px + Math.cos(a) * 0.09, G + 0.04 + Math.abs(Math.sin(a)) * 0.03], [px + Math.cos(a + 2.3) * 0.07, G + 0.02], [px + Math.cos(a + 4) * 0.06, G + 0.07]], colour); } };
  const puddle = (cx, k) => { c.save(); c.globalAlpha = 0.65; c.beginPath(); c.ellipse(cx, G + 0.025, 0.4 + Math.min(1.2, k * 0.4), 0.035, 0, 0, TAU); p.finish('#6fb6d9', p.pal.line, p.lw * 0.4); c.restore(); };
  if (mess('h_light')) shards(x('h_light'), mess('h_light'), p.fill('#dfe7ea'));
  if (mess('h_micro')) { scorch(x('h_micro'), G + 1.65, mess('h_micro')); shards(x('h_micro') - 1.2, mess('h_micro'), p.fill('#cfe7ee')); }
  if (mess('h_toaster')) { scorch(x('h_toaster'), top - 0.3, mess('h_toaster') * 0.7); const T = find(sim, 'h_toaster'); if (T.h.flying <= 0) { slice(p, x('h_toaster') - 0.62, top - 0.11, 0.22, p.fill('#8a5a2c'), 0.3); slice(p, x('h_toaster') + 0.48, top - 0.1, 0.22, p.fill('#8a5a2c'), -0.2); } }
  if (mess('h_kettle')) puddle(x('h_kettle'), mess('h_kettle'));
  if (mess('h_sink')) puddle(x('h_sink') - 0.4, mess('h_sink') + 1);
  if (mess('h_fridge')) { puddle(x('h_fridge') - 0.5, mess('h_fridge')); shards(x('h_fridge') - 0.7, 1, '#bfe9ff'); }
}

/** A flooded kitchen: the water comes up while the sink is overwhelmed, and drains as it recovers. */
function flood(p, sim) {
  const P = find(sim, 'h_sink'); if (!P || P.h.broken <= 0) return;
  const G = sim.world.ground; const depth = 0.55 * Math.min(1, (8 - P.h.broken) / 1.5, P.h.broken / 2); const { x0, x1 } = KITCHEN; const c = p.ctx;
  const pts = [[x0, G]]; for (let i = 0; i <= 40; i++) { const x = x0 + ((x1 - x0) * i) / 40; pts.push([x, G + depth + Math.sin(sim.t * 4 + i * 0.9) * 0.035]); } pts.push([x1, G]);
  c.save(); c.globalAlpha = 0.62; p.shape(pts, p.pal.flat ? p.pal.line : '#4fa8de', null); c.restore();
  const dx = -1.5 + Math.sin(sim.t * 0.7) * 3; const dy = G + depth + Math.sin(sim.t * 4 + dx) * 0.035; p.disc(dx, dy + 0.1, 0.13, p.fill('#ffd23f')); p.disc(dx + 0.13, dy + 0.24, 0.09, p.fill('#ffd23f')); p.shape([[dx + 0.2, dy + 0.25], [dx + 0.31, dy + 0.22], [dx + 0.2, dy + 0.2]], p.fill('#e07a2a'));
}

/** Rings the machines in the colour of each thing they work for, names them, and shows whether they are doing their job. */
function colourCode(p, sim) {
  const by = serving(sim.doc); const groups = new Map();
  const root = new Map(sim.doc.parts.map((q) => [q.id, q.id])); const top = (id) => { while (root.get(id) !== id) id = root.get(id); return id; };
  for (const j of sim.couplings) root.set(top(j.b), top(j.a));
  for (const q of sim.doc.parts) { if (!by.has(q.id)) continue; const key = top(q.id); if (!groups.has(key)) groups.set(key, { parts: [], items: new Set() }); const g = groups.get(key); g.parts.push(q); for (const t of by.get(q.id)) g.items.add(t); }
  for (const g of groups.values()) {
    const boxes = g.parts.map(footprint); const x0 = Math.min(...boxes.map((b) => b.x0)); const x1 = Math.max(...boxes.map((b) => b.x1)); const y0 = Math.min(...boxes.map((b) => b.y0)); const y1 = Math.max(...boxes.map((b) => b.y1));
    const items = ITEM_TYPES.filter((t) => g.items.has(t));
    items.forEach((t, i) => { const o = 0.03 + i * 0.065; p.rect((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0 + o * 2, y1 - y0 + o * 2, null, 0.08 + o, p.fill(ITEMS[t].colour), 0.05); });
    let tx = x0 + 0.04; let ty = y1 + 0.13 + (items.length - 1) * 0.065;
    for (const t of items) { const w = 0.14 + ITEMS[t].name.length * 0.082; if (tx + w > Math.max(x1 + 0.3, x0 + 1.9)) { tx = x0 + 0.04; ty += 0.22; } p.rect(tx + w / 2, ty, w, 0.2, p.fill(ITEMS[t].colour), 0.05); p.text(ITEMS[t].name, tx + w / 2, ty, 0.13, p.pal.flat ? p.pal.text : '#ffffff', 800, w - 0.06); tx += w + 0.05; }
  }
  if (sim.t < 0.05) return;
  for (const q of sim.doc.parts) { const P = sim.parts.get(q.id); if (!P || P.h) continue; const s = status(P); if (!s) continue; const b = footprint(q); p.disc(b.x1 - 0.14, b.y1 - 0.14, 0.085, s === 'on' ? '#37d05a' : '#ffb21f'); }
}

// the pointer breathes even while the machine stands still, on screen only
const breathing = () => (typeof performance !== 'undefined' ? (Math.sin(performance.now() / 260) + 1) / 2 : 0.5);

/** Points at what the present job still needs. */
function guideTo(p, sim, type) {
  const item = sim.doc.parts.find((q) => q.type === type); if (!item) return;
  const c = p.ctx; const beat = sim.t > 0.05 ? (Math.sin(sim.t * 5) + 1) / 2 : breathing(); const col = p.fill(ITEMS[type].colour);
  c.save(); c.setLineDash([0.14, 0.09]); p.rect(item.x, item.y - 0.12, SOCKET.w + 0.22 + beat * 0.1, SOCKET.h + 0.55 + beat * 0.1, null, 0.14, col, 0.07); c.restore();
  const missing = ITEMS[type].needs.filter((need) => !feeds(sim.doc, item, need).length);
  if (!missing.length) return;
  const y = item.y - 1.22 - beat * 0.08;
  p.shape([[item.x, y + 0.42], [item.x - 0.17, y + 0.2], [item.x + 0.17, y + 0.2]], col);
  missing.forEach((need, i) => { const text = `NEEDS ${FLOWS[need].short.toUpperCase()}`; const yy = y - i * 0.34; p.rect(item.x, yy, 1.55, 0.3, p.fill(FLOWS[need].colour), 0.08); p.text(text, item.x, yy, 0.17, p.pal.flat ? p.pal.text : '#ffffff', 900, 1.45); });
}

/** Over the machines: the people, the mess, the dark of an unlit kitchen, the colour coding, the pointer and Dennis. */
export function drawHouseFront(p, sim, guide = null) {
  const G = sim.world.ground; const c = p.ctx; const L = find(sim, 'h_light'); const lit = bulbLit(L); const bang = freshest(sim);
  const done = ITEM_TYPES.some((t) => t !== 'h_light' && find(sim, t)?.h.flash > 0);
  const soot = (find(sim, 'h_micro')?.h.mess || 0) + (find(sim, 'h_toaster')?.h.mess || 0);
  leftovers(p, sim);
  scaled(p, QUILL_X, G, FOLK, () => quill(p, 0, 0, sim.t, bang < 2.5 ? 'shock' : lit || done ? 'happy' : 'plain', soot));
  kitten(p, CAT_X, G, sim.t, bang);
  flood(p, sim);
  if (!p.pal.flat && p.look.style !== 'ink') {
    const { x0, x1, tall } = KITCHEN;
    const gloom = Math.max(0, 0.58 - lit * 0.9); if (gloom > 0.01) { c.fillStyle = `rgba(16,18,52,${gloom})`; c.fillRect(x0, G, x1 - x0, tall); }
    if (lit > 0) { c.save(); c.globalCompositeOperation = 'lighter'; const by = G + BULB.y; const g = c.createRadialGradient(BULB.x, by, 0.05, BULB.x, by, 1.0 + lit * 2.4); g.addColorStop(0, `rgba(255,214,120,${0.5 * Math.min(1, lit)})`); g.addColorStop(1, 'rgba(255,214,120,0)'); c.fillStyle = g; c.fillRect(x0, G, x1 - x0, tall); c.restore(); }
  }
  if (p.look.flow !== false) colourCode(p, sim);
  if (guide) guideTo(p, sim, guide);
  scaled(p, ORB.x + Math.sin(sim.t * 0.6) * 0.3, G + ORB.y + Math.sin(sim.t * 1.9) * 0.09, FOLK, () => dennis(p, 0, 0, sim.t));
}

/** Where each household thing is drawn upstairs, for tapping: { x0, x1, y0, y1 }. */
export function itemBox(world, type) {
  const G = world.ground; const x = ITEMS[type].x;
  const [w, y0, y1] = { h_light: [0.8, 1.75, KITCHEN.tall], h_kettle: [0.9, 0.74, 1.55], h_micro: [1.2, 0.74, 1.55], h_toaster: [0.9, 0.74, 1.5], h_sink: [1.2, 0.5, 1.35], h_fridge: [1.1, 0, 1.85] }[type];
  return { x0: x - w / 2, x1: x + w / 2, y0: G + y0, y1: G + y1 };
}
