// The line a connection takes from one end to the other, by way of any pins. Pure numbers.
import { clamp } from './geom.js';

/** Connections that can be pinned into shape. Rods and springs are straight, stiff things between their two ends. */
export const PINNABLE = new Set(['pipe', 'water', 'wire', 'belt', 'rope']);
export const MAX_PINS = 16;

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Rounds the corners of a run of points, cutting no more than half of any stretch. */
export function roundCorners(pts, radius) {
  if (radius <= 0.001 || pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i + 1 < pts.length; i++) {
    const p = pts[i]; const a = pts[i - 1]; const b = pts[i + 1]; const la = dist(a, p); const lb = dist(p, b);
    if (la < 1e-6 || lb < 1e-6) { out.push(p); continue; }
    const from = lerp(p, a, Math.min(radius, la / 2) / la); const to = lerp(p, b, Math.min(radius, lb / 2) / lb);
    for (let n = 0; n <= 7; n++) { const t = n / 7; out.push(lerp(lerp(from, p, t), lerp(p, to, t), t)); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** The same points joined by level and upright runs only. */
export function squared(pts) {
  if (pts.length === 2) { const [a, b] = pts; const mx = (a[0] + b[0]) / 2; return tidy([a, [mx, a[1]], [mx, b[1]], b]); }
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1]; const q = pts[i]; const last = i === pts.length - 1;
    out.push(last ? [p[0], q[1]] : [q[0], p[1]], q);
  }
  return tidy(out);
}
const tidy = (pts) => pts.filter((p, i) => i === 0 || dist(p, pts[i - 1]) > 1e-4);

function bezier(a, c1, c2, b, n = 24) {
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; const u = 1 - t; return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t * t * t * b[k]); });
}

/**
 * The points to draw from a to b. route: 'curve' | 'straight' | 'square'. bend 0 to 1: how much a pipe sags, or a curve and corners round off.
 * kind decides how an unpinned curve hangs: a pipe droops, a wire runs out level from each end.
 */
export function routePoints(a, pins, b, { route = 'curve', bend = 0.5, kind = 'pipe' } = {}) {
  const k = clamp(bend, 0, 1); const pts = [a, ...pins.map((p) => [p[0], p[1]]), b];
  if (route === 'square') return roundCorners(squared(pts), k * 0.5);
  if (route === 'straight') return roundCorners(pts, k * 0.5);
  if (pts.length === 2) {
    if (kind === 'wire') { const mx = (a[0] + b[0]) / 2; const s = Math.min(1, k * 2); return bezier(a, lerp(lerp(a, b, 1 / 3), [mx, a[1]], s), lerp(lerp(a, b, 2 / 3), [mx, b[1]], s), b); }
    if (kind === 'pipe' || kind === 'water') { const sag = k * 2 * Math.min(0.6, dist(a, b) * 0.18); return bezier(a, [a[0], a[1] - sag], [b[0], b[1] - sag], b); }
    return pts;
  }
  // a smooth line through every pin
  // it never swings past a pin: where a run turns back, or is level or upright, the curve leaves the pin that way too
  const m = pts.map((p, i) => {
    const prev = pts[Math.max(0, i - 1)]; const next = pts[Math.min(pts.length - 1, i + 1)];
    return [0, 1].map((d) => {
      if (i === 0 || i === pts.length - 1) return (next[d] - prev[d]) * k;
      const a = p[d] - prev[d]; const b = next[d] - p[d];
      return a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(a + b) * 0.6, 2 * Math.min(Math.abs(a), Math.abs(b))) * k;
    });
  });
  const out = [pts[0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]; const q = pts[i + 1];
    for (let n = 1; n <= 14; n++) { const t = n / 14; const t2 = t * t; const t3 = t2 * t; out.push([0, 1].map((d) => (2 * t3 - 3 * t2 + 1) * p[d] + (t3 - 2 * t2 + t) * m[i][d] + (-2 * t3 + 3 * t2) * q[d] + (t3 - t2) * m[i + 1][d])); }
  }
  return out;
}

/** The two runs of a belt between wheels A and B ({ x, y, radius }), each led through the pins on its side. */
export function beltRuns(A, B, pins, crossed, bend = 0.5) {
  const d = Math.hypot(B.x - A.x, B.y - A.y) || 1e-6; const base = Math.atan2(B.y - A.y, B.x - A.x);
  const off = Math.acos(clamp((A.radius - (crossed ? -B.radius : B.radius)) / d, -1, 1));
  const ux = (B.x - A.x) / d; const uy = (B.y - A.y) / d;
  return [1, -1].map((side) => {
    const from = [A.x + Math.cos(base + side * off) * A.radius, A.y + Math.sin(base + side * off) * A.radius];
    const at = base + side * off + (crossed ? Math.PI : 0);
    const to = [B.x + Math.cos(at) * B.radius, B.y + Math.sin(at) * B.radius];
    const mine = pins.filter((p) => (ux * (p[1] - A.y) - uy * (p[0] - A.x) >= 0 ? 1 : -1) === side).sort((p, q) => (p[0] - q[0]) * ux + (p[1] - q[1]) * uy);
    return { from, to, angleA: base + side * off, angleB: at, pts: mine.length ? roundCorners([from, ...mine.map((p) => [p[0], p[1]]), to], bend * 0.5) : [from, to] };
  });
}

/** Where a dragged pin settles: level or upright with the points before and after it when it is nearly so, else on the grid if there is one. */
export function snapPin(point, neighbours, grid = 0, reach = 0.12) {
  const out = [point[0], point[1]]; const done = [false, false];
  for (const k of [0, 1]) {
    let best = reach;
    for (const n of neighbours) { const d = Math.abs(point[k] - n[k]); if (d < best) { best = d; out[k] = n[k]; done[k] = true; } }
    if (!done[k] && grid > 0) out[k] = Math.round(point[k] / grid) * grid;
  }
  return out.map((v) => Math.round(v * 1000) / 1000);
}
