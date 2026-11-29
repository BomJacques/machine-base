// The machine in motion. Pure numbers: no canvas, no page, and the same input always gives the same run.
// Positions are corrected directly over many small steps (about 1200 a second):
//   rigid bodies that are loose, pinned on an axle, or sliding on a rail; contacts with friction and bounce;
//   cogs, shafts and belts as one shared turning train with exact ratios; rods, ropes over pulleys, and springs;
//   compressed air moving between parts through pipes; and signals travelling along wires.
import { isAppliance, newState, stepAppliance, steamy, airy, STATE, HEAT_VENT } from './appliances.js';
import { place, unplace, rad, TAU, clamp, massOf, ropeGeometry } from './geom.js';
import { collide } from './collide.js';
import { PARTS, TOOTHED, RECEIVERS, describe } from './parts.js';
import { CLOCKED, SHAFT_R, couplings, shaftWork, moduleAir, moduleStuff, isModule } from './modules.js';
import { DRIVERS, WORM_R, isMechanism, mechWork, findMeshes, mechSolve, clutchStep, mechSignals } from './mechanisms.js';
import { isCutter, bladesOf, bladeIn, slice } from './items.js';

export const SUB = 1 / 1200;
export const ATM = 1;
const PIPE_G = 5;
const MESH_SLACK = 0.05;
const SHAFT_SLACK = 0.07;
const MOVABLE = (b) => (b.dof === 'free' || b.dof === 'pin' || b.dof === 'slide') && !b.frozen && !b.asleep;
/** The most loose things in play at once, and the most sliced pieces kept. */
export const MAX_LOOSE = 400;
export const MAX_PIECES = 110;
/** How quickly a round thing that is to pile up stops rolling once it is on the floor or on the heap. */
const ROLL = 9;
/** How far into something else an emitter will let a new thing out. */
const SNUG = 0.03;
/** With more loose things than this on the move, steps are a little longer so that the machine keeps up. */
const CROWD = 50;
const loose = (b) => b.spawn || b.dynamic;

export const WORLD_DEFAULTS = Object.freeze({ width: 14, height: 8, gravity: 12, air: 0.05, walls: true, grip: 1, bounce: 1, wind: 1 });

// ---------------------------------------------------------------------------------------------------------------
// Bodies: how heavy each is in a given direction, and how a push moves it
// ---------------------------------------------------------------------------------------------------------------
/** The give of a body at (rx, ry) from its centre to a push along (nx, ny); 0 if it cannot move that way. */
function give(b, rx, ry, nx, ny) {
  if (b.frozen || b.asleep) return 0;
  if (b.dof === 'free') { const c = rx * ny - ry * nx; return b.im + c * c * b.ii; }
  if (b.dof === 'pin') {
    const c = rx * ny - ry * nx;
    if (b.limit) { const t = b.a - b.a0; if ((t <= b.limit[0] + 1e-6 && c < 0) || (t >= b.limit[1] - 1e-6 && c > 0)) return 0; }
    return c * c * b.ii;
  }
  if (b.dof === 'slide') {
    const d = nx * b.ux + ny * b.uy;
    if ((b.s <= 1e-6 && d < 0) || (b.s >= b.travel - 1e-6 && d > 0)) return 0;
    return d * d * b.im;
  }
  return 0;
}
function turn(b, d) { const q = d / b.k; for (const m of b.train.members) m.a += m.k * q; }
function slideTo(b, s) { b.s = clamp(s, 0, b.travel); b.x = b.x0 + b.ux * b.s; b.y = b.y0 + b.uy * b.s; }
/** Move a body by a push (Px, Py) applied at (rx, ry) from its centre. */
function push(b, Px, Py, rx, ry) {
  if (b.frozen || b.asleep) return;
  if (b.dof === 'free') { b.x += Px * b.im; b.y += Py * b.im; b.a += (rx * Py - ry * Px) * b.ii; } else if (b.dof === 'pin') turn(b, (rx * Py - ry * Px) * b.ii);
  else if (b.dof === 'slide') slideTo(b, b.s + (Px * b.ux + Py * b.uy) * b.im);
}
/** The same for speed. */
function kick(b, Px, Py, rx, ry) {
  if (b.frozen || b.asleep) return;
  if (b.dof === 'free') { b.vx += Px * b.im; b.vy += Py * b.im; b.w += (rx * Py - ry * Px) * b.ii; } else if (b.dof === 'pin') {
    const q = ((rx * Py - ry * Px) * b.ii) / b.k; for (const m of b.train.members) m.w += m.k * q;
  } else if (b.dof === 'slide') b.vs += (Px * b.ux + Py * b.uy) * b.im;
}
const velX = (b, ry) => (b.dof === 'free' ? b.vx - b.w * ry : b.dof === 'pin' ? -b.w * ry : b.dof === 'slide' ? b.ux * b.vs : b.dof === 'kin' ? b.vx : 0);
const velY = (b, rx) => (b.dof === 'free' ? b.vy + b.w * rx : b.dof === 'pin' ? b.w * rx : b.dof === 'slide' ? b.uy * b.vs : b.dof === 'kin' ? b.vy : 0);

