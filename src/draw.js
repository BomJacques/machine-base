// Draws a machine as it stands in a sim. The stage and every export go through drawMachine.
// World units are drawn y up. Line widths in the look are in pixels at a 900 pixel tall picture, and scale with the size.
import { place, rad, TAU } from './geom.js';
import { worldShapes } from './sim.js';
import { describe } from './parts.js';
import { isModule } from './modules.js';
import { moduleArt, drawOre, casingOf } from './moddraw.js';
import { routePoints, beltRuns } from './route.js';
import { BELT_WIDTH, beltLoop, alongLoop, beltTravel } from './belt.js';
import { mechArt } from './mechdraw.js';
import { decorArt, paintLight } from './cozy.js';
import { OBJECTS, OBJECT_COLOURS } from './items.js';
import { itemArt, drawThing, drawItems } from './itemdraw.js';
import { planSupports } from './supports.js';
import { houseArt, drawHouseBack, drawHouseFront, shake } from './housedraw.js';
import { FLOWS, ITEM_TYPES, isAppliance } from './appliances.js';
import { drawSupports } from './supportdraw.js';

export const LOOK_DEFAULTS = Object.freeze({ style: 'workshop', line: 1.6, grid: true, shadow: true, effects: true, pipes: true, wires: true, labels: false, haze: true, mains: 1, network: false, light: 'day', casing: 'clear', support: 'auto', supportStyle: 'mixed', supportLoose: false, flow: true, paper: null });
export const STYLES = [['workshop', 'Workshop'], ['blueprint', 'Blueprint'], ['ink', 'Ink'], ['night', 'Night shift'], ['silhouette', 'Silhouette']];

const BASE = { steel: '#8f9bab', brass: '#d3a03c', copper: '#c8703f', iron: '#5d6572', wood: '#b98a55', rubber: '#d4574e', cork: '#dcb583', paint: '#3f8f83', red: '#cf4a3c', cream: '#efe6cf', hose: '#4a4f57', belt: '#3b3b40', rope: '#a58455' };
const PART_COLOR = { emitter: 'paint', wire: 'iron', saw: 'steel', chopper: 'copper', guillotine: 'wood', throttle: 'wood', m_chopper: 'cream', m_mill: 'cream', m_saw: 'cream', m_bottler: 'cream', m_lift: 'cream', m_pump: 'cream', m_dynamo: 'cream', rack: 'steel', worm: 'brass', ratchet: 'copper', geneva: 'copper', escapement: 'wood', waterwheel: 'wood', windmill: 'cream', handcrank: 'copper', clockwork: 'brass', switch: 'wood', battery: 'paint', lantern: 'iron', kettle: 'copper', rug: 'red', m_boiler: 'cream', m_engine: 'cream', m_motor: 'cream', m_furnace: 'cream', m_flywheel: 'cream', m_gearbox: 'cream', m_cogs: 'cream', m_compressor: 'cream', m_pistons: 'cream', m_whistle: 'cream', m_gauges: 'cream', m_hopper: 'cream', m_belt: 'cream', m_press: 'cream', cog: 'brass', motor: 'paint', pulley: 'steel', crank: 'copper', cam: 'copper', paddle: 'wood', lever: 'wood', hammer: 'iron', slider: 'steel', compressor: 'paint', tank: 'red', valve: 'brass', piston: 'steel', bellows: 'wood', nozzle: 'copper', whistle: 'brass', gauge: 'cream', plank: 'wood', block: 'iron', funnel: 'steel', peg: 'iron', gate: 'red', conveyor: 'iron', ball: 'wood', box: 'wood', domino: 'cream', weight: 'iron', feeder: 'paint', pad: 'red', button: 'iron', sensor: 'iron', timer: 'cream', lamp: 'cream', bell: 'brass', label: 'cream' };
const LAMPS = { amber: '#ffbb33', red: '#ff5544', green: '#4fdc70', blue: '#55a8ff' };

export function palette(look) {
  const paper = look.paper;
  if (look.style === 'blueprint') return { paper: paper || '#1d4e86', grid: 'rgba(255,255,255,.13)', floor: '#17406f', line: '#eaf4ff', fill: () => 'rgba(190,220,255,.10)', accent: '#ffe27a', rope: '#eaf4ff', belt: '#cfe4ff', hose: '#a9cdf5', text: '#eaf4ff', flat: false };
  if (look.style === 'ink') return { paper: paper || '#ffffff', grid: 'rgba(0,0,0,.07)', floor: '#ffffff', line: '#141416', fill: () => '#ffffff', accent: '#141416', rope: '#141416', belt: '#141416', hose: '#141416', text: '#141416', flat: false };
  if (look.style === 'silhouette') return { paper: paper || '#f4f1e9', grid: 'rgba(0,0,0,.06)', floor: '#2a2a2e', line: '#1c1c20', fill: () => '#2a2a2e', accent: '#cf4a3c', rope: '#1c1c20', belt: '#1c1c20', hose: '#4a4a50', text: '#f4f1e9', flat: true };
  if (look.style === 'night') return { paper: paper || '#17181d', grid: 'rgba(255,255,255,.06)', floor: '#22242b', line: '#0a0a0d', fill: (c) => shade(c, -0.12), accent: '#ffd15c', rope: '#c9a777', belt: '#8b8e99', hose: '#7d8698', text: '#e8e8ee', flat: false };
  return { paper: paper || '#efe9da', grid: 'rgba(70,55,30,.09)', floor: '#cdbf9f', line: '#2b2620', fill: (c) => c, accent: '#cf4a3c', rope: '#8a6a3c', belt: '#3b3b40', hose: '#59616d', text: '#2b2620', flat: false };
}
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}

/** The picture-to-world map: view is { x, y, zoom, top }, with the whole stage fitting when zoom is 1. top is the share of the height kept clear for buttons. */
export function camera(world, view, W, H) {
  const top = view.top || 0; const mid = (H * (1 + top)) / 2;
  const fit = Math.min(W / (world.width + 0.5), (H * (1 - top)) / (world.height + 0.7));
  const k = fit * (view.zoom || 1); const cx = view.x ?? 0; const cy = view.y ?? world.height / 2 - 0.05;
  return { k, W, H, cx, cy, mid, toScreen: (x, y) => [W / 2 + (x - cx) * k, mid - (y - cy) * k], toWorld: (sx, sy) => [cx + (sx - W / 2) / k, cy - (sy - mid) / k] };
}

