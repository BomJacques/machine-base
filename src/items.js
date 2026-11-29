// Loose objects, cutting machines and the throttle lever: what each is made of, how a thing is sliced in two, and where blades are.
import { circle, box, poly, massOf, place, unplace, rad, TAU, clamp } from './geom.js';

const num = (k, label, def, min, max, step = 0.1, unit = '', help = '') => ({ k, label, kind: 'num', def, min, max, step, unit, help });
const flag = (k, label, def, help = '') => ({ k, label, kind: 'bool', def, help });
const pick = (k, label, def, options, help = '') => ({ k, label, kind: 'enum', def, options, help });
const WHEN = pick('when', 'When wired', 'on', [['on', 'Runs while on'], ['off', 'Stops while on'], ['toggle', 'Each pulse flips'], ['latch', 'Stays once triggered']], 'How it answers a wire plugged into its switch.');
const HELD = flag('held', 'Held until triggered', false, 'It hangs where you put it until a wire switches on (or you tap it while running).');
const body = (key, dof, shapes, more = {}) => ({ key, dof, x: 0, y: 0, shapes, density: 2, fric: 0.5, rest: 0.2, solid: false, ...more });
const port = (name, kind, x, y, b = null, label = name) => ({ name, kind, x, y, body: b, label });
const regular = (n, r, turn = Math.PI / 2) => poly(Array.from({ length: n }, (_, i) => [Math.cos(turn + (i / n) * TAU) * r, Math.sin(turn + (i / n) * TAU) * r]));

// ---------------------------------------------------------------------------------------------------------------
// Loose objects. Each is one rigid thing, which may be made of several convex pieces.
// ---------------------------------------------------------------------------------------------------------------
const thing = (label, density, fric, rest, shapes, hint = '') => ({
  label, group: 'loose', object: true, hint, props: [num('size', 'Size', 1, 0.4, 2.5, 0.05), HELD],
  make(p) {
    const list = shapes(p.size);
    const m = { bodies: [body('main', 'free', list, { density, fric, rest, solid: true })], ports: [port('centre', 'point', 0, 0, 'main')], air: [] };
    if (p.held) m.ports.push(port('in', 'in', 0.35 * p.size, 0, null, 'release'));
    return m;
  },
});

export const OBJECTS = {
  triangle: thing('Triangle', 1.8, 0.6, 0.2, (s) => [regular(3, 0.3 * s)]),
  hexagon: thing('Hexagon', 1.8, 0.5, 0.25, (s) => [regular(6, 0.24 * s, 0)]),
  star: thing('Star', 1.6, 0.5, 0.3, (s) => {
    const out = 0.32 * s; const inn = 0.14 * s; const at = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
    return [regular(5, inn, Math.PI / 2 + TAU / 10), ...Array.from({ length: 5 }, (_, i) => { const a = Math.PI / 2 + (i / 5) * TAU; return poly([at(inn, a - TAU / 10), at(out, a), at(inn, a + TAU / 10)]); })];
  }),
  stone: thing('Stone block', 4.5, 0.75, 0.05, (s) => [box(0, 0, 0.5 * s, 0.36 * s)]),
  board: thing('Loose board', 1.3, 0.6, 0.15, (s) => [box(0, 0, 1.2 * s, 0.12 * s)]),
  axe: thing('Axe', 3, 0.55, 0.15, (s) => [box(0, -0.04 * s, 0.09 * s, 0.76 * s), poly([[0.045 * s, 0.34 * s], [0.045 * s, 0.14 * s], [0.31 * s, 0.07 * s], [0.34 * s, 0.4 * s]])]),
  log: thing('Log', 1.4, 0.75, 0.15, (s) => [box(0, 0, 0.85 * s, 0.3 * s)]),
  barrel: thing('Barrel', 1.2, 0.6, 0.25, (s) => [poly([[-0.17, -0.27], [0.17, -0.27], [0.24, -0.1], [0.24, 0.1], [0.17, 0.27], [-0.17, 0.27], [-0.24, 0.1], [-0.24, -0.1]].map(([x, y]) => [x * s, y * s]))]),
  anvil: thing('Anvil', 9, 0.7, 0.05, (s) => [poly([[-0.36, 0.06], [0.2, 0.06], [0.42, 0.2], [-0.26, 0.2]].map(([x, y]) => [x * s, y * s])), box(0, -0.03 * s, 0.2 * s, 0.18 * s), poly([[-0.25, -0.2], [0.25, -0.2], [0.14, -0.12], [-0.14, -0.12]].map(([x, y]) => [x * s, y * s]))]),
  cheese: thing('Cheese wedge', 1, 0.7, 0.1, (s) => [poly([[-0.3, -0.14], [0.26, -0.14], [0.26, 0.18]].map(([x, y]) => [x * s, y * s]))]),
  loosecog: thing('Loose cog', 4, 0.8, 0.15, (s) => [regular(14, 0.27 * s, 0)]),
  bottle: thing('Bottle', 1.1, 0.4, 0.3, (s) => [box(0, -0.08 * s, 0.2 * s, 0.32 * s), box(0, 0.15 * s, 0.09 * s, 0.14 * s)]),
};

