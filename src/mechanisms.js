// Classic mechanisms, natural power and electricity: what each part is made of and what it does while the machine runs.
import { circle, box, unplace, TAU, clamp } from './geom.js';

export const WORM_R = 0.16;
export const RACK_PITCH = 0.07; // how far a rack's pitch line lies from its middle

const num = (k, label, def, min, max, step = 0.1, unit = '', help = '') => ({ k, label, kind: 'num', def, min, max, step, unit, help });
const flag = (k, label, def, help = '') => ({ k, label, kind: 'bool', def, help });
const pick = (k, label, def, options, help = '') => ({ k, label, kind: 'enum', def, options, help });
const solid = (def) => flag('solid', 'Solid', def, 'Loose things and levers bump into it. Turn it off to stand it behind the action.');
const WHEN = pick('when', 'When wired', 'on', [['on', 'Runs while on'], ['off', 'Stops while on'], ['toggle', 'Each pulse flips'], ['latch', 'Stays once triggered']], 'How it answers a wire plugged into its switch.');
const WAY = (def = 'ccw') => pick('way', 'Turns', def, [['ccw', 'Anticlockwise'], ['cw', 'Clockwise']]);
const body = (key, dof, shapes, more = {}) => ({ key, dof, x: 0, y: 0, shapes, density: 2, fric: 0.5, rest: 0.2, solid: false, ...more });
const port = (name, kind, x, y, b = null, label = name) => ({ name, kind, x, y, body: b, label });
const axle = (b = 'main', name = 'wheel', label = 'axle') => port(name, 'wheel', 0, 0, b, label);
const wheelBody = (r, more = {}) => body('main', 'pin', [circle(0, 0, r)], { radius: r, train: true, damping: 0.12, balanced: true, ...more });
const way = (p) => (p.way === 'cw' ? -1 : 1);

