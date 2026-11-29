// Belts: the styles and sizes to choose from, the closed line a belt runs round, and the places along it.
// Pure numbers, so that it can be tested without a screen.

export const BELT_STYLES = [['flat', 'Flat'], ['vee', 'V belt'], ['toothed', 'Toothed'], ['chain', 'Chain'], ['cord', 'Cord']];
export const BELT_MARKS = [['none', 'None'], ['tracer', 'Tracer'], ['stitch', 'Stitching'], ['stripes', 'Stripes'], ['dots', 'Studs'], ['arrows', 'Arrows']];
/** The width of a belt of size 1, in stage units. */
export const BELT_WIDTH = 0.085;
/** Ready-made belts: one tap sets the style, size, spacing, marks and colour together. */
export const BELT_PRESETS = [
  ['leather', 'Leather strap', { style: 'flat', thick: 1.2, pitch: 1, marks: 'stitch', color: '#8a5a34', trim: '#efe6cf' }],
  ['rubber', 'Rubber V', { style: 'vee', thick: 1.2, pitch: 1, marks: 'tracer', color: '#2e2e33', trim: '#e7a91f' }],
  ['timing', 'Timing belt', { style: 'toothed', thick: 1, pitch: 1, marks: 'tracer', color: '#2e2e33', trim: '#efe6cf' }],
  ['roller', 'Roller chain', { style: 'chain', thick: 1.1, pitch: 1, marks: 'tracer', color: '#5d6572', trim: '#d3a03c' }],
  ['heavy', 'Heavy chain', { style: 'chain', thick: 2, pitch: 1.5, marks: 'none', color: '#3b3b40', trim: null }],
  ['hemp', 'Hemp cord', { style: 'cord', thick: 1, pitch: 1, marks: 'none', color: '#a58455', trim: null }],
  ['hazard', 'Hazard band', { style: 'flat', thick: 1.8, pitch: 1, marks: 'stripes', color: '#e7a91f', trim: '#2e2e33' }],
];

const TAU = Math.PI * 2;
const turn = (a) => ((a % TAU) + TAU) % TAU;

/**
 * The whole belt as one closed line: out along run 0, round wheel B, back along run 1, round wheel A.
 * shape is { A, B, runs } from beltRuns; every wheel is { x, y, radius }. Returns { pts, at: [distance of each point], length }.
 */
export function beltLoop({ A, B, runs }, crossed = false) {
  const [one, two] = runs;
  const arc = (W, from, sweep) => { const n = Math.max(2, Math.ceil(Math.abs(sweep) / 0.16)); return Array.from({ length: n - 1 }, (_, i) => { const a = from + (sweep * (i + 1)) / n; return [W.x + Math.cos(a) * W.radius, W.y + Math.sin(a) * W.radius]; }); };
  const roundB = crossed ? turn(two.angleB - one.angleB) : -turn(one.angleB - two.angleB);
  const roundA = -turn(two.angleA - one.angleA);
  const pts = [...one.pts, ...arc(B, one.angleB, roundB), ...two.pts.slice().reverse(), ...arc(A, two.angleA, roundA), one.pts[0]];
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, at, length: at[at.length - 1] };
}

/**
 * Evenly spaced places round a loop, all moved along by travel. The spacing is stretched a little so a whole number fits,
 * and every place keeps its own number as it travels, so that every nth one can be marked.
 * Returns [{ x, y, ux, uy, n }], (ux, uy) pointing along the belt.
 */
export function alongLoop(loop, spacing, travel = 0, every = 1) {
  if (!(loop.length > 0)) return [];
  const count = Math.max(1, Math.round(loop.length / (spacing * every))) * every; const gap = loop.length / count;
  const first = Math.floor(travel / gap); const shift = travel - first * gap;
  const out = []; let seg = 1;
  for (let i = 0; i < count; i++) {
    const s = i * gap + shift;
    while (seg < loop.at.length - 1 && loop.at[seg] < s) seg++;
    const a = loop.pts[seg - 1]; const b = loop.pts[seg]; const len = loop.at[seg] - loop.at[seg - 1] || 1; const t = Math.max(0, Math.min(1, (s - loop.at[seg - 1]) / len));
    const ux = (b[0] - a[0]) / len; const uy = (b[1] - a[1]) / len;
    out.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, ux, uy, n: (((i - first) % count) + count) % count });
  }
  return out;
}

/** How far the belt has run round its loop when wheel A has turned through angle: an anticlockwise wheel runs it backwards round the loop. */
export const beltTravel = (angle, radius) => -angle * radius;
