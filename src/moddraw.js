// How the engine modules look. Each is drawn in its own frame: 2 wide, 1.6 tall, with the shaft through the middle.
// p is the pen from draw.js; s is the part's state; o carries { home, at, color, t, sim }.
import { TAU } from './geom.js';
import { MOD_W, MOD_H, RAIL, DECK_TOP, ramDrop } from './modules.js';
import { renderedBoiler } from './rendered.js';

const IRON = '#5d6572'; const STEEL = '#8f9bab'; const BRASS = '#d3a03c'; const COPPER = '#c8703f'; const BRICK = '#a4503c'; const CREAM = '#efe6cf'; const DARK = '#33363d';
const half = MOD_W / 2; const tall = MOD_H / 2;

const bar = (s, name) => { const n = s.P.air[name]; return n ? n.n / n.V : 1; };

/** A cog drawn as a toothed ring with spokes. */
export function cog(p, x, y, r, angle, color, gearPath) {
  const c = p.ctx; c.save(); c.translate(x, y); c.rotate(angle);
  gearPath(c, r, Math.max(6, Math.round(r / 0.032)), 0); p.finish(p.fill(color));
  p.disc(0, 0, r * 0.68, null, p.pal.line, p.lw * 0.6);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; p.line(0, 0, Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, p.pal.line, p.lw * 1.3); }
  p.disc(0, 0, Math.max(0.035, r * 0.16), p.fill(IRON));
  c.restore();
}

function dial(p, x, y, r, frac, label) {
  p.disc(x, y, r, p.fill(BRASS)); p.disc(x, y, r * 0.78, p.fill(CREAM));
  for (let i = 0; i <= 4; i++) { const a = Math.PI * 1.25 - (i / 4) * Math.PI * 1.5; p.line(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, p.pal.line, p.lw * 0.6); }
  const a = Math.PI * 1.25 - Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  p.line(x, y, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, p.pal.accent, p.lw * 1.3);
  p.disc(x, y, r * 0.1, p.pal.line, null);
  if (label) p.text(label, x, y - r * 0.38, r * 0.34, p.look.style === 'blueprint' ? p.pal.line : '#3a342a', 700);
}

/** Puffs rising from (x, y). */
export function puffs(p, x, y, t, k = 1, seed = 0) {
  if (!p.look.effects) return;
  const c = p.ctx;
  for (let i = 0; i < 5; i++) {
    const u = (t * 1.1 + i / 5 + seed) % 1;
    c.globalAlpha = (1 - u) * 0.5 * k;
    p.disc(x + Math.sin(i * 3.7 + u * 4) * 0.14 * u, y + u * 0.7, 0.05 + u * 0.14, p.look.style === 'ink' || p.look.style === 'workshop' ? '#ffffff' : p.pal.hose, p.pal.line, p.lw * 0.5);
  }
  c.globalAlpha = 1;
}

/** The frame, the three mains and the joints to the neighbours. */
/** How a module's casing is drawn: its own choice, or the one chosen for them all in Look. */
export const casingOf = (part, look) => (part.p.casing === 'auto' ? look.casing : part.p.casing);

