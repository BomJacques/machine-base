// Where two shapes overlap. Shapes are in world coordinates: a circle { r, x, y } or a convex polygon { v }, anticlockwise.
// Each contact is { nx, ny, ax, ay, bx, by }: n points from B towards A, (ax, ay) is the point on A and (bx, by) the point on B.
import { clamp } from './geom.js';

/** favour: 1 prefers A's flat faces for the normal, -1 prefers B's, 0 neither. */
export function collide(A, B, favour = 0) {
  if (A.r != null) {
    if (B.r != null) return circleCircle(A, B);
    return circlePoly(A, B);
  }
  if (B.r != null) {
    const c = circlePoly(B, A);
    for (const k of c) { const { ax, ay } = k; k.ax = k.bx; k.ay = k.by; k.bx = ax; k.by = ay; k.nx = -k.nx; k.ny = -k.ny; }
    return c;
  }
  return polyPoly(A, B, favour);
}

const NONE = [];

function circleCircle(A, B) {
  const dx = A.x - B.x; const dy = A.y - B.y; const d = Math.hypot(dx, dy);
  if (d >= A.r + B.r) return NONE;
  const nx = d > 1e-9 ? dx / d : 0; const ny = d > 1e-9 ? dy / d : 1;
  return [{ nx, ny, ax: A.x - nx * A.r, ay: A.y - ny * A.r, bx: B.x + nx * B.r, by: B.y + ny * B.r }];
}

function circlePoly(C, P) {
  const v = P.v; let inside = true; let best = -Infinity; let bx = 0; let by = 0; let near = Infinity; let qx = 0; let qy = 0;
  for (let i = 0; i < v.length; i++) {
    const a = v[i]; const b = v[(i + 1) % v.length]; const ex = b[0] - a[0]; const ey = b[1] - a[1]; const l = Math.hypot(ex, ey); if (l < 1e-9) continue;
    const ox = ey / l; const oy = -ex / l; const d = (C.x - a[0]) * ox + (C.y - a[1]) * oy;
    if (d > 0) inside = false;
    if (d > C.r) return NONE;
    if (d > best) { best = d; bx = ox; by = oy; }
    const t = clamp(((C.x - a[0]) * ex + (C.y - a[1]) * ey) / (l * l), 0, 1); const px = a[0] + ex * t; const py = a[1] + ey * t; const dist = Math.hypot(C.x - px, C.y - py);
    if (dist < near) { near = dist; qx = px; qy = py; }
  }
  let nx; let ny;
  if (inside || near < 1e-9) { nx = bx; ny = by; qx = C.x - nx * best; qy = C.y - ny * best; } else {
    if (near >= C.r) return NONE;
    nx = (C.x - qx) / near; ny = (C.y - qy) / near;
  }
  return [{ nx, ny, ax: C.x - nx * C.r, ay: C.y - ny * C.r, bx: qx, by: qy }];
}

/** The edge of A that B is furthest outside of. */
function separation(A, B) {
  let best = -Infinity; let edge = 0; const a = A.v; const b = B.v;
  for (let i = 0; i < a.length; i++) {
    const p = a[i]; const q = a[(i + 1) % a.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-9) continue;
    const nx = (q[1] - p[1]) / l; const ny = -(q[0] - p[0]) / l;
    let low = Infinity;
    for (const w of b) { const d = (w[0] - p[0]) * nx + (w[1] - p[1]) * ny; if (d < low) low = d; }
    if (low > best) { best = low; edge = i; if (best > 0) break; }
  }
  return { d: best, edge };
}

function polyPoly(A, B, favour) {
  const sa = separation(A, B); if (sa.d > 0) return NONE;
  const sb = separation(B, A); if (sb.d > 0) return NONE;
  const flip = sb.d > sa.d + 0.002 + favour * 0.03;
  const R = flip ? B : A; const I = flip ? A : B; const e = flip ? sb.edge : sa.edge;
  const p = R.v[e]; const q = R.v[(e + 1) % R.v.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const tx = (q[0] - p[0]) / l; const ty = (q[1] - p[1]) / l; const nx = ty; const ny = -tx;
  // the edge of the other shape that faces this one most squarely
  let low = Infinity; let ie = 0;
  for (let i = 0; i < I.v.length; i++) {
    const a = I.v[i]; const b = I.v[(i + 1) % I.v.length]; const m = Math.hypot(b[0] - a[0], b[1] - a[1]); if (m < 1e-9) continue;
    const d = ((b[1] - a[1]) * nx - (b[0] - a[0]) * ny) / m; if (d < low) { low = d; ie = i; }
  }
  let seg = [I.v[ie], I.v[(ie + 1) % I.v.length]];
  seg = clipSide(seg, -tx, -ty, -(tx * p[0] + ty * p[1])); if (seg.length < 2) return NONE;
  seg = clipSide(seg, tx, ty, tx * q[0] + ty * q[1]); if (seg.length < 2) return NONE;
  const out = [];
  for (const w of seg) {
    const d = (w[0] - p[0]) * nx + (w[1] - p[1]) * ny; if (d > 0) continue;
    const rx = w[0] - nx * d; const ry = w[1] - ny * d; // on the reference face
    out.push(flip ? { nx, ny, ax: w[0], ay: w[1], bx: rx, by: ry } : { nx: -nx, ny: -ny, ax: rx, ay: ry, bx: w[0], by: w[1] });
  }
  return out;
}

function clipSide([a, b], nx, ny, off) {
  const da = a[0] * nx + a[1] * ny - off; const db = b[0] * nx + b[1] * ny - off; const out = [];
  if (da <= 0) out.push(a);
  if (db <= 0) out.push(b);
  if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return out;
}
