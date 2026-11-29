// Engine modules: units of one size that snap side by side or on top of one another and pass power straight across.
// Three mains run through them: a turning shaft along the middle, a steam pipe along the top and an air pipe along the bottom.
// Material (ore) rides the belt decks of neighbouring modules. Each module takes what it needs from the mains and gives something back.
import { circle, box, TAU, clamp } from './geom.js';

export const MOD_W = 2;
export const MOD_H = 1.6;
export const RAIL = { steam: 0.62, air: -0.62 };
export const DECK_TOP = -0.28;
export const SHAFT_R = 0.28;
const SNAP_SLACK = 0.1;

const num = (k, label, def, min, max, step = 0.1, unit = '', help = '') => ({ k, label, kind: 'num', def, min, max, step, unit, help });
const flag = (k, label, def, help = '') => ({ k, label, kind: 'bool', def, help });
const pick = (k, label, def, options, help = '') => ({ k, label, kind: 'enum', def, options, help });
const WHEN = pick('when', 'When wired', 'on', [['on', 'Runs while on'], ['off', 'Stops while on'], ['toggle', 'Each pulse flips'], ['latch', 'Stays once triggered']], 'How it answers a wire plugged into its switch.');
const MAINS = [flag('shaft', 'Couple the shaft', true, 'Off leaves the turning drive unjoined to the neighbours.'), flag('steam', 'Couple the steam main', true), flag('air', 'Couple the air main', true)];

const body = (key, dof, shapes, more = {}) => ({ key, dof, x: 0, y: 0, shapes, density: 2, fric: 0.6, rest: 0.1, solid: false, ...more });
const port = (name, kind, x, y, b = null, label = name) => ({ name, kind, x, y, body: b, label });
const rotor = (key, density = 3) => body(key, 'pin', [circle(0, 0, SHAFT_R)], { radius: SHAFT_R, train: true, damping: 0.06, density, balanced: true });
const deck = () => body('deck', 'static', [box(0, DECK_TOP - 0.08, MOD_W + 0.02, 0.16)], { solid: true, belt: true, deck: true, fric: 0.9 });

/** The ore: small rough lumps. */
const LUMP = [[0.13, 0], [0.07, 0.11], [-0.07, 0.1], [-0.13, -0.01], [-0.05, -0.1], [0.08, -0.09]];

/** The common frame every module is built on. */
function chassis({ density, extra = [], outKey = 'shaft', switched = false, air = true } = {}) {
  const bodies = [body('main', 'static', [box(0, 0, MOD_W - 0.04, MOD_H - 0.04)]), rotor('shaft', density), ...extra];
  const ports = [port('wheel', 'wheel', 0, 0, outKey, 'drive shaft'), port('steam', 'air', -0.72, RAIL.steam, null, 'steam main'), port('air', 'air', -0.72, RAIL.air, null, 'air main'), port('steam_r', 'air', 0.72, RAIL.steam, null, 'steam main'), port('air_r', 'air', 0.72, RAIL.air, null, 'air main')];
  if (switched) ports.push(port('in', 'in', 0.72, 0.4, null, 'switch'));
  return { bodies, ports, air: air ? [{ name: 'steam', V: 0.5 }, { name: 'air', V: 0.5 }] : [], alias: { steam_r: 'steam', air_r: 'air' } };
}

/** Where a module's drive wheel sits, how big it is and whether it hides behind, and how its casing is drawn. */
export const DRIVE_PROPS = [
  num('px', 'Across', 0, -0.85, 0.85, 0.01), num('py', 'Up', 0, -0.65, 0.65, 0.01), num('psize', 'Wheel size', SHAFT_R, 0.1, 0.75, 0.01, '', 'A bigger wheel drives what is belted to it faster.'),
  flag('pbehind', 'Behind the unit', false, 'Tucks the wheel and its belt behind the works.'),
];
export const CASINGS = [['auto', 'As in Look'], ['clear', 'Frame'], ['glass', 'Glass'], ['solid', 'Solid'], ['bare', 'None']];
const CASING = pick('casing', 'Casing', 'auto', CASINGS);

/** Adds the drive wheel: its own small rotor, geared one to one to the shaft it takes from, wherever it is put. */
function withDrive(made, p) {
  made.bodies.push(body('take', 'pin', [circle(0, 0, p.psize)], { x: p.px, y: p.py, radius: p.psize, train: true, damping: 0.06, density: 0.4, balanced: true }));
  const wheel = made.ports.find((q) => q.name === 'wheel'); made.takeFrom = wheel.body; wheel.body = 'take';
  return made;
}
const unit = (label, group, hint, props, make) => ({ label, group, hint, module: true, props: [...props, ...MAINS, ...DRIVE_PROPS, CASING], make: (p) => withDrive(make(p), p) });