function frame(p, s, o, panel = true) {
  const part = s.part; const q = part.p; const casing = casingOf(part, p.look);
  // only a solid casing hides what is behind it
  if (casing === 'solid') p.rect(0, 0, MOD_W - 0.04, MOD_H - 0.04, p.fill(o.color), 0.07);
  else if (casing === 'glass') { p.ctx.save(); p.ctx.globalAlpha *= 0.28; p.rect(0, 0, MOD_W - 0.04, MOD_H - 0.04, p.fill(o.color), 0.07, null); p.ctx.restore(); }
  if (casing !== 'bare') {
    if (casing !== 'solid') p.rect(0, 0, MOD_W - 0.04, MOD_H - 0.04, null, 0.07, part.color || p.pal.line, part.color ? p.lw * 2 : p.lw * 0.8);
    if (panel && casing !== 'clear') p.rect(0, 0, MOD_W - 0.2, MOD_H - 0.2, null, 0.05, p.pal.line, p.lw * 0.45);
    for (const x of [-half + 0.09, half - 0.09]) for (const y of [-tall + 0.09, tall - 0.09]) p.disc(x, y, 0.025, p.pal.line, null);
  }
  const joints = o.sim.couplings.filter((c) => c.a === part.id || c.b === part.id);
  const sides = { left: joints.find((c) => c.b === part.id && c.dir === 'h'), right: joints.find((c) => c.a === part.id && c.dir === 'h'), below: joints.find((c) => c.b === part.id && c.dir === 'v'), above: joints.find((c) => c.a === part.id && c.dir === 'v') };
  // pipes along the top and bottom, glowing with their pressure
  for (const [main, y, base] of [['steam', RAIL.steam, COPPER], ['air', RAIL.air, STEEL]]) {
    if (!q[main]) continue;
    const w = 0.085 * p.look.mains; p.line(-half, y, half, y, p.pal.line, w + p.lw); p.line(-half, y, half, y, p.fill(base), w);
    const k = Math.max(0, Math.min(1, (bar(s, main) - 1) / 3));
    if (k > 0.03) { p.ctx.save(); p.ctx.globalAlpha = 0.3 + 0.7 * k; p.line(-half + 0.03, y, half - 0.03, y, main === 'steam' ? '#fff3d8' : '#bfe6ff', (0.022 + 0.02 * k) * p.look.mains); p.ctx.restore(); }
    for (const [side, x] of [['left', -half], ['right', half]]) p.rect(x + (side === 'left' ? 0.04 : -0.04), y, 0.06, 0.085 + 0.085 * p.look.mains, p.fill(sides[side]?.[main] ? BRASS : IRON), 0.01);
  }
  // risers to a module stacked above
  if (sides.above) {
    if (sides.above.steam) { p.line(-0.9, RAIL.steam, -0.9, tall, p.pal.line, 0.06 + p.lw); p.line(-0.9, RAIL.steam, -0.9, tall, p.fill(COPPER), 0.06); p.rect(-0.9, tall - 0.03, 0.15, 0.06, p.fill(BRASS), 0.01); }
    if (sides.above.air) p.rect(0.9, tall - 0.03, 0.15, 0.06, p.fill(BRASS), 0.01);
    if (sides.above.shaft && !o.sim.slips.includes(sides.above)) for (const dx of [0.79, 0.86]) p.line(dx, 0, dx, tall + 0.05, p.pal.belt, p.lw * 1.4);
  }
  if (sides.below?.shaft && !o.sim.slips.includes(sides.below)) for (const dx of [0.79, 0.86]) p.line(dx, -tall - 0.05, dx, 0, p.pal.belt, p.lw * 1.4);
  // the shaft, with a coupling where it meets the next one
  if (q.shaft) {
    p.line(-half, 0, half, 0, p.pal.line, 0.07 + p.lw); p.line(-half, 0, half, 0, p.fill(STEEL), 0.07);
    const a = s.bodies.shaft.a;
    for (const [side, x] of [['left', -half + 0.07], ['right', half - 0.07]]) {
      const spin = side === 'right' && s.bodies.out ? s.bodies.out.a : a;
      p.rect(x, 0, 0.12, 0.24, p.fill(sides[side]?.shaft ? BRASS : IRON), 0.02);
      for (let i = 0; i < 3; i++) { const t = spin + (i / 3) * TAU; if (Math.cos(t) > -0.25) p.line(x - 0.05, Math.sin(t) * 0.1, x + 0.05, Math.sin(t) * 0.1, p.pal.line, p.lw * 0.8); }
    }
  }
  if (part.p.when != null) p.disc(0.72, 0.4, 0.05, p.fill(s.active ? '#4fbf6a' : '#cf4a3c'));
}

function deckArt(p, s, o) {
  const a = s.bodies.shaft.a * s.part.p.pace; const y = DECK_TOP - 0.08;
  p.rect(0, y, MOD_W, 0.16, p.fill(DARK), 0.02);
  for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) { p.disc(x, y, 0.065, p.fill(STEEL)); p.line(x, y, x + Math.cos(a) * 0.06, y + Math.sin(a) * 0.06); }
  const gap = 0.2; const shift = (((-a * 0.28) % gap) + gap) % gap;
  for (let x = -half + shift; x < half; x += gap) p.line(x, DECK_TOP, x, DECK_TOP - 0.045, p.pal.paper, p.lw);
}