/** The body's shapes where it is now. The same objects are brought up to date each time, to spare the memory. */
export function worldShapes(b) {
  if (b.cx === b.x && b.cy === b.y && b.ca === b.a) return b.world;
  if (!b.world) {
    b.world = b.shapes.map((sh) => (sh.r != null ? { x: 0, y: 0, r: sh.r, box: [0, 0, 0, 0] } : { v: sh.v.map(() => [0, 0]), box: [0, 0, 0, 0] }));
    b.box = [0, 0, 0, 0];
  }
  const c = Math.cos(b.a); const s = Math.sin(b.a); let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (let i = 0; i < b.shapes.length; i++) {
    const sh = b.shapes[i]; const w = b.world[i]; const box = w.box;
    if (sh.r != null) {
      w.x = b.x + sh.x * c - sh.y * s; w.y = b.y + sh.x * s + sh.y * c;
      box[0] = w.x - sh.r; box[1] = w.y - sh.r; box[2] = w.x + sh.r; box[3] = w.y + sh.r;
    } else {
      let a0 = Infinity; let b0 = Infinity; let a1 = -Infinity; let b1 = -Infinity;
      for (let k = 0; k < sh.v.length; k++) {
        const lx = sh.v[k][0]; const ly = sh.v[k][1]; const x = b.x + lx * c - ly * s; const y = b.y + lx * s + ly * c; const q = w.v[k]; q[0] = x; q[1] = y;
        if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y;
      }
      box[0] = a0; box[1] = b0; box[2] = a1; box[3] = b1;
    }
    if (box[0] < x0) x0 = box[0]; if (box[1] < y0) y0 = box[1]; if (box[2] > x1) x1 = box[2]; if (box[3] > y1) y1 = box[3];
  }
  b.box[0] = x0; b.box[1] = y0; b.box[2] = x1; b.box[3] = y1; b.cx = b.x; b.cy = b.y; b.ca = b.a;
  return b.world;
}
const apart = (p, q, m = 0) => p[0] > q[2] + m || q[0] > p[2] + m || p[1] > q[3] + m || q[1] > p[3] + m;
function shapesTouch(listA, listB) {
  for (const a of listA) for (const b of listB) if (!apart(a.box, b.box) && collide(a, b).length) return true;
  return false;
}
function boxed(sh) {
  if (sh.r != null) return { ...sh, box: [sh.x - sh.r, sh.y - sh.r, sh.x + sh.r, sh.y + sh.r] };
  const xs = sh.v.map((p) => p[0]); const ys = sh.v.map((p) => p[1]);
  return { ...sh, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

// ---------------------------------------------------------------------------------------------------------------
// Building the machine
// ---------------------------------------------------------------------------------------------------------------
export function createSim(doc) {
  const world = { ...WORLD_DEFAULTS, ...doc.world };
  const sim = { world, doc, t: 0, ticks: 0, born: [], ore: [], homes: [], couplings: [], slips: [], bodies: [], parts: new Map(), links: [], air: [], pipes: [], wires: [], events: [], logged: 0, jammed: new Set(), grabbed: null };

  const addBody = (spec, part, pose) => {
    const b = {
      ...spec, id: `${part ? part.id : 'world'}:${spec.key}`, part, i: sim.bodies.length,
      x: pose.x, y: pose.y, a: pose.a, a0: pose.a, w: 0, vx: 0, vy: 0, vs: 0, s: 0, spin: 0, active: true, frozen: false, k: 1,
      // every body starts with every field that is looked at each step, which keeps them quick to read
      onPile: false, onBelt: false, heap: spec.heap === true, cx: NaN, cy: NaN, ca: NaN, world: null, box: null,
      fric: spec.fric ?? 0.5, rest: spec.rest ?? 0.2, solid: spec.solid !== false, layer: spec.layer ?? (part ? part.layer ?? 1 : 1), stamped: 0, carry: null, asleep: false, still: 0, touch: false, item: spec.item || (spec.dof === 'free' && part ? { type: part.type, p: part.p, color: part.color } : null),
    };
    const md = massOf(spec.shapes, spec.density ?? 2);
    b.mass = md.m || 1; b.I = Math.max(1e-4, md.I); b.im = 0; b.ii = 0; b.comx = 0; b.comy = 0; b.ux = 1; b.uy = 0;
    if (b.dof === 'free') {
      // loose shapes are turned about their own centre of weight
      b.shapes = spec.shapes.map((s) => (s.r != null ? { r: s.r, x: s.x - md.cx, y: s.y - md.cy } : { v: s.v.map(([x, y]) => [x - md.cx, y - md.cy]) }));
      b.comx = md.cx; b.comy = md.cy; [b.x, b.y] = place(pose.x, pose.y, pose.a, md.cx, md.cy);
      b.im = 1 / b.mass; b.ii = 1 / Math.max(1e-4, md.I - b.mass * (md.cx * md.cx + md.cy * md.cy));
    } else if (b.dof === 'pin') {
      if (!spec.balanced) { b.comx = md.cx; b.comy = md.cy; }
    } else if (b.dof === 'slide') {
      const axis = pose.a + (spec.axis || 0); b.ux = Math.cos(axis); b.uy = Math.sin(axis);
      b.x0 = b.x; b.y0 = b.y; b.im = 1 / b.mass; slideTo(b, spec.s0 || 0);
    }
    b.radiusOut = Math.max(...b.shapes.map((s) => (s.r != null ? Math.hypot(s.x, s.y) + s.r : Math.max(...s.v.map(([x, y]) => Math.hypot(x, y))))));
    b.px = b.x; b.py = b.y; b.pa = b.a; b.ps = b.s;
    sim.bodies.push(b);
    return b;
  };

  for (const part of doc.parts) {
    const m = describe(part); const a = rad(part.a || 0);
    const P = { part, def: m, bodies: {}, air: {}, level: 1, timer: 0, in: false, prevIn: false, active: false, prevActive: false, manual: null, out: false, press: 0, ring: 0, clock: 0, drops: 0, wires: [], touching: false, sound: false, sensor: null };
    sim.parts.set(part.id, P);
    for (const spec of m.bodies) {
      const [x, y] = place(part.x, part.y, a, spec.x, spec.y);
      const b = addBody(spec, part, { x, y, a });
      P.bodies[spec.key] = b;
      if (b.spawn) { b.active = false; b.homeX = x; b.homeY = y; if (isModule(part.type)) sim.ore.push(b); }
      if (part.p.held && b.dof !== 'static') b.frozen = true;
      if (part.type === 'battery') P.clock = part.p.start;
      if (part.type === 'throttle') P.clock = part.p.level;
    }
    for (const pocket of m.air) {
      const node = { id: `${part.id}:${pocket.name}`, part: part.id, name: pocket.name, V: pocket.V, n: pocket.V * (pocket.P ?? ATM), jet: 0 };
      P.air[pocket.name] = node; sim.air.push(node);
    }
    if (isAppliance(part.type)) { P.h = newState(); P.vented = { heat: 0, cold: 0 }; P.hoses = []; sim.homes.push(P); }
    if (m.sensor) P.sensor = m.sensor.shapes.map((s) => boxed(s.r != null ? (() => { const [x, y] = place(part.x, part.y, a, s.x, s.y); return { r: s.r, x, y }; })() : { v: s.v.map(([x, y]) => place(part.x, part.y, a, x, y)) }));
  }
  // the floor and the side walls
  const W = world.width / 2;
  const edge = (key, x0, y0, x1, y1) => addBody({ key, dof: 'static', shapes: [{ v: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }], fric: 0.6, rest: 0.2 }, null, { x: 0, y: 0, a: 0 });
  edge('floor', -W - 4, -2, W + 4, 0);
  if (world.walls) { edge('left', -W - 1, 0, -W, world.height * 2.5); edge('right', W, 0, W + 1, world.height * 2.5); }
  // under a house the floor boards are a lid: nothing is flung upstairs
  if (world.ground) edge('lid', -W - 1, world.ground - 0.15, W + 1, world.ground + 0.25);

  // ---------- connections ----------
  const portAt = (end) => {
    const P = sim.parts.get(end?.part); if (!P) return null;
    let name = end.port; const alias = P.def.alias?.[name];
    const def = P.def.ports.find((q) => q.name === name); if (!def) return null;
    if (alias) name = alias;
    return { P, def, name, body: def.body ? P.bodies[def.body] : null, lx: def.x - (def.body && P.bodies[def.body]?.dof === 'free' ? P.bodies[def.body].comx : 0), ly: def.y - (def.body && P.bodies[def.body]?.dof === 'free' ? P.bodies[def.body].comy : 0) };
  };
  sim.portAt = portAt;
  const joined = new Set(); const belts = [];
  for (const link of doc.links) {
    const A = portAt(link.a); const B = portAt(link.b); if (!A || !B) continue;
    if (link.type === 'belt') { if (A.body && B.body) belts.push({ link, A: A.body, B: B.body }); continue; }
    if (link.type === 'pipe') {
      const a = A.P.air[A.name]; const b = B.P.air[B.name]; if (!a || !b || a === b) continue;
      let one = null; if (A.P.part.type === 'bellows') one = a; else if (B.P.part.type === 'bellows') one = b;
      sim.pipes.push({ link, a, b, G: PIPE_G, one });
      continue;
    }
    if (link.type === 'water') {
      // water is pumped from a turning pump into a household thing
      const [from, to] = A.P.part.type === 'm_pump' ? [A, B] : [B, A];
      if (from.P.part.type === 'm_pump' && to.P.hoses) to.P.hoses.push(from.P);
      continue;
    }
    if (link.type === 'wire') {
      const [from, to] = A.def.kind === 'out' ? [A, B] : [B, A];
      if (from.def.kind !== 'out' || to.def.kind !== 'in') continue;
      const w = { link, from: from.P, to: to.P, delay: link.p?.delay || 0, v: false, last: false, queue: [] };
      sim.wires.push(w); to.P.wires.push(w);
      continue;
    }
    if (!A.body || !B.body || A.body === B.body) continue;
    const pa = place(A.body.x, A.body.y, A.body.a, A.lx, A.ly); const pb = place(B.body.x, B.body.y, B.body.a, B.lx, B.ly);
    const L = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
    if (link.type === 'rod') { sim.links.push({ link, type: 'rod', A, B, L }); joined.add(`${A.body.i}|${B.body.i}`).add(`${B.body.i}|${A.body.i}`); } else if (link.type === 'spring') sim.links.push({ link, type: 'spring', A, B, L: L * (link.p?.rest ?? 1), k: link.p?.stiff ?? 30 });
    else if (link.type === 'rope') {
      const via = (link.via || []).map((id) => sim.parts.get(id)).filter((P) => P && P.bodies.main?.radius).map((P) => ({ P, body: P.bodies.main, r: P.bodies.main.radius, s: -1 }));
      const rope = { link, type: 'rope', A, B, via, drumA: A.def.kind === 'wheel', drumB: B.def.kind === 'wheel', sA: -1, sB: -1, L: 0, gainA: 0, gainB: 0, thA: 0, thB: 0, seg0: null };
      // which way round each pulley: the outside of the turn the rope makes there
      rope.pins = link.pins || [];
      const path = ropePathOrder(via, rope.pins);
      const pts = [pa, ...path.map((n) => (n.via ? [n.via.body.x, n.via.body.y] : [n.pin[0], n.pin[1]])), pb];
      via.forEach((v) => { const i = path.findIndex((n) => n.via === v); const p = pts[i]; const q = pts[i + 1]; const n = pts[i + 2]; const cr = (q[0] - p[0]) * (n[1] - q[1]) - (q[1] - p[1]) * (n[0] - q[0]); v.s = cr > 1e-6 ? 1 : -1; });
      for (const [flag, end, k, next] of [[rope.drumA, A, 'sA', pts[1]], [rope.drumB, B, 'sB', pts[pts.length - 2]]]) {
        if (!flag) continue;
        const nodes = (s) => { const n = ropeNodes(rope); n[k === 'sA' ? 0 : n.length - 1].s = s; return ropeGeometry(n).segs; };
        const score = (s) => { rope[k] = s; const g = nodes(s); const t = k === 'sA' ? [g[0].ax, g[0].ay] : [g[g.length - 1].bx, g[g.length - 1].by]; return (t[0] - end.body.x) * (next[0] - end.body.x) + (t[1] - end.body.y) * (next[1] - end.body.y) + 1e-3 * (t[0] - end.body.x) + 2e-3 * (t[1] - end.body.y); };
        rope[k] = score(-1) >= score(1) ? -1 : 1;
      }
      const g = ropeGeometry(ropeNodes(rope));
      if (rope.drumA) { const s = g.segs[0]; rope.gainA = (s.ax - A.body.x) * s.uy - (s.ay - A.body.y) * s.ux; rope.thA = A.body.a; }
      if (rope.drumB) { const s = g.segs[g.segs.length - 1]; rope.gainB = -((s.bx - B.body.x) * s.uy - (s.by - B.body.y) * s.ux); rope.thB = B.body.a; }
      rope.L = g.length + (link.p?.slack || 0);
      rope.seg0 = segLen(g.segs[0]);
      sim.links.push(rope);
    }
  }
  // modules that touch pass the mains across: pipes join straight away, shafts go into the trains
  const joints = [];
  for (const c of couplings(doc.parts)) {
    const A = sim.parts.get(c.a.id); const B = sim.parts.get(c.b.id);
    const link = { a: c.a.id, b: c.b.id, dir: c.dir, shaft: c.a.p.shaft && c.b.p.shaft, steam: c.a.p.steam && c.b.p.steam, air: c.a.p.air && c.b.p.air };
    sim.couplings.push(link);
    for (const main of ['steam', 'air']) if (link[main]) sim.pipes.push({ auto: true, a: A.air[main], b: B.air[main], G: 8, one: null });
    if (link.shaft) joints.push({ A: A.bodies.out || A.bodies.shaft, B: B.bodies.shaft, ratio: 1, kind: 'couple', link, rank: c.dir === 'h' ? 1 : 2 });
  }
  for (const P of sim.parts.values()) if (isModule(P.part.type)) joints.push({ A: P.bodies[P.def.takeFrom], B: P.bodies.take, ratio: 1, kind: 'gear', rank: 0 });
  for (const P of sim.parts.values()) if (P.part.type === 'm_gearbox') joints.push({ A: P.bodies.shaft, B: P.bodies.out, ratio: Number(P.part.p.ratio) * (P.part.p.reverse ? -1 : 1), kind: 'gear', rank: 0 });
  buildTrains(sim, belts, joints);
  if (sim.homes.length) {
    sim.steamAir = steamy(sim); const plain = airy(sim);
    for (const P of sim.homes) { P.steam = { heat: sim.steamAir.has(P.air.heat), cold: sim.steamAir.has(P.air.cold) }; P.air_ = { heat: plain.has(P.air.heat), cold: plain.has(P.air.cold) }; }
  }
  findMeshes(sim, TOOTHED);
  sim.tied = new Set(sim.links.flatMap((l) => [l.A?.body?.i, l.B?.body?.i]));

  // things that start out resting inside one another are mountings: they are left alone
  const skip = new Set(joined);
  for (const a of sim.bodies) {
    if (a.dof !== 'pin' && a.dof !== 'slide') continue;
    for (const b of sim.bodies) if (b !== a && (b.dof === 'static' || (a.dof === 'pin' && b.dof === 'pin' && Math.hypot(a.x - b.x, a.y - b.y) < SHAFT_SLACK)) && b.part && a.solid && b.solid && shapesTouch(worldShapes(a), worldShapes(b))) skip.add(`${a.i}|${b.i}`).add(`${b.i}|${a.i}`);
  }
  sim.skip = skip;
  for (const P of sim.parts.values()) settleReceiver(sim, P, 0, true);

  /** A piece sliced from something: made while the machine runs, and made again the same way to play a take back. */
  sim.addPiece = (rec) => {
    const P = sim.parts.get(rec.part); if (!P) return null;
    const b = addBody({ key: `piece${sim.born.length}`, dof: 'free', shapes: rec.shapes, density: rec.density, fric: rec.fric, rest: rec.rest, heap: rec.heap, solid: true, layer: rec.layer, item: rec.item, dynamic: true }, P.part, { x: rec.x, y: rec.y, a: rec.a });
    sim.born.push(rec);
    if (rec.ore) { b.item = null; sim.ore.push(b); }
    return b;
  };
  sim.setLever = (id, level) => { const P = sim.parts.get(id); if (P && P.part.type === 'throttle') P.clock = clamp(level, 0, 1); };
  /** Sweeps away everything that has been made or sliced. */
  sim.sweep = () => { for (const b of sim.bodies) if (loose(b) && b.active) retire(sim, b); sim.dirty = true; };
  sim.step = (dt) => step(sim, dt);
  sim.snapshot = () => snapshot(sim);
  sim.apply = (s) => apply(sim, s);
  sim.poke = (id) => poke(sim, id);
  sim.grab = (bodyIndex, wx, wy) => { const b = sim.bodies[bodyIndex]; if (!b || b.dof === 'static' || b.dof === 'kin') return false; b.asleep = false; b.still = 0; if (b.frozen && !b.dynamic) release(sim, sim.parts.get(b.part.id)); const [lx, ly] = unplace(b.x, b.y, b.a, wx, wy); sim.grabbed = { b, lx, ly, x: wx, y: wy }; return true; };
  sim.drag = (wx, wy) => { if (sim.grabbed) { sim.grabbed.x = wx; sim.grabbed.y = wy; } };
  sim.letGo = () => { sim.grabbed = null; };
  sim.portWorld = (end) => { const p = portAt(end); if (!p) return null; if (p.body) return place(p.body.x, p.body.y, p.body.a, p.lx, p.ly); const q = p.P.part; return place(q.x, q.y, rad(q.a || 0), p.def.x, p.def.y); };
  sim.ropePath = (l) => ropeGeometry(ropeNodes(l));
  sim.pressure = (partId, name = null) => { const P = sim.parts.get(partId); if (!P) return null; const n = name ? P.air[name] : Object.values(P.air).pop(); return n ? n.n / n.V : null; };
  return sim;
}

const segLen = (s) => Math.hypot(s.bx - s.ax, s.by - s.ay);
/** Pulleys and pins in the order the rope meets them: each pin says how many pulleys come before it. */
export function ropePathOrder(via, pins = []) {
  const out = [];
  for (let k = 0; k <= via.length; k++) { for (const pin of pins) if (Math.min(pin[2] || 0, via.length) === k) out.push({ pin }); if (k < via.length) out.push({ via: via[k] }); }
  return out;
}
function ropeNodes(r) {
  const at = (end) => place(end.body.x, end.body.y, end.body.a, end.lx, end.ly);
  const a = r.drumA ? [r.A.body.x, r.A.body.y] : at(r.A); const b = r.drumB ? [r.B.body.x, r.B.body.y] : at(r.B);
  return [
    { x: a[0], y: a[1], r: r.drumA ? r.A.body.radius : 0, s: r.drumA ? r.sA : 0 },
    ...ropePathOrder(r.via, r.pins).map(({ via: v, pin }) => (v ? { x: v.body.x, y: v.body.y, r: v.r, s: v.s } : { x: pin[0], y: pin[1], r: 0, s: 0 })),
    { x: b[0], y: b[1], r: r.drumB ? r.B.body.radius : 0, s: r.drumB ? r.sB : 0 },
  ];
}

/** Wheels joined by teeth, a shared shaft or a belt turn as one train. A train whose ratios disagree with each other is jammed. */
function buildTrains(sim, belts, joints) {
  const wheels = sim.bodies.filter((b) => b.dof === 'pin' && b.part && (b.train === true || sim.parts.get(b.part.id).def.ports.some((q) => q.kind === 'wheel' && q.body === b.key)));
  const edges = new Map(wheels.map((b) => [b, []]));
  const join = (a, b, ratio, kind, rank = 0, link = null) => { edges.get(a).push({ to: b, ratio, kind, rank, link }); edges.get(b).push({ to: a, ratio: 1 / ratio, kind, rank, link }); };
  sim.meshes = []; sim.shafts = [];
  for (let i = 0; i < wheels.length; i++) {
    for (let j = i + 1; j < wheels.length; j++) {
      const a = wheels[i]; const b = wheels[j]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      // a gearbox's own two rotors share a place but not a speed
      // loose wheels share the shaft of a module through its drive wheel only, and two modules never join this way however they overlap
      const am = isModule(a.part.type); const bm = isModule(b.part.type);
      if ((am && bm) || (am && a.key !== 'take') || (bm && b.key !== 'take')) continue;
      if (d < SHAFT_SLACK) { join(a, b, 1, 'shaft'); sim.shafts.push([a, b]); } else if (a.layer === b.layer && ((a.part.type === 'worm' && TOOTHED.has(b.part.type)) || (b.part.type === 'worm' && TOOTHED.has(a.part.type))) && Math.abs(d - a.radius - b.radius) <= MESH_SLACK) {
        // a worm moves its cog round by one tooth for each of its own turns
        const [worm, cog] = a.part.type === 'worm' ? [a, b] : [b, a]; join(worm, cog, (cog.x >= worm.x ? 1 : -1) / cog.teeth, 'worm'); sim.meshes.push([worm, cog]);
      } else if (a.layer === b.layer && TOOTHED.has(a.part.type) && TOOTHED.has(b.part.type) && a.key === 'main' && b.key === 'main' && Math.abs(d - a.radius - b.radius) <= MESH_SLACK) { join(a, b, -a.radius / b.radius, 'mesh'); sim.meshes.push([a, b]); }
    }
  }
  for (const { link, A, B } of belts) if (edges.has(A) && edges.has(B) && A !== B) join(A, B, (A.radius / B.radius) * (link.p?.crossed ? -1 : 1), 'belt');
  for (const j of joints) join(j.A, j.B, j.ratio, j.kind, j.rank, j.link);
  const done = new Set(); sim.trains = [];
  for (const root of sim.bodies.filter((b) => b.dof === 'pin')) {
    if (done.has(root)) continue;
    const train = { members: [root], I: 0, jam: false, motors: [], q: 0 };
    root.k = 1; done.add(root);
    // grown from the firmest joints outwards. A module joint that disagrees with the rest is simply left out of gear; teeth or belts that disagree jam.
    const open = (edges.get(root) || []).map((e) => ({ from: root, e }));
    while (open.length) {
      let at = 0; for (let n = 1; n < open.length; n++) if (open[n].e.rank < open[at].e.rank) at = n;
      const { from, e } = open.splice(at, 1)[0]; const k = from.k * e.ratio;
      if (!done.has(e.to)) { e.to.k = k; done.add(e.to); train.members.push(e.to); for (const next of edges.get(e.to) || []) open.push({ from: e.to, e: next }); } else if (Math.abs(e.to.k - k) > 0.02 * Math.abs(k)) {
        if (e.kind === 'couple') { if (!sim.slips.includes(e.link)) sim.slips.push(e.link); } else train.jam = true;
      }
    }
    for (const m of train.members) train.I += m.I * m.k * m.k;
    for (const m of train.members) {
      m.train = train; m.ii = train.jam ? 0 : (m.k * m.k) / train.I;
      if (train.jam) { sim.jammed.add(m.part.id); m.frozen = true; }
      const type = m.part.type;
      if (type === 'motor' || (type === 'conveyor' && m.part.p.motor) || (isModule(type) && m.key === 'shaft') || (DRIVERS.has(type) && m.key === 'main') || ((type === 'saw' || type === 'chopper') && m.part.p.motor)) train.motors.push(m);
    }
    sim.trains.push(train);
  }
  // teeth drawn so that meshing cogs sit tooth to gap
  const set = new Set();
  for (const train of sim.trains) {
    for (const a of train.members) {
      if (!set.has(a)) { a.phase = a.phase || 0; set.add(a); }
      for (const e of edges.get(a) || []) {
        const b = e.to; if (set.has(b)) continue;
        if (e.kind === 'mesh') {
          const phi = Math.atan2(b.y - a.y, b.x - a.x); const pa = TAU / a.teeth; const pb = TAU / b.teeth;
          const u = ((((phi - a.a - a.phase) / pa) % 1) + 1) % 1;
          b.phase = phi + Math.PI - b.a - ((((0.5 - u) % 1) + 1) % 1) * pb; set.add(b);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Signals
// ---------------------------------------------------------------------------------------------------------------
const log = (sim, id, what) => { if (what === 'ring' || what === 'whistle') sim.loud = sim.t; sim.events.push({ t: sim.t, id, what }); sim.logged++; if (sim.events.length > 4000) sim.events.splice(0, 1000); };

function release(sim, P) {
  let any = false;
  for (const b of Object.values(P.bodies)) if (b.frozen && !sim.jammed.has(P.part.id)) { b.frozen = false; any = true; }
  if (any) log(sim, P.part.id, 'release');
}

/** Takes a thing out of play, waking whatever may have been resting on it. */
function retire(sim, b) {
  b.active = false; b.asleep = false; wakeNear(sim, b.x, b.y, b.radiusOut + 0.8);
  b.x = 0; b.y = -50; b.a = 0; b.vx = b.vy = b.w = 0;
}
function wakeNear(sim, x, y, r) { for (const b of sim.bodies) if (b.asleep && Math.hypot(b.x - x, b.y - y) < r + b.radiusOut) { b.asleep = false; b.still = 0; } }
/** A steady scatter: the same machine always throws the same way. */
const chance = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };

/** Whether a body put down here would be clear of these others, give or take a light touch. */
function roomFor(b, x, y, a, others) {
  const kept = [b.x, b.y, b.a]; b.x = x; b.y = y; b.a = a; const here = worldShapes(b);
  const clear = others.every((q) => { const there = worldShapes(q); return here.every((s) => there.every((o) => apart(s.box, o.box) || collide(s, o).every((c) => (c.bx - c.ax) * c.nx + (c.by - c.ay) * c.ny < SNUG))); });
  [b.x, b.y, b.a] = kept; b.cx = NaN;
  return clear;
}

function drop(sim, P) {
  const pool = Object.values(P.bodies).filter((b) => b.spawn); if (!pool.length) return;
  let b = pool.find((q) => !q.active); let old = null;
  if (!b) { if (P.part.p.full !== 'reuse') return true; old = b = pool.reduce((m, q) => (q.born < m.born ? q : m), pool[0]); }
  const { part } = P; const emitter = part.type === 'emitter'; const n = P.drops + 1;
  let x = b.homeX; let y = b.homeY; let vx = 0; let vy = -1; let a = 0; let w = ((n % 3) - 1) * 0.6;
  if (emitter) {
    const p = part.p; const aim = rad(part.a || 0) - Math.PI / 2; const ux = Math.cos(aim); const uy = Math.sin(aim);
    const out = 0.14 + b.radiusOut * 0.8; const off = (chance(n) - 0.5) * 0.3 * p.spread; const speed = p.speed * (1 + (chance(n + 0.37) - 0.5) * 0.7 * p.spread);
    x = part.x + ux * out - uy * off; y = part.y + uy * out + ux * off; vx = ux * speed; vy = uy * speed; a = (chance(n + 0.71) - 0.5) * TAU * p.spread; w = (chance(n + 0.13) - 0.5) * 6 * p.spread;
  }
  // nothing comes out while the mouth is blocked, or while there is already as much about as can be worked out
  let count = 0; const near = [];
  for (const q of sim.bodies) {
    if (q.dof !== 'free' || !q.active || q === old) continue;
    count++;
    if (q.layer === b.layer && Math.hypot(q.x - x, q.y - y) < q.radiusOut + b.radiusOut) near.push(q);
  }
  if (count >= MAX_LOOSE) return true;
  // releasing one thing inside another would blow the heap apart, so the new one must have room
  if (near.length && !roomFor(b, x, y, a, near)) return false;
  if (old) wakeNear(sim, old.x, old.y, old.radiusOut + 0.8);
  b.active = true; b.born = ++P.drops; b.stamped = 0; b.carry = null; b.frozen = false; b.solid = true; b.asleep = false; b.still = 0;
  b.x = x; b.y = y; b.a = a; b.vx = vx; b.vy = vy; b.w = w; b.px = x; b.py = y; b.pa = a; b.noCut = 0;
  sim.dirty = true;
  log(sim, part.id, 'drop');
  return true;
}

/** Cutting machines slice whatever their blades are in the middle of. */
function cut(sim) {
  for (const P of sim.parts.values()) {
    if (!isCutter(P.part.type)) continue;
    const blades = bladesOf(P); if (!blades.length) continue;
    const layer = P.part.layer ?? 1;
    for (const blade of blades) {
      const [[ax, ay], [bx, by]] = blade; const reach = [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
      const n = sim.bodies.length;
      for (let i = 0; i < n; i++) {
        const b = sim.bodies[i];
        if (b.dof !== 'free' || !b.active || b.frozen || b.layer !== layer || (b.cutBy === P.part.id && sim.t < b.noCut)) continue;
        worldShapes(b); if (apart(b.box, reach, 0.01)) continue;
        const [a1, a2] = bladeIn(b, blade); const halves = slice(b.shapes, a1, a2); if (!halves) continue;
        split(sim, P, b, halves, blade);
      }
    }
  }
}
function split(sim, P, b, halves, [[ax, ay], [bx, by]]) {
  // nothing already lying about is taken away to make room: with too much of it, things pass through uncut
  let pieces = 0; let about = 0;
  for (const q of sim.bodies) if (q.dof === 'free' && q.active) { about++; if (q.dynamic) pieces++; }
  if (pieces + (b.dynamic ? 1 : 2) > MAX_PIECES || about + 1 > MAX_LOOSE) return;
  const len = Math.hypot(bx - ax, by - ay) || 1; const nx = -(by - ay) / len; const ny = (bx - ax) / len;
  const parent = { x: b.x, y: b.y, a: b.a, vx: b.vx, vy: b.vy, w: b.w };
  const base = { part: b.part.id, layer: b.layer, density: b.density ?? 2, fric: b.fric, rest: b.rest, heap: Boolean(b.heap), item: b.item, ore: sim.ore.includes(b), x: parent.x, y: parent.y, a: parent.a };
  const stamped = b.stamped;
  retire(sim, b);
  halves.forEach((shapes, i) => {
    const q = sim.addPiece({ ...base, shapes }); if (!q) return;
    const way = i ? 1 : -1; const rx = q.x - parent.x; const ry = q.y - parent.y;
    q.vx = parent.vx - parent.w * ry + nx * way * 0.55; q.vy = parent.vy + parent.w * rx + ny * way * 0.55; q.w = parent.w + way * 0.8;
    q.stamped = stamped; q.cutBy = P.part.id; q.noCut = sim.t + 0.8;
  });
  sim.dirty = true;
  log(sim, P.part.id, 'chop');
}

function ringBell(sim, P) { P.ring = 0.7; log(sim, P.part.id, 'ring'); }

/** What a part that answers wires should be doing now. */
function settleReceiver(sim, P, dt, first = false) {
  const { part } = P; if (!RECEIVERS.has(part.type)) return;
  // a throttle lever sets how fast; every other wire says whether
  let level = null; for (const w of P.wires) if (w.from.part.type === 'throttle') level = (level ?? 1) * w.from.clock * w.from.part.p.max;
  P.level = level ?? 1;
  const switches = P.wires.filter((w) => w.from.part.type !== 'throttle'); const wired = switches.length > 0;
  const input = wired && switches.some((w) => w.v);
  const rose = input && !P.prevIn;
  if (input !== P.prevIn) P.manual = null;
  P.in = input; P.prevIn = input;
  const held = part.p.held != null;
  const mode = part.p.when || (held ? 'latch' : 'on');
  let on;
  if (wired) {
    if (mode === 'off') on = !input; else if (mode === 'toggle') on = rose ? !P.active : P.active; else if (mode === 'latch') on = P.active || rose; else on = input;
  } else on = ['motor', 'compressor', 'conveyor', 'timer', 'm_motor', 'm_engine', 'm_whistle', 'm_hopper', 'clutch', 'waterwheel', 'bulbs', 'lantern', 'emitter', 'saw', 'chopper', 'guillotine', 'wire'].includes(part.type) ? true : part.type === 'valve' ? part.p.open : false;
  if (P.manual != null) on = P.manual;
  if (level != null && level <= 0.02) on = false;
  const turnedOn = on && !P.prevActive;
  P.active = on; P.prevActive = on;
  if (part.type === 'feeder' || part.type === 'emitter') {
    const every = part.type === 'feeder' ? part.p.interval : part.p.every;
    if (wired) { if (rose) drop(sim, P); } else if (!first) {
      if (on || part.type === 'feeder') { if (level == null || level > 0.02) { P.clock -= dt * P.level; // an emitter with something in the way lets go as soon as it is clear
        if (P.clock <= 0) { if (drop(sim, P) === false && part.type === 'emitter') P.clock = 1e-6; else P.clock += every; } } }
    } else P.clock = 0.25;
    return;
  }
  if (part.type === 'guillotine') {
    if (!first) {
      if (wired) { if (rose && P.clock <= 0) P.clock = 0.001; } else if (on) { P.timer += dt * P.level; if (P.timer >= part.p.every && P.clock <= 0) { P.clock = 0.001; P.timer = 0; } }
      if (P.clock > 0) { P.clock += (dt * Math.max(0.5, Math.min(2, P.level))) / 0.9; if (P.clock >= 1) P.clock = 0; }
    }
    return;
  }
  if (turnedOn && !first) {
    if (part.type === 'bell') ringBell(sim, P);
    if (held) release(sim, P);
    log(sim, part.id, 'on');
  }
}

function signals(sim, dt) {
  const movers = sim.bodies.filter((b) => b.active && b.solid && (b.dof === 'free' || b.dof === 'pin' || b.dof === 'slide'));
  for (const P of sim.parts.values()) if (isModule(P.part.type)) moduleStuff(sim, P, dt, drop, log);
  for (const P of sim.parts.values()) {
    const { part } = P;
    let touching = false;
    if (P.sensor) {
      touching = movers.some((b) => { if (b.part === part || b.layer !== (part.layer ?? 1)) return false; const w = worldShapes(b); return P.sensor.some((s) => !apart(b.box, s.box)) && shapesTouch(w, P.sensor); });
    }
    const hit = touching && !P.touching; P.touching = touching;
    if (P.press > 0) P.press -= dt;
    if (P.ring > 0) P.ring -= dt;
    let out = P.out;
    if (part.type === 'pad' || part.type === 'sensor') out = touching || P.press > 0;
    else if (part.type === 'button') {
      const struck = hit || P.struck; P.struck = false;
      if (part.p.mode === 'hold') out = touching || P.press > 0; else if (struck) out = part.p.mode === 'toggle' ? !out : true;
    } else if (part.type === 'timer') {
      if (P.active) { P.clock += dt * P.level; out = (P.clock % part.p.period) >= part.p.period * (1 - part.p.duty); } else { out = false; P.clock = 0; }
    } else if (part.type === 'bell') {
      if (hit) ringBell(sim, P);
      out = P.ring > 0;
    } else if (part.type === 'switch' || part.type === 'battery' || part.type === 'clockwork') out = mechSignals(sim, P, dt, log);
    else if (part.type === 'm_dynamo') out = Math.abs(P.bodies.shaft.w) > 1.2;
    else if (part.type === 'throttle') out = P.clock > 0.02;
    if (out && !P.out) log(sim, part.id, 'out');
    P.out = out;
    if (part.type === 'whistle') { const sound = P.air.a.n / P.air.a.V > 1.12; if (sound && !P.sound) log(sim, part.id, 'whistle'); P.sound = sound; }
    if (part.type === 'm_whistle') { if (P.sound && !P.sounded) log(sim, part.id, 'whistle'); P.sounded = P.sound; }
  }
  for (const w of sim.wires) {
    if (w.from.out !== w.last) { w.last = w.from.out; w.queue.push([sim.t + w.delay, w.last]); }
    while (w.queue.length && w.queue[0][0] <= sim.t + 1e-9) w.v = w.queue.shift()[1];
  }
  for (const P of sim.parts.values()) settleReceiver(sim, P, dt);
  for (const P of sim.homes) stepAppliance(sim, P, dt, log);
  cut(sim);
}

function poke(sim, id) {
  const P = sim.parts.get(id); if (!P) return false;
  const t = P.part.type;
  if (t === 'switch') { P.manual = !P.active; return true; }
  if (t === 'clockwork') { P.clock = 0; log(sim, id, 'click'); return true; }
  if (t === 'handcrank') { const b = P.bodies.main; const q = 7 / (b.k || 1); if (!b.train.jam) for (const m of b.train.members) m.w += m.k * q; return true; }
  if (t === 'cat' || t === 'tinkerer') { P.ring = 2.5; log(sim, id, t === 'cat' ? 'purr' : 'click'); return true; }
  if (t === 'button') { P.press = 0.35; P.struck = true; return true; }
  if (t === 'pad' || t === 'sensor') { P.press = 0.35; return true; }
  if (t === 'feeder') { drop(sim, P); return true; }
  if (t === 'bell') { ringBell(sim, P); return true; }
  if (P.part.p.held != null) { release(sim, P); return true; }
  if (RECEIVERS.has(t)) { P.manual = !P.active; settleReceiver(sim, P, 0); return true; }
  return false;
}

// ---------------------------------------------------------------------------------------------------------------
// Air
// ---------------------------------------------------------------------------------------------------------------
function flow(a, b, G, h, one = null) {
  const pa = a.n / a.V; const pb = b ? b.n / b.V : ATM; let d = pa - pb;
  if (one && ((one === a && d < 0) || (one === b && d > 0))) return;
  const k = 1 / a.V + (b ? 1 / b.V : 0);
  d *= (1 - Math.exp(-G * h * k)) / k;
  a.n -= d; if (b) b.n += d;
}

function airStep(sim, h) {
  for (const P of sim.parts.values()) {
    const { type, p } = P.part;
    if (isModule(type)) moduleAir(P, h, flow, sim.t);
    else if (P.vented) { for (const key in P.air) { const n = P.air[key]; if (n.n / n.V > ATM) { const had = n.n; flow(n, null, HEAT_VENT, h); P.vented[key] += had - n.n; } } } else if (type === 'compressor') { const n = P.air.a; if (P.active && n.n / n.V < p.max) n.n += p.rate * h; } else if (type === 'valve') { if (P.active) flow(P.air.in_, P.air.out_, 10, h); else flow(P.air.out_, null, 10, h); } else if (type === 'nozzle') flow(P.air.a, null, 0.9, h);
    else if (type === 'whistle') flow(P.air.a, null, 0.6, h);
    else if (type === 'piston') { const n = P.air.a; n.V = 0.06 + p.bore * p.bore * 1.6 * P.bodies.main.s; } else if (type === 'bellows') {
      const n = P.air.a; const b = P.bodies.main; n.V = 0.1 + p.width * (b.travel - b.s);
      const P0 = n.n / n.V; if (P0 < ATM) n.n += (ATM - P0) * 6 * h;
    }
  }
  for (const q of sim.pipes) flow(q.a, q.b, q.G, h, q.one);
}

/** Forces from air and springs on the sliding and blown bodies. */
function drive(sim, h) {
  const g = sim.world.gravity;
  for (const P of sim.parts.values()) {
    const { type, p } = P.part;
    if (type === 'piston') {
      const b = P.bodies.main; const n = P.air.a;
      const F = (n.n / n.V - ATM) * p.bore * 80 - p.spring * b.s - (b.mass * g + 1) - 5.5 * b.vs;
      b.vs += F * b.im * h;
    } else if (type === 'bellows') {
      const b = P.bodies.main; const n = P.air.a;
      const F = -(n.n / n.V - ATM) * p.width * 18 - p.spring * b.s - (b.mass * g + 0.4) - 3 * b.vs;
      b.vs += F * b.im * h;
    } else if (type === 'slider' && p.spring > 0) {
      const b = P.bodies.main; b.vs += (-p.spring * (b.s - b.s0) - 0.15 * Math.sqrt(p.spring * b.mass) * b.vs) * b.im * h;
    } else if (type === 'nozzle') {
      const over = P.air.a.n / P.air.a.V - ATM; P.air.a.jet = Math.max(0, over);
      if (over <= 0.02) continue;
      const { part } = P; const a = rad(part.a || 0);
      for (const b of sim.bodies) {
        if (!b.active || !(MOVABLE(b) || b.asleep) || b.layer !== (part.layer ?? 1)) continue;
        const points = b.dof === 'pin' ? worldShapes(b).map((s) => (s.r != null ? [s.x, s.y] : [s.v.reduce((t, q) => t + q[0], 0) / s.v.length, s.v.reduce((t, q) => t + q[1], 0) / s.v.length])) : [[b.x, b.y]];
        for (const [x, y] of points) {
          const [lx, ly] = unplace(part.x, part.y, a, x, y);
          if (lx <= 0 || lx >= p.reach || Math.abs(ly) > 0.22 + lx * 0.25) continue;
          b.asleep = false; b.still = 0;
          // a stream of air: it drags what is in it up towards its own speed, and no faster
          const along = velX(b, y - b.y) * Math.cos(a) + velY(b, x - b.x) * Math.sin(a);
          const wind = p.force * Math.sqrt(Math.min(over, 4)) * (1 - lx / p.reach);
          const size = b.dof === 'pin' ? 0.5 : 2 * b.radiusOut;
          const F = (1.3 * size * Math.max(0, wind - along)) / points.length;
          kick(b, Math.cos(a) * F * h, Math.sin(a) * F * h, x - b.x, y - b.y);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------------------------------------------------
/** Whether a body is moving enough to disturb a sleeping thing next to it. */
function stirs(sim, b) {
  if (b.belt) return Math.abs(beltSpeed(sim, b)) > 0.02;
  if (b.dof === 'kin') return Math.abs(b.vx) + Math.abs(b.vy) > 0.01;
  if (b.dof === 'pin') return !b.frozen && Math.abs(b.w) > 0.05;
  if (b.dof === 'slide') return Math.abs(b.vs) > 0.04;
  return b.dof === 'free' && !b.asleep && !b.frozen && Math.hypot(b.vx, b.vy) > 0.6;
}

function nearPairs(sim, dt) {
  const list = sim.bodies.filter((b) => b.active && b.solid);
  const reach = list.map((b) => {
    worldShapes(b);
    const speed = b.dof === 'free' ? Math.hypot(b.vx, b.vy) + Math.abs(b.w) * b.radiusOut : b.dof === 'pin' ? Math.abs(b.w) * b.radiusOut : b.dof === 'slide' ? Math.abs(b.vs) + 4 : b.dof === 'kin' ? 8 : 0;
    return 0.08 + speed * dt * 1.5;
  });
  const pairs = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i]; const am = MOVABLE(a);
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!am && !MOVABLE(b) && !a.asleep && !b.asleep) continue;
      if (a.part && b.part && a.layer !== b.layer) continue;
      if (a.part && a.part === b.part && !(loose(a) && loose(b)) && !(loose(a) && b.deck) && !(loose(b) && a.deck)) continue;
      if (apart(a.box, b.box, reach[i] + reach[j])) continue;
      // something moving beside a sleeper wakes it: its support may be about to go
      if (a.asleep && stirs(sim, b)) { a.asleep = false; a.still = 0; }
      if (b.asleep && stirs(sim, a)) { b.asleep = false; b.still = 0; }
      if (!MOVABLE(a) && !MOVABLE(b)) continue;
      if (sim.skip.has(`${a.i}|${b.i}`)) continue;
      pairs.push([a, b]);
    }
  }
  return pairs;
}

function solveContacts(sim, pairs, h, found) {
  const grip = sim.world.grip; const bounce = sim.world.bounce;
  for (const [A, B] of pairs) {
    if (!A.active || !B.active || !A.solid || !B.solid) continue;
    const wa = worldShapes(A); const wb = worldShapes(B);
    if (apart(A.box, B.box)) continue;
    const list = [];
    // a block on a rail meets things with its flat faces, so that a cam under it lifts it rather than wedging against a corner
    const favour = A.dof === 'slide' ? 1 : B.dof === 'slide' ? -1 : 0;
    for (let i = 0; i < wa.length; i++) {
      if (wa.length > 1 && apart(wa[i].box, B.box)) continue;
      for (let j = 0; j < wb.length; j++) if (!apart(wa[i].box, wb[j].box)) list.push(...collide(wa[i], wb[j], favour));
    }
    if (!list.length) continue;
    // remember each point in both bodies, so that later pushes are measured from where they have moved to
    A.touch = true; B.touch = true;
    // on the floor or against another loose thing, as in a heap; ramps and the like are left to be rolled down
    if (!B.part || B.dof === 'free') A.onPile = true; if (!A.part || A.dof === 'free') B.onPile = true;
    // nothing dozes off while it rests on something that can move: a belt, a piston, a lever, a gate
    if (A.belt || A.dof !== 'static' && A.dof !== 'free') B.onBelt = true; if (B.belt || B.dof !== 'static' && B.dof !== 'free') A.onBelt = true;
    for (const c of list) {
      c.la = unplace(A.x, A.y, A.a, c.ax, c.ay); c.lb = unplace(B.x, B.y, B.a, c.bx, c.by);
      const rax = c.ax - A.x; const ray = c.ay - A.y; const rbx = c.bx - B.x; const rby = c.by - B.y;
      c.vn0 = (velX(A, ray) - velX(B, rby)) * c.nx + (velY(A, rax) - velY(B, rbx)) * c.ny;
      // a real knock wakes a sleeper
      if (c.vn0 < -0.45) { if (A.asleep) { A.asleep = false; A.still = 0; } if (B.asleep) { B.asleep = false; B.still = 0; } }
    }
    // all the pushing apart first, then all the holding; the order swaps every step so that neither end is favoured
    if (list.length > 1 && sim.ticks % 2) list.reverse();
    const held = [];
    for (const c of list) {
      const pa = place(A.x, A.y, A.a, c.la[0], c.la[1]); const pb = place(B.x, B.y, B.a, c.lb[0], c.lb[1]);
      const { nx, ny } = c;
      let pen = (pb[0] - pa[0]) * nx + (pb[1] - pa[1]) * ny;
      if (pen <= 0) continue;
      // deep overlaps that did not come from this step's movement are eased out gently, not thrown apart
      pen = Math.min(pen, Math.max(0, -c.vn0) * h * 2 + 2.5 * h);
      const rax = pa[0] - A.x; const ray = pa[1] - A.y; const rbx = pb[0] - B.x; const rby = pb[1] - B.y;
      const w = give(A, rax, ray, nx, ny) + give(B, rbx, rby, -nx, -ny);
      if (w <= 1e-12) continue;
      const lam = pen / w;
      push(A, nx * lam, ny * lam, rax, ray); push(B, -nx * lam, -ny * lam, rbx, rby);
      held.push({ c, lam });
    }
    const mu = Math.sqrt(A.fric * B.fric) * grip;
    const belt = A.belt ? A : B.belt ? B : null;
    for (const { c, lam } of held) {
      const { nx, ny } = c;
      const ca = place(A.x, A.y, A.a, c.la[0], c.la[1]); const cb = place(B.x, B.y, B.a, c.lb[0], c.lb[1]);
      const rax = ca[0] - A.x; const ray = ca[1] - A.y; const rbx = cb[0] - B.x; const rby = cb[1] - B.y;
      let sx = 0; let sy = 0;
      if (belt) { const speed = beltSpeed(sim, belt); const ox = belt === B ? nx : -nx; const oy = belt === B ? ny : -ny; sx = oy * speed; sy = -ox * speed; } else {
        // holding friction: undo the sliding of one surface over the other during this step
        const qa = place(A.px, A.py, A.pa, c.la[0], c.la[1]); const qb = place(B.px, B.py, B.pa, c.lb[0], c.lb[1]);
        let dx = (ca[0] - qa[0]) - (cb[0] - qb[0]); let dy = (ca[1] - qa[1]) - (cb[1] - qb[1]);
        const dn = dx * nx + dy * ny; dx -= dn * nx; dy -= dn * ny;
        const d = Math.hypot(dx, dy);
        if (d > 1e-9) {
          const tx = dx / d; const ty = dy / d;
          const wt = give(A, rax, ray, -tx, -ty) + give(B, rbx, rby, tx, ty);
          if (wt > 1e-12 && d / wt < mu * lam) { const l = d / wt; push(A, -tx * l, -ty * l, rax, ray); push(B, tx * l, ty * l, rbx, rby); }
        }
      }
      found.push({ A, B, nx, ny, rax, ray, rbx, rby, lam, mu, sx, sy, belt, vn0: c.vn0, e: Math.max(A.rest, B.rest) * bounce });
    }
  }
}

/** How fast the top of a belt travels to the right. */
export function beltSpeed(sim, belt) {
  const P = sim.parts.get(belt.part.id);
  return belt.deck ? -P.bodies.shaft.w * SHAFT_R * P.part.p.pace || -P.bodies.shaft.w * SHAFT_R : -P.bodies.roller.w * 0.18;
}

function contactSpeeds(sim, found, h) {
  const g = sim.world.gravity;
  for (const c of found) {
    const { A, B, nx, ny, rax, ray, rbx, rby } = c;
    let vx = velX(A, ray) - velX(B, rby); let vy = velY(A, rax) - velY(B, rbx);
    // friction
    // (sx, sy) is how fast the belt's surface moves; what rests on it is dragged to match
    const k = c.belt === B ? -1 : 1;
    const rvx = c.belt ? vx + c.sx * k : vx; const rvy = c.belt ? vy + c.sy * k : vy;
    const vn = rvx * nx + rvy * ny; const tx = rvx - vn * nx; const ty = rvy - vn * ny; const vt = Math.hypot(tx, ty);
    if (vt > 1e-6) {
      const ux = tx / vt; const uy = ty / vt;
      const w = give(A, rax, ray, -ux, -uy) + give(B, rbx, rby, ux, uy);
      if (w > 1e-12) { const l = Math.min(vt / w, (c.mu * c.lam) / h); kick(A, -ux * l, -uy * l, rax, ray); kick(B, ux * l, uy * l, rbx, rby); }
    }
    // bounce
    vx = velX(A, ray) - velX(B, rby); vy = velY(A, rax) - velY(B, rbx);
    const now = vx * nx + vy * ny;
    const e = Math.abs(c.vn0) <= 2.5 * g * h + 0.25 ? 0 : c.e;
    const dv = Math.max(-e * c.vn0, 0) - now;
    const s = dv >= 0 ? 1 : -1;
    const w = give(A, rax, ray, nx * s, ny * s) + give(B, rbx, rby, -nx * s, -ny * s);
    // never pull two things together harder than the correction pushed them apart
    if (w > 1e-12) { let l = dv / w; if (l < 0) l = Math.max(l, -c.lam / h); kick(A, nx * l, ny * l, rax, ray); kick(B, -nx * l, -ny * l, rbx, rby); }
  }
}

function solveLinks(sim, h) {
  for (const l of sim.links) {
    if (l.type === 'rope') { solveRope(sim, l); continue; }
    const { A, B } = l;
    const pa = place(A.body.x, A.body.y, A.body.a, A.lx, A.ly); const pb = place(B.body.x, B.body.y, B.body.a, B.lx, B.ly);
    const dx = pa[0] - pb[0]; const dy = pa[1] - pb[1]; const d = Math.hypot(dx, dy); if (d < 1e-9) continue;
    const nx = dx / d; const ny = dy / d; const C = d - l.L; const s = C > 0 ? -1 : 1;
    const rax = pa[0] - A.body.x; const ray = pa[1] - A.body.y; const rbx = pb[0] - B.body.x; const rby = pb[1] - B.body.y;
    const w = give(A.body, rax, ray, nx * s, ny * s) + give(B.body, rbx, rby, -nx * s, -ny * s);
    if (w <= 1e-12) continue;
    const lam = -C / (w + (l.type === 'spring' ? 1 / (l.k * h * h) : 0));
    push(A.body, nx * lam, ny * lam, rax, ray); push(B.body, -nx * lam, -ny * lam, rbx, rby);
  }
}

function solveRope(sim, l) {
  const g = ropeGeometry(ropeNodes(l));
  const A = l.A.body; const B = l.B.body;
  const wound = l.L + (l.drumA ? l.gainA * (A.a - l.thA) : 0) + (l.drumB ? l.gainB * (B.a - l.thB) : 0);
  const avail = l.drumA || l.drumB ? Math.max(0.25, wound) : wound; // a winch cannot reel in the last short end
  const C = g.length - avail; l.taut = C > -0.002;
  if (C <= 0) return;
  const first = g.segs[0]; const last = g.segs[g.segs.length - 1];
  let w = 0;
  // end A: moving it back along the rope lengthens the path; a drum is turned instead
  const ra = [first.ax - A.x, first.ay - A.y]; const rb = [last.bx - B.x, last.by - B.y];
  const wa = l.drumA ? (A.frozen ? 0 : l.gainA * l.gainA * A.ii) : give(A, ra[0], ra[1], first.ux, first.uy);
  const wb = l.drumB ? (B.frozen ? 0 : l.gainB * l.gainB * B.ii) : give(B, rb[0], rb[1], -last.ux, -last.uy);
  w = wa + wb; if (w <= 1e-12) return;
  const lam = C / w;
  if (wa > 0) { if (l.drumA) turn(A, A.ii * l.gainA * lam); else push(A, first.ux * lam, first.uy * lam, ra[0], ra[1]); }
  if (wb > 0) { if (l.drumB) turn(B, B.ii * l.gainB * lam); else push(B, -last.ux * lam, -last.uy * lam, rb[0], rb[1]); }
}

function step(sim, dt) {
  let busy = 0; for (const b of sim.bodies) if (b.dof === 'free' && b.active && !b.asleep) busy++;
  const n = Math.max(1, Math.round(dt / (busy > CROWD * 2 ? SUB * 2.1 : busy > CROWD ? SUB * 1.6 : SUB))); const h = dt / n; const g = sim.world.gravity;
  let pairs = nearPairs(sim, dt); sim.dirty = false;
  // only what is in play is stepped
  let act = sim.bodies.filter((b) => b.active);
  const found = [];
  for (let s = 0; s < n; s++) {
    sim.t += h; sim.ticks++;
    if (sim.ticks % 4 === 0) { signals(sim, h * 4); if (sim.dirty) { pairs = nearPairs(sim, dt); act = sim.bodies.filter((b) => b.active); sim.dirty = false; } }
    airStep(sim, h);
    // open and shut the gates
    for (const P of sim.parts.values()) {
      if (P.part.type !== 'gate') continue;
      const b = P.bodies.main; const want = P.active ? b.slideBy : 0; const from = b.s; const rate = P.part.p.rate * h;
      b.s += clamp(want - b.s, -rate, rate);
      const x = P.part.x + Math.cos(b.a) * b.s; const y = P.part.y + Math.sin(b.a) * b.s;
      b.vx = (x - b.x) / h; b.vy = (y - b.y) / h; b.x = x; b.y = y;
      if (from !== b.s) b.moved = true;
    }
    for (const b of act) { b.px = b.x; b.py = b.y; b.pa = b.a; b.ps = b.s; }
    // turning trains: weight and motors
    for (const t of sim.trains) {
      if (t.jam) continue;
      const lead = t.members[0]; if (lead.frozen) continue;
      let q = lead.w / lead.k; let torque = 0;
      for (const m of t.members) { if (m.comx || m.comy) { const c = Math.cos(m.a); const sn = Math.sin(m.a); torque += m.k * -(m.comx * c - m.comy * sn) * m.mass * g; } }
      q += (torque / t.I) * h;
      const work = t.motors.map((m) => ({ m, w: isModule(m.part.type) ? shaftWork(sim.parts.get(m.part.id)) : isMechanism(m.part.type) ? mechWork(sim.parts.get(m.part.id), sim) : null }));
      // a cutter switched off, or throttled right back, lets its blade run down
      for (const m of t.motors) if (m.part.type === 'saw' || m.part.type === 'chopper') { const P = sim.parts.get(m.part.id); work.find((x) => x.m === m).w = P.active ? { omega: ((m.part.p.speed * TAU) / 60) * P.level, torque: 9 } : { load: 4 }; }
      for (const { m, w } of work) if (w?.load) { const max = (w.load * Math.abs(m.k) * h) / t.I; q -= clamp(q, -max, max); }
      for (const { m, w } of work) if (w?.torque) { const max = (w.torque * Math.abs(m.k) * h) / t.I; q += clamp(w.omega / m.k - q, -max, max); }
      for (const m of t.motors) {
        if (isModule(m.part.type) || isMechanism(m.part.type) || isCutter(m.part.type)) continue;
        const P = sim.parts.get(m.part.id); const p = m.part.p;
        const conveyor = m.part.type === 'conveyor';
        const omega = !P.active ? 0 : (conveyor ? -p.speed / m.radius : (p.speed * TAU) / 60) * P.level;
        const max = ((conveyor ? 12 : m.part.type === 'motor' ? p.power * 0.5 : 10) * Math.abs(m.k) * h) / t.I;
        q += clamp(omega / m.k - q, -max, max);
      }
      let damp = 0; for (const m of t.members) damp = Math.max(damp, m.damping || 0.1);
      q *= 1 - damp * h;
      for (const m of t.members) m.w = m.k * q;
    }
    clutchStep(sim, h);
    drive(sim, h);
    const drag = 1 - sim.world.air * h;
    for (const b of act) {
      if (!b.active || b.frozen || b.asleep) continue;
      if (b.dof === 'free') {
        b.vy -= g * h; b.vx *= drag; b.vy *= drag; b.w *= 1 - 0.35 * h;
        const v = Math.hypot(b.vx, b.vy); if (v > 25) { b.vx *= 25 / v; b.vy *= 25 / v; }
        b.w = clamp(b.w, -90, 90);
        b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
      } else if (b.dof === 'pin') b.a += b.w * h;
      else if (b.dof === 'slide') { b.vs -= g * b.uy * h; b.vs = clamp(b.vs * (1 - 0.4 * h), -18, 18); slideTo(b, b.s + b.vs * h); }
    }
    solveLinks(sim, h);
    if (sim.grabbed) {
      const { b, lx, ly, x, y } = sim.grabbed; const p = place(b.x, b.y, b.a, lx, ly); const dx = x - p[0]; const dy = y - p[1]; const d = Math.hypot(dx, dy);
      if (d > 1e-6) {
        const nx = dx / d; const ny = dy / d; const rx = p[0] - b.x; const ry = p[1] - b.y; const w = give(b, rx, ry, nx, ny);
        if (w > 1e-12) { const lam = d / (w + 1 / (220 * Math.max(0.35, b.mass) * h * h)); push(b, nx * lam, ny * lam, rx, ry); }
      }
      if (b.dof === 'free') { b.damped = true; }
    }
    mechSolve(sim, turn, slideTo, log);
    found.length = 0;
    solveContacts(sim, pairs, h, found);
    for (const b of act) {
      if (b.limit) { const t = b.a - b.a0; if (t < b.limit[0]) b.a = b.a0 + b.limit[0]; else if (t > b.limit[1]) b.a = b.a0 + b.limit[1]; }
    }
    for (const b of act) {
      if (!b.active || b.frozen || b.asleep) continue;
      if (b.dof === 'free') {
        b.vx = (b.x - b.px) / h; b.vy = (b.y - b.py) / h; b.w = (b.a - b.pa) / h;
        // anything riding a belt, a piston or a gate is left to travel
        if (b.heap && b.onPile && !b.onBelt && b.vx * b.vx + b.vy * b.vy < 9) { b.w *= 1 - ROLL * h; b.vx *= 1 - ROLL * 0.35 * h; }
      } else if (b.dof === 'pin') b.w = (b.a - b.pa) / h; else if (b.dof === 'slide') b.vs = (b.s - b.ps) / h;
    }
    contactSpeeds(sim, found, h);
    for (const l of sim.links) {
      if (l.type !== 'spring') continue;
      const { A, B } = l;
      const pa = place(A.body.x, A.body.y, A.body.a, A.lx, A.ly); const pb = place(B.body.x, B.body.y, B.body.a, B.lx, B.ly);
      const d = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]); if (d < 1e-9) continue;
      const nx = (pa[0] - pb[0]) / d; const ny = (pa[1] - pb[1]) / d; const rax = pa[0] - A.body.x; const ray = pa[1] - A.body.y; const rbx = pb[0] - B.body.x; const rby = pb[1] - B.body.y;
      const rel = (velX(A.body, ray) - velX(B.body, rby)) * nx + (velY(A.body, rax) - velY(B.body, rbx)) * ny;
      const w = give(A.body, rax, ray, nx, ny) + give(B.body, rbx, rby, -nx, -ny); if (w <= 1e-12) continue;
      const lam = (-rel * Math.min(1, 1.2 * h)) / w;
      kick(A.body, nx * lam, ny * lam, rax, ray); kick(B.body, -nx * lam, -ny * lam, rbx, rby);
    }
    if (sim.grabbed) { const { b } = sim.grabbed; if (b.dof === 'free') { const f = 1 - 6 * h; b.vx *= f; b.vy *= f; b.w *= f; } }
  }
  // loose things that have lain still for a while go to sleep, so that a great heap costs very little
  for (const b of sim.bodies) {
    if (b.dof !== 'free' || !b.active) continue;
    const resting = b.touch && !b.onBelt && !b.asleep && !b.frozen && !sim.tied.has(b.i) && sim.grabbed?.b !== b && Math.hypot(b.vx, b.vy) < 0.12 && Math.abs(b.w) < 0.5;
    b.still = resting ? b.still + dt : 0; b.touch = false; b.onBelt = false; b.onPile = false;
    if (b.still > 0.6) { b.asleep = true; b.vx = b.vy = b.w = 0; }
  }
  // rope pulleys roll with their rope, and loose things that leave the world are put away
  for (const l of sim.links) {
    if (l.type !== 'rope' || !l.via.length) continue;
    const s = segLen(sim.ropePath(l).segs[0]); const d = s - l.seg0; l.seg0 = s;
    for (const v of l.via) if (v.body.dof === 'static' || !v.body.train?.motors.length) v.body.spin -= (d / v.r) * v.s; // rope moving back towards the first end turns each pulley against the way the rope wraps it
  }
  const W = world(sim);
  for (const b of sim.bodies) {
    if (b.dof !== 'free' || !b.active) continue;
    if (!Number.isFinite(b.x + b.y + b.a) || Math.abs(b.x) > W + 3 || b.y < -3) { b.active = false; b.x = Number.isFinite(b.x) ? b.x : 0; b.y = -50; b.a = 0; b.vx = b.vy = b.w = 0; }
  }
}
const world = (sim) => sim.world.width / 2;

// ---------------------------------------------------------------------------------------------------------------
// Pictures of the state, for the timeline
// ---------------------------------------------------------------------------------------------------------------
const r3 = (v) => Math.round(v * 1000) / 1000 || 0; // never -0, which a saved file would read back as 0
const timers = (sim) => [...sim.parts.values()].filter((P) => CLOCKED.has(P.part.type));
function snapshot(sim) {
  const m = []; for (const b of sim.bodies) if ((b.dof !== 'static' || b.spin) && (!loose(b) || b.active)) m.push(b.i, r3(b.x), r3(b.y), r3(b.a), r3(b.spin), b.active ? 1 + Number(b.stamped || 0) : 0, b.frozen ? 1 : 0, r3(b.s || 0));
  const parts = []; for (const P of sim.parts.values()) parts.push((P.active ? 1 : 0) | (P.out ? 2 : 0) | (P.ring > 0 ? 4 : 0) | (P.sound ? 8 : 0) | (P.touching || P.press > 0 ? 16 : 0));
  return { t: r3(sim.t), m, air: sim.air.map((n) => r3(n.n / n.V)), parts, w: sim.wires.map((w) => (w.v ? 1 : 0)), c: timers(sim).map((P) => r3(P.clock)), ...(sim.homes.length ? { h: sim.homes.map((P) => STATE[P.part.type].map((k) => r3(P.h[k]))) } : {}) };
}
function apply(sim, s) {
  sim.t = s.t;
  for (const b of sim.bodies) if (loose(b)) b.active = false;
  for (let k = 0; k < s.m.length; k += 8) {
    const b = sim.bodies[s.m[k]]; if (!b) continue;
    [b.x, b.y, b.a, b.spin] = [s.m[k + 1], s.m[k + 2], s.m[k + 3], s.m[k + 4]]; b.active = Boolean(s.m[k + 5]); b.stamped = Math.max(0, s.m[k + 5] - 1); b.frozen = Boolean(s.m[k + 6]); b.s = s.m[k + 7];
  }
  sim.air.forEach((n, i) => { n.n = (s.air[i] ?? 1) * n.V; n.jet = Math.max(0, (s.air[i] ?? 1) - ATM); });
  let i = 0; for (const P of sim.parts.values()) { const f = s.parts[i++] || 0; P.active = Boolean(f & 1); P.out = Boolean(f & 2); P.ring = f & 4 ? 0.5 : 0; P.sound = Boolean(f & 8); P.touching = Boolean(f & 16); P.press = 0; }
  sim.wires.forEach((w, k) => { w.v = Boolean(s.w[k]); });
  timers(sim).forEach((P, k) => { P.clock = s.c?.[k] ?? 0; });
  sim.homes.forEach((P, k) => STATE[P.part.type].forEach((key, j) => { P.h[key] = s.h?.[k]?.[j] ?? 0; }));
}

/** Run a machine for some seconds, one picture per frame. */
export function runTake(doc, seconds, fps = 30) {
  const sim = createSim(doc); const frames = [sim.snapshot()]; const events = [];
  let seen = 0;
  for (let f = 1; f < Math.round(seconds * fps); f++) {
    sim.step(1 / fps); frames.push(sim.snapshot());
    for (const e of sim.events.slice(sim.events.length - (sim.logged - seen))) events.push({ ...e, frame: f });
    seen = sim.logged;
  }
  return { sim, frames, events };
}
export { PARTS };