export const MECHANISMS = {
  // ---- classic mechanisms ----
  rack: {
    label: 'Rack and pinion', group: 'mech', hint: 'A toothed bar. Set a cog or motor so its teeth touch it: turning becomes sliding.',
    props: [num('length', 'Bar length', 2.4, 0.8, 6, 0.1), num('travel', 'Travel', 1.4, 0.2, 5, 0.1), num('start', 'Starts at', 0.5, 0, 1, 0.05), solid(true)],
    make: (p) => ({ bodies: [body('main', 'slide', [box(0, 0, p.length, 0.14)], { travel: p.travel, s0: p.start * p.travel, density: 2, solid: p.solid })], ports: [port('head', 'point', 0, 0, 'main', 'rack')], air: [] }),
  },
  worm: {
    label: 'Worm drive', group: 'mech', hint: 'A screw beside a cog. Many turns of the screw move the cog round just once, with great strength.',
    props: [solid(false)], make: () => ({ bodies: [wheelBody(WORM_R, { damping: 0.2 })], ports: [axle()], air: [] }),
  },
  ratchet: {
    label: 'Ratchet', group: 'mech', hint: 'A wheel with a catch: it turns one way only, click by click. Belt it or share its shaft.',
    props: [num('radius', 'Radius', 0.4, 0.2, 1), WAY(), solid(false)], make: (p) => ({ bodies: [wheelBody(p.radius)], ports: [axle()], air: [] }),
  },
  geneva: {
    label: 'Geneva drive', group: 'mech', hint: 'Steady turning in, one step then a rest out. Clocks and film projectors use it.',
    props: [num('steps', 'Steps in a turn', 4, 3, 8, 1), solid(false)],
    make: () => ({ bodies: [wheelBody(0.3), body('out', 'pin', [circle(0, 0, 0.36)], { x: 0.68, radius: 0.36, train: true, damping: 0.3, balanced: true })], ports: [axle('main', 'wheel', 'driving axle'), axle('out', 'drive', 'stepping axle')], air: [] }),
  },
  clutch: {
    label: 'Clutch', group: 'mech', hint: 'Two plates side by side. Engaged, the first turns the second; tap it or wire it to let go.',
    props: [num('grip', 'Grip', 20, 1, 60, 1), WHEN, solid(false)],
    make: () => ({ bodies: [wheelBody(0.28, { x: -0.3 }), body('out', 'pin', [circle(0, 0, 0.28)], { x: 0.3, radius: 0.28, train: true, damping: 0.25, balanced: true })], ports: [axle('main', 'wheel', 'driving axle'), axle('out', 'drive', 'driven axle'), port('in', 'in', 0, 0.55, null, 'switch')], air: [] }),
  },
  escapement: {
    label: 'Pendulum clock', group: 'mech', hint: 'A swinging pendulum lets its wheel move one tooth at a time. Tick, tock.',
    props: [num('period', 'Swing time', 1, 0.4, 3, 0.1, 's'), WAY('cw'), solid(false)], make: () => ({ bodies: [wheelBody(0.34)], ports: [axle()], air: [] }),
  },
  // ---- natural power ----
  waterwheel: {
    label: 'Water wheel', group: 'nature', hint: 'Water pours over it and turns it, slowly and strongly. A wire opens and shuts the sluice.',
    props: [num('flow', 'Water', 1, 0.2, 3), WAY('cw'), WHEN, solid(false)], make: () => ({ bodies: [wheelBody(0.75, { density: 6 })], ports: [axle(), port('in', 'in', -0.95, 0.95, null, 'sluice')], air: [] }),
  },
  windmill: {
    label: 'Windmill', group: 'nature', hint: 'Turns when the wind blows. Set the wind in the Run tab.',
    props: [num('size', 'Sail length', 1.1, 0.5, 2), WAY('ccw'), solid(false)], make: (p) => ({ bodies: [wheelBody(0.22, { density: 30 * p.size })], ports: [axle()], air: [] }),
  },
  handcrank: {
    label: 'Hand crank', group: 'nature', hint: 'You are the power: drag its handle round while it runs, or tap it for a spin.',
    props: [num('radius', 'Radius', 0.4, 0.25, 0.9), solid(false)], make: (p) => ({ bodies: [wheelBody(p.radius, { damping: 0.45, density: 5 })], ports: [axle(), port('pin', 'point', p.radius * 0.75, 0, 'main', 'handle')], air: [] }),
  },
  clockwork: {
    label: 'Clockwork spring', group: 'nature', hint: 'Wound up, it drives until the spring runs down. Tap it to wind it again.',
    props: [num('turns', 'Turns when wound', 20, 4, 80, 1), num('speed', 'Speed', 30, 5, 90, 1, 'rpm'), num('power', 'Strength', 40, 5, 100, 1), WAY(), solid(false)],
    make: () => ({ bodies: [wheelBody(0.36)], ports: [axle()], air: [] }),
  },
  // ---- electricity ----
  switch: {
    label: 'Knife switch', group: 'elec', hint: 'Tap to open or close it. Closed, it passes on whatever comes in; with nothing wired in, it gives power itself.',
    props: [flag('closed', 'Closed', true), solid(false)], make: () => ({ bodies: [body('main', 'static', [box(0, 0, 0.7, 0.28)])], ports: [port('in', 'in', -0.46, 0, null, 'power in'), port('out', 'out', 0.46, 0, null, 'power out')], air: [] }),
  },
  battery: {
    label: 'Battery', group: 'elec', hint: 'Fills while power comes in, then keeps things going when it stops.',
    props: [num('capacity', 'Lasts', 12, 2, 90, 1, 's'), num('start', 'Charge at the start', 0.2, 0, 1, 0.05), solid(true)], make: () => ({ bodies: [body('main', 'static', [box(0, 0, 0.6, 0.8)])], ports: [port('in', 'in', -0.42, 0.2, null, 'charge in'), port('out', 'out', 0.42, 0.2, null, 'power out')], air: [] }),
  },
  bulbs: {
    label: 'String of lights', group: 'elec', hint: 'Warm little bulbs on a flex. On by themselves, or switched by a wire.',
    props: [num('length', 'Length', 3, 1, 12, 0.25), num('sag', 'Droop', 0.35, 0, 1.2, 0.05), WHEN, solid(false)],
    make: (p) => ({ bodies: [body('main', 'static', [box(-p.length / 2, 0, 0.16, 0.16), box(p.length / 2, 0, 0.16, 0.16), box(0, -p.sag, p.length * 0.9, 0.18)])], ports: [port('in', 'in', -p.length / 2 - 0.1, 0.12, null, 'switch')], air: [] }),
  },
};

