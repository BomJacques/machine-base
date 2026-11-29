// How loose things, their sliced pieces, the emitter, the cutters and the throttle look.
import { TAU, place } from './geom.js';
import { OBJECT_COLOURS, LEVER_PIVOT, leverKnob, bladeFall } from './items.js';
import { MATERIALS_LOOK } from './swatches.js';

const IRON = '#5d6572'; const STEEL = '#c9d1da'; const BRASS = '#d3a03c';

export const thingColour = (type, p, own) => own || MATERIALS_LOOK[p?.material] || OBJECT_COLOURS[type] || '#8f9bab';
const centreOf = (v) => v.reduce((t, q) => [t[0] + q[0] / v.length, t[1] + q[1] / v.length], [0, 0]);

/** Draws one thing in its own frame: its shapes, then whatever marks tell what it is. */
export function drawThing(p, shapes, type, color, whole = true) {
  const fill = p.fill(color);
  // pieces of one thing share their inner edges, so the outline goes under the colour
  if (shapes.length > 1) for (const s of shapes) { if (s.r != null) p.disc(s.x, s.y, s.r, null, p.pal.line, p.lw * 2.2); else p.shape(s.v, null, p.pal.line, p.lw * 2.2); }
  const edge = shapes.length > 1 ? null : p.pal.line;
  for (const s of shapes) { if (s.r != null) p.disc(s.x, s.y, s.r, fill, edge); else p.shape(s.v, fill, edge); }
  if (!whole) { for (const s of shapes) { if (s.r != null) continue; const [x, y] = centreOf(s.v); p.disc(x, y, 0.014, p.pal.line, null); } return; }
  const first = shapes[0];
  if (first.r != null) { p.line(first.x - first.r * 0.62, first.y, first.x + first.r * 0.62, first.y, p.pal.line, p.lw * 0.7); p.disc(first.x + first.r * 0.42, first.y + first.r * 0.42, first.r * 0.14, p.pal.flat ? p.pal.paper : 'rgba(255,255,255,.7)', null); return; }
  const v = first.v; const [cx, cy] = centreOf(v);
  const xs = v.map((q) => q[0]); const ys = v.map((q) => q[1]); const w = Math.max(...xs) - Math.min(...xs); const h = Math.max(...ys) - Math.min(...ys); const x0 = Math.min(...xs); const y0 = Math.min(...ys);
  if (type === 'box') { p.line(x0, y0, x0 + w, y0 + h, p.pal.line, p.lw * 0.7); p.line(x0, y0 + h, x0 + w, y0, p.pal.line, p.lw * 0.7); } else if (type === 'domino') { p.line(cx - w / 2.6, cy, cx + w / 2.6, cy); for (const k of [-0.25, 0.25]) p.disc(cx, cy + h * k, w * 0.18, p.pal.line, null); } else if (type === 'weight') p.disc(cx, cy, w * 0.12, p.pal.paper);
  else if (type === 'stone') { p.line(x0 + w * 0.2, y0 + h * 0.65, x0 + w * 0.42, y0 + h * 0.45, p.pal.line, p.lw * 0.6); p.disc(x0 + w * 0.72, y0 + h * 0.35, 0.018, p.pal.line, null); p.disc(x0 + w * 0.62, y0 + h * 0.7, 0.012, p.pal.line, null); } else if (type === 'board') { for (const k of [0.12, 0.88]) p.disc(x0 + w * k, cy, h * 0.18, p.pal.line, null); p.line(x0 + w * 0.3, cy + h * 0.1, x0 + w * 0.62, cy + h * 0.1, p.pal.line, p.lw * 0.5); } else if (type === 'axe') { const head = shapes[1]; if (head) { p.shape(head.v, p.fill(STEEL)); const hx = head.v.map((q) => q[0]); const hy = head.v.map((q) => q[1]); p.line(Math.max(...hx) - 0.035, Math.min(...hy) + 0.03, Math.max(...hx) - 0.012, Math.max(...hy) - 0.03, p.pal.line, p.lw * 0.7); } p.line(cx - w / 2, y0 + h * 0.12, cx + w / 2, y0 + h * 0.12); }
  else if (type === 'log') { p.disc(x0 + w - h * 0.28, cy, h * 0.36, p.fill('#d9a964')); p.disc(x0 + w - h * 0.28, cy, h * 0.17, null, p.pal.line, p.lw * 0.5); for (const k of [0.28, 0.7]) p.line(x0 + w * 0.08, y0 + h * k, x0 + w * 0.55, y0 + h * k, p.pal.line, p.lw * 0.5); } else if (type === 'barrel') { for (const k of [0.22, 0.78]) p.line(x0 + w * 0.06, y0 + h * k, x0 + w * 0.94, y0 + h * k, p.fill(IRON), 0.045); p.line(cx, y0, cx, y0 + h, p.pal.line, p.lw * 0.5); } else if (type === 'cheese') { for (const [kx, ky, r] of [[0.62, 0.3, 0.035], [0.82, 0.55, 0.025], [0.45, 0.18, 0.018]]) p.disc(x0 + w * kx, y0 + h * ky, r * (w / 0.56), p.pal.flat ? p.pal.paper : '#c9982a', p.pal.line, p.lw * 0.4); } else if (type === 'loosecog') { const r = w / 2; for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; p.disc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.16, fill); } p.disc(cx, cy, r * 0.62, null, p.pal.line, p.lw * 0.6); p.disc(cx, cy, r * 0.22, p.pal.paper); } else if (type === 'bottle') { p.rect(cx, cy, w * 0.82, h * 0.34, p.pal.paper, 0.004); const neck = shapes[1]; if (neck) { const [nx, ny] = centreOf(neck.v); p.rect(nx, ny + 0.07 * (w / 0.2), w * 0.55, 0.035, p.fill('#a4703f'), 0.004); } } else if (type === 'triangle' || type === 'hexagon' || type === 'star') p.disc(cx, cy, Math.min(w, h) * 0.09, p.pal.paper);
}