/** The usual colour of each kind of thing, whether it was placed by hand, made by an emitter or sliced from something. */
export const OBJECT_COLOURS = { ball: '#b98a55', box: '#b98a55', domino: '#efe6cf', weight: '#5d6572', triangle: '#3f8f83', hexagon: '#7a5fb5', star: '#e7a91f', stone: '#9a968c', board: '#b98a55', axe: '#8f9bab', log: '#8c5f38', barrel: '#a9703c', anvil: '#4b5260', cheese: '#efc64a', loosecog: '#d3a03c', bottle: '#5fa779' };

// ---------------------------------------------------------------------------------------------------------------
// Cutting machines and the throttle
// ---------------------------------------------------------------------------------------------------------------
const rotorBody = (r) => body('main', 'pin', [circle(0, 0, r)], { radius: r, train: true, damping: 0.1, density: 2, balanced: true });

export const CUTTERS = {
  wire: {
    label: 'Slicing wire', group: 'cut', hint: 'A taut wire. Whatever passes through it comes out in two pieces.',
    props: [num('length', 'Length', 1.4, 0.4, 6, 0.1), WHEN, flag('solid', 'Solid', false)],
    make: (p) => ({ bodies: [body('main', 'static', [box(-p.length / 2 - 0.07, 0, 0.14, 0.24), box(p.length / 2 + 0.07, 0, 0.14, 0.24)])], ports: [port('in', 'in', -p.length / 2 - 0.1, 0.28, null, 'switch')], air: [] }),
  },
  saw: {
    label: 'Spinning saw', group: 'cut', hint: 'Cuts what crosses it, along the line it is turned to. Its own motor, or belt it to a wheel.',
    props: [num('radius', 'Blade', 0.5, 0.25, 1.2, 0.05), flag('motor', 'Own motor', true), num('speed', 'Speed', 90, 20, 240, 5, 'rpm'), WHEN],
    make: (p) => ({ bodies: [rotorBody(p.radius * 0.4)], ports: [port('wheel', 'wheel', 0, 0, 'main', 'axle'), port('in', 'in', 0, -p.radius - 0.16, null, 'switch')], air: [] }),
  },
  chopper: {
    label: 'Knife wheel', group: 'cut', hint: 'Whirling knives that chop whatever falls or rides into them.',
    props: [num('blades', 'Knives', 3, 1, 6, 1), num('radius', 'Reach', 0.65, 0.3, 1.5, 0.05), flag('motor', 'Own motor', true), num('speed', 'Speed', 40, -200, 200, 5, 'rpm'), WHEN],
    make: () => ({ bodies: [rotorBody(0.18)], ports: [port('wheel', 'wheel', 0, 0, 'main', 'axle'), port('in', 'in', 0, -0.36, null, 'switch')], air: [] }),
  },
  guillotine: {
    label: 'Guillotine', group: 'cut', hint: 'A blade that drops between two posts, over and over, or once for each pulse on its wire.',
    props: [num('drop', 'Drop', 1.2, 0.5, 3, 0.05), num('every', 'Every', 2, 0.4, 12, 0.1, 's', 'Used when no pulse is wired to it.'), WHEN, flag('solid', 'Solid', false)],
    make: (p) => ({ bodies: [body('main', 'static', [box(-0.32, p.drop / 2, 0.1, p.drop + 0.2), box(0.32, p.drop / 2, 0.1, p.drop + 0.2), box(0, p.drop + 0.16, 0.74, 0.12)])], ports: [port('in', 'in', -0.52, p.drop, null, 'drop it')], air: [] }),
  },
  throttle: {
    label: 'Throttle lever', group: 'emit', hint: 'Drag the knob, even while running. Wire it to emitters, motors, belts or cutters to speed them up or slow them down.',
    props: [num('level', 'Lever', 0.34, 0, 1, 0.01, '', 'Left is stopped, right is fastest.'), num('max', 'Fastest', 3, 1, 6, 0.5, '×')],
    make: () => ({ bodies: [body('main', 'static', [box(0, -0.12, 1.1, 0.5)])], ports: [port('out', 'out', 0.72, -0.22, null, 'speed out')], air: [] }),
  },
};
export const isCutter = (type) => type === 'wire' || type === 'saw' || type === 'chopper' || type === 'guillotine' || type === 'm_chopper';