export const isMechanism = (type) => Object.hasOwn(MECHANISMS, type);
/** Mechanisms that drive a shaft of their own. */
export const DRIVERS = new Set(['waterwheel', 'windmill', 'clockwork', 'escapement']);
/** The wind at time t, with its gusts. */
export const windAt = (world, t) => Math.max(0, (world.wind ?? 1) * (1 + 0.3 * Math.sin(t * 0.7) + 0.18 * Math.sin(t * 1.9 + 1)));

/** What a mechanism does to its shaft: { omega, torque } to drive, { load } to drag, or null. */
export function mechWork(P, sim) {
  const { type, p } = P.part;
  if (type === 'waterwheel') return P.active ? { omega: way(p) * p.flow * 0.9, torque: 22 * p.flow } : { load: 2 };
  if (type === 'windmill') { const w = windAt(sim.world, sim.t); return w > 0.02 ? { omega: way(p) * 1.5 * w, torque: 9 * w * p.size } : null; }
  if (type === 'clockwork') { const left = 1 - P.clock / p.turns; return left > 0 ? { omega: (way(p) * p.speed * TAU) / 60, torque: p.power * 0.3 * (0.35 + 0.65 * left) } : { load: 1.5 }; }
  if (type === 'escapement') return { omega: way(p) * 3, torque: 3 };
  return null;
}

/** Racks meet the cogs whose teeth touch them. Called once, when the machine is built. */
export function findMeshes(sim, toothed) {
  sim.racks = []; sim.ratchets = []; sim.genevas = []; sim.clutches = []; sim.ticking = [];
  for (const P of sim.parts.values()) {
    const { type, p } = P.part; const b = P.bodies.main;
    if (type === 'rack') {
      for (const Q of sim.parts.values()) {
        const c = Q.bodies.main; if (!toothed.has(Q.part.type) || c.layer !== b.layer) continue;
        const [u, v] = unplace(b.x, b.y, b.a, c.x, c.y);
        if (Math.abs(u) <= p.length / 2 + c.radius * 0.5 && Math.abs(Math.abs(v) - c.radius - RACK_PITCH) <= 0.07) sim.racks.push({ rack: b, cog: c, side: v > 0 ? 1 : -1, s0: b.s, a0: c.a });
      }
    } else if (type === 'ratchet') sim.ratchets.push({ P, b, hold: b.a, a0: b.a, way: way(p), pitch: TAU / 12 });
    else if (type === 'escapement') sim.ticking.push({ P, b, a0: b.a, way: way(p), pitch: TAU / 15, beat: 0 });
    else if (type === 'geneva') sim.genevas.push({ P, in: b, out: P.bodies.out, a0: b.a, b0: P.bodies.out.a, steps: p.steps });
    else if (type === 'clutch') sim.clutches.push({ P, in: b, out: P.bodies.out });
  }
}

/** How far a geneva wheel has turned, in steps, when its driver has turned through angle: it moves only while the pin is in a slot. */
export function genevaSteps(angle) {
  const u = angle / TAU + 0.5; const n = Math.floor(u); const f = clamp((u - n - 0.375) / 0.25, 0, 1);
  return n + f * f * (3 - 2 * f);
}

