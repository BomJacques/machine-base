// How the house looks: the sky, the kitchen above ground, the earth below, the appliances with the mishaps that
// befall them, Professor Quill, and Dennis the orb. All from the machine's own state, so takes play back the same.
import { TAU } from './geom.js';

const WOOD = '#b98a55'; const DARKWOOD = '#7a5a36'; const IRON = '#5d6572'; const STEEL = '#8f9bab'; const BRASS = '#d3a03c'; const CREAM = '#efe6cf'; const COPPER = '#c8703f'; const RED = '#cf4a3c';
/** The kitchen's inside: left and right walls, and the height of its ceiling above the floor. */
export const KITCHEN = { x0: -4.6, x1: 5.9, tall: 3.9 };
const BULB = { x: -2.6, drop: 0.85 };

const find = (sim, type) => { for (const P of sim.parts.values()) if (P.part.type === type) return P; return null; };
const bulbLit = (L) => (L && L.h.broken <= 0 && L.h.power >= 0.35 ? Math.min(1.6, L.h.power / 1.2) : 0);
const flat = (p) => p.pal.flat || p.look.style === 'ink' || p.look.style === 'blueprint';

/** Everything behind the machines: sky, house and earth. */
export function drawHouseBack(p, sim) {
  const { ground: G, width, height: H } = sim.world; const W = width / 2; const c = p.ctx; const plain = flat(p);
  const fill = (col) => p.fill(col);
  // sky
  if (!plain) { const g = c.createLinearGradient(0, H, 0, G); g.addColorStop(0, '#a9cfee'); g.addColorStop(1, '#e4f1f7'); c.fillStyle = g; c.fillRect(-W, G, width, H - G); }
  if (!plain) for (const [x, y, k] of [[-6.6, G + 4.6, 1], [6.8, G + 3.9, 0.75]]) for (const [dx, r] of [[0, 0.42], [0.42, 0.3], [-0.42, 0.26]]) p.disc(x + dx * k, y, r * k, '#ffffff', null);
  // the earth under the floor, cleared into a workshop
  p.rect(0, (G - 0.15) / 2, width, G - 0.15, plain ? null : '#d9c6a2', 0, null);
  if (!plain) { const rnd = (n) => { const v = Math.sin(n * 91.17) * 43758.5453; return v - Math.floor(v); }; for (let i = 0; i < 54; i++) p.disc(-W + 0.3 + rnd(i + 1) * (width - 0.6), 0.4 + rnd(i + 101) * (G - 1.2), 0.04 + rnd(i + 201) * 0.09, '#c6ae84', null); }
  c.save(); c.globalAlpha = 0.35; for (let x = -W + 1; x < W; x += 2) p.line(x, 0, x, G - 0.15, p.pal.line, p.lw * 0.5); c.restore();
  // floor boards and joists, with turf outside the walls
  p.rect(0, G - 0.075, width, 0.15, fill(DARKWOOD), 0);
  for (let x = -W + 0.6; x < W; x += 1.2) p.rect(x, G - 0.25, 0.16, 0.2, fill('#5f4429'), 0.02);
  for (const [a, b] of [[-W, -W + 0.35], [W - 0.35, W]]) p.rect((a + b) / 2, G + 0.06, b - a, 0.16, fill('#6aa56a'), 0.05);
  // the house: a shell with rooms either side still boarded up
  const left = -W + 0.35; const right = W - 0.35; const { x0, x1, tall } = KITCHEN; const top = G + tall;
  p.rect((left + right) / 2, (G + top) / 2, right - left, tall, fill('#caa987'), 0);
  p.shape([[left - 0.3, top], [(left + right) / 2, H - 0.12], [right + 0.3, top]], fill('#a4503c'));
  for (let i = 1; i < 5; i++) { const y = top + ((H - 0.12 - top) * i) / 5; const half = ((right - left) / 2 + 0.3) * (1 - i / 5); const mid = (left + right) / 2; p.line(mid - half, y, mid + half, y, p.pal.line, p.lw * 0.5); }
  p.rect(5.2, top + 0.75, 0.55, 1.1, fill('#8f5a47'), 0.02); p.rect(5.2, top + 1.35, 0.7, 0.14, fill(DARKWOOD), 0.02);
  for (const [a, b, name] of [[left + 0.12, x0 - 0.12, 'BATHROOM'], [x1 + 0.12, right - 0.12, 'PARLOUR']]) {
    const mid = (a + b) / 2; p.rect(mid, G + tall / 2, b - a, tall - 0.2, fill('#8d7a68'), 0.03);
    for (const y of [0.9, 1.7, 2.5]) p.shape([[a + 0.08, G + y], [b - 0.08, G + y + 0.38], [b - 0.08, G + y + 0.55], [a + 0.08, G + y + 0.17]], fill(WOOD));
    p.rect(mid, G + 3.35, Math.min(b - a - 0.1, 1.7), 0.34, fill(CREAM), 0.04); p.text(name, mid, G + 3.38, 0.19, p.pal.line, 800, b - a - 0.2); p.text('later', mid, G + 3.12, 0.13, p.pal.line, 600);
  }
  // the kitchen
  p.rect((x0 + x1) / 2, G + tall / 2, x1 - x0, tall, fill('#f3e3c3'), 0);
  c.save(); c.globalAlpha = 0.4; for (let x = x0 + 0.35; x < x1; x += 0.5) p.line(x, G + 1.25, x, top - 0.05, plain ? p.pal.line : '#d8b98a', p.lw * 1.4); c.restore();
  for (let i = 0; i < Math.round((x1 - x0) / 0.5); i++) for (let j = 0; j < 2; j++) p.rect(x0 + 0.25 + i * 0.5, G + 0.16 + j * 0.3 + 0.62, 0.48, 0.28, fill((i + j) % 2 ? '#bfe0d8' : '#eef6f1'), 0.02, p.pal.line, p.lw * 0.3);
  p.line(x0, top, x1, top, p.pal.line, p.lw * 1.4); for (const x of [x0, x1]) p.line(x, G, x, top, p.pal.line, p.lw * 1.4);
  // window
  p.rect(-0.5, G + 2.55, 1.7, 1.25, plain ? null : '#bfe3f5', 0.04); if (!plain) p.disc(0.0, G + 2.85, 0.17, '#ffe58a', null);
  p.rect(-0.5, G + 2.55, 1.7, 1.25, null, 0.04, fill(DARKWOOD), 0.1); p.line(-0.5, G + 1.93, -0.5, G + 3.17, fill(DARKWOOD), 0.05); p.line(-1.35, G + 2.55, 0.35, G + 2.55, fill(DARKWOOD), 0.05); p.rect(-0.5, G + 1.87, 1.95, 0.1, fill('#8c6a44'), 0.02);
  // a dresser, a clock, and the counter the microwave stands on
  p.rect(-3.9, G + 0.65, 1.0, 1.3, fill('#8c6a44'), 0.04); for (const y of [0.4, 0.9]) { p.line(-4.35, G + y, -3.45, G + y, p.pal.line, p.lw); p.disc(-3.9, G + y - 0.18, 0.04, fill(BRASS)); }
  for (const x of [-4.15, -3.75]) p.rect(x, G + 1.47, 0.22, 0.28, fill('#8fc0b6'), 0.08);
  p.disc(1.15, G + 3.15, 0.33, fill(CREAM)); p.line(1.15, G + 3.15, 1.15, G + 3.37, p.pal.line, p.lw * 1.4); const turn = sim.t * 0.5; p.line(1.15, G + 3.15, 1.15 + Math.sin(turn) * 0.16, G + 3.15 + Math.cos(turn) * 0.16, p.pal.line, p.lw);
  p.rect(2.9, G + 0.55, 3.6, 1.0, fill('#3f8f83'), 0.04); p.rect(2.9, G + 1.1, 3.85, 0.14, fill(WOOD), 0.03);
  for (const x of [1.55, 2.45, 3.35, 4.25]) { p.rect(x, G + 0.52, 0.76, 0.78, null, 0.03, p.pal.line, p.lw * 0.6); p.disc(x + 0.24, G + 0.55, 0.035, fill(BRASS)); }
  p.rect(5.15, G + 1.38, 0.45, 0.42, fill(COPPER), 0.14); p.line(5.35, G + 1.45, 5.55, G + 1.62, fill(COPPER), 0.07);
}

