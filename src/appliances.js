// The household things upstairs, as the machine below sees them: sockets, drives and inlets under the floor.
// There are no rules about how they are fed, only that it must connect and really be working: electricity has to
// come from a turning dynamo, heat has to be steam, cold has to be air, water has to be pumped. More does more.
import { circle, box, TAU, clamp } from './geom.js';
import { SHAFT_R } from './modules.js';

/** The kinds of supply: what each is called, its colour everywhere, the inlet it goes into and how it is joined. */
export const FLOWS = {
  power: { label: 'Electricity', short: 'power', colour: '#2fa14f', port: 'in', kind: 'in', link: 'wire' },
  turn: { label: 'Turning', short: 'turn', colour: '#e0a010', port: 'wheel', kind: 'wheel', link: 'belt' },
  heat: { label: 'Steam', short: 'steam', colour: '#dd5f2a', port: 'heat', kind: 'air', link: 'pipe' },
  cold: { label: 'Air', short: 'air', colour: '#159a9c', port: 'cold', kind: 'air', link: 'pipe' },
  water: { label: 'Water', short: 'water', colour: '#3573d6', port: 'water', kind: 'water', link: 'water' },
};
/** How much of each is enough, and how much is too much. */
export const RANGE = {
  power: { min: 0.35, max: 2.4, full: 3 }, turn: { min: 6, max: 90, full: 120 }, heat: { min: 0.3, good: 1.6, max: 2.6, full: 3.2 }, cold: { min: 0.3, max: 1.45, full: 2 }, water: { min: 0.35, max: 2.4, full: 3 },
};

/**
 * The things in the kitchen, from left to right: where each stands, the colour that marks everything feeding it,
 * what it needs, how long it takes, what it says when done, and what too much of each need does to it.
 */
export const ITEMS = {
  h_light: { name: 'Light', label: 'Kitchen light', x: -6.3, colour: '#8d4fd1', needs: ['power'], seconds: 3, done: 'lit', over: { power: ['pop', 6] }, hint: 'Wire real electricity into it from a dynamo. More dynamos make it brighter, and too many pop the bulb.' },
  h_kettle: { name: 'Kettle', label: 'Kettle', x: -3.9, colour: '#8a5a34', needs: ['heat', 'power'], seconds: 7, done: 'tea', spoiled: 'stewed', over: { heat: ['geyser', 7], power: ['zap', 5] }, hint: 'Steam boils it and electricity works its whistle lamp.' },
  h_micro: { name: 'Microwave', label: 'Microwave', x: -1.4, colour: '#d12f4b', needs: ['turn', 'heat'], seconds: 8, done: 'ding', spoiled: 'burnt', over: { turn: ['plate', 5], heat: ['boom', 7] }, hint: 'A belt turns the turntable and steam gives the heat. Too fast and the plate leaves; too hot and dinner does.' },
  h_toaster: { name: 'Toaster', label: 'Toaster', x: 1.1, colour: '#e0559f', needs: ['power', 'turn'], seconds: 6, done: 'toast', over: { turn: ['launch', 5], power: ['charred', 6] }, hint: 'Electricity glows the wires and a turning drive winds the pop-up spring.' },
  h_sink: { name: 'Sink', label: 'Sink and tap', x: 3.5, colour: '#1d2f8f', needs: ['water'], seconds: 6, done: 'washed', over: { water: ['flood', 8] }, hint: 'Pipe it water from a pump. Several pumps are more than one sink can take.' },
  h_fridge: { name: 'Fridge', label: 'Fridge', x: 6.05, colour: '#6aa32a', needs: ['turn', 'cold'], seconds: 8, done: 'chilled', over: { cold: ['iceberg', 7], turn: ['walk', 5] }, hint: 'A turning compressor and a pipe of air keep it cold. Steam will not do.' },
};
export const ITEM_TYPES = Object.keys(ITEMS);