export function moduleArt(gearPath) {
  return {
    m_boiler(p, s, o) {
      o.home(() => {
        frame(p, s, o);
        const steam = (bar(s, 'steam') - 1) / 5; const full = bar(s, 'steam') >= s.part.p.max - 0.08;
        if (s.part.p.art === 'render' && p.look.style === 'workshop' && renderedBoiler(p.ctx, o.t, Math.min(1, s.part.p.heat / 4), steam)) { puffs(p, 0.68, 0.8, o.t, full ? 1 : 0.35, 0.3); return; }
        p.rect(-0.12, 0.06, 1.38, 0.82, p.fill(IRON), 0.36);
        for (const x of [-0.55, -0.12, 0.31]) p.line(x, -0.35, x, 0.47, p.pal.line, p.lw * 0.6);
        p.rect(-0.12, -0.42, 0.8, 0.26, p.fill(BRICK), 0.03);
        const heat = Math.min(1, s.part.p.heat / 4);
        for (let i = 0; i < 6; i++) { const x = -0.42 + i * 0.12; const h = (0.07 + 0.08 * Math.abs(Math.sin(o.t * (7 + i) + i * 2))) * (0.4 + heat); p.shape([[x - 0.045, -0.53], [x, -0.53 + h], [x + 0.045, -0.53]], p.pal.flat ? p.pal.paper : i % 2 ? '#ffb02e' : '#ff6a2a', null); }
        p.rect(0.68, 0.42, 0.18, 0.56, p.fill(DARK), 0.03); p.rect(0.68, 0.72, 0.26, 0.07, p.fill(BRASS), 0.02);
        dial(p, -0.12, 0.1, 0.24, (bar(s, 'steam') - 1) / 5, 'STEAM');
        puffs(p, 0.68, 0.8, o.t, bar(s, 'steam') >= s.part.p.max - 0.08 ? 1 : 0.35, 0.3);
      });
    },
    m_engine(p, s, o) {
      const a = s.bodies.shaft.a;
      o.home(() => {
        frame(p, s, o);
        const r = 0.2; const px = Math.cos(a) * r; const py = Math.sin(a) * r;
        // flywheel behind the works
        p.disc(0.22, 0, 0.56, null, p.pal.line, 0.1 + p.lw); p.disc(0.22, 0, 0.56, null, p.fill(BRASS), 0.1);
        for (let i = 0; i < 6; i++) { const t = a + (i / 6) * TAU; p.line(0.22, 0, 0.22 + Math.cos(t) * 0.52, Math.sin(t) * 0.52, p.pal.line, p.lw * 1.8); }
        // cylinder, crosshead and connecting rod
        const cross = px - Math.sqrt(0.62 * 0.62 - py * py) + 0.22;
        p.line(cross, 0, 0.22 + px, py, p.pal.line, 0.08 + p.lw); p.line(cross, 0, 0.22 + px, py, p.fill(STEEL), 0.08);
        p.line(-0.7, 0, cross, 0, p.pal.line, 0.06 + p.lw); p.line(-0.7, 0, cross, 0, p.fill(STEEL), 0.06);
        p.rect(-0.7, 0, 0.42, 0.34, p.fill(IRON), 0.05); for (const x of [-0.89, -0.51]) p.rect(x, 0, 0.06, 0.42, p.fill(BRASS), 0.01);
        p.line(-0.7, 0.17, -0.7, RAIL.steam, p.pal.line, 0.07 + p.lw); p.line(-0.7, 0.17, -0.7, RAIL.steam, p.fill(COPPER), 0.07);
        p.disc(cross, 0, 0.055, p.fill(IRON)); p.disc(0.22, 0, 0.11, p.fill(IRON)); p.disc(0.22 + px, py, 0.06, p.fill('#cf4a3c'));
        if (Math.abs(s.bodies.shaft.w) > 0.5 && s.active) puffs(p, -0.84, 0.22, o.t * Math.abs(s.bodies.shaft.w) * 0.4, 0.8);
      });
    },
    m_motor(p, s, o) {
      const a = s.bodies.shaft.a;
      o.home(() => {
        frame(p, s, o);
        p.rect(0, 0, 1.2, 0.82, p.fill('#3f8f83'), 0.16);
        for (let i = 0; i < 9; i++) p.line(-0.5 + i * 0.125, -0.41, -0.5 + i * 0.125, 0.41, p.pal.line, p.lw * 0.5);
        p.disc(0, 0, 0.3, p.fill(CREAM));
        for (let i = 0; i < 5; i++) { const t = a + (i / 5) * TAU; p.shape([[0, 0], [Math.cos(t) * 0.27, Math.sin(t) * 0.27], [Math.cos(t + 0.55) * 0.24, Math.sin(t + 0.55) * 0.24]], p.fill(IRON)); }
        p.disc(0, 0, 0.07, p.fill(BRASS));
        p.rect(0, -0.5, 0.9, 0.1, p.fill(DARK), 0.02);
      });
    },
    m_flywheel(p, s, o) {
      const a = s.bodies.shaft.a;
      o.home(() => {
        frame(p, s, o);
        p.shape([[-0.45, -0.7], [-0.16, 0], [0.16, 0], [0.45, -0.7]], p.fill(IRON));
        const rim = 0.07 + Math.min(0.09, s.part.p.weight * 0.008);
        p.disc(0, 0, 0.64, null, p.pal.line, rim + p.lw * 1.4); p.disc(0, 0, 0.64, null, p.fill('#cf4a3c'), rim);
        for (let i = 0; i < 6; i++) { const t = a + (i / 6) * TAU; p.line(0, 0, Math.cos(t) * 0.6, Math.sin(t) * 0.6, p.pal.line, 0.07 + p.lw); p.line(0, 0, Math.cos(t) * 0.6, Math.sin(t) * 0.6, p.fill(STEEL), 0.07); }
        p.disc(0, 0, 0.14, p.fill(BRASS)); p.disc(Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0.06, p.fill(CREAM));
      });
    },
    m_gearbox(p, s, o) {
      const a = s.bodies.shaft.a; const b = s.bodies.out.a; const ratio = Number(s.part.p.ratio);
      o.home(() => {
        frame(p, s, o);
        p.rect(0, 0, 1.5, 0.96, p.fill(DARK), 0.12);
        const big = 0.38; const small = Math.max(0.13, big / Math.max(2, ratio >= 1 ? ratio : 1 / ratio));
        const r1 = ratio > 1 ? big : ratio < 1 ? small : 0.26; const r2 = ratio > 1 ? small : ratio < 1 ? big : 0.26;
        const x1 = -(r1 + r2) / 2; const x2 = x1 + r1 + r2;
        cog(p, x1, 0.02, r1, a, BRASS, gearPath); cog(p, x2, 0.02, r2, s.part.p.reverse ? b : -b + 0.2, STEEL, gearPath);
        p.text(`${{ '0.25': '¼', '0.5': '½' }[s.part.p.ratio] || s.part.p.ratio}×${s.part.p.reverse ? ' R' : ''}`, 0, -0.39, 0.17, p.look.style === 'ink' || p.look.style === 'blueprint' ? p.pal.line : '#fff', 800);
      });
    },
    m_cogs(p, s, o) {
      const a = s.bodies.shaft.a; const { count, seed } = s.part.p;
      o.home(() => {
        frame(p, s, o);
        // a chain of cogs, each tucked against the last, turning in step
        const colors = [BRASS, STEEL, COPPER, '#3f8f83'];
        const list = [{ x: 0, y: 0, r: 0.3, dir: 1 }];
        const rnd = (n) => { const v = Math.sin(seed * 91.7 + n * 47.3) * 43758.5453; return v - Math.floor(v); };
        for (let i = 1, tries = 0; list.length < count && tries < 60; tries++) {
          const from = list[Math.floor(rnd(tries) * list.length)]; const r = 0.13 + rnd(tries + 7) * 0.2; const t = rnd(tries + 3) * TAU;
          const x = from.x + Math.cos(t) * (from.r + r); const y = from.y + Math.sin(t) * (from.r + r);
          if (Math.abs(x) + r > half - 0.12 || Math.abs(y) + r > tall - 0.07) continue;
          if (list.some((q) => q !== from && Math.hypot(q.x - x, q.y - y) < q.r + r - 0.02)) continue;
          list.push({ x, y, r, dir: -from.dir }); i++;
        }
        list.forEach((c, i) => cog(p, c.x, c.y, c.r, (a * c.dir * 0.3) / c.r + i * 0.4, colors[i % 4], gearPath));
      });
    },
    m_compressor(p, s, o) {
      const a = s.bodies.shaft.a;
      o.home(() => {
        frame(p, s, o);
        const head = 0.12 + Math.sin(a) * 0.14;
        p.line(-0.45, 0, -0.45, head, p.pal.line, 0.07 + p.lw); p.line(-0.45, 0, -0.45, head, p.fill(STEEL), 0.07);
        p.rect(-0.45, 0.26, 0.46, 0.5, null, 0.03, p.pal.line, p.lw); p.rect(-0.45, head + 0.07, 0.4, 0.11, p.fill(BRASS), 0.02); p.rect(-0.45, 0.52, 0.54, 0.07, p.fill(IRON), 0.01);
        cog(p, -0.45, 0, 0.17, a, IRON, gearPath);
        p.rect(0.38, 0.02, 0.62, 0.84, p.fill('#3f8f83'), 0.28); dial(p, 0.38, 0.06, 0.22, (bar(s, 'air') - 1) / 5, 'AIR');
        p.line(0.38, -0.4, 0.38, RAIL.air, p.fill(STEEL), 0.07);
      });
    },
    m_pistons(p, s, o) {
      const q = s.part.p; const from = q.supply === 'steam' ? RAIL.steam : RAIL.air;
      o.home(() => {
        frame(p, s, o);
        const n = q.count; const step = 1.56 / n; const live = bar(s, q.supply) > 1.12;
        for (let i = 0; i < n; i++) {
          const x = -0.78 + step * (i + 0.5); const w = Math.min(0.28, step * 0.68);
          const u = (Math.sin(s.clock + (i * TAU) / n) + 1) / 2; const y = -0.02 + u * 0.3;
          p.line(x, -0.1, x, y, p.pal.line, 0.06 + p.lw); p.line(x, -0.1, x, y, p.fill(STEEL), 0.06);
          p.rect(x, y + 0.07, w * 1.18, 0.11, p.fill(BRASS), 0.02);
          p.rect(x, -0.27, w, 0.44, p.fill(q.supply === 'steam' ? COPPER : IRON), 0.04); p.line(x - w / 2, -0.16, x + w / 2, -0.16, p.pal.line, p.lw * 0.6);
          p.line(x, from < 0 ? -0.49 : -0.05, x, from, p.fill(from < 0 ? STEEL : COPPER), 0.04);
          if (live && q.supply === 'steam' && u > 0.9) puffs(p, x, y + 0.15, o.t, 0.6, i / n);
        }
      });
    },
    m_whistle(p, s, o) {
      o.home(() => {
        frame(p, s, o);
        p.line(-0.7, RAIL.steam, 0.5, RAIL.steam - 0.22, p.fill(COPPER), 0.05);
        [[-0.48, 0.5, 0.13], [-0.1, 0.66, 0.16], [0.32, 0.42, 0.11]].forEach(([x, h, w], i) => {
          const base = -0.42; p.rect(x, base + h * 0.2, w * 0.45, h * 0.4, p.fill(IRON), 0.01);
          p.rect(x, base + h * 0.68, w, h * 0.58, p.fill(BRASS), w * 0.4); p.rect(x, base + h * 0.54, w * 0.72, 0.035, p.pal.line); p.disc(x, base + h + 0.02, w * 0.2, p.fill(BRASS));
          if (s.sound) puffs(p, x, base + h + 0.08, o.t * 1.8, 1, i * 0.23);
        });
        p.disc(0.66, -0.05, 0.14, p.fill(CREAM)); const left = s.part.p.interval - (s.clock % s.part.p.interval); const a = Math.PI / 2 - (1 - left / s.part.p.interval) * TAU; p.line(0.66, -0.05, 0.66 + Math.cos(a) * 0.11, -0.05 + Math.sin(a) * 0.11, p.pal.line, p.lw * 1.2);
      });
    },
    m_gauges(p, s, o) {
      o.home(() => {
        frame(p, s, o);
        p.rect(0, 0, 1.74, 0.96, p.fill('#7a5a36'), 0.08);
        dial(p, -0.55, 0.05, 0.27, (bar(s, 'steam') - 1) / 5, 'STEAM'); dial(p, 0.04, 0.05, 0.27, (bar(s, 'air') - 1) / 5, 'AIR'); dial(p, 0.6, 0.05, 0.24, s.clock / 120, 'RPM');
        for (let i = 0; i < 7; i++) p.disc(-0.6 + i * 0.2, -0.37, 0.04, p.pal.flat ? p.pal.paper : (Math.floor(o.t * 3 + i * 2.3) % 3 ? '#8a6a3c' : '#ffd15c'));
      });
    },
    m_belt(p, s, o) {
      o.home(() => {
        frame(p, s, o);
        for (const x of [-0.6, 0.6]) { p.line(x, DECK_TOP - 0.16, x, -0.56, p.pal.line, 0.08 + p.lw); p.line(x, DECK_TOP - 0.16, x, -0.56, p.fill(IRON), 0.08); }
        cog(p, 0, 0.14, 0.24, s.bodies.shaft.a, BRASS, gearPath);
        deckArt(p, s, o);
      });
    },
    m_hopper(p, s, o) {
      o.home(() => {
        frame(p, s, o); deckArt(p, s, o);
        p.shape([[-0.52, 0.74], [0.52, 0.74], [0.17, 0.24], [-0.17, 0.24]], p.fill(IRON));
        for (let i = 0; i < 9; i++) p.disc(-0.32 + (i % 5) * 0.16 + (i > 4 ? 0.08 : 0), 0.72 + (i > 4 ? 0.07 : 0), 0.06, p.fill(LOAD_COLOUR[s.part.p.load]));
        p.rect(0, 0.45, 0.5, 0.05, p.fill(BRASS), 0.01);
      });
    },
    m_press(p, s, o) {
      const drop = ramDrop(s.bodies.shaft.a); const bottom = DECK_TOP + 0.5 - drop * 0.36;
      o.home(() => {
        frame(p, s, o); deckArt(p, s, o);
        for (const x of [-0.55, 0.55]) p.rect(x, 0.18, 0.12, 0.92, p.fill(IRON), 0.02);
        p.rect(0, 0.64, 1.3, 0.2, p.fill(IRON), 0.03);
        p.line(0, 0.62, 0, bottom + 0.2, p.pal.line, 0.14 + p.lw); p.line(0, 0.62, 0, bottom + 0.2, p.fill(STEEL), 0.14);
        p.rect(0, bottom + 0.11, 0.62, 0.22, p.fill('#cf4a3c'), 0.03);
        cog(p, -0.78, 0.18, 0.16, s.bodies.shaft.a * 1.5, BRASS, gearPath);
      });
    },
    m_mill(p, s, o) {
      const a = s.bodies.shaft.a;
      o.home(() => {
        frame(p, s, o); deckArt(p, s, o);
        p.shape([[-0.34, 0.74], [0.34, 0.74], [0.13, 0.5], [-0.13, 0.5]], p.fill('#b98a55'));
        p.rect(0, 0.36, 0.86, 0.22, p.fill('#b9b2a4'), 0.08); p.rect(0, 0.14, 0.94, 0.18, p.fill('#8f897c'), 0.07);
        for (let i = 0; i < 5; i++) { const x = ((((i / 5) + a / TAU) % 1) - 0.5) * 0.8; p.line(x, 0.27, x + 0.07, 0.45, p.pal.line, p.lw * 0.8); }
        cog(p, -0.68, 0.22, 0.17, a * 1.4, BRASS, gearPath);
        if (Math.abs(s.bodies.shaft.w) > 0.3 && p.look.effects) for (let i = 0; i < 6; i++) { const u = (o.t * 1.3 + i / 6) % 1; p.ctx.globalAlpha = (1 - u) * 0.7; p.disc(Math.sin(i * 9) * 0.34, 0.04 - u * 0.28, 0.02, '#fffaf0', p.pal.line, p.lw * 0.2); p.ctx.globalAlpha = 1; }
      });
    },
    m_saw(p, s, o) {
      const a = s.bodies.shaft.a * 5;
      o.home(() => {
        frame(p, s, o); deckArt(p, s, o);
        p.rect(0, 0.52, 1.2, 0.16, p.fill(IRON), 0.03); p.line(0, 0.5, 0, 0.22, p.fill(IRON), 0.1);
        p.ctx.save(); p.ctx.translate(0, 0.12); p.ctx.rotate(a); const pts = []; for (let i = 0; i < 18; i++) { const t = (i / 18) * TAU; pts.push([Math.cos(t) * 0.31, Math.sin(t) * 0.31], [Math.cos(t + 0.26) * 0.25, Math.sin(t + 0.26) * 0.25]); } p.shape(pts, p.fill('#c9d1da')); p.disc(0, 0, 0.1, p.fill(BRASS)); p.line(-0.2, 0, 0.2, 0, p.pal.line, p.lw * 0.6); p.ctx.restore();
        if (Math.abs(s.bodies.shaft.w) > 0.3 && p.look.effects) for (let i = 0; i < 7; i++) { const u = (o.t * 2 + i / 7) % 1; p.disc(0.2 + u * 0.5, -0.16 + Math.sin(u * Math.PI) * 0.22 * ((i % 3) / 2 + 0.4), 0.016, p.fill('#d9b26a'), null); }
      });
    },
    m_bottler(p, s, o) {
      const a = s.bodies.shaft.a; const dip = Math.max(0, Math.sin(a * 2)) * 0.12;
      o.home(() => {
        frame(p, s, o); deckArt(p, s, o);
        p.rect(0, 0.48, 0.96, 0.48, p.fill('#3f8f83'), 0.2);
        for (let i = 0; i < 3; i++) { const x = -0.26 + i * 0.26; p.disc(x, 0.5, 0.09, p.pal.flat ? p.pal.paper : '#bfe6ff'); const u = (o.t * 0.8 + i * 0.37) % 1; if (Math.abs(s.bodies.shaft.w) > 0.3) p.disc(x, 0.45 + u * 0.1, 0.016, p.pal.line, null); }
        p.rect(0, 0.2 - dip / 2, 0.08, 0.1 + dip, p.fill(STEEL), 0.01); p.rect(0, 0.13 - dip, 0.2, 0.06, p.fill(BRASS), 0.01);
        cog(p, -0.7, 0.14, 0.16, a, STEEL, gearPath);
      });
    },
    m_lift(p, s, o) {
      const a = s.bodies.shaft.a;
      o.home(() => {
        frame(p, s, o); deckArt(p, s, o);
        for (const x of [-0.26, 0.26]) p.rect(x, 0.27, 0.07, 1.04, p.fill(IRON), 0.01);
        cog(p, 0, 0.58, 0.2, a, BRASS, gearPath); p.disc(0, -0.1, 0.1, p.fill(STEEL));
        const shift = (((a * 0.12) % 0.34) + 0.34) % 0.34;
        for (let y = -0.2 + shift; y < 0.62; y += 0.34) { p.shape([[-0.23, y + 0.1], [-0.09, y + 0.1], [-0.11, y], [-0.21, y]], p.fill('#c8703f')); p.shape([[0.09, 0.42 - y + 0.1], [0.23, 0.42 - y + 0.1], [0.21, 0.42 - y + 0.2], [0.11, 0.42 - y + 0.2]], p.fill('#c8703f')); }
      });
    },
    m_chopper(p, s, o) {
      const drop = ramDrop(s.bodies.shaft.a); const y = 0.46 - drop * 0.7;
      o.home(() => {
        frame(p, s, o); deckArt(p, s, o);
        p.rect(0, 0.64, 0.7, 0.14, p.fill(IRON), 0.03); p.line(0, 0.6, 0, y + 0.18, p.pal.line, 0.08 + p.lw); p.line(0, 0.6, 0, y + 0.18, p.fill(STEEL), 0.08);
        p.shape([[-0.07, y - 0.06], [0.07, y + 0.06], [0.12, y + 0.34], [-0.12, y + 0.34]], p.fill('#c9d1da')); p.rect(0, y + 0.36, 0.3, 0.08, p.fill(COPPER), 0.02);
        cog(p, -0.62, 0.2, 0.2, s.bodies.shaft.a * 1.5, BRASS, gearPath);
      });
    },
    m_pump(p, s, o) {
      const a = s.bodies.shaft.a; const level = Math.min(1, s.clock);
      o.home(() => {
        frame(p, s, o);
        const arm = Math.sin(a) * 0.22;
        p.shape([[-0.62, -0.52], [-0.5, 0.18], [-0.38, -0.52]], p.fill(IRON)); p.line(-0.8, 0.18 - arm, -0.2, 0.18 + arm, p.pal.line, 0.09 + p.lw); p.line(-0.8, 0.18 - arm, -0.2, 0.18 + arm, p.fill('#cf4a3c'), 0.09); p.line(-0.22, 0.18 + arm, -0.22, -0.44, p.fill(STEEL), 0.05); p.disc(-0.5, 0.18, 0.06, p.fill(BRASS));
        p.rect(0.4, -0.12, 0.84, 0.78, p.pal.flat ? p.pal.paper : '#dbeff7', 0.05);
        if (level > 0.02) p.rect(0.4, -0.5 + level * 0.37, 0.76, level * 0.74, p.pal.flat ? p.pal.fill() : '#6fb6d9', 0.02, null);
        p.rect(0.4, -0.12, 0.84, 0.78, null, 0.05); p.line(-0.22, -0.44, 0.0, -0.44, p.fill(STEEL), 0.06);
        if (s.clock > 1 && p.look.effects) for (let i = 0; i < 18; i++) { const u = (o.t * 1.2 + i / 18) % 1; const d = (i % 6 - 2.5) / 2.5; p.disc(0.4 + d * u * 0.34, 0.27 + u * 0.9 * (1 - u) * 1.6 + 0.02, 0.022, p.pal.flat ? p.pal.line : '#6fb6d9', null); }
      });
    },
    m_dynamo(p, s, o) {
      const a = s.bodies.shaft.a;
      o.home(() => {
        frame(p, s, o);
        p.rect(0, -0.46, 0.9, 0.12, p.fill(DARK), 0.02);
        p.disc(0, 0, 0.44, p.fill('#3f8f83'));
        for (let i = 0; i < 10; i++) { const t = a + (i / 10) * TAU; p.disc(Math.cos(t) * 0.31, Math.sin(t) * 0.31, 0.065, p.fill(COPPER)); }
        p.disc(0, 0, 0.19, p.fill(IRON)); p.disc(0, 0, 0.06, p.fill(BRASS));
        p.disc(0.72, 0.36, 0.08, s.out ? '#ffd15c' : p.fill(IRON));
        if (s.out && p.look.effects) for (let i = 0; i < 3; i++) { const t = o.t * 9 + i * 2.1; const x = -0.58 + Math.sin(t) * 0.04; p.line(x, 0.18 - i * 0.18, x - 0.1, 0.12 - i * 0.18, p.pal.accent, p.lw); p.line(x - 0.1, 0.12 - i * 0.18, x - 0.04, 0.1 - i * 0.18, p.pal.accent, p.lw); }
      });
    },
    m_furnace(p, s, o) {
      o.home(() => {
        frame(p, s, o); deckArt(p, s, o);
        p.shape([[-0.2, -0.28], [-0.2, 0.42], [0.1, 0.66], [0.66, 0.66], [0.9, 0.42], [0.9, -0.28]], p.fill(BRICK));
        for (const y of [-0.06, 0.16, 0.38]) p.line(-0.2, y, 0.9, y, p.pal.line, p.lw * 0.4);
        p.ctx.beginPath(); p.ctx.moveTo(0.02, -0.28); p.ctx.lineTo(0.02, 0.08); p.ctx.arc(0.34, 0.08, 0.32, Math.PI, 0, true); p.ctx.lineTo(0.66, -0.28); p.finish(p.pal.flat ? p.pal.paper : '#2a1812');
        const flare = Math.min(1, s.clock / 0.4);
        for (let i = 0; i < 6; i++) { const x = 0.1 + i * 0.095; const h = 0.08 + 0.1 * Math.abs(Math.sin(o.t * (6 + i) + i)) + flare * 0.22; p.shape([[x - 0.04, -0.27], [x, -0.27 + h], [x + 0.04, -0.27]], p.pal.flat ? p.pal.fill() : i % 2 ? '#ffb02e' : '#ff6a2a', null); }
        p.line(0.4, 0.66, 0.4, RAIL.steam + 0.1, p.fill(COPPER), 0.08);
      });
    },
  };
}
const LOAD_COLOUR = { ore: '#6f8c7a', grain: '#e0bd5c', logs: '#8c5f38', glass: '#a8dbe0' };
/** The things on the belts, drawn over every module on their layer: each load, and what it has been made into. */
export function drawOre(p, sim, layer) {
  for (const b of sim.ore) {
    if (!b.active || b.layer !== layer) continue;
    const c = p.ctx; c.save(); c.translate(b.x, b.y); c.rotate(b.a);
    const load = b.part.p.load;
    // a sliced lump keeps the colour of what it was cut from
    if (b.dynamic) { const tint = b.stamped ? [BRASS, '#f3ead6', '#d9a964', '#5fa779'][b.stamped - 1] : LOAD_COLOUR[load] || LOAD_COLOUR.ore; for (const s of b.shapes) p.shape(s.v, p.fill(tint)); c.restore(); continue; }
    if (b.stamped === 1) { p.shape([[-0.14, -0.07], [0.14, -0.07], [0.09, 0.07], [-0.09, 0.07]], p.fill(BRASS)); p.line(-0.06, 0.02, 0.06, 0.02, p.pal.line, p.lw * 0.6); } else if (b.stamped === 2) { p.shape([[-0.11, -0.09], [0.11, -0.09], [0.09, 0.07], [0.02, 0.05], [0.05, 0.11], [-0.05, 0.11], [-0.02, 0.05], [-0.09, 0.07]], p.fill('#f3ead6')); p.line(-0.05, -0.02, 0.05, -0.02, p.pal.line, p.lw * 0.7); } else if (b.stamped === 3) { for (const y of [-0.055, 0.01, 0.075]) p.rect(0, y, 0.27, 0.052, p.fill('#d9a964'), 0.006); } else if (b.stamped === 4) { p.rect(0, -0.025, 0.12, 0.15, p.fill('#5fa779'), 0.04); p.rect(0, 0.075, 0.05, 0.07, p.fill('#5fa779'), 0.01); p.rect(0, 0.115, 0.055, 0.03, p.fill('#a4703f'), 0.005); p.rect(0, -0.03, 0.1, 0.045, p.pal.paper, 0.004); } else if (load === 'logs') { p.disc(0, 0, 0.115, p.fill('#8c5f38')); p.disc(0, 0, 0.075, p.fill('#d9a964')); p.disc(0, 0, 0.035, null, p.pal.line, p.lw * 0.5); } else { p.shape(b.shapes[0].v, p.fill(LOAD_COLOUR[load] || LOAD_COLOUR.ore)); p.line(-0.05, 0.02, 0.02, 0.06, p.pal.line, p.lw * 0.5); p.line(0.02, 0.06, 0.06, -0.02, p.pal.line, p.lw * 0.5); }
    c.restore();
  }
}