/** A cable or pipe run from the inlet under the floor up to the thing it serves. */
export function riser(p, pts, colour, width) { for (const [col, w] of [[p.pal.line, width + p.lw], [colour, width]]) for (let i = 0; i + 1 < pts.length; i++) p.line(...pts[i], ...pts[i + 1], col, w); }
export const socket = (p, label, w, h, at = 0, room = w - 0.3) => { p.rect(0, 0, w, h, p.fill('#4d5560'), 0.08); p.rect(0, 0, w - 0.1, h - 0.1, null, 0.06, p.fill(BRASS), 0.025); for (const x of [-w / 2 + 0.09, w / 2 - 0.09]) for (const y of [-h / 2 + 0.09, h / 2 - 0.09]) p.disc(x, y, 0.025, p.fill(STEEL), p.pal.line, p.lw * 0.4); p.text(label, at, h / 2 - 0.16, 0.15, p.pal.flat || p.look.style === 'ink' || p.look.style === 'blueprint' ? p.pal.line : '#fff', 800, room); };

export function houseArt() {
  return {
    h_light(p, s, { home, sim }) {
      const G = sim.world.ground - s.part.y; const h = s.P.h; const lit = bulbLit(s.P); const dead = h.broken > 0;
      home(() => {
        const bx = BULB.x - s.part.x; const by = G + KITCHEN.tall - BULB.drop;
        riser(p, [[0.35, 0.24], [0.35, G + KITCHEN.tall - 0.06], [bx, G + KITCHEN.tall - 0.06]], lit ? '#ffd15c' : p.fill(IRON), 0.06);
        // the switch on the wall, which only watches
        p.rect(0.35, G + 1.55, 0.26, 0.38, p.fill(CREAM), 0.05); p.rect(0.35, G + (lit ? 1.62 : 1.48), 0.08, 0.14, p.fill(IRON), 0.02);
        p.line(bx, G + KITCHEN.tall, bx, by + 0.24, p.pal.line, p.lw * 1.6); p.rect(bx, by + 0.22, 0.18, 0.18, p.fill(IRON), 0.03);
        if (dead) {
          p.shape([[bx - 0.14, by + 0.13], [bx - 0.1, by - 0.04], [bx - 0.03, by + 0.08], [bx + 0.05, by - 0.07], [bx + 0.14, by + 0.13]], p.fill('#dfe7ea'));
          if (h.broken > 5 && p.look.effects) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const r = 0.25 + (6 - h.broken) * 0.9; p.line(bx + Math.cos(a) * r, by + Math.sin(a) * r, bx + Math.cos(a) * (r + 0.16), by + Math.sin(a) * (r + 0.16), '#ffb02e', p.lw * 1.4); }
        } else { p.disc(bx, by, 0.2, lit ? '#fff1b0' : p.fill('#c9d3d8')); p.line(bx - 0.07, by, bx + 0.07, by, p.pal.line, p.lw * 0.8); }
        socket(p, 'LIGHT', 1.1, 0.5);
        // a meter: how much is coming down the wire
        p.rect(0, -0.07, 0.8, 0.09, p.fill(CREAM), 0.03); const k = Math.min(1, h.power / 3); if (k > 0.01) p.rect(-0.4 + 0.4 * k, -0.07, 0.8 * k, 0.07, h.power > 2.4 ? RED : '#4fbf6a', 0.02, null); p.line(-0.4 + 0.8 * 0.8, -0.13, -0.4 + 0.8 * 0.8, -0.01, RED, p.lw);
      });
    },
    h_micro(p, s, { home, sim }) {
      const G = sim.world.ground - s.part.y; const h = s.P.h; const dead = h.broken > 0; const cooking = s.active; const turn = s.bodies.drive.a;
      home(() => {
        const base = G + 1.17; const y = base + 0.62;
        // the drive shaft and the steam pipe go up through the floor
        riser(p, [[0.42, 0.28], [0.42, base]], p.fill(STEEL), 0.07); for (let yy = 0.45 + ((turn * 0.08) % 0.22 + 0.22) % 0.22; yy < base - 0.05; yy += 0.22) p.line(0.38, yy, 0.46, yy + 0.07, p.pal.line, p.lw * 0.8);
        riser(p, [[-0.5, 0.3], [-0.5, base]], p.fill(COPPER), 0.1);
        // the oven
        p.rect(0, y, 2.05, 1.22, p.fill(dead ? '#8a8078' : '#e5e0d2'), 0.12);
        p.rect(-0.28, y, 1.3, 0.94, dead ? '#2a211c' : cooking ? '#ffe3a1' : p.fill('#59616d'), 0.08);
        // turntable and dinner
        if (h.plate <= 0 && !dead) {
          const w = 0.5 * (0.35 + 0.65 * Math.abs(Math.cos(turn)));
          p.ctx.beginPath(); p.ctx.ellipse(-0.28, y - 0.24, 0.52, 0.09, 0, 0, TAU); p.finish(p.fill('#cfe7ee'));
          p.shape([[-0.28 - w * 0.62, y - 0.2], [-0.28 + w * 0.62, y - 0.2], [-0.28 + w * 0.3, y + 0.01], [-0.28 - w * 0.3, y + 0.01]], p.fill(h.char > 0.2 ? '#2e2420' : h.flash > 0 ? '#d9883d' : '#d9b26a'));
          p.disc(-0.28 + Math.sin(turn) * 0.36, y - 0.22, 0.035, p.fill(RED), p.pal.line, p.lw * 0.5);
        }
        p.rect(-0.28, y, 1.3, 0.94, null, 0.08, p.pal.line, p.lw * 1.6);
        if (dead) { p.ctx.save(); p.ctx.translate(-0.98, y - 0.42); p.ctx.rotate(0.75); p.rect(-0.35, 0.3, 0.72, 0.6, p.fill('#b9b2a4'), 0.06); p.ctx.restore(); }
        // dials and display
        p.rect(0.72, y + 0.32, 0.42, 0.22, '#20352c', 0.03); p.text(dead ? 'ERR' : h.flash > 0 ? 'DING' : cooking ? `${Math.round(h.cook * 100)}%` : '0:00', 0.72, y + 0.32, 0.13, '#8ff0b0', 800, 0.38);
        for (const [dy, v] of [[0, h.heat / 3], [-0.34, h.spin / 100]]) { p.disc(0.72, y + dy - 0.02, 0.14, p.fill(CREAM)); const a = Math.PI * 1.25 - Math.min(1, v) * Math.PI * 1.5; p.line(0.72, y + dy - 0.02, 0.72 + Math.cos(a) * 0.11, y + dy - 0.02 + Math.sin(a) * 0.11, p.pal.accent, p.lw * 1.4); }
        // the mishaps
        if (h.plate > 0) { const u = (5 - h.plate) * 0.85; if (u < 2.4) { const px = -0.28 - u * 1.9; const py = y + u * 1.5 - u * u * 0.9; p.ctx.save(); p.ctx.translate(px, py); p.ctx.rotate(u * 7); p.ctx.beginPath(); p.ctx.ellipse(0, 0, 0.45, 0.13, 0, 0, TAU); p.finish(p.fill('#cfe7ee')); p.disc(0.05, 0.12, 0.13, p.fill('#d9b26a')); p.ctx.restore(); } else for (const [dx, dy, a] of [[-3.7, -1.1, 0.4], [-3.35, -1.15, 2.1], [-4.05, -1.12, 3.9]]) p.shape([[dx + Math.cos(a) * 0.2, y + dy + Math.sin(a) * 0.07], [dx + Math.cos(a + 2.2) * 0.17, y + dy + Math.sin(a + 2.2) * 0.07], [dx + Math.cos(a + 4.1) * 0.15, y + dy + Math.sin(a + 4.1) * 0.07]], p.fill('#cfe7ee')); }
        if (p.look.effects && (dead || h.char > 0.15 || (cooking && h.heat > 1.6))) for (let i = 0; i < 8; i++) { const u = (sim.t * 0.7 + i / 8) % 1; p.ctx.globalAlpha = (1 - u) * (dead ? 0.8 : 0.55); p.disc(-0.28 + Math.sin(i * 3.1 + u * 5) * 0.35 * u, y + 0.55 + u * 1.5, 0.1 + u * 0.28, dead ? '#3d3833' : '#8d857c', null); p.ctx.globalAlpha = 1; }
        if (dead && h.broken > 6 && p.look.effects) { const k = 7 - h.broken; const pts = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; const r = (i % 2 ? 0.5 : 1.15) * (0.5 + k); pts.push([-0.28 + Math.cos(a) * r, y + Math.sin(a) * r * 0.8]); } p.ctx.globalAlpha = 1 - k; p.shape(pts, '#ffb02e'); p.text('BANG', -0.28, y, 0.42, '#7a1f10', 900); p.ctx.globalAlpha = 1; }
        if (h.flash > 0 && !dead) p.text('DING!', 0, y + 0.95 + (4 - h.flash) * 0.06, 0.34, p.pal.accent, 900);
        // the inlets under the floor
        socket(p, 'MICROWAVE', 1.7, 0.62, -0.34, 0.86); p.text('heat', -0.5, -0.2, 0.13, p.pal.flat ? p.pal.text : '#ffd9c2', 700);
      });
    },
  };
}