const still = (w, h) => ({ key: 'main', dof: 'static', x: 0, y: 0, shapes: [box(0, 0, w, h)], density: 2, fric: 0.5, rest: 0.2, solid: false });
const rotor = (x) => ({ key: 'drive', dof: 'pin', x, y: 0, shapes: [circle(0, 0, SHAFT_R)], radius: SHAFT_R, train: true, damping: 0.08, density: 2, balanced: true, fric: 0.5, rest: 0.2, solid: false });
export const SOCKET = { w: 1.7, h: 0.64 };
/** Where each need's inlet sits on a socket: alone in the middle, two side by side. */
export function inletsOf(type) {
  const { needs } = ITEMS[type];
  return needs.map((need, i) => ({ need, x: needs.length === 1 ? 0 : i ? 0.46 : -0.46, y: needs.length === 1 ? -0.08 : -0.04 }));
}

export const APPLIANCES = Object.fromEntries(ITEM_TYPES.map((type) => {
  const item = ITEMS[type];
  return [type, {
    label: item.label, group: 'house', hint: item.hint, props: [],
    make: () => {
      const at = inletsOf(type);
      return {
        bodies: [still(SOCKET.w, SOCKET.h), ...at.filter((q) => q.need === 'turn').map((q) => rotor(q.x))],
        ports: at.map((q) => { const f = FLOWS[q.need]; return { name: f.port, kind: f.kind, x: q.x, y: q.need === 'turn' ? 0 : q.y, body: q.need === 'turn' ? 'drive' : null, label: `${f.label.toLowerCase()} in` }; }),
        air: at.filter((q) => q.need === 'heat' || q.need === 'cold').map((q) => ({ name: FLOWS[q.need].port, V: 0.25 })),
      };
    },
  }];
}));
export const isAppliance = (type) => Object.hasOwn(APPLIANCES, type);

/** The shaft speed a dynamo or a pump gives one lot at: an engine's usual 36 turns a minute. */
export const NOMINAL_TURN = (36 * TAU) / 60;
/** The steam or air arriving each second that counts as one lot: about one good pipe from one boiler. */
export const HEAT_UNIT = 2.1;
/** How fast an appliance uses up what is piped to it. */
export const HEAT_VENT = 3;

/** What each appliance remembers, in the order a take writes it down. */
export const KEYS = ['power', 'turn', 'heat', 'cold', 'water', 'cook', 'broken', 'flying', 'flash', 'char', 'done', 'mess', 'strain', 'idle', 'wrong'];
export const STATE = Object.fromEntries(ITEM_TYPES.map((t) => [t, KEYS]));
export const newState = () => Object.fromEntries(KEYS.map((k) => [k, 0]));

/** Electricity arriving from one part: only what traces back to a turning dynamo. Switches and batteries pass it on. */
function supply(P, seen) {
  if (seen.has(P)) return 0; seen.add(P);
  const type = P.part.type; let out = 0;
  if (type === 'm_dynamo') out = P.out ? clamp(Math.abs(P.bodies.shaft.w) / NOMINAL_TURN, 0, 3) : 0;
  else if (type === 'battery') out = P.out && generated(P, new Set()) ? 1 : 0;
  else if (P.out) for (const w of P.wires) if (w.v) out += supply(w.from, seen);
  seen.delete(P); return out;
}
/** Is there a dynamo anywhere back along the wires? A battery may be coasting while it stands still. */
function generated(P, seen) {
  if (seen.has(P)) return false; seen.add(P);
  return P.part.type === 'm_dynamo' || P.wires.some((w) => generated(w.from, seen));
}

/** Every air pocket that can be reached from the ones given, along the pipes and through valves. */
function reach(sim, from) {
  const next = new Map(); const join = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); };
  for (const q of sim.pipes) { if (!q.one || q.one === q.a) join(q.a, q.b); if (!q.one || q.one === q.b) join(q.b, q.a); }
  for (const P of sim.parts.values()) if (P.part.type === 'valve') join(P.air.in_, P.air.out_);
  const found = new Set(from); const todo = [...found];
  while (todo.length) for (const n of next.get(todo.pop()) || []) if (!found.has(n)) { found.add(n); todo.push(n); }
  return found;
}
/** Which air pockets can have steam reach them: the steam mains, and whatever is piped on from them. */
export const steamy = (sim) => reach(sim, sim.air.filter((n) => n.name === 'steam'));
/** Which can have plain air reach them: the air mains, compressors, bellows and tanks, and whatever is piped on. */
export function airy(sim) {
  const makes = new Set(['compressor', 'bellows', 'tank']);
  return reach(sim, sim.air.filter((n) => n.name === 'air' || makes.has(sim.parts.get(n.part)?.part.type)));
}