export const MODULES = {
  m_boiler: unit('Boiler', 'mpower', 'Burns away and fills the steam main. Feed it ore through a furnace for more.', [num('heat', 'Fire', 2.5, 0.2, 8), num('max', 'Safety valve', 4, 1.5, 6, 0.1, 'bar'), pick('art', 'Drawn as', 'drawn', [['drawn', 'Line art'], ['render', 'Blender trial']], 'The Blender version shows in the Workshop style only.')], () => chassis()),
  m_engine: unit('Steam engine', 'mpower', 'Turns the shaft with steam: a cylinder, a rod and a crank.', [num('power', 'Strength', 50, 5, 100, 1), num('speed', 'Top speed', 36, 6, 120, 1, 'rpm'), WHEN], () => chassis({ density: 8, switched: true })),
  m_motor: unit('Electric motor', 'mpower', 'Turns the shaft without steam. Below zero runs the engine backwards.', [num('speed', 'Speed', 30, -120, 120, 1, 'rpm'), num('power', 'Strength', 50, 1, 100, 1), WHEN], () => chassis({ switched: true })),
  m_furnace: unit('Furnace', 'mpower', 'Swallows ore from its belt and turns it into extra steam.', [num('value', 'Steam per lump', 1, 0.1, 4)], () => chassis({ extra: [deck()] })),
  m_flywheel: unit('Flywheel', 'mdrive', 'A great heavy wheel: slow to start, slow to stop, and it evens out the load.', [num('weight', 'Weight', 4, 1, 12, 0.5)], (p) => chassis({ density: 60 * p.weight })),
  m_gearbox: unit('Gearbox', 'mdrive', 'Changes the speed of everything to its right.', [pick('ratio', 'Output turns', '2', [['0.25', '¼×'], ['0.5', '½×'], ['1', '1×'], ['2', '2×'], ['4', '4×']]), flag('reverse', 'Reverse', false)], () => chassis({ extra: [rotor('out')], outKey: 'out' })),
  m_cogs: unit('Cog train', 'mdrive', 'A wall of meshing cogs that carries the shaft along and does nothing else, beautifully.', [num('count', 'Cogs', 5, 2, 7, 1), num('seed', 'Arrangement', 1, 1, 12, 1)], () => chassis()),
  m_compressor: unit('Air compressor', 'mair', 'Driven by the shaft, it pumps up the air main.', [num('rate', 'Pumping rate', 1, 0.1, 3), num('max', 'Top pressure', 4, 1.5, 6, 0.1, 'bar')], () => chassis()),
  m_pistons: unit('Piston bank', 'mair', 'A row of pistons hammering up and down on air or steam.', [pick('supply', 'Runs on', 'air', [['air', 'Air'], ['steam', 'Steam']]), num('count', 'Cylinders', 3, 2, 5, 1)], () => chassis()),
  m_whistle: unit('Whistle stack', 'mair', 'Lets off steam through its whistles every so often.', [num('interval', 'Every', 4, 1, 30, 0.5, 's'), num('pitch', 'Pitch', 520, 200, 1600, 10, 'Hz'), WHEN], () => chassis({ switched: true })),
  m_gauges: unit('Gauge board', 'mair', 'Dials for the steam, the air and the speed of the shaft where it stands.', [], () => chassis()),
  m_hopper: unit('Hopper', 'mstuff', 'Drops its load on its belt while the shaft turns.', [pick('load', 'Holds', 'ore', [['ore', 'Ore'], ['grain', 'Grain'], ['logs', 'Logs'], ['glass', 'Glass']]), num('interval', 'Every', 1.5, 0.4, 10, 0.1, 's'), num('count', 'Keep up to', 30, 2, 80, 1), pick('full', 'When full', 'stop', [['stop', 'Stop'], ['reuse', 'Reuse the oldest']]), num('pace', 'Belt pace', 1, 0.25, 4, 0.05), WHEN], (p) => chassis({ switched: true, extra: [deck(), ...Array.from({ length: p.count }, (_, i) => body(`ore${i}`, 'free', [{ v: LUMP }], { y: 0.12, solid: true, spawn: true, density: 3, fric: 0.8, rest: 0.05 }))] })),
  m_belt: unit('Belt deck', 'mstuff', 'Carries ore along, driven by the shaft.', [num('pace', 'Belt pace', 1, 0.25, 4, 0.05)], () => chassis({ extra: [deck()] })),
  m_press: unit('Stamping press', 'mstuff', 'A ram worked by the shaft stamps each lump into an ingot as it passes.', [num('pace', 'Belt pace', 1, 0.25, 4, 0.05)], () => chassis({ extra: [deck()] })),
  m_mill: unit('Flour mill', 'mwork', 'Millstones turned by the shaft grind what passes into sacks of flour.', [num('pace', 'Belt pace', 1, 0.25, 4, 0.05)], () => chassis({ extra: [deck()] })),
  m_saw: unit('Sawmill', 'mwork', 'A spinning blade cuts what passes into planks.', [num('pace', 'Belt pace', 1, 0.25, 4, 0.05)], () => chassis({ extra: [deck()] })),
  m_bottler: unit('Bottling line', 'mwork', 'Fills and corks a bottle from what passes.', [num('pace', 'Belt pace', 1, 0.25, 4, 0.05)], () => chassis({ extra: [deck()] })),
  m_lift: unit('Bucket lift', 'mwork', 'Carries things from its belt up to the belt of the module standing on it.', [num('pace', 'Belt pace', 1, 0.25, 4, 0.05)], () => chassis({ extra: [deck()] })),
  m_pump: unit('Water pump', 'mwork', 'Pumps its tank full while the shaft turns, then the fountain plays. Its water can be piped away.', [], () => { const c = chassis(); c.ports.push(port('water', 'water', 0.72, -0.36, null, 'water out')); return c; }),
  m_chopper: unit('Chopper', 'mwork', 'A knife worked by the shaft chops whatever passes along its belt.', [num('pace', 'Belt pace', 1, 0.25, 4, 0.05)], () => chassis({ extra: [deck()] })),
  m_dynamo: unit('Dynamo', 'elec', 'Makes electricity while the shaft turns. Wire it to lights, switches, batteries and motors.', [], () => { const c = chassis(); c.ports.push(port('out', 'out', 0.72, 0.36, null, 'power out')); return c; }),
};

