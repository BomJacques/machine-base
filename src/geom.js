// Small geometry shared by the parts, the physics and the drawing. Pure numbers. World: x right, y up, angles in radians, anticlockwise.
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const TAU = Math.PI * 2;
export const rad = (deg) => (deg * Math.PI) / 180;

/** A point turned by angle a and moved to (x, y). */
export function place(x, y, a, lx, ly) {
  const c = Math.cos(a); const s = Math.sin(a);
  return [x + lx * c - ly * s, y + lx * s + ly * c];
}
/** The opposite of place: a world point in the frame at (x, y) turned a. */
export function unplace(x, y, a, wx, wy) {
  const c = Math.cos(a); const s = Math.sin(a); const dx = wx - x; const dy = wy - y;
  return [dx * c + dy * s, -dx * s + dy * c];
}

/** Collision shapes in a body's own frame. A circle { r, x, y }, or a convex polygon { v: [[x, y]...] } listed anticlockwise. */
export const circle = (x, y, r) => ({ x, y, r });
export function box(cx, cy, w, h, a = 0) {
  return { v: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => place(cx, cy, a, x, y)) };
}
export function poly(pts) { return { v: signedArea(pts) < 0 ? pts.slice().reverse() : pts }; }
export function signedArea(pts) {
  let t = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i]; const b = pts[(i + 1) % pts.length]; t += a[0] * b[1] - b[0] * a[1]; }
  return t / 2;
}
export function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const out = []; for (const q of list) { while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 1e-12) out.pop(); out.push(q); } return out.slice(0, -1); };
  return [...half(p), ...half(p.slice().reverse())];
}

/** Mass, centre and turning weight (about the frame's origin) of a set of shapes of one density. */
export function massOf(shapes, density = 1) {
  let m = 0; let mx = 0; let my = 0; let I = 0;
  for (const s of shapes) {
    if (s.r != null) {
      const mm = density * Math.PI * s.r * s.r;
      m += mm; mx += mm * s.x; my += mm * s.y; I += mm * (s.r * s.r / 2 + s.x * s.x + s.y * s.y);
    } else {
      for (let i = 0; i < s.v.length; i++) {
        const [ax, ay] = s.v[i]; const [bx, by] = s.v[(i + 1) % s.v.length]; const cr = ax * by - bx * ay;
        const mm = density * cr / 2;
        m += mm; mx += mm * (ax + bx) / 3; my += mm * (ay + by) / 3;
        I += density * cr * (ax * ax + ax * bx + bx * bx + ay * ay + ay * by + by * by) / 12;
      }
    }
  }
  return { m, cx: m ? mx / m : 0, cy: m ? my / m : 0, I };
}

/** Whether a point is inside a shape given in the same frame, allowing a margin. */
export function inShape(s, x, y, margin = 0) {
  if (s.r != null) return Math.hypot(x - s.x, y - s.y) <= s.r + margin;
  let outside = false; let near = Infinity;
  for (let i = 0; i < s.v.length; i++) {
    const a = s.v[i]; const b = s.v[(i + 1) % s.v.length]; const ex = b[0] - a[0]; const ey = b[1] - a[1]; const l = Math.hypot(ex, ey) || 1;
    if (((x - a[0]) * ey - (y - a[1]) * ex) / l > 0) outside = true;
    const t = clamp(((x - a[0]) * ex + (y - a[1]) * ey) / (l * l), 0, 1);
    near = Math.min(near, Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t));
  }
  return !outside || near <= margin;
}

/**
 * A rope over round things. nodes: [{ x, y, r, s }] where r is the radius (0 for a plain point) and s is the way the rope goes round it (+1 anticlockwise).
 * Returns { length, segs: [{ ax, ay, bx, by, ux, uy }], arcs: [{ x, y, r, from, sweep, s }] }.
 */
export function ropeGeometry(nodes) {
  const segs = [];
  for (let i = 0; i + 1 < nodes.length; i++) {
    const p = nodes[i]; const q = nodes[i + 1];
    const dx = q.x - p.x; const dy = q.y - p.y; const d = Math.hypot(dx, dy) || 1e-6;
    const R1 = (p.s || 0) * (p.r || 0); const R2 = (q.s || 0) * (q.r || 0);
    const th = Math.atan2(dy, dx) - Math.asin(clamp((R2 - R1) / d, -1, 1));
    const ux = Math.cos(th); const uy = Math.sin(th);
    segs.push({ ax: p.x + R1 * uy, ay: p.y - R1 * ux, bx: q.x + R2 * uy, by: q.y - R2 * ux, ux, uy });
  }
  let length = 0; const arcs = [];
  for (const g of segs) length += Math.hypot(g.bx - g.ax, g.by - g.ay);
  for (let i = 1; i + 1 < nodes.length; i++) {
    const n = nodes[i]; if (!n.r) continue;
    const from = Math.atan2(segs[i - 1].by - n.y, segs[i - 1].bx - n.x); const to = Math.atan2(segs[i].ay - n.y, segs[i].ax - n.x);
    let sweep = ((((to - from) * n.s) % TAU) + TAU) % TAU;
    if (sweep > TAU * 0.92) sweep = 0;
    length += sweep * n.r;
    arcs.push({ x: n.x, y: n.y, r: n.r, from, sweep, s: n.s });
  }
  return { length, segs, arcs };
}