// ---------------------------------------------------------------------------------------------------------------
// Little pens, all in world units
// ---------------------------------------------------------------------------------------------------------------
export function pen(ctx, pal, look, px) {
  const lw = look.line * px;
  const path = (pts, close = true) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (close) ctx.closePath(); };
  const finish = (fill, line = pal.line, width = lw) => {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line && width > 0) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.stroke(); }
  };
  return {
    ctx, pal, lw, px, path, finish,
    fill: (c) => pal.fill(c),
    disc(x, y, r, fill, line, width) { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); finish(fill, line, width); },
    shape(pts, fill, line, width) { path(pts); finish(fill, line, width); },
    rect(x, y, w, h, fill, round = 0, line, width) { ctx.beginPath(); if (round && ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, round); else ctx.rect(x - w / 2, y - h / 2, w, h); finish(fill, line, width); },
    line(x0, y0, x1, y1, color = pal.line, width = lw) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); },
    /** Upright words at a world point. */
    text(str, x, y, size, color = pal.text, weight = 700, room = null) { ctx.save(); ctx.translate(x, y); ctx.scale(size / 100, -size / 100); ctx.fillStyle = color; ctx.font = `${weight} 100px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (room) ctx.fillText(str, 0, 0, (room / size) * 100); else ctx.fillText(str, 0, 0); ctx.restore(); },
  };
}

export function gearPath(ctx, r, teeth, turnBy) {
  const outer = r + 0.032; const inner = r - 0.036; const step = TAU / teeth;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = turnBy + i * step;
    // a tooth centred on a, with the gap after it
    const pts = [[inner, a - step * 0.36], [outer, a - step * 0.17], [outer, a + step * 0.17], [inner, a + step * 0.36]];
    for (const [rr, t] of pts) { if (i === 0 && rr === inner && t < a) ctx.moveTo(Math.cos(t) * rr, Math.sin(t) * rr); else ctx.lineTo(Math.cos(t) * rr, Math.sin(t) * rr); }
  }
  ctx.closePath();
}

function spokes(p, r, n, color) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; p.disc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.17, p.pal.paper, p.pal.line, p.lw * 0.7); } if (color) p.disc(0, 0, r * 0.2, color); }
const hub = (p, r = 0.07) => { p.disc(0, 0, r, p.fill(BASE.iron)); p.disc(0, 0, r * 0.35, p.pal.line, null); };
const pin = (p, x, y) => { p.disc(x, y, 0.07, p.fill(BASE.red)); p.disc(x, y, 0.022, p.pal.line, null); };

/** How each part looks. (x, y) frames: `at(body, fn)` draws in a body's own frame, `home(fn)` in the part's. */
const ART = {
  cog(p, s, { at, color }) {
    const b = s.bodies.main; const r = b.radius;
    at(b, () => { gearPath(p.ctx, r, s.part.p.teeth, b.phase || 0); p.finish(p.fill(color)); p.disc(0, 0, r * 0.78, null, p.pal.line, p.lw * 0.7); if (r > 0.3) spokes(p, r, 5); else p.line(0, 0, r * 0.7, 0); hub(p, Math.min(0.09, r * 0.35)); if (s.part.p.pin > 0) pin(p, s.part.p.pin * r, 0); });
  },
  motor(p, s, { at, home, color }) {
    const b = s.bodies.main; const r = b.radius;
    home(() => { p.rect(0, -r - 0.14, 0.22, 0.14, p.fill(s.active ? '#4fbf6a' : BASE.iron), 0.03); });
    at(b, () => { gearPath(p.ctx, r, s.part.p.teeth, b.phase || 0); p.finish(p.fill(BASE.brass)); p.disc(0, 0, r * 0.74, p.fill(color)); p.line(-r * 0.55, 0, r * 0.55, 0); p.line(0, -r * 0.55, 0, r * 0.55); hub(p); if (s.part.p.pin > 0) pin(p, s.part.p.pin * r, 0); });
    // an arrow showing which way it drives
    home(() => { const d = Math.sign(s.part.p.speed) || 1; const c = p.ctx; c.beginPath(); c.arc(0, 0, r + 0.1, d > 0 ? 0.5 : 2.6, d > 0 ? 1.9 : 1.2, d < 0); p.finish(null, p.pal.accent, p.lw * 1.2); const t = d > 0 ? 1.9 : 1.2; const x = Math.cos(t) * (r + 0.1); const y = Math.sin(t) * (r + 0.1); const dir = t + (d * Math.PI) / 2; p.shape([[x + Math.cos(dir) * 0.09, y + Math.sin(dir) * 0.09], [x + Math.cos(t) * 0.05, y + Math.sin(t) * 0.05], [x - Math.cos(t) * 0.05, y - Math.sin(t) * 0.05]], p.pal.accent, null); });
  },
  pulley(p, s, { at, color }) {
    const b = s.bodies.main; const r = b.radius;
    at(b, () => { p.disc(0, 0, r, p.fill(color)); p.disc(0, 0, r * 0.82, null, p.pal.line, p.lw * 0.7); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; p.line(0, 0, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, p.pal.line, p.lw * 1.6); } hub(p); if (s.part.p.pin > 0) pin(p, s.part.p.pin * r, 0); }, b.spin);
  },
  crank(p, s, { at, color }) {
    const b = s.bodies.main; const r = b.radius;
    at(b, () => { p.disc(0, 0, r, p.fill(color)); p.disc(0, 0, r * 0.88, null, p.pal.line, p.lw * 0.6); p.rect(s.part.p.pin * r / 2, 0, s.part.p.pin * r, 0.11, p.fill(BASE.iron), 0.05); hub(p, 0.09); pin(p, s.part.p.pin * r, 0); }, b.spin);
  },
  cam(p, s, { at, color }) { const b = s.bodies.main; at(b, () => { p.shape(b.shapes[0].v, p.fill(color)); p.disc(0, 0, s.part.p.radius * 0.6, null, p.pal.line, p.lw * 0.6); hub(p); }); },
  paddle(p, s, { at, color }) { const b = s.bodies.main; at(b, () => { for (const sh of b.shapes.slice(1)) p.shape(sh.v, p.fill(color)); p.disc(0, 0, 0.14, p.fill(BASE.iron)); hub(p, 0.06); }); },
  lever(p, s, { at, home, color }) {
    const b = s.bodies.main;
    home(() => p.shape([[0, -0.02], [-0.17, -0.34], [0.17, -0.34]], p.fill(BASE.iron)), true);
    at(b, () => { p.shape(b.shapes[0].v, p.fill(color)); const l = -s.part.p.pivot * s.part.p.length; const r = (1 - s.part.p.pivot) * s.part.p.length; for (const x of [l + 0.07, r - 0.07]) p.disc(x, 0, 0.025, p.pal.line, null); hub(p, 0.055); });
  },
  hammer(p, s, { at, home, color }) {
    const b = s.bodies.main;
    at(b, () => { p.shape(b.shapes[0].v, p.fill(BASE.wood)); p.shape(b.shapes[1].v, p.fill(color)); hub(p, 0.08); });
    home(() => { if (s.part.p.held) p.disc(0, 0.22, 0.05, p.fill(b.frozen ? BASE.red : '#4fbf6a')); }, true);
  },
  slider(p, s, { at, home, color }) {
    const t = s.part.p.travel;
    home(() => { p.rect(t / 2, 0, t + 0.16, 0.07, p.fill(BASE.iron), 0.03); for (const x of [-0.08, t + 0.08]) p.rect(x, 0, 0.07, 0.2, p.fill(BASE.iron), 0.02); });
    const b = s.bodies.main; at(b, () => { p.shape(b.shapes[0].v, p.fill(color)); p.disc(0, 0, 0.05, p.fill(BASE.iron)); });
  },
  compressor(p, s, { home, color, t }) {
    home(() => { const j = s.active && p.look.effects ? Math.sin(t * 60) * 0.006 : 0; p.rect(0, j, 0.9, 0.6, p.fill(color), 0.08); p.disc(-0.2, j, 0.19, p.fill(BASE.cream)); const a = s.active ? t * 9 : 0.6; for (let i = 0; i < 3; i++) { const q = a + (i / 3) * TAU; p.line(-0.2, j, -0.2 + Math.cos(q) * 0.15, j + Math.sin(q) * 0.15, p.pal.line, p.lw * 1.5); } for (let i = 0; i < 3; i++) p.line(0.12, j - 0.14 + i * 0.12, 0.34, j - 0.14 + i * 0.12); });
  },
  tank(p, s, { home, color, bar }) {
    home(() => { const b = s.def.bodies[0]; const { w, h } = b; p.rect(0, 0, w, h, p.fill(color), h / 2); for (const x of [-w / 4, w / 4]) p.line(x, -h / 2, x, h / 2, p.pal.line, p.lw * 0.7); p.text(`${bar.toFixed(1)}`, 0, 0, Math.min(0.24, h * 0.42), p.look.style === 'workshop' || p.look.style === 'night' ? '#fff' : p.pal.line === '#1c1c20' ? p.pal.text : p.pal.line); });
  },
  valve(p, s, { home, color }) {
    home(() => { p.rect(0, 0, 0.46, 0.34, p.fill(color), 0.04); p.shape([[-0.15, 0.09], [0, 0], [-0.15, -0.09]], s.active ? p.pal.accent : p.pal.paper); p.shape([[0.15, 0.09], [0, 0], [0.15, -0.09]], s.active ? p.pal.accent : p.pal.paper); p.rect(0, 0.23, 0.08, 0.12, p.fill(BASE.iron)); p.rect(0, s.active ? 0.31 : 0.28, 0.2, 0.05, p.fill(s.active ? '#4fbf6a' : BASE.red), 0.02); });
  },
  piston(p, s, { at, home, color }) {
    const q = s.part.p; const L = q.travel + 0.25; const b = s.bodies.main;
    home(() => { const rod = 0.12 + b.s; p.rect(rod / 2 - 0.12, 0, rod + 0.24, 0.09, p.fill(BASE.steel)); p.rect(-L / 2, 0, L, q.bore, p.fill(color), 0.05); p.rect(-0.04, 0, 0.1, q.bore * 1.14, p.fill(BASE.iron), 0.02); p.rect(-L + 0.05, 0, 0.1, q.bore * 1.14, p.fill(BASE.iron), 0.02); });
    at(b, () => p.shape(b.shapes[0].v, p.fill(BASE.iron)));
  },
  bellows(p, s, { at, home, color }) {
    const q = s.part.p; const b = s.bodies.main;
    home(() => {
      const top = q.height - b.s - 0.05; const bottom = 0.08; const folds = 5; const w = q.width / 2; const pts = [];
      for (let i = 0; i <= folds * 2; i++) pts.push([(i % 2 ? w * 0.72 : w * 0.94), bottom + ((top - bottom) * i) / (folds * 2)]);
      p.shape([...pts, ...pts.slice().reverse().map(([x, y]) => [-x, y])], p.fill(shade(color, -0.2)));
      p.rect(0, 0.04, q.width, 0.08, p.fill(BASE.iron), 0.02);
    });
    at(b, () => p.shape([[-0.05, -q.width / 2], [0.05, -q.width / 2], [0.05, q.width / 2], [-0.05, q.width / 2]], p.fill(color)), Math.PI / 2);
  },
  nozzle(p, s, { home, color }) { home(() => { p.shape(s.def.bodies[0].shapes[0].v, p.fill(color)); p.rect(-0.34, 0, 0.1, 0.38, p.fill(BASE.iron), 0.02); }); },
  whistle(p, s, { home, color }) { home(() => { p.rect(0, -0.16, 0.1, 0.22, p.fill(BASE.iron)); p.rect(0, 0.08, 0.22, 0.34, p.fill(color), 0.1); p.rect(0, 0.05, 0.16, 0.04, p.pal.line); p.disc(0, 0.28, 0.045, p.fill(color)); }); },
  gauge(p, s, { home, color, bar }) {
    home(() => { p.rect(0, -0.32, 0.08, 0.14, p.fill(BASE.iron)); p.disc(0, 0, 0.28, p.fill(BASE.brass)); p.disc(0, 0, 0.22, p.fill(color)); for (let i = 0; i <= 6; i++) { const a = Math.PI * 1.25 - (i / 6) * Math.PI * 1.5; p.line(Math.cos(a) * 0.17, Math.sin(a) * 0.17, Math.cos(a) * 0.21, Math.sin(a) * 0.21, p.pal.line, p.lw * 0.7); } const a = Math.PI * 1.25 - (Math.max(0, Math.min(6, bar - 1)) / 6) * Math.PI * 1.5; p.line(0, 0, Math.cos(a) * 0.17, Math.sin(a) * 0.17, p.pal.accent, p.lw * 1.4); p.disc(0, 0, 0.03, p.pal.line, null); });
  },
  plank(p, s, { at, color }) { const b = s.bodies.main; at(b, () => { p.shape(b.shapes[0].v, p.fill(color)); const h = s.part.p.length / 2; for (const x of [-h + 0.1, h - 0.1]) if (h > 0.2) p.disc(x, 0, 0.022, p.pal.line, null); }); },
  block(p, s, { at, color }) { const b = s.bodies.main; at(b, () => { p.shape(b.shapes[0].v, p.fill(color)); const { w, h } = s.part.p; if (w > 0.3 && h > 0.3) p.rect(0, 0, w - 0.14, h - 0.14, null, 0.02, p.pal.line, p.lw * 0.5); }); },
  funnel(p, s, { at, color }) { const b = s.bodies.main; at(b, () => b.shapes.forEach((sh) => p.shape(sh.v, p.fill(color)))); },
  peg(p, s, { at, color }) { const b = s.bodies.main; at(b, () => { p.disc(0, 0, s.part.p.radius, p.fill(color)); p.disc(0, 0, s.part.p.radius * 0.35, p.pal.paper, null); }); },
  gate(p, s, { at, home, color }) {
    const L = s.part.p.length;
    home(() => { p.rect(L / 2 + 0.02, 0, 0.06, s.part.p.thick + 0.12, p.fill(BASE.iron)); }, true);
    const b = s.bodies.main; at(b, () => { p.shape(b.shapes[0].v, p.fill(color)); for (let x = -L / 2 + 0.15; x < L / 2 - 0.05; x += 0.22) p.line(x, -s.part.p.thick / 2, x + 0.08, s.part.p.thick / 2, p.pal.paper, p.lw * 1.6); });
  },
  conveyor(p, s, { home, color }) {
    const L = s.part.p.length; const R = 0.18; const roll = s.bodies.roller.a;
    home(() => {
      p.rect(0, 0, L, R * 2, p.fill(BASE.hose), R);
      p.rect(0, 0, L - 0.1, R * 1.4, p.fill(color), R * 0.7);
      const n = Math.max(2, Math.round(L / 0.55));
      for (let i = 0; i < n; i++) { const x = -L / 2 + R + ((L - 2 * R) * i) / (n - 1); p.disc(x, 0, R * 0.55, p.fill(BASE.steel)); p.line(x, 0, x + Math.cos(roll) * R * 0.5, Math.sin(roll) * R * 0.5); }
      const gap = 0.24; const shift = (((-roll * R) % gap) + gap) % gap;
      for (let x = -L / 2 + R + shift; x < L / 2 - R; x += gap) { p.line(x, R, x, R - 0.05, p.pal.paper, p.lw); p.line(-x, -R, -x, -R + 0.05, p.pal.paper, p.lw); }
    });
  },
  ball(p, s, { at, color }) {
    const b = s.bodies.main; const r = s.part.p.radius;
    at(b, () => { p.disc(0, 0, r, p.fill(color)); p.line(-r * 0.62, 0, r * 0.62, 0, p.pal.line, p.lw * 0.7); p.disc(r * 0.42, r * 0.42, r * 0.14, p.pal.flat ? p.pal.paper : 'rgba(255,255,255,.7)', null); });
  },
  box(p, s, { at, color }) { const b = s.bodies.main; at(b, () => { p.shape(b.shapes[0].v, p.fill(color)); const { w, h } = s.part.p; p.line(-w / 2, -h / 2, w / 2, h / 2, p.pal.line, p.lw * 0.7); p.line(-w / 2, h / 2, w / 2, -h / 2, p.pal.line, p.lw * 0.7); }); },
  domino(p, s, { at, color }) { const b = s.bodies.main; at(b, () => { p.shape(b.shapes[0].v, p.fill(color)); const h = s.part.p.height; p.line(-h * 0.06, 0, h * 0.06, 0); for (const y of [-h * 0.25, h * 0.25]) p.disc(0, y, h * 0.028, p.pal.line, null); }); },
  weight(p, s, { at, color }) { const b = s.bodies.main; const size = s.def.bodies[0].size; at(b, () => { p.ctx.beginPath(); p.ctx.arc(0, size * 0.75, 0.065, 0, Math.PI); p.finish(null, p.pal.line, p.lw * 1.6); p.shape(b.shapes[0].v, p.fill(color)); p.text(`${s.part.p.mass}`, 0, -0.01, size * 0.62, p.look.style === 'ink' || p.look.style === 'blueprint' ? p.pal.line : '#fff'); }); },
  feeder(p, s, { at, home, color }) {
    home(() => p.shape([[-0.35, 0.62], [0.35, 0.62], [0.35, 0.34], [0.2, 0.22], [-0.2, 0.22], [-0.35, 0.34]], p.fill(color)));
  },
  pad(p, s, { home, color }) { home(() => { const w = s.part.p.width; p.rect(0, -0.07, w * 0.8, 0.07, p.fill(BASE.iron)); p.rect(0, s.out ? -0.025 : 0, w, 0.1, p.fill(s.out ? '#4fbf6a' : color), 0.03); }); },
  button(p, s, { home, color }) { home(() => { p.rect(0, s.touching ? 0.04 : 0.08, 0.14, 0.12, p.fill(BASE.steel)); p.rect(0, s.touching ? 0.1 : 0.15, 0.28, 0.11, p.fill(s.out ? '#4fbf6a' : BASE.red), 0.05); p.rect(0, -0.05, 0.4, 0.14, p.fill(color), 0.03); }); },
  sensor(p, s, { home, color }) {
    home(() => { const h = s.part.p.length / 2 + 0.08; p.ctx.save(); p.ctx.setLineDash([0.08, 0.06]); p.line(-h, 0, h, 0, s.out ? '#4fbf6a' : p.pal.accent, p.lw); p.ctx.restore(); for (const x of [-h, h]) { p.rect(x, 0, 0.16, 0.2, p.fill(color), 0.03); p.disc(x - Math.sign(x) * 0.05, 0, 0.03, s.out ? '#4fbf6a' : p.pal.accent, null); } });
  },
  timer(p, s, { home, color, live }) { home(() => { p.disc(0, 0, 0.28, p.fill(BASE.brass)); p.disc(0, 0, 0.22, p.fill(color)); const q = s.part.p; const frac = live ? (s.clock % q.period) / q.period : 0; p.ctx.beginPath(); p.ctx.moveTo(0, 0); p.ctx.arc(0, 0, 0.2, Math.PI / 2 - (1 - q.duty) * TAU, Math.PI / 2 - TAU, true); p.ctx.closePath(); p.finish(s.out ? 'rgba(79,191,106,.8)' : 'rgba(207,74,60,.28)', null); const a = Math.PI / 2 - frac * TAU; p.line(0, 0, Math.cos(a) * 0.18, Math.sin(a) * 0.18, p.pal.line, p.lw * 1.4); p.disc(0, 0, 0.03, p.pal.line, null); }); },
  lamp(p, s, { home }) {
    home(() => {
      const hue = LAMPS[s.part.p.hue];
      if (s.active && p.look.effects) { const g = p.ctx.createRadialGradient(0, 0, 0.1, 0, 0, 0.8); g.addColorStop(0, `${hue}aa`); g.addColorStop(1, `${hue}00`); p.disc(0, 0, 0.8, g, null); }
      p.rect(0, -0.28, 0.2, 0.16, p.fill(BASE.iron), 0.03); p.disc(0, 0, 0.22, s.active ? hue : p.pal.flat ? p.pal.fill() : shade(hue, -0.55)); p.disc(-0.07, 0.07, 0.05, 'rgba(255,255,255,.65)', null);
    });
  },
  bell(p, s, { home, color, t }) {
    home(() => {
      const sway = s.ring > 0 ? Math.sin(t * 45) * 0.09 * Math.min(1, s.ring * 2) : 0;
      p.rect(0, 0.28, 0.07, 0.1, p.fill(BASE.iron)); p.ctx.rotate(sway);
      p.ctx.beginPath(); p.ctx.moveTo(-0.27, -0.18); p.ctx.bezierCurveTo(-0.19, -0.1, -0.22, 0.26, 0, 0.26); p.ctx.bezierCurveTo(0.22, 0.26, 0.19, -0.1, 0.27, -0.18); p.ctx.closePath(); p.finish(p.fill(color)); p.disc(sway * 0.8, -0.22, 0.055, p.fill(BASE.iron));
      p.ctx.rotate(-sway);
      if (s.ring > 0 && p.look.effects) for (const d of [-1, 1]) for (let i = 1; i <= 2; i++) { p.ctx.beginPath(); p.ctx.arc(0, 0, 0.28 + i * 0.11, d > 0 ? -0.5 : Math.PI - 0.5, d > 0 ? 0.5 : Math.PI + 0.5); p.finish(null, p.pal.accent, p.lw); }
    });
  },
  label(p, s, { home, color }) { home(() => { const sh = s.def.bodies[0].shapes[0].v; p.shape(sh, p.fill(color), p.pal.line); p.text(String(s.part.p.text), 0, 0, s.part.p.size, p.pal.flat ? p.pal.text : p.pal.line, 800, sh[1][0] - sh[0][0] - 0.12); }); },
};

const MODULE_ART = moduleArt(gearPath);
Object.assign(ART, MODULE_ART, mechArt(gearPath), decorArt(), itemArt(), houseArt());
for (const type of Object.keys(OBJECTS)) ART[type] = (p, s, { at, color }) => { const b = s.bodies.main; at(b, () => drawThing(p, b.shapes, type, color)); };

// within one depth layer, back to front
const LAYER = { ...Object.fromEntries(ITEM_TYPES.map((t) => [t, 0.6])), ...Object.fromEntries(Object.keys(OBJECTS).map((k) => [k, 10])), emitter: 9.5, throttle: 5, wire: 8.5, saw: 8.2, chopper: 8.2, guillotine: 8.3, window: -1, shelf: -0.5, rug: -0.2, ...Object.fromEntries(Object.keys(MODULE_ART).map((k) => [k, 0.5])), waterwheel: 3, windmill: 3, escapement: 3, rack: 3.5, geneva: 4, worm: 4, ratchet: 4, clutch: 4, handcrank: 4, clockwork: 4, battery: 5, switch: 5, bulbs: 8.5, plant: 8, lantern: 8, kettle: 8, cat: 8.8, tinkerer: 8.8, label: 0, sensor: 1, conveyor: 2, funnel: 2, bellows: 2, slider: 3, cog: 4, pulley: 4, crank: 4, motor: 4, compressor: 5, tank: 5, valve: 5, gauge: 5, whistle: 5, nozzle: 5, timer: 5, lamp: 5, bell: 5, button: 5, pad: 5, cam: 6, paddle: 6, piston: 6, plank: 7, block: 7, peg: 7, gate: 7, hammer: 8, lever: 8, feeder: 9, box: 10, domino: 10, weight: 10, ball: 11 };

function partState(sim, part) { const P = sim.parts.get(part.id); return P ? { part, def: P.def, bodies: P.bodies, active: P.active, out: P.out, ring: P.ring, sound: P.sound, touching: P.touching || P.press > 0, clock: P.clock, P } : null; }
export const colorOf = (part) => part.color || BASE[part.p.material] || OBJECT_COLOURS[OBJECTS[part.type] ? part.type : ''] || BASE[PART_COLOR[part.type]] || BASE.steel;

function endBody(sim, end) { return sim.portAt(end)?.body || null; }
const layerOf = (part) => part.layer ?? 1;
/** A connection is drawn with the nearer of the two things it joins. */
const linkLayer = (sim, l) => Math.max(...[l.a, l.b].map((e) => { const P = sim.parts.get(e.part); return P ? layerOf(P.part) : 1; }));

/** The run of a pipe or wire in world points. */
export function linkRoute(sim, link) {
  const a = sim.portWorld(link.a); const b = sim.portWorld(link.b); if (!a || !b) return null;
  return routePoints(a, link.pins || [], b, { route: link.p.route, bend: link.p.bend, kind: link.type });
}
/** A belt's two runs and its wheels, or null. */
export function beltShape(sim, l) {
  const A = endBody(sim, l.a); const B = endBody(sim, l.b); if (!A || !B || Math.hypot(B.x - A.x, B.y - A.y) < 1e-3) return null;
  return { A, B, runs: beltRuns(A, B, l.pins || [], l.p.crossed, l.p.bend) };
}
/** A small clip where a connection is pinned in place. */
const clip = (p, x, y, r) => { p.disc(x, y, r, p.fill(BASE.iron)); p.disc(x, y, r * 0.35, p.pal.line, null); };

/** Which way round its loop a belt is going, or would go once its motor starts: 1 or -1. */
function beltWay(W) {
  if (Math.abs(W.w || 0) > 0.05) return W.w > 0 ? -1 : 1;
  const m = W.train?.motors.find((q) => q.part.p.speed != null);
  if (!m) return 1;
  const clockwise = m.part.type !== 'motor' ? m.part.p.speed > 0 : m.part.p.speed < 0;
  return (clockwise ? 1 : -1) * Math.sign(W.k / m.k || 1);
}

/** One belt, in the style, size and marks chosen for it. Everything on it travels with the wheels. */
export function paintBelt(p, loop, look, travel, way = 1) {
  const c = p.ctx; const { style, marks } = look; const w = BELT_WIDTH * look.thick; const gap = look.pitch;
  const color = look.color || (style === 'chain' ? BASE.iron : style === 'cord' ? p.pal.rope : p.pal.belt);
  const body = p.pal.flat || p.look.style === 'ink' || p.look.style === 'blueprint' ? (look.color || p.pal.belt) : color;
  const trim = look.trim || (p.look.style === 'ink' ? '#ffffff' : p.pal.paper);
  const stroke = (col, width) => { p.path(loop.pts, false); p.finish(null, col, width); };
  const edged = (width) => { stroke(p.pal.line, width + p.lw * 1.2); stroke(body, width); };
  /** Draws something at places along the belt, turned to lie along it: +x is along, -y is towards the inside. */
  const each = (spacing, every, fn, move = travel) => { for (const q of alongLoop(loop, spacing, move, every)) { c.save(); c.translate(q.x, q.y); c.rotate(Math.atan2(q.uy, q.ux)); fn(q.n); c.restore(); } };
  c.save(); c.lineCap = 'butt';
  if (style === 'flat') edged(w);
  else if (style === 'vee') { edged(w * 1.35); stroke(p.pal.line, w * 0.62); stroke(body, w * 0.42); }
  else if (style === 'toothed') {
    const step = 0.12 * gap;
    each(step, 1, () => p.rect(0, -w * 0.62, Math.min(step * 0.55, w), w * 0.62, body, 0.008, p.pal.line, p.lw * 0.7));
    edged(w * 0.62);
  } else if (style === 'chain') {
    const link = 0.13 * gap * Math.max(0.8, look.thick * 0.8);
    stroke(p.pal.line, w * 0.18 + p.lw);
    each(link, 2, (n) => { const wide = n % 2 === 0; p.rect(0, 0, link * 1.14, w * (wide ? 1 : 0.62), body, w * 0.3, p.pal.line, p.lw * 0.8); p.disc(-link * 0.38, 0, w * 0.17, p.pal.paper, p.pal.line, p.lw * 0.6); });
  } else {
    edged(w * 0.75);
    each(0.075 * gap, 1, () => p.line(-w * 0.26, -w * 0.32, w * 0.26, w * 0.32, p.pal.line, p.lw * 0.9));
  }
  // marks, widely spaced enough for the eye to follow which way they go
  if (marks === 'tracer') each(0.62 * gap, 1, () => p.rect(0, 0, Math.max(0.07, w * 0.8), w * (style === 'vee' ? 1.3 : style === 'toothed' ? 0.6 : 0.95), trim, 0.012, p.pal.line, p.lw * 0.5));
  else if (marks === 'stitch') each(0.15 * gap, 1, () => p.line(-0.034 * gap, 0, 0.034 * gap, 0, trim, Math.max(p.lw, w * 0.14)));
  else if (marks === 'stripes') each(0.22 * gap, 2, (n) => p.shape([[-w * 0.55, -w * 0.46], [-w * 0.05, -w * 0.46], [w * 0.55, w * 0.46], [w * 0.05, w * 0.46]], n % 2 ? trim : p.pal.line, null));
  else if (marks === 'dots') each(0.2 * gap, 3, (n) => p.disc(0, 0, w * (n % 3 ? 0.2 : 0.34), trim, p.pal.line, p.lw * 0.5));
  else if (marks === 'arrows') each(0.5 * gap, 1, () => { const k = Math.max(0.05, w * 0.75) * way; p.shape([[k, 0], [-k * 0.5, k * 0.62], [-k * 0.1, 0], [-k * 0.5, -k * 0.62]], trim, p.pal.line, p.lw * 0.6); });
  c.restore();
}

/** Parts whose drawing has no rim of the right size where a belt would sit: they get a drive pulley of their own. */
const needsPulley = (type) => isModule(type) || isAppliance(type) || ['cam', 'paddle', 'worm', 'waterwheel', 'windmill'].includes(type);
/** A drive pulley on its bearing, turning with the shaft under it, so that a belt is seen to be driving something. */
function drivePulley(p, sim, body) {
  const c = p.ctx; const r = body.radius; const part = body.part;
  // moved off the middle of a module, it is fed by a short chain from the shaft
  if (isModule(part.type) && Math.hypot(part.p.px, part.p.py) > 0.05) {
    const from = sim.parts.get(part.id).bodies[sim.parts.get(part.id).def.takeFrom];
    const d = Math.hypot(body.x - from.x, body.y - from.y); const nx = (-(body.y - from.y) / d) * 0.07; const ny = ((body.x - from.x) / d) * 0.07;
    c.save(); c.setLineDash([0.05, 0.05]); c.lineDashOffset = -body.a * 0.07;
    for (const k of [1, -1]) p.line(from.x + nx * k, from.y + ny * k, body.x + nx * k, body.y + ny * k, p.pal.belt, p.lw * 2.4);
    c.restore(); p.disc(from.x, from.y, 0.09, p.fill(BASE.brass));
  }
  c.save(); c.translate(body.x, body.y);
  p.disc(0, 0, r * 1.12, p.pal.flat ? p.pal.fill() : 'rgba(30,22,10,.18)', null);
  p.disc(0, 0, r, p.fill(BASE.steel)); p.disc(0, 0, r * 0.76, p.fill(BASE.iron), p.pal.line, p.lw * 0.7);
  c.rotate(body.a + (body.spin || 0));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; p.disc(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46, r * 0.15, p.pal.paper, p.pal.line, p.lw * 0.5); }
  p.line(0, 0, r * 0.74, 0, p.pal.line, p.lw);
  p.disc(0, 0, r * 0.22, p.fill(BASE.brass)); p.disc(0, 0, r * 0.08, p.pal.line, null);
  c.restore();
}

/** Whether a wheel is a module's drive wheel set behind the unit. */
const tucked = (body) => isModule(body.part.type) && body.part.p.pbehind;
/** The tucked wheels of one layer and the belts on them, drawn before that layer's units. */
function drawBehind(p, sim, layer) {
  for (const l of sim.doc.links) {
    if (l.type !== 'belt') continue;
    const shape = beltShape(sim, l); if (!shape) continue;
    const hidden = [shape.A, shape.B].filter((W) => tucked(W) && layerOf(W.part) === layer); if (!hidden.length) continue;
    for (const W of hidden) drivePulley(p, sim, W);
    paintBelt(p, beltLoop(shape, l.p.crossed), l.p, beltTravel(shape.A.a + (shape.A.spin || 0), shape.A.radius), beltWay(shape.A));
  }
}

function drawBelts(p, sim, layer) {
  const c_ = p.ctx;
  for (const l of sim.doc.links) {
    if (l.type !== 'belt' || linkLayer(sim, l) !== layer) continue;
    const shape = beltShape(sim, l); if (!shape) continue;
    const { A, B } = shape; const hidden = [A, B].filter(tucked);
    // A belt on a wheel that is tucked behind its unit was already drawn once before the units. Here it is laid again
    // everywhere except over the units of that depth, so that it passes behind them and still wraps the wheel at its other end.
    c_.save();
    if (hidden.length) {
      // one clip for each unit, so that two units that overlap still both hide it
      const depths = new Set(hidden.map((W) => layerOf(W.part)));
      for (const q of sim.doc.parts) { if (!isModule(q.type) || !depths.has(layerOf(q))) continue; c_.beginPath(); c_.rect(-1000, -1000, 2000, 2000); c_.rect(q.x - 1, q.y - 0.8, 2, 1.6); c_.clip('evenodd'); }
    }
    for (const W of [A, B]) if (needsPulley(W.part.type) && !tucked(W)) drivePulley(p, sim, W);
    paintBelt(p, beltLoop(shape, l.p.crossed), coded(sim, p) && !l.p.color ? { ...l.p, color: FLOWS.turn.colour, trim: '#fff3c4' } : l.p, beltTravel(A.a + (A.spin || 0), A.radius), beltWay(A));
    c_.restore();
    for (const [x, y] of l.pins || []) p.disc(x, y, 0.05 + 0.03 * l.p.thick, p.fill(BASE.steel));
  }
}

/** In a house, connections are coloured by what flows along them, unless that is switched off. */
const coded = (sim, p) => Boolean(sim.world.ground) && p.look.flow !== false && !p.pal.flat && p.look.style !== 'ink';
/** Beads moving along a run that has something coming down it. */
function beads(p, pts, t, color = '#ffffff') {
  let left = ((t * 0.9) % 0.5);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i]; const [bx, by] = pts[i + 1]; const d = Math.hypot(bx - ax, by - ay); if (d < 1e-6) continue;
    for (; left < d; left += 0.5) p.disc(ax + ((bx - ax) * left) / d, ay + ((by - ay) * left) / d, 0.032, color, null);
    left -= d;
  }
}
/** Water pipes carry nothing the air simulation knows about, so they are drawn from the links themselves. */
function drawHoses(p, sim, layer) {
  for (const l of sim.doc.links) {
    if (l.type !== 'water' || linkLayer(sim, l) !== layer) continue;
    const pts = linkRoute(sim, l); if (!pts) continue;
    const w = 0.1 * l.p.thick; p.path(pts, false); p.finish(null, p.pal.line, w + p.lw); p.path(pts, false); p.finish(null, l.p.color || p.fill(FLOWS.water.colour), w);
    const pump = [l.a, l.b].map((e) => sim.parts.get(e.part)).find((P) => P?.part.type === 'm_pump');
    if (pump && Math.abs(pump.bodies.shaft.w) > 0.5) beads(p, pts[0] && pump.part.id === l.a.part ? pts : pts.slice().reverse(), sim.t, '#d6ecff');
    for (const [x, y] of [pts[0], pts[pts.length - 1]]) { p.disc(x, y, w * 0.72, p.fill(BASE.brass)); p.disc(x, y, w * 0.28, p.pal.line, null); }
    for (const [x, y] of l.pins) p.disc(x, y, w * 0.8, p.fill(BASE.brass));
  }
}

function drawPipes(p, sim, layer) {
  drawHoses(p, sim, layer);
  for (const q of sim.pipes) {
    if (q.auto || linkLayer(sim, q.link) !== layer) continue;
    const l = q.link; const pts = linkRoute(sim, l); if (!pts) continue;
    const c = p.ctx; const w = 0.1 * l.p.thick;
    const path = () => p.path(pts, false);
    const pressure = Math.max(0, Math.min(1, ((q.a.n / q.a.V + q.b.n / q.b.V) / 2 - 1) / 2.5));
    path(); p.finish(null, p.pal.line, w + p.lw);
    const flowing = coded(sim, p) ? FLOWS[sim.steamAir?.has(q.a) ? 'heat' : 'cold'].colour : null;
    path(); p.finish(null, l.p.color || flowing || p.pal.hose, w);
    if (flowing && pressure > 0.03) beads(p, pts, sim.t);
    if (pressure > 0.02 && !flowing) { c.save(); c.globalAlpha = 0.35 + pressure * 0.65; path(); p.finish(null, p.pal.accent, w * (0.25 + pressure * 0.4)); c.restore(); }
    for (const [end, [x, y]] of [[l.a, pts[0]], [l.b, pts[pts.length - 1]]]) {
      const part = sim.parts.get(end.part)?.part;
      if (part && isModule(part.type)) { const s = Math.max(0.2, w * 1.9); p.rect(x, y, s, s, p.fill(BASE.iron), 0.03); for (const dx of [-1, 1]) for (const dy of [-1, 1]) p.disc(x + dx * s * 0.32, y + dy * s * 0.32, 0.014, p.pal.paper, null); }
      p.disc(x, y, w * 0.72, p.fill(BASE.brass)); p.disc(x, y, w * 0.28, p.pal.line, null);
    }
    for (const [x, y] of l.pins) { p.disc(x, y, w * 0.8, null, p.pal.line, p.lw * 2.4); p.disc(x, y, w * 0.8, null, p.fill(BASE.brass), p.lw); }
  }
}

function drawRopesRodsSprings(p, sim, layer) {
  for (const l of sim.links) {
    if (linkLayer(sim, l.link) !== layer) continue;
    const k = l.link.p.thick; const color = l.link.p.color;
    if (l.type === 'rope') {
      const g = sim.ropePath(l); const c = p.ctx; const taut = l.L && g.length >= l.L + (l.drumA ? l.gainA * (l.A.body.a - l.thA) : 0) + (l.drumB ? l.gainB * (l.B.body.a - l.thB) : 0) - 0.03;
      const slack = Math.max(0, l.L - g.length); const ink = color || p.pal.rope;
      for (const s of g.segs) {
        c.beginPath(); c.moveTo(s.ax, s.ay);
        if (!taut && slack > 0.03 && g.segs.length === 1) c.quadraticCurveTo((s.ax + s.bx) / 2, (s.ay + s.by) / 2 - Math.min(1.5, Math.sqrt(slack * Math.hypot(s.bx - s.ax, s.by - s.ay))), s.bx, s.by); else c.lineTo(s.bx, s.by);
        p.finish(null, ink, p.lw * 1.5 * k);
      }
      for (const a of g.arcs) { c.beginPath(); c.arc(a.x, a.y, a.r, a.from, a.from + a.sweep * a.s, a.s < 0); p.finish(null, ink, p.lw * 1.5 * k); }
      const first = g.segs[0]; const last = g.segs[g.segs.length - 1];
      if (!l.drumA) p.disc(first.ax, first.ay, 0.035 * Math.max(1, k), ink);
      if (!l.drumB) p.disc(last.bx, last.by, 0.035 * Math.max(1, k), ink);
      for (const [x, y] of l.pins) clip(p, x, y, 0.055);
    } else {
      const a = place(l.A.body.x, l.A.body.y, l.A.body.a, l.A.lx, l.A.ly); const b = place(l.B.body.x, l.B.body.y, l.B.body.a, l.B.lx, l.B.ly);
      const dx = b[0] - a[0]; const dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1e-6;
      if (l.type === 'rod') {
        const w = 0.11 * k; p.ctx.lineCap = 'round'; p.line(a[0], a[1], b[0], b[1], p.pal.line, w + p.lw); p.line(a[0], a[1], b[0], b[1], color || p.fill(BASE.steel), w);
        for (const [x, y] of [a, b]) { p.disc(x, y, 0.045 + 0.02 * k, p.fill(BASE.iron)); p.disc(x, y, 0.022, p.pal.line, null); }
      } else {
        const n = 11; const ux = dx / d; const uy = dy / d; const pts = [a];
        for (let i = 1; i < n * 2; i++) { const t = 0.1 + (0.8 * i) / (n * 2); const s = (i % 2 ? 0.09 : -0.09) * (0.6 + 0.4 * k); pts.push([a[0] + dx * t - uy * s, a[1] + dy * t + ux * s]); }
        pts.push(b); p.path(pts, false); p.finish(null, color || p.pal.line, p.lw * 1.3 * k);
        for (const [x, y] of [a, b]) p.disc(x, y, 0.035, p.pal.line, null);
      }
    }
  }
}

function drawWires(p, sim) {
  const c = p.ctx; c.save();
  for (const w of sim.wires) {
    const pts = linkRoute(sim, w.link); if (!pts) continue;
    const l = w.link; const power = coded(sim, p); const ink = power ? l.p.color || FLOWS.power.colour : w.v ? p.pal.accent : l.p.color || p.pal.line;
    if (power) { c.setLineDash([]); c.globalAlpha = 1; p.path(pts, false); p.finish(null, p.pal.line, p.lw * 3.4 * l.p.thick); p.path(pts, false); p.finish(null, ink, p.lw * 2.2 * l.p.thick); if (w.v) beads(p, pts, sim.t, '#fff7b0'); for (const [x, y] of l.pins) p.disc(x, y, 0.045, ink); continue; }
    c.setLineDash(w.v ? [0.14, 0.05] : [0.03, 0.08]); if (w.v) c.lineDashOffset = -sim.t * 0.8;
    c.globalAlpha = w.v ? 0.95 : l.p.color ? 0.9 : 0.55; p.path(pts, false); p.finish(null, ink, p.lw * (w.v ? 1.4 : 0.9) * l.p.thick);
    c.globalAlpha = 1;
    for (const [x, y] of l.pins) p.disc(x, y, 0.035, ink, null);
    if (w.delay > 0) { const m = pts[Math.floor(pts.length / 2)]; p.text(`${w.delay}s`, m[0], m[1] + 0.12, 0.17, p.pal.line, 600); }
  }
  c.restore();
}

export const NET_COLOURS = { drive: '#e7a91f', steam: '#d9622b', air: '#2f9e8f', signal: '#2fa14f', other: '#6b6f7a' };
/** The machine seen as a network: a node for each part and a coloured line for everything that joins them. */
function drawNetwork(p, sim) {
  const c = p.ctx; const doc = sim.doc; const halfW = sim.world.width / 2;
  c.save(); c.globalAlpha = 0.68; c.fillStyle = p.pal.paper; c.fillRect(-halfW - 1, -0.5, 2 * halfW + 2, Math.max(sim.world.height, 30)); c.restore();
  const line = (a, b, color, off = 0, dash = false) => {
    const mx = (a[0] + b[0]) / 2;
    c.save(); if (dash) c.setLineDash([0.12, 0.08]); c.beginPath(); c.moveTo(a[0], a[1] + off); c.bezierCurveTo(mx, a[1] + off, mx, b[1] + off, b[0], b[1] + off); p.finish(null, color, p.lw * 2.2); c.restore();
  };
  const at = (id) => { const P = sim.parts.get(id); const b = P.bodies.main; return [b ? b.x : P.part.x, b ? b.y : P.part.y]; };
  for (const j of sim.couplings) {
    const a = at(j.a); const b = at(j.b); const side = j.dir === 'h';
    [['drive', j.shaft && !sim.slips.includes(j), 0], ['steam', j.steam, 0.13], ['air', j.air, -0.13]].forEach(([kind, on, off]) => { if (on) { if (side) line(a, b, NET_COLOURS[kind], off); else line([a[0] + off, a[1]], [b[0] + off, b[1]], NET_COLOURS[kind]); } });
  }
  for (const [a, b] of [...sim.meshes, ...sim.shafts]) line([a.x, a.y], [b.x, b.y], NET_COLOURS.drive);
  for (const l of doc.links) {
    if (!sim.parts.get(l.a.part) || !sim.parts.get(l.b.part)) continue;
    const gas = l.a.port.startsWith('steam') || l.b.port.startsWith('steam') ? 'steam' : 'air';
    const kind = l.type === 'belt' ? 'drive' : l.type === 'pipe' ? gas : l.type === 'wire' ? 'signal' : 'other';
    line(at(l.a.part), at(l.b.part), NET_COLOURS[kind], kind === 'steam' ? 0.13 : kind === 'air' ? -0.13 : 0, !l.auto && kind !== 'other' ? false : Boolean(l.auto));
  }
  const joined = new Set([...sim.couplings.flatMap((j) => [j.a, j.b]), ...doc.links.flatMap((l) => [l.a.part, l.b.part]), ...[...sim.meshes, ...sim.shafts].flatMap(([a, b]) => [a.part.id, b.part.id])]);
  for (const part of doc.parts) {
    if (part.type === 'label' || !portsOfType(part)) continue;
    const [x, y] = at(part.id); const r = isModule(part.type) ? 0.2 : 0.12;
    p.disc(x, y, r, joined.has(part.id) ? p.fill(BASE.cream) : p.pal.paper, joined.has(part.id) ? p.pal.line : p.pal.accent, p.lw * 1.4);
    if (isModule(part.type)) p.text(describe(part) && PART_SHORT[part.type], x, y - 0.38, 0.17, p.pal.paper === '#ffffff' || p.look.style === 'workshop' ? '#2b2620' : p.pal.text, 700);
  }
}
const portsOfType = (part) => describe(part).ports.length > 0;
const PART_SHORT = { m_boiler: 'Boiler', m_engine: 'Engine', m_motor: 'Motor', m_furnace: 'Furnace', m_flywheel: 'Flywheel', m_gearbox: 'Gearbox', m_cogs: 'Cogs', m_compressor: 'Compressor', m_pistons: 'Pistons', m_whistle: 'Whistles', m_gauges: 'Gauges', m_hopper: 'Hopper', m_belt: 'Belt', m_press: 'Press', m_mill: 'Mill', m_saw: 'Saw', m_bottler: 'Bottles', m_lift: 'Lift', m_pump: 'Pump', m_dynamo: 'Dynamo' };

function drawEffects(p, sim) {
  const t = sim.t;
  for (const P of sim.parts.values()) {
    const { part } = P; const a = rad(part.a || 0);
    if (part.type === 'nozzle' && P.air.a.jet > 0.05) {
      const q = part.p; const k = Math.min(1, P.air.a.jet / 2);
      for (let i = 0; i < 14; i++) {
        const u = (t * (1.6 + k) + i * 0.618) % 1; const lx = 0.18 + u * q.reach * 0.9; const ly = Math.sin(i * 7.3) * (0.1 + lx * 0.18);
        const s = place(part.x, part.y, a, lx, ly); const e = place(part.x, part.y, a, lx + 0.16 * (1 - u) + 0.05, ly);
        p.ctx.globalAlpha = (1 - u) * 0.7 * k; p.line(s[0], s[1], e[0], e[1], p.pal.hose, p.lw * 1.2); p.ctx.globalAlpha = 1;
      }
    }
    if (part.type === 'whistle' && P.sound) {
      for (let i = 0; i < 6; i++) { const u = (t * 1.8 + i / 6) % 1; const s = place(part.x, part.y, a, Math.sin(i * 4.1 + u * 5) * 0.18 * u, 0.36 + u * 0.9); p.ctx.globalAlpha = (1 - u) * 0.55; p.disc(s[0], s[1], 0.05 + u * 0.16, p.look.style === 'ink' || p.look.style === 'workshop' ? '#ffffff' : p.pal.hose, p.pal.line, p.lw * 0.6); p.ctx.globalAlpha = 1; }
    }
  }
}

/** Drawn lines, each either on the backdrop or stuck to a part and moving with it. */
function drawInk(p, sim, layer) {
  for (const s of sim.doc.ink) {
    const on = s.part && sim.parts.get(s.part); if ((on ? layerOf(on.part) : null) !== layer) continue;
    let pts = s.pts;
    if (s.part) { const P = sim.parts.get(s.part); if (!P) continue; const b = P.bodies.main; const q = P.part; const x = b ? b.x : q.x; const y = b ? b.y : q.y; const a = b ? b.a + (b.spin || 0) : rad(q.a || 0); pts = s.pts.map(([lx, ly]) => place(x, y, a, lx, ly)); }
    if (pts.length === 1) p.disc(pts[0][0], pts[0][1], s.width / 2, s.color, null); else { p.path(pts, false); p.finish(null, s.color, s.width); }
  }
}
/** The frame a drawn line on a part is kept in. */
export function inkFrame(sim, partId) {
  const P = sim.parts.get(partId); if (!P) return null; const b = P.bodies.main; const q = P.part;
  return b ? { x: b.x, y: b.y, a: b.a + (b.spin || 0) } : { x: q.x, y: q.y, a: rad(q.a || 0) };
}

/**
 * Draws the machine to fill a W by H picture. opts: view, look, transparent, live (the sim is running or replaying).
 * Returns the camera used, so that the screen can be mapped back to the world.
 */
export function drawMachine(ctx, sim, opts, W, H) {
  const look = { ...LOOK_DEFAULTS, ...opts.look }; const pal = palette(look); const cam = camera(sim.world, opts.view || {}, W, H);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
  if (!opts.transparent) { ctx.fillStyle = pal.paper; ctx.fillRect(0, 0, W, H); }
  ctx.translate(W / 2, cam.mid); ctx.scale(cam.k, -cam.k); ctx.translate(-cam.cx, -cam.cy);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const px = Math.max(0.6, H / 900) / cam.k * Math.pow(opts.view?.zoom || 1, 0.5);
  const p = pen(ctx, pal, look, px); p.look = look;
  const halfW = sim.world.width / 2;
  if (look.grid && !opts.transparent && !sim.world.ground) {
    ctx.beginPath();
    for (let x = -Math.floor(halfW); x <= halfW; x++) { ctx.moveTo(x, 0); ctx.lineTo(x, sim.world.height); }
    for (let y = 1; y <= sim.world.height; y++) { ctx.moveTo(-halfW, y); ctx.lineTo(halfW, y); }
    p.finish(null, pal.grid, px);
  }
  if (!opts.transparent) {
    ctx.fillStyle = pal.floor; ctx.fillRect(-halfW - 30, -30, 2 * halfW + 60, 30);
    p.line(-halfW - 30, 0, halfW + 30, 0, pal.line, p.lw * 1.4);
    if (sim.world.walls) for (const x of [-halfW, halfW]) p.line(x, 0, x, sim.world.height, pal.line, p.lw * 1.4);
  }
  const house = sim.world.ground && !opts.transparent;
  if (house) { const [dx, dy] = shake(sim); ctx.translate(dx, dy); drawHouseBack(p, sim); }
  const parts = sim.doc.parts.slice().sort((a, b) => layerOf(a) - layerOf(b) || (LAYER[a.type] ?? 5) - (LAYER[b.type] ?? 5));
  const drawPart = (part, shadow) => {
    const s = partState(sim, part); if (!s) return;
    // a loose thing that has been sliced up is gone: its pieces are drawn with the other pieces
    if (s.bodies.main?.dof === 'free' && !s.bodies.main.active) return;
    const color = colorOf(part);
    const home = (fn) => { ctx.save(); ctx.translate(part.x, part.y); ctx.rotate(rad(part.a || 0)); fn(); ctx.restore(); };
    const at = (b, fn, extra = 0) => { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a + extra); fn(); ctx.restore(); };
    if (shadow && isModule(part.type)) { if (casingOf(part, look) === 'solid') home(() => p.rect(0, 0, 1.96, 1.56, shadow, 0.07, null)); return; }
    const q = shadow ? { ...p, fill: () => shadow, disc: (x, y, r) => p.disc(x, y, r, shadow, null), shape: (pts) => p.shape(pts, shadow, null), rect: (x, y, w, h, f, r) => p.rect(x, y, w, h, shadow, r, null), line: () => {}, text: () => {}, finish: (f) => { if (f) p.finish(shadow, null); } } : p;
    ART[part.type](q, s, { home, at, color, sim, t: sim.t, bar: Object.values(s.P.air).length ? sim.pressure(part.id) : 1, live: Boolean(opts.live) });
    if (sim.jammed.has(part.id) && !shadow) home(() => { p.disc(0, 0, 0.2, 'rgba(207,74,60,.9)', null); p.text('JAM', 0, 0, 0.17, '#fff', 800); });
  };
  const shadows = look.shadow && !pal.flat && look.style !== 'blueprint' && look.style !== 'ink' && !opts.transparent;
  // what holds things up fits itself to where they stand
  const plan = planSupports(sim.doc.parts, sim.world, look);
  for (const layer of [0, 1, 2]) {
    const here = parts.filter((q) => layerOf(q) === layer);
    // what lies further back is veiled with the paper, so that it reads as further away
    if (layer > 0 && look.haze && !opts.transparent && parts.some((q) => layerOf(q) === layer - 1)) { ctx.save(); ctx.globalAlpha = layer === 1 ? 0.38 : 0.08; ctx.fillStyle = pal.paper; ctx.fillRect(-halfW, 0.02, 2 * halfW, sim.world.ground ? sim.world.ground - 0.2 : Math.max(sim.world.height, 30)); ctx.restore(); }
    if (shadows) {
      const d = layer === 2 ? 1.6 : 1;
      ctx.save(); ctx.translate(0.07 * d, -0.08 * d);
      for (const part of here) if (part.type !== 'sensor' && part.type !== 'lamp') drawPart(part, 'rgba(30,22,10,.16)');
      ctx.restore();
    }
    let beltsDrawn = false; let linksDrawn = false; let oreDrawn = false; let behindDrawn = false; let held = false; let itemsDrawn = false;
    const links = () => { if (look.pipes) drawPipes(p, sim, layer); drawRopesRodsSprings(p, sim, layer); linksDrawn = true; };
    for (const part of here) {
      const order = LAYER[part.type] ?? 5;
      // supports stand in front of the windows and behind signs, shelves and every machine
      if (!held && order > -1) { drawSupports(p, plan, layer); held = true; }
      if (!behindDrawn && order >= 0.5) { drawBehind(p, sim, layer); behindDrawn = true; }
      if (!oreDrawn && order > 0.5) { drawOre(p, sim, layer); oreDrawn = true; }
      if (!beltsDrawn && order > 4) { drawBelts(p, sim, layer); beltsDrawn = true; }
      if (!linksDrawn && order >= 9) links();
      if (!itemsDrawn && order >= 8) { drawItems(p, sim, layer); itemsDrawn = true; }
      drawPart(part);
    }
    if (!held) drawSupports(p, plan, layer);
    if (!behindDrawn) drawBehind(p, sim, layer);
    if (!oreDrawn) drawOre(p, sim, layer);
    if (!beltsDrawn) drawBelts(p, sim, layer);
    if (!linksDrawn) links();
    if (!itemsDrawn) drawItems(p, sim, layer);
    drawInk(p, sim, layer);
  }
  if (look.wires) drawWires(p, sim);
  if (look.effects) drawEffects(p, sim);
  if (house) drawHouseFront(p, sim, opts.guide || null);
  drawInk(p, sim, null);
  if (!opts.transparent && !sim.world.ground) paintLight(ctx, sim, look.light, [-halfW - 30, -30, 2 * halfW + 60, sim.world.height + 60]);
  if (look.network && !opts.transparent) drawNetwork(p, sim);
  if (look.labels) for (const part of parts) if (part.type !== 'label') p.text(describe(part) && (isModule(part.type) ? part.type.slice(2) : part.type), part.x, part.y - (isModule(part.type) ? 0.5 : 0.45), 0.17, pal.paper === '#ffffff' ? '#555' : pal.line, 600);
  ctx.restore();
  return cam;
}

/** Whether a world point is on a part, as it now stands. Returns how near it is (smaller is better), or null. */
export function hitDistance(sim, part, x, y, margin) {
  const P = sim.parts.get(part.id); if (!P) return null;
  let best = null;
  const take = (d) => { if (best == null || d < best) best = d; };
  for (const b of Object.values(P.bodies)) {
    if (!b.active || b.spawn) continue;
    for (const s of worldShapes(b)) {
      if (s.r != null) { const d = Math.hypot(x - s.x, y - s.y) - s.r; if (d <= margin) take(Math.max(0, d)); } else {
        let inside = true; let near = Infinity;
        for (let i = 0; i < s.v.length; i++) { const a = s.v[i]; const c = s.v[(i + 1) % s.v.length]; const ex = c[0] - a[0]; const ey = c[1] - a[1]; const l = Math.hypot(ex, ey) || 1; if (((x - a[0]) * ey - (y - a[1]) * ex) / l > 0) inside = false; const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (l * l))); near = Math.min(near, Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t)); }
        if (inside) take(0); else if (near <= margin) take(near);
      }
    }
  }
  // the body of a piston, rail or bellows, which may have no solid shape of its own
  if (best == null && (part.type === 'slider' || part.type === 'conveyor')) { const m = describe(part); const a = rad(part.a || 0); const len = part.type === 'slider' ? part.p.travel : 0; const dx = Math.cos(a) * len; const dy = Math.sin(a) * len; const t = len ? Math.max(0, Math.min(1, ((x - part.x) * dx + (y - part.y) * dy) / (len * len))) : 0; const d = Math.hypot(x - part.x - dx * t, y - part.y - dy * t); if (m && d <= margin + 0.08) take(d); }
  return best;
}

/** A short piece of belt between two little wheels, for a button. */
export function drawBeltSample(ctx, look, belt, W, H) {
  const pal = palette(look); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
  const k = W / 1.5; ctx.translate(W / 2, H / 2); ctx.scale(k, -k); ctx.lineJoin = 'round';
  const full = { ...LOOK_DEFAULTS, ...look }; const p = pen(ctx, pal, full, 1.1 / k); p.look = full;
  const A = { x: -0.5, y: 0, radius: 0.16 }; const B = { x: 0.5, y: 0, radius: 0.16 };
  paintBelt(p, beltLoop({ A, B, runs: beltRuns(A, B, [], false, 0) }), { thick: 1, pitch: 1, style: 'flat', marks: 'none', ...belt }, 0.05, 1);
  ctx.restore();
}