/** What each processing module turns a thing into: 1 ingot, 2 flour, 3 planks, 4 bottle. */
export const MAKES = { m_press: 1, m_mill: 2, m_saw: 3, m_bottler: 4 };

export const isModule = (type) => Object.hasOwn(MODULES, type);
/** Modules whose picture depends on a running clock or count kept by the sim. */
export const CLOCKED = new Set(['timer', 'm_boiler', 'm_pistons', 'm_gauges', 'm_whistle', 'm_hopper', 'm_furnace', 'm_pump', 'battery', 'clockwork', 'guillotine', 'throttle']);

/** How low the ram of a press is for a shaft angle: 0 up, 1 on the anvil. */
export const ramDrop = (angle) => Math.max(0, Math.sin(angle * 1.5)) ** 3;

/** Where modules touch: [{ a, b, dir }] with a left of b ('h'), or a under b ('v'). */
export function couplings(parts) {
  const list = parts.filter((q) => isModule(q.type)); const out = [];
  for (const a of list) {
    for (const b of list) {
      if (a === b || (a.layer ?? 1) !== (b.layer ?? 1)) continue;
      if (Math.abs(a.y - b.y) < SNAP_SLACK && Math.abs(b.x - a.x - MOD_W) < SNAP_SLACK) out.push({ a, b, dir: 'h' });
      else if (Math.abs(a.x - b.x) < SNAP_SLACK && Math.abs(b.y - a.y - MOD_H) < SNAP_SLACK) out.push({ a, b, dir: 'v' });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// What each one does while the machine runs
// ---------------------------------------------------------------------------------------------------------------
const bar = (node) => node.n / node.V;

/** What a module does to its shaft: drive towards a speed with some strength, or drag against turning. Null for nothing. */
export function shaftWork(P) {
  const { type, p } = P.part;
  if (type === 'm_motor') return P.active ? { omega: (-(p.speed * TAU) / 60) * P.level, torque: p.power * 0.6 } : null;
  if (type === 'm_engine') { const over = clamp(bar(P.air.steam) - 1.05, 0, 4); return P.active && over > 0 ? { omega: (-(p.speed * TAU) / 60) * P.level, torque: over * p.power * 0.35 } : null; }
  if (type === 'm_compressor') return { load: 0.8 + 3 * clamp((bar(P.air.air) - 1) / (p.max - 1), 0, 1) };
  if (type === 'm_press') return { load: 1.5 };
  if (type === 'm_belt' || type === 'm_hopper' || type === 'm_furnace') return { load: 0.3 };
  if (type === 'm_mill' || type === 'm_saw' || type === 'm_pump' || type === 'm_dynamo') return { load: 1.2 };
  if (type === 'm_bottler' || type === 'm_lift') return { load: 0.8 };
  if (type === 'm_chopper') return { load: 1.4 };
  return null;
}

/** Steam and air made and used, one small step of h seconds. flow(node, other, give, h) moves air; null is the open sky. */
export function moduleAir(P, h, flow, t) {
  const { type, p } = P.part; const turn = P.bodies.shaft.w;
  if (type === 'm_boiler') {
    const n = P.air.steam; if (bar(n) < p.max) n.n += p.heat * h; else if (bar(n) > p.max + 0.03) flow(n, null, 1.5, h);
    P.clock += h;
  } else if (type === 'm_engine') { if (P.active) flow(P.air.steam, null, 0.09 * Math.abs(turn), h); } else if (type === 'm_compressor') { const n = P.air.air; if (bar(n) < p.max) n.n += p.rate * 0.3 * Math.abs(turn) * h; } else if (type === 'm_pistons') {
    const n = P.air[p.supply]; const over = Math.max(0, bar(n) - 1.1);
    P.clock += h * 5 * Math.sqrt(over); if (over > 0) flow(n, null, 0.12, h);
  } else if (type === 'm_whistle') {
    P.clock += h; const n = P.air.steam;
    P.sound = P.active && bar(n) > 1.3 && P.clock % p.interval > p.interval - Math.min(0.8, p.interval * 0.4);
    if (P.sound) flow(n, null, 0.5, h);
  } else if (type === 'm_pump') { P.clock = Math.min(1.4, P.clock + h * Math.abs(turn) * 0.05); if (P.clock > 1) P.clock = Math.max(0, P.clock - h * 0.08); } else if (type === 'm_gauges') P.clock += ((Math.abs(turn) * 60) / TAU - P.clock) * Math.min(1, 4 * h);
  else if (type === 'm_furnace') P.clock = Math.max(0, P.clock - h);
}

/** Ore: dropping, stamping and burning. things is the list of every body that is out; drop(P) lets one go. */
export function moduleStuff(sim, P, dt, drop, log) {
  const { type, p } = P.part;
  if (type === 'm_hopper') {
    if (!P.active || Math.abs(P.bodies.shaft.w) < 0.15) return;
    P.clock -= dt * P.level; if (P.clock <= 0) { drop(sim, P); P.clock += p.interval; }
    return;
  }
  if (type === 'm_chopper') { P.chop = Math.abs(P.bodies.shaft.w) > 0.15 && ramDrop(P.bodies.shaft.a) > 0.55; return; }
  if (type === 'm_lift') { liftStep(sim, P, dt, log); return; }
  const code = MAKES[type];
  if (!code && type !== 'm_furnace') return;
  const turning = Math.abs(P.bodies.shaft.w) > 0.15;
  const working = type === 'm_press' ? ramDrop(P.bodies.shaft.a) > 0.55 : turning;
  for (const b of sim.ore) {
    if (!b.active || b.carry != null || b.layer !== P.bodies.main.layer) continue;
    const x = b.x - P.part.x; const y = b.y - P.part.y;
    if (y < DECK_TOP - 0.05 || y > DECK_TOP + 0.5) continue;
    if (code && working && !b.stamped && Math.abs(x) < 0.3) { b.stamped = code; log(sim, P.part.id, 'stamp'); }
    if (type === 'm_furnace' && x > -0.15 && x < 0.75) {
      b.active = false; b.y = -50; b.vx = b.vy = b.w = 0;
      const n = P.air.steam; n.n += Math.max(0, Math.min(p.value * (b.stamped ? 1.5 : 1), 6 * n.V - n.n));
      P.clock = 0.7; log(sim, P.part.id, 'burn');
    }
  }
}

/** The bucket lift takes what reaches its middle, carries it up one floor and sets it on the belt above. */
function liftStep(sim, P, dt, log) {
  const turn = Math.abs(P.bodies.shaft.w); const { x: px, y: py } = P.part; const deck = py + DECK_TOP;
  for (const b of sim.ore) {
    if (!b.active) continue;
    if (b.carry == null) {
      if (b.layer === P.bodies.main.layer && Math.abs(b.x - px) < 0.12 && b.y > deck - 0.05 && b.y < deck + 0.35) { b.carry = 0; b.lift = P.part.id; b.frozen = true; b.solid = false; b.vx = b.vy = b.w = 0; log(sim, P.part.id, 'click'); }
      continue;
    }
    if (b.lift !== P.part.id) continue;
    b.carry = Math.min(1, b.carry + dt * turn * 0.22); const u = b.carry;
    b.x = u < 0.85 ? px : px + 0.55 * ((u - 0.85) / 0.15); b.y = deck + 0.12 + MOD_H * Math.min(1, u / 0.85) + (u > 0.85 ? 0.06 : 0); b.a = 0;
    if (u >= 1) { b.carry = null; b.frozen = false; b.solid = true; b.vx = 0.4; b.vy = 0; sim.dirty = true; }
  }
}
