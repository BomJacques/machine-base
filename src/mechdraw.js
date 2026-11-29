// How the mechanisms, the natural power and the electrical parts look.
import { TAU } from './geom.js';
import { RACK_PITCH, windAt } from './mechanisms.js';
import { cog, puffs } from './moddraw.js';

const IRON = '#5d6572'; const STEEL = '#8f9bab'; const BRASS = '#d3a03c'; const COPPER = '#c8703f'; const WOOD = '#b98a55'; const CREAM = '#efe6cf'; const WATER = '#6fb6d9';
/** Where the bulbs of a string hang, in its own frame. */
export const bulbPoints = (p) => { const n = Math.max(2, Math.round(p.length / 0.5)); return Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n; return [(u - 0.5) * p.length, -p.sag * 4 * u * (1 - u)]; }); };
export const BULB_COLOURS = ['#ffd27a', '#ff9a6b', '#ffe9a8', '#a8d8ff', '#b9f0a8'];

export function mechArt(gearPath) {
  const wheel = (p, b, r, fill, spokes = 4) => { p.disc(0, 0, r, p.fill(fill)); p.disc(0, 0, r * 0.72, null, p.pal.line, p.lw * 0.6); for (let i = 0; i < spokes; i++) { const a = (i / spokes) * TAU; p.line(0, 0, Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, p.pal.line, p.lw * 1.4); } p.disc(0, 0, Math.max(0.04, r * 0.16), p.fill(IRON)); };
  const ratchetTeeth = (p, r, n, dir, fill) => { const pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU * dir; const b = ((i + 0.92) / n) * TAU * dir; pts.push([Math.cos(a) * r, Math.sin(a) * r], [Math.cos(b) * r * 1.16, Math.sin(b) * r * 1.16]); } p.shape(pts, p.fill(fill)); };
  return {
    rack(p, s, { at, home, color }) {
      const q = s.part.p;
      home(() => { p.rect((0.5 - q.start) * q.travel, -0.2, q.length * 0.55 + q.travel, 0.07, p.fill(IRON), 0.02); });
      const b = s.bodies.main;
      at(b, () => {
        const n = Math.floor(q.length / 0.19);
        for (const side of [1, -1]) for (let i = 0; i < n; i++) { const x = -q.length / 2 + (i + 0.5) * (q.length / n); p.shape([[x - 0.065, side * 0.05], [x - 0.032, side * (RACK_PITCH + 0.045)], [x + 0.032, side * (RACK_PITCH + 0.045)], [x + 0.065, side * 0.05]], p.fill(color)); }
        p.rect(0, 0, q.length, 0.11, p.fill(color), 0.02); for (const x of [-q.length / 2 + 0.09, q.length / 2 - 0.09]) p.disc(x, 0, 0.028, p.pal.line, null);
      });
    },
    worm(p, s, { at, color }) {
      const b = s.bodies.main; const r = b.radius;
      at(b, () => {
        p.disc(0, 0, r * 1.14, p.fill(color));
        p.ctx.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU * 2.6; const k = r * (0.15 + 0.9 * (i / 60)); if (i) p.ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k); else p.ctx.moveTo(Math.cos(a) * k, Math.sin(a) * k); } p.finish(null, p.pal.line, p.lw * 1.6);
        p.disc(0, 0, 0.04, p.fill(IRON));
      });
    },
    ratchet(p, s, { at, home, color }) {
      const b = s.bodies.main; const r = s.part.p.radius; const dir = s.part.p.way === 'cw' ? -1 : 1;
      at(b, () => { ratchetTeeth(p, r * 0.9, 12, dir, color); wheel(p, b, r * 0.62, STEEL, 3); });
      home(() => { const x = -dir * (r + 0.28); p.shape([[x, r * 0.75], [x + dir * 0.06, r * 0.9], [dir * -r * 0.42, r * 0.98], [dir * -r * 0.45, r * 0.86]], p.fill(IRON)); p.disc(x, r * 0.82, 0.07, p.fill(BRASS)); });
    },
    geneva(p, s, { at, color }) {
      const a = s.bodies.main; const out = s.bodies.out; const n = s.part.p.steps;
      at(out, () => {
        const pts = []; for (let i = 0; i < n; i++) { const m = (i / n) * TAU; const half = Math.PI / n; for (const [r, t] of [[0.44, -half * 0.75], [0.46, -0.09], [0.17, -0.05], [0.17, 0.05], [0.46, 0.09], [0.44, half * 0.75], [0.34, half]]) pts.push([Math.cos(m + t + Math.PI) * r, Math.sin(m + t + Math.PI) * r]); }
        p.shape(pts, p.fill(color)); p.disc(0, 0, 0.09, p.fill(BRASS)); p.disc(0, 0, 0.03, p.pal.line, null);
      });
      at(a, () => { p.disc(0, 0, 0.27, p.fill(STEEL)); p.rect(0.17, 0, 0.34, 0.09, p.fill(IRON), 0.04); p.disc(0.33, 0, 0.05, p.fill('#cf4a3c')); p.disc(0, 0, 0.08, p.fill(BRASS)); });
    },
    clutch(p, s, { at, home }) {
      const gap = s.active ? 0 : 0.05;
      home(() => p.rect(0, 0, 0.5, 0.09, p.fill(IRON), 0.02));
      for (const [b, side, c] of [[s.bodies.main, -1, BRASS], [s.bodies.out, 1, STEEL]]) at(b, () => { p.disc(0, 0, 0.28, p.fill(c)); p.disc(0, 0, 0.2, p.fill(COPPER)); p.line(-0.2, 0, 0.2, 0, p.pal.line, p.lw * 1.6); p.disc(0, 0, 0.07, p.fill(IRON)); });
      home(() => { for (const x of [-0.03 - gap, 0.03 + gap]) p.rect(x, 0, 0.05, 0.42, p.fill(IRON), 0.01); p.disc(0, 0.38, 0.06, p.fill(s.active ? '#4fbf6a' : '#cf4a3c')); });
    },
    escapement(p, s, { at, home, color, t }) {
      const q = s.part.p; const swing = Math.sin((t / q.period) * TAU) * 0.34;
      home(() => { p.rect(0, -0.34, 0.94, 1.72, p.fill(color), 0.16); p.disc(0, 0, 0.44, p.fill(CREAM)); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; p.line(Math.cos(a) * 0.37, Math.sin(a) * 0.37, Math.cos(a) * 0.42, Math.sin(a) * 0.42, p.pal.line, p.lw * 0.7); } p.rect(0, -0.82, 0.62, 0.62, p.pal.flat ? p.pal.fill() : '#3a2a1c', 0.08); });
      home(() => { p.ctx.translate(0, -0.34); p.ctx.rotate(swing); p.line(0, 0, 0, -0.62, p.fill(BRASS), 0.035); p.disc(0, -0.66, 0.13, p.fill(BRASS)); });
      const b = s.bodies.main; at(b, () => { ratchetTeeth(p, 0.22, 15, q.way === 'cw' ? -1 : 1, BRASS); p.line(0, 0, 0.31, 0, p.pal.line, p.lw * 1.8); p.disc(0, 0, 0.055, p.fill(IRON)); });
      home(() => { p.ctx.translate(0, 0.34); p.ctx.rotate(swing * 0.35); p.shape([[0, 0.06], [-0.26, -0.1], [-0.2, -0.15], [0, -0.02], [0.2, -0.15], [0.26, -0.1]], p.fill(IRON)); });
    },
    waterwheel(p, s, { at, home, color, t }) {
      const b = s.bodies.main; const dir = s.part.p.way === 'cw' ? 1 : -1;
      home(() => { p.rect(0, -0.86, 1.8, 0.22, p.pal.flat ? p.pal.fill() : WATER, 0.1); p.rect(-dir * 0.75, 0.96, 0.75, 0.14, p.fill(WOOD), 0.02); p.shape([[-0.35, -0.8], [0, 0], [0.35, -0.8], [0.24, -0.8], [0, -0.22], [-0.24, -0.8]], p.fill(IRON)); });
      if (s.active && p.look.effects) home(() => { for (let i = 0; i < 16; i++) { const u = (t * 0.9 + i / 16) % 1; const x = -dir * (0.4 - u * 0.62) + Math.sin(i * 5) * 0.03; const y = 0.9 - u * u * 1.7; p.ctx.globalAlpha = 0.85 - u * 0.4; p.disc(x, y, 0.035 + 0.02 * Math.abs(Math.sin(i)), p.pal.flat ? p.pal.line : WATER, null); } p.ctx.globalAlpha = 1; });
      at(b, () => { p.disc(0, 0, 0.7, null, p.pal.line, 0.12 + p.lw); p.disc(0, 0, 0.7, null, p.fill(color), 0.12); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; p.ctx.save(); p.ctx.rotate(a); p.line(0, 0, 0.66, 0, p.fill(color), 0.06); p.shape([[0.68, -0.02], [0.9, -0.02], [0.88, 0.14 * dir], [0.82, 0.14 * dir]], p.fill(color)); p.ctx.restore(); } p.disc(0, 0, 0.15, p.fill(IRON)); p.disc(0, 0, 0.05, p.fill(BRASS)); });
    },
    windmill(p, s, { at, home, color, sim }) {
      const L = s.part.p.size; const b = s.bodies.main;
      home(() => { p.shape([[-0.42, -L - 0.25], [-0.2, 0.1], [0.2, 0.1], [0.42, -L - 0.25]], p.fill(CREAM)); p.shape([[-0.26, 0.08], [0, 0.36], [0.26, 0.08]], p.fill('#a4503c')); p.rect(0, -L - 0.08, 0.18, 0.3, p.fill(WOOD), 0.08); });
      at(b, () => { for (let i = 0; i < 4; i++) { p.ctx.save(); p.ctx.rotate((i / 4) * TAU); p.line(0, 0, L, 0, p.pal.line, p.lw * 2.2); p.shape([[0.2, 0.03], [L, 0.03], [L, 0.27], [0.25, 0.19]], p.fill(color)); for (let k = 0.42; k < L; k += 0.2) p.line(k, 0.04, k, 0.22, p.pal.line, p.lw * 0.5); p.ctx.restore(); } p.disc(0, 0, 0.13, p.fill(IRON)); p.disc(0, 0, 0.05, p.fill(BRASS)); });
      // a few streaks to show the wind
      const w = windAt(sim.world, sim.t); if (p.look.effects && w > 0.15) home(() => { for (let i = 0; i < 4; i++) { const u = (sim.t * 0.35 * w + i * 0.27) % 1; p.ctx.globalAlpha = Math.sin(u * Math.PI) * 0.35 * Math.min(1, w); p.line(-L * 1.5 + u * L * 2.6, -L * 0.7 + i * L * 0.5, -L * 1.5 + u * L * 2.6 + 0.35, -L * 0.7 + i * L * 0.5, p.pal.line, p.lw); } p.ctx.globalAlpha = 1; });
    },
    handcrank(p, s, { at, home, color }) {
      const r = s.part.p.radius; const b = s.bodies.main;
      home(() => p.shape([[-r * 0.8, -r - 0.16], [-r * 0.18, 0], [r * 0.18, 0], [r * 0.8, -r - 0.16]], p.fill(IRON)));
      at(b, () => { wheel(p, b, r, color, 5); p.rect(r * 0.38, 0, r * 0.76, 0.09, p.fill(IRON), 0.04); p.disc(r * 0.75, 0, 0.1, p.fill(WOOD)); p.disc(r * 0.75, 0, 0.035, p.pal.line, null); });
    },
    clockwork(p, s, { at, home, color }) {
      const q = s.part.p; const left = Math.max(0, 1 - s.clock / q.turns);
      home(() => p.rect(0, 0, 0.94, 0.94, p.fill(color), 0.2));
      const b = s.bodies.main; at(b, () => {
        p.disc(0, 0, 0.36, p.fill(CREAM));
        // the spring, coiled tighter the more it is wound
        const coils = 2 + left * 3.5; p.ctx.beginPath(); for (let i = 0; i <= 90; i++) { const u = i / 90; const a = u * TAU * coils; const k = 0.06 + u * (0.14 + 0.13 * (1 - left)); if (i) p.ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k); else p.ctx.moveTo(Math.cos(a) * k, Math.sin(a) * k); } p.finish(null, p.pal.line, p.lw * 1.3);
        p.disc(0, 0, 0.06, p.fill(BRASS));
      });
      home(() => { p.rect(0, -0.58, 0.66, 0.08, p.fill(IRON), 0.03); p.rect(-0.33 + 0.33 * left, -0.58, 0.66 * left, 0.06, p.pal.flat ? p.pal.paper : '#4fbf6a', 0.02); });
    },
    switch(p, s, { home, color }) {
      home(() => { p.rect(0, -0.04, 0.76, 0.24, p.fill(color), 0.05); for (const x of [-0.28, 0.28]) p.rect(x, 0.1, 0.12, 0.1, p.fill(BRASS), 0.02); const end = s.active ? [0.28, 0.14] : [0.12, 0.46]; p.line(-0.28, 0.14, end[0], end[1], p.pal.line, 0.07 + p.lw); p.line(-0.28, 0.14, end[0], end[1], p.fill(COPPER), 0.07); p.disc(end[0], end[1], 0.075, p.fill('#cf4a3c')); p.disc(0.46, 0, 0.045, p.fill(s.out ? '#ffd15c' : IRON)); });
    },
    battery(p, s, { home, color }) {
      home(() => { p.rect(0, 0, 0.6, 0.8, p.fill(color), 0.09); p.rect(-0.14, 0.45, 0.12, 0.1, p.fill(IRON), 0.02); p.rect(0.14, 0.45, 0.12, 0.1, p.fill(COPPER), 0.02); p.rect(0, -0.04, 0.4, 0.58, p.pal.flat ? p.pal.paper : '#2e2e33', 0.04); for (let i = 0; i < 5; i++) if (s.clock > i / 5 + 0.02) p.rect(0, -0.27 + i * 0.115, 0.32, 0.085, p.pal.flat ? p.pal.fill() : i < 1 ? '#cf4a3c' : i < 3 ? '#ffbb33' : '#4fdc70', 0.02); });
    },
    bulbs(p, s, { home }) {
      const q = s.part.p;
      home(() => {
        p.ctx.beginPath(); p.ctx.moveTo(-q.length / 2, 0); p.ctx.quadraticCurveTo(0, -q.sag * 2, q.length / 2, 0); p.finish(null, p.pal.line, p.lw * 1.1);
        for (const x of [-q.length / 2, q.length / 2]) p.disc(x, 0, 0.06, p.fill(IRON));
        bulbPoints(q).forEach(([x, y], i) => { const c = BULB_COLOURS[i % BULB_COLOURS.length]; p.rect(x, y - 0.045, 0.06, 0.07, p.fill(IRON), 0.01); if (s.active && p.look.effects) { p.ctx.globalAlpha = 0.28; p.disc(x, y - 0.14, 0.17, c, null); p.ctx.globalAlpha = 1; } p.disc(x, y - 0.14, 0.075, s.active ? c : p.pal.flat ? p.pal.fill() : '#8d8672'); });
      });
    },
  };
}
export { cog, puffs };