const LEVER = { y: -0.12, length: 0.6, sweep: 1.9 };
/** Where the knob of a lever is, in the part's own frame, for a level from 0 to 1. */
export function leverKnob(level) { const a = (0.5 - level) * LEVER.sweep; return [-Math.sin(a) * LEVER.length, LEVER.y + Math.cos(a) * LEVER.length]; }
/** The level that puts the knob towards a point in the part's frame. */
export const leverLevel = (x, y) => clamp(0.5 - Math.atan2(-x, Math.max(0.05, y - LEVER.y)) / LEVER.sweep, 0, 1);
export const LEVER_PIVOT = [0, LEVER.y];

/** How far the blade of a guillotine has fallen (0 top, 1 bottom) a time u (0 to 1) through its stroke: quickly down, slowly back. */
export const bladeFall = (u) => (u <= 0 || u >= 1 ? 0 : u < 0.18 ? (u / 0.18) ** 2 : u < 0.34 ? 1 : 1 - (u - 0.34) / 0.66);

/** The cutting edges of a cutter just now, in world points: [[a, b], ...]. */
export function bladesOf(P) {
  const { part } = P; const { type, p } = part; const a = rad(part.a || 0);
  const at = (x, y) => place(part.x, part.y, a, x, y);
  if (type === 'wire') return P.active ? [[at(-p.length / 2, 0), at(p.length / 2, 0)]] : [];
  const spin = P.bodies.main;
  if (type === 'saw') return Math.abs(spin.w) > 1 ? [[at(-p.radius, 0), at(p.radius, 0)]] : [];
  if (type === 'chopper') return Math.abs(spin.w) > 0.6 ? Array.from({ length: p.blades }, (_, i) => { const t = spin.a + (i / p.blades) * TAU; return [[part.x + Math.cos(t) * 0.16, part.y + Math.sin(t) * 0.16], [part.x + Math.cos(t) * p.radius, part.y + Math.sin(t) * p.radius]]; }) : [];
  if (type === 'guillotine') { const f = bladeFall(P.clock); if (f <= 0.05 || P.clock > 0.34) return []; const tip = p.drop * (1 - f); return [[at(0, tip - 0.04), at(0, tip + 0.5)]]; }
  if (type === 'm_chopper') return P.chop ? [[[part.x, part.y - 0.28], [part.x, part.y + 0.35]]] : [];
  return [];
}

// ---------------------------------------------------------------------------------------------------------------
// Slicing
// ---------------------------------------------------------------------------------------------------------------
export const MIN_PIECE = 0.011; // square units: nothing is cut into anything smaller

const asPolygon = (s) => (s.r != null ? { v: Array.from({ length: 14 }, (_, i) => [s.x + Math.cos((i / 14) * TAU) * s.r, s.y + Math.sin((i / 14) * TAU) * s.r]) } : s);
/** The part of a convex polygon on the side of a line where dot(point, n) <= off. */
function side(v, nx, ny, off) {
  const out = [];
  for (let i = 0; i < v.length; i++) {
    const a = v[i]; const b = v[(i + 1) % v.length]; const da = a[0] * nx + a[1] * ny - off; const db = b[0] * nx + b[1] * ny - off;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const areaOf = (shapes) => massOf(shapes, 1).m;

/**
 * Slices shapes (in a body's own frame) along the blade from a to b (same frame). The blade must reach the middle of what it cuts,
 * and leave a fair piece on each side. Returns [piecesOneSide, piecesOtherSide] or null.
 */
export function slice(shapes, a, b) {
  const dx = b[0] - a[0]; const dy = b[1] - a[1]; const len = Math.hypot(dx, dy); if (len < 1e-6) return null;
  const nx = -dy / len; const ny = dx / len; const off = a[0] * nx + a[1] * ny;
  const polys = shapes.map(asPolygon); const one = []; const two = []; let lo = Infinity; let hi = -Infinity;
  for (const s of polys) {
    const p = side(s.v, nx, ny, off); const q = side(s.v, -nx, -ny, -off);
    if (p.length > 2 && areaOf([{ v: p }]) > 1e-5) one.push({ v: p });
    if (q.length > 2 && areaOf([{ v: q }]) > 1e-5) two.push({ v: q });
    // where along the blade the cut face lies
    if (p.length > 2 && q.length > 2) for (const [x, y] of p) if (Math.abs(x * nx + y * ny - off) < 1e-6) { const t = ((x - a[0]) * dx + (y - a[1]) * dy) / (len * len); lo = Math.min(lo, t); hi = Math.max(hi, t); }
  }
  if (!one.length || !two.length || lo > hi) return null;
  const mid = (lo + hi) / 2; if (mid < 0 || mid > 1) return null;
  if (areaOf(one) < MIN_PIECE || areaOf(two) < MIN_PIECE) return null;
  return [one, two];
}

/** The same blade seen from a body's own frame. */
export const bladeIn = (b, [p, q]) => [unplace(b.x, b.y, b.a, p[0], p[1]), unplace(b.x, b.y, b.a, q[0], q[1])];
