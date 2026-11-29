// The household things upstairs, as the machine below sees them: sockets, drives and steam inlets on the underside
// of the floor. They have no rules about how they are fed, only that it must connect and really be working:
// electricity has to come from a turning dynamo, heat has to be steam, and more of anything does more.
import { circle, box, TAU, clamp } from './geom.js';
import { SHAFT_R } from './modules.js';

const still = (key, w, h) => ({ key, dof: 'static', x: 0, y: 0, shapes: [box(0, 0, w, h)], density: 2, fric: 0.5, rest: 0.2, solid: false });
const port = (name, kind, x, y, body, label) => ({ name, kind, x, y, body, label });

export const APPLIANCES = {
  h_light: {
    label: 'Kitchen light', group: 'house', hint: 'Wire real electricity into it from a dynamo. More dynamos make it brighter, and too many pop the bulb.', props: [],
    make: () => ({ bodies: [still('main', 1.1, 0.5)], ports: [port('in', 'in', 0, -0.27, null, 'power in')], air: [] }),
  },
  h_micro: {
    label: 'Microwave', group: 'house', hint: 'A belt turns the turntable and steam gives the heat. Too fast and the plate leaves; too hot and dinner does.', props: [],
    make: () => ({
      bodies: [still('main', 1.7, 0.62), { key: 'drive', dof: 'pin', x: 0.42, y: 0, shapes: [circle(0, 0, SHAFT_R)], radius: SHAFT_R, train: true, damping: 0.08, density: 2, balanced: true, fric: 0.5, rest: 0.2, solid: false }],
      ports: [port('wheel', 'wheel', 0.42, 0, 'drive', 'turntable drive'), port('heat', 'air', -0.5, 0, null, 'steam for heat')],
      air: [{ name: 'heat', V: 0.25 }],
    }),
  },
};
export const isAppliance = (type) => Object.hasOwn(APPLIANCES, type);

/** The shaft speed a dynamo gives one lot of electricity at: an engine's usual 36 turns a minute. */
export const NOMINAL_TURN = (36 * TAU) / 60;
/** The steam arriving each second that makes one lot of heat: about one good pipe from one boiler. */
export const HEAT_UNIT = 2.1;
/** How fast the microwave uses up the steam piped to it. */
export const HEAT_VENT = 3;

export const LIGHT = { on: 0.35, pop: 2.4, hold: 3 };
export const MICRO = { turn: 6, fling: 90, warm: 0.3, char: 1.6, boom: 2.6, seconds: 8 };

/** What each appliance remembers, in the order a take writes it down. */
export const STATE = {
  h_light: ['power', 'broken', 'good', 'done', 'hot'],
  h_micro: ['spin', 'heat', 'cook', 'broken', 'plate', 'flash', 'char', 'fling', 'over', 'idle', 'chill', 'cold'],
};
export const newState = (type) => Object.fromEntries(STATE[type].map((k) => [k, 0]));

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

/** Which air pockets can have steam reach them: the steam mains, and whatever is piped on from them. */
export function steamy(sim) {
  const next = new Map(); const join = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); };
  for (const q of sim.pipes) { if (!q.one || q.one === q.a) join(q.a, q.b); if (!q.one || q.one === q.b) join(q.b, q.a); }
  for (const P of sim.parts.values()) if (P.part.type === 'valve') join(P.air.in_, P.air.out_);
  const found = new Set(sim.air.filter((n) => n.name === 'steam')); const todo = [...found];
  while (todo.length) for (const n of next.get(todo.pop()) || []) if (!found.has(n)) { found.add(n); todo.push(n); }
  return found;
}

function lamp(sim, P, dt, log) {
  const s = P.h;
  s.power = P.wires.reduce((sum, w) => sum + (w.v ? supply(w.from, new Set()) : 0), 0);
  if (s.broken > 0) { s.broken = Math.max(0, s.broken - dt); s.good = 0; s.done = 0; P.active = false; return; }
  if (s.power > LIGHT.pop) { s.hot += dt; if (s.hot > 0.4) { s.broken = 6; s.hot = 0; log(sim, P.part.id, 'pop'); } } else s.hot = 0;
  P.active = s.broken <= 0 && s.power >= LIGHT.on;
  if (P.active && s.power <= LIGHT.pop) { s.good += dt; if (s.good >= LIGHT.hold && !s.done) { s.done = 1; log(sim, P.part.id, 'lit'); } } else if (!P.active) { s.good = 0; s.done = 0; }
}

function microwave(sim, P, dt, log) {
  const s = P.h; const say = (what) => log(sim, P.part.id, what);
  s.spin = (Math.abs(P.bodies.drive.w) * 60) / TAU;
  const rate = (P.vented || 0) / dt; P.vented = 0;
  s.heat += ((P.steam ? rate / HEAT_UNIT : 0) - s.heat) * Math.min(1, dt * 1.5);
  if (!P.steam && rate > 0.08 && !s.cold) { s.cold = 1; say('cold'); }
  for (const k of ['broken', 'plate', 'flash']) s[k] = Math.max(0, s[k] - dt);
  const whole = s.broken <= 0;
  s.fling = whole && s.spin > MICRO.fling && s.plate <= 0 ? s.fling + dt : 0;
  if (s.fling > 0.5) { s.plate = 5; s.fling = 0; s.cook = 0; s.char = 0; say('plate'); }
  s.over = whole && s.heat > MICRO.boom ? s.over + dt : 0;
  if (s.over > 0.8) { s.broken = 7; s.over = 0; s.cook = 0; s.char = 0; say('boom'); }
  const turning = s.spin >= MICRO.turn; const warm = s.heat >= MICRO.warm;
  const cooking = s.broken <= 0 && s.plate <= 0 && s.flash <= 0 && turning && warm;
  P.active = cooking;
  if (cooking) {
    const step = (dt * Math.min(s.heat, 2)) / MICRO.seconds; s.cook += step; if (s.heat > MICRO.char) s.char += step;
    if (s.cook >= 1) { const burnt = s.char > 0.5; s.cook = 0; s.char = 0; s.flash = 4; say(burnt ? 'burnt' : 'ding'); }
  }
  // half a job gets a word about the other half
  s.idle = warm && !turning ? s.idle + dt : 0; if (s.idle > 5) { s.idle = -60; say('uneven'); }
  s.chill = turning && !warm ? s.chill + dt : 0; if (s.chill > 6) { s.chill = -60; say('chilly'); }
}

export function stepAppliance(sim, P, dt, log) { (P.part.type === 'h_light' ? lamp : microwave)(sim, P, dt, log); }