/** Professor Quill: wild hair, goggles, a long striped dressing gown. */
export function quill(p, x, y, t, mood) {
  const c = p.ctx; const bob = Math.sin(t * 1.7) * 0.02; const gown = '#8e5aa8';
  c.save(); c.translate(x, y);
  for (const dx of [-0.17, 0.17]) p.rect(dx, 0.07, 0.3, 0.14, p.fill(RED), 0.07);
  p.shape([[-0.42, 0.12], [0.42, 0.12], [0.24, 1.18 + bob], [-0.24, 1.18 + bob]], p.fill(gown));
  for (const dx of [-0.22, 0, 0.22]) p.line(dx * 1.5, 0.15, dx * 0.8, 1.1 + bob, p.fill('#c99bd8'), 0.045);
  p.rect(0, 0.62, 0.66, 0.1, p.fill(BRASS), 0.04);
  const hand = mood === 'shock' ? 1.55 : 0.78 + Math.sin(t * 2.3) * 0.04;
  p.line(-0.22, 1.0 + bob, -0.55, mood === 'shock' ? 1.55 : 0.72, p.fill(gown), 0.14); p.line(0.22, 1.0 + bob, 0.55, hand, p.fill(gown), 0.14);
  p.disc(-0.55, mood === 'shock' ? 1.57 : 0.7, 0.08, p.fill('#e5b48d')); p.disc(0.55, hand, 0.08, p.fill('#e5b48d'));
  if (mood !== 'shock') { p.rect(0.66, hand + 0.07, 0.17, 0.16, p.fill(CREAM), 0.03); }
  const hy = 1.48 + bob;
  for (let i = 0; i < 9; i++) { const a = -0.4 + (i / 8) * (Math.PI + 0.8); const r = 0.36 + (i % 2) * 0.1 + (mood === 'shock' ? 0.09 : 0); p.disc(Math.cos(a) * r * 0.85, hy + Math.sin(a) * r * 0.75, 0.13, p.fill('#e8e8ee')); }
  p.disc(0, hy, 0.3, p.fill('#e5b48d'));
  for (const dx of [-0.12, 0.12]) { p.disc(dx, hy + 0.04, 0.11, p.fill(BRASS)); p.disc(dx, hy + 0.04, 0.075, '#dff3fa'); p.disc(dx, hy + 0.04, mood === 'shock' ? 0.045 : 0.022, '#1c1c20', null); }
  p.line(-0.02, hy + 0.04, 0.02, hy + 0.04, p.pal.line, p.lw * 1.4);
  if (mood === 'shock') p.disc(0, hy - 0.15, 0.065, '#5a2a22'); else { c.beginPath(); c.arc(0, hy - 0.08, 0.09, Math.PI * (mood === 'happy' ? 1.1 : 1.3), Math.PI * (mood === 'happy' ? 1.9 : 1.7)); p.finish(null, p.pal.line, p.lw * 1.3); }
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

/** Over the machines: the owner, the dark of an unlit kitchen, the glow of a lit one, and Dennis, who shines anyway. */
export function drawHouseFront(p, sim) {
  const G = sim.world.ground; const c = p.ctx; const L = find(sim, 'h_light'); const M = find(sim, 'h_micro'); const lit = bulbLit(L);
  const shock = (L && L.h.broken > 3) || (M && (M.h.broken > 3 || M.h.plate > 2.5));
  quill(p, 0.25, G, sim.t, shock ? 'shock' : lit || (M && M.h.flash > 0) ? 'happy' : 'plain');
  if (!p.pal.flat && p.look.style !== 'ink') {
    const { x0, x1, tall } = KITCHEN;
    const gloom = Math.max(0, 0.62 - lit * 0.9); if (gloom > 0.01) { c.fillStyle = `rgba(16,18,52,${gloom})`; c.fillRect(x0, G, x1 - x0, tall); }
    if (lit > 0) { c.save(); c.globalCompositeOperation = 'lighter'; const by = G + tall - BULB.drop; const g = c.createRadialGradient(BULB.x, by, 0.05, BULB.x, by, 1.2 + lit * 2.2); g.addColorStop(0, `rgba(255,214,120,${0.5 * Math.min(1, lit)})`); g.addColorStop(1, 'rgba(255,214,120,0)'); c.fillStyle = g; c.fillRect(x0, G, x1 - x0, tall); c.restore(); }
  }
  dennis(p, 4.7 + Math.sin(sim.t * 0.6) * 0.35, G + 2.85 + Math.sin(sim.t * 1.9) * 0.14, sim.t);
}