/** How much of one need is arriving just now. */
function arriving(sim, P, need, dt) {
  const s = P.h;
  if (need === 'power') return P.wires.reduce((sum, w) => sum + (w.v ? supply(w.from, new Set()) : 0), 0);
  if (need === 'turn') return (Math.abs(P.bodies.drive.w) * 60) / TAU;
  if (need === 'water') return P.hoses.reduce((sum, from) => sum + clamp(Math.abs(from.bodies.shaft.w) / NOMINAL_TURN, 0, 3), 0);
  const port = FLOWS[need].port; const rate = P.vented[port] / dt; P.vented[port] = 0;
  const right = need === 'heat' ? P.steam[port] : P.air_[port] && !P.steam[port];
  // the wrong stuff in the pipe is worth a word, once
  if (!right && rate > 0.08 && !s.wrong) { s.wrong = 1; P.say(need === 'heat' ? 'coldpipe' : 'melt'); }
  return s[need] + ((right ? rate / HEAT_UNIT : 0) - s[need]) * Math.min(1, dt * 1.5);
}

export function stepAppliance(sim, P, dt, log) {
  const item = ITEMS[P.part.type]; const s = P.h; const light = P.part.type === 'h_light';
  P.say = (what) => log(sim, P.part.id, what);
  for (const need of item.needs) s[need] = arriving(sim, P, need, dt);
  for (const k of ['broken', 'flying', 'flash']) s[k] = Math.max(0, s[k] - dt);
  // too much of something does its worst after a moment
  let strained = false;
  if (s.broken <= 0 && s.flying <= 0) {
    for (const [need, [what, time]] of Object.entries(item.over)) {
      if (s[need] <= RANGE[need].max) continue;
      strained = true; s.strain += dt; if (s.strain <= (need === 'heat' || need === 'cold' ? 0.8 : 0.5)) break;
      if (what === 'plate' || what === 'launch') s.flying = time; else s.broken = time;
      s.mess += 1; s.strain = 0; s.cook = 0; s.char = 0; s.done = 0; P.say(what); break;
    }
  }
  if (!strained) s.strain = 0;
  const have = item.needs.map((need) => s[need] >= RANGE[need].min);
  const working = s.broken <= 0 && s.flying <= 0 && s.flash <= 0 && have.every(Boolean);
  P.active = light ? s.broken <= 0 && have[0] : working;
  if (light) {
    // a light has no job to finish: it counts once it has stayed on for a moment
    if (working) { s.cook = Math.min(1, s.cook + dt / item.seconds); if (s.cook >= 1 && !s.done) { s.done = 1; P.say(item.done); } } else if (!P.active) { s.cook = 0; s.done = 0; }
  } else if (working) {
    const heat = item.needs.includes('heat') ? s.heat : 0; const pace = heat ? Math.min(heat, 2) : 1;
    s.cook += (dt * pace) / item.seconds; if (heat > RANGE.heat.good) s.char += (dt * pace) / item.seconds;
    if (s.cook >= 1) { const burnt = s.char > 0.5; s.cook = 0; s.char = 0; s.flash = 4; P.say(burnt ? item.spoiled : item.done); }
  }
  // half a job gets a word about the other half
  const missing = item.needs.find((need, i) => !have[i]);
  s.idle = missing && have.some(Boolean) && s.broken <= 0 ? s.idle + dt : 0;
  if (s.idle > 6) { s.idle = -60; P.say(`want_${missing}`); }
}