/** Holds racks to their cogs, and catches ratchets, clocks and geneva wheels. turn(body, angle) turns a wheel and all its train. */
export function mechSolve(sim, turn, slideTo, log) {
  for (const m of sim.racks) {
    const r = m.cog.radius; const C = m.rack.s - m.s0 - m.side * r * (m.cog.a - m.a0);
    if (Math.abs(C) < 1e-9) continue;
    const ds = -Math.sign(C); const stuck = (m.rack.s <= 1e-6 && ds < 0) || (m.rack.s >= m.rack.travel - 1e-6 && ds > 0);
    const wr = stuck || m.rack.frozen ? 0 : m.rack.im; const wc = m.cog.frozen ? 0 : r * r * m.cog.ii; const w = wr + wc; if (w <= 1e-12) continue;
    const lam = C / w;
    if (wr) slideTo(m.rack, m.rack.s - wr * lam);
    if (wc) turn(m.cog, m.cog.ii * m.side * r * lam);
  }
  for (const g of sim.genevas) {
    const target = g.b0 - (TAU / g.steps) * (genevaSteps(g.in.a - g.a0) - genevaSteps(0));
    if (g.out.train !== g.in.train && !g.out.train.jam) turn(g.out, target - g.out.a);
  }
  for (const t of sim.ticking) {
    // the pendulum lets one more tooth past with each half swing
    const beat = Math.floor(sim.t / (t.P.part.p.period / 2)) + 1;
    const gone = t.way * (t.b.a - t.a0);
    if (gone > beat * t.pitch) turn(t.b, t.a0 + t.way * beat * t.pitch - t.b.a);
    else if (gone < (beat - 2) * t.pitch && gone < 0) turn(t.b, t.a0 - t.b.a);
    if (beat !== t.beat) { t.beat = beat; log(sim, t.P.part.id, 'tick'); }
  }
  for (const c of sim.ratchets) {
    const back = c.way * (c.b.a - c.hold);
    if (back < 0) turn(c.b, c.hold - c.b.a);
    else if (back >= c.pitch) { c.hold += c.way * c.pitch * Math.floor(back / c.pitch); log(sim, c.P.part.id, 'click'); }
  }
}

/** An engaged clutch drags its two sides towards one speed, as hard as its grip allows. */
export function clutchStep(sim, h) {
  for (const c of sim.clutches) {
    if (!c.P.active) continue;
    const A = c.in.train; const B = c.out.train; if (A === B || A.jam || B.jam) continue;
    const ia = A.I / (c.in.k * c.in.k); const ib = B.I / (c.out.k * c.out.k);
    const most = c.P.part.p.grip * h; const J = clamp((c.in.w - c.out.w) / (1 / ia + 1 / ib), -most, most);
    const qa = -J / ia / c.in.k; const qb = J / ib / c.out.k;
    for (const m of A.members) m.w += m.k * qa;
    for (const m of B.members) m.w += m.k * qb;
  }
}

/** Power, charge and winding, a few hundred times a second. */
export function mechSignals(sim, P, dt, log) {
  const { type, p } = P.part;
  if (type === 'switch') {
    const closed = P.manual ?? p.closed; const fed = !P.wires.length || P.wires.some((w) => w.v);
    if (closed !== P.active) log(sim, P.part.id, 'click');
    P.active = closed; return closed && fed;
  }
  if (type === 'battery') {
    const fed = P.wires.some((w) => w.v); const used = sim.wires.some((w) => w.from === P);
    if (fed) P.clock = Math.min(1, P.clock + dt / (p.capacity * 0.5)); else if (used) P.clock = Math.max(0, P.clock - dt / p.capacity);
    P.active = fed; return P.clock > 0.001;
  }
  if (type === 'clockwork') { if (P.clock < p.turns) P.clock = Math.min(p.turns, P.clock + (Math.abs(P.bodies.main.w) * dt) / TAU); P.active = P.clock < p.turns; }
  return P.out;
}