export function itemArt(pen) {
  void pen;
  const art = {
    emitter(p, s, { home, at, color }) {
      home(() => {
        p.shape([[-0.34, 0.42], [0.34, 0.42], [0.34, 0.12], [0.17, -0.06], [-0.17, -0.06], [-0.34, 0.12]], p.fill(color));
        p.rect(0, 0.45, 0.8, 0.08, p.fill(IRON), 0.02); p.rect(0, -0.1, 0.42, 0.08, p.fill(BRASS), 0.02);
        p.disc(0, 0.2, 0.13, p.fill('#efe6cf'));
        const spawn = s.def.bodies.find((b) => b.spawn);
        if (spawn) { p.ctx.save(); p.ctx.translate(0, 0.2); const reach = Math.max(...spawn.shapes.map((q) => (q.r != null ? q.r : Math.max(...q.v.map(([x, y]) => Math.hypot(x, y)))))); p.ctx.scale(0.1 / reach, 0.1 / reach); drawThing(p, spawn.shapes, spawn.item.type, thingColour(spawn.item.type, spawn.item.p, spawn.item.color)); p.ctx.restore(); }
        p.disc(0.26, 0.34, 0.035, s.active ? '#4fbf6a' : '#cf4a3c', null);
      });
      void at;
    },
    wire(p, s, { home }) {
      const L = s.part.p.length;
      home(() => { p.line(-L / 2, 0, L / 2, 0, p.pal.line, p.lw * 1.8); p.line(-L / 2, 0.006, L / 2, 0.006, s.active ? (p.pal.flat ? p.pal.line : '#eef6ff') : p.pal.line, p.lw * 0.7); for (const x of [-L / 2 - 0.07, L / 2 + 0.07]) { p.rect(x, 0, 0.14, 0.24, p.fill(IRON), 0.03); p.disc(x, 0, 0.035, p.fill(BRASS)); } });
    },
    saw(p, s, { home, at, color }) {
      const r = s.part.p.radius; const b = s.bodies.main; const n = Math.max(12, Math.round(r * 34));
      at(b, () => { const pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const c = ((i + 0.75) / n) * TAU; pts.push([Math.cos(a) * r, Math.sin(a) * r], [Math.cos(c) * r * 0.86, Math.sin(c) * r * 0.86]); } p.shape(pts, p.fill(color)); p.disc(0, 0, r * 0.5, null, p.pal.line, p.lw * 0.5); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; p.disc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.07, p.pal.paper, p.pal.line, p.lw * 0.5); } p.disc(0, 0, r * 0.2, p.fill(BRASS)); p.disc(0, 0, r * 0.06, p.pal.line, null); });
      // the line it cuts along
      home(() => { p.ctx.save(); p.ctx.setLineDash([0.06, 0.06]); p.line(-r * 1.2, 0, -r, 0, p.pal.accent, p.lw); p.line(r, 0, r * 1.2, 0, p.pal.accent, p.lw); p.ctx.restore(); if (s.part.p.motor) p.disc(0, -r - 0.16, 0.05, s.active ? '#4fbf6a' : '#cf4a3c'); });
    },
    chopper(p, s, { at, home, color }) {
      const q = s.part.p; const b = s.bodies.main;
      home(() => { p.shape([[-0.28, -0.45], [-0.08, 0], [0.08, 0], [0.28, -0.45]], p.fill(IRON)); });
      at(b, () => { for (let i = 0; i < q.blades; i++) { p.ctx.save(); p.ctx.rotate((i / q.blades) * TAU); p.shape([[0.1, -0.05], [q.radius * 0.72, -0.07], [q.radius, 0.02], [q.radius * 0.55, 0.14], [0.1, 0.06]], p.fill('#c9d1da')); p.line(0.2, 0.065, q.radius * 0.9, 0.04, p.pal.line, p.lw * 0.5); p.ctx.restore(); } p.disc(0, 0, 0.18, p.fill(color)); p.disc(0, 0, 0.07, p.fill(BRASS)); });
      home(() => p.disc(0, -0.36, 0.04, s.active ? '#4fbf6a' : '#cf4a3c'));
    },
    guillotine(p, s, { home, color }) {
      const q = s.part.p;
      home(() => {
        const tip = q.drop * (1 - bladeFall(s.clock || 0));
        p.shape([[-0.27, tip + 0.1], [0.27, tip - 0.02], [0.27, tip + 0.3], [-0.27, tip + 0.3]], p.fill('#c9d1da')); p.rect(0, tip + 0.36, 0.56, 0.14, p.fill(IRON), 0.02); p.line(0, tip + 0.42, 0, q.drop + 0.12, p.pal.line, p.lw * 1.2);
        for (const x of [-0.32, 0.32]) { p.rect(x, q.drop / 2, 0.1, q.drop + 0.2, p.fill(color), 0.02); p.rect(x, -0.12, 0.24, 0.08, p.fill(IRON), 0.02); }
        p.rect(0, q.drop + 0.16, 0.74, 0.12, p.fill(color), 0.03); p.disc(0, q.drop + 0.16, 0.05, p.fill(BRASS));
      });
    },
    throttle(p, s, { home, color }) {
      const q = s.part.p; const level = s.clock; const [kx, ky] = leverKnob(level); const [px, py] = LEVER_PIVOT;
      home(() => {
        p.rect(0, -0.16, 1.12, 0.42, p.fill(color), 0.1);
        p.ctx.beginPath(); p.ctx.arc(px, py, 0.4, Math.PI / 2 - 0.95, Math.PI / 2 + 0.95); p.finish(null, p.pal.line, p.lw * 1.2);
        for (let i = 0; i <= 6; i++) { const [x, y] = leverKnob(i / 6); const k = 0.72; p.disc(px + (x - px) * k, py + (y - py) * k, 0.018, p.pal.line, null); }
        p.line(px, py, kx, ky, p.pal.line, 0.08 + p.lw); p.line(px, py, kx, ky, p.fill('#c9d1da'), 0.08);
        p.disc(kx, ky, 0.13, p.fill('#cf4a3c')); p.disc(kx - 0.04, ky + 0.04, 0.03, p.pal.flat ? p.pal.paper : 'rgba(255,255,255,.65)', null); p.disc(px, py, 0.08, p.fill(IRON));
        p.text(`${(level * q.max).toFixed(1)}×`, 0, -0.27, 0.16, p.pal.line, 800);
      });
    },
  };
  return art;
}

/** Things made by emitters and droppers, and the pieces cut from anything, on one depth. */
export function drawItems(p, sim, layer) {
  const c = p.ctx;
  for (const b of sim.bodies) {
    if (!b.active || b.layer !== layer || !b.item) continue;
    c.save(); c.translate(b.x, b.y); c.rotate(b.a);
    drawThing(p, b.shapes, b.item.type, thingColour(b.item.type, b.item.p, b.item.color), !b.dynamic);
    c.restore();
  }
}
export { place };
