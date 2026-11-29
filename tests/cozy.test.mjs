// Mechanisms, natural power, workshop modules, electricity and company.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, run, body, near } from './helpers.mjs';
import { createSim } from '../src/sim.js';
import { snapPart, cleanDoc } from '../src/doc.js';
import { PARTS } from '../src/parts.js';
import { genevaSteps } from '../src/mechanisms.js';
import { daylight, glows } from '../src/cozy.js';
import { soundOf, createSound } from '../src/sound.js';
import { EXAMPLES } from '../src/examples.js';
import { makeTake, viewerFor } from '../src/take.js';

const count = (sim, doc, type, what) => sim.events.filter((e) => e.what === what && doc.parts.find((q) => q.id === e.id).type === type).length;
const speed = (sim, q, key = 'main') => body(sim, q, key).w;

test('a rack slides as its cog turns, and holds the cog when it reaches the end', () => {
  const t = bench(); const motor = t.add('motor', 0, 3, { teeth: 12, speed: 20, power: 60 }); const rack = t.add('rack', 0, 3 - 0.36 - 0.07, { length: 3, travel: 1.2, start: 0.1, solid: false });
  const sim = t.sim(); assert.equal(sim.racks.length, 1); const x0 = body(sim, rack).x; run(sim, 1);
  assert.ok(body(sim, rack).x > x0, 'an anticlockwise cog above it pushes the rack to the right');
  near(body(sim, rack).s - 0.12, Math.min(1.08, body(sim, motor).a * 0.36), 0.03, 'slides by the length the teeth have rolled');
  run(sim, 4); const s = body(sim, rack).s; assert.ok(s < 0.02 || s > 1.18, `at an end: ${s}`); const a = body(sim, motor).a; run(sim, 1); near(body(sim, motor).a, a, 0.05, 'the motor is stopped there');
});

test('a rack clicks into mesh with a dragged cog', () => {
  const t = bench(); t.add('rack', 0, 2); const cog = t.add('cog', 3, 3, { teeth: 20 });
  const s = snapPart(t.doc, cog, 0.3, 2.72); assert.equal(s.note, 'mesh'); near(s.y, 2 + 0.6 + 0.07, 1e-6);
});

test('a worm moves its cog one tooth for each turn', () => {
  const t = bench(); const motor = t.add('motor', 0, 3, { teeth: 8, speed: 60, power: 60 }); const worm = t.add('worm', 0, 3); const cog = t.add('cog', 0.16 + 0.72, 3, { teeth: 24 });
  const sim = run(t.sim(), 3); assert.equal(sim.jammed.size, 0); near(Math.abs(body(sim, cog).a), Math.abs(body(sim, worm).a) / 24, 1e-6); assert.ok(Math.abs(body(sim, motor).a) > 10);
});

test('a ratchet lets its wheel turn one way only', () => {
  for (const [rpm, turns] of [[30, true], [-30, false]]) {
    const t = bench(); const motor = t.add('motor', -2, 3, { speed: rpm }); const r = t.add('ratchet', 1, 3, { way: 'ccw' }); t.join('belt', motor, 'wheel', r, 'wheel');
    const sim = run(t.sim(), 3); if (turns) assert.ok(body(sim, r).a > 5, `${body(sim, r).a}`); else { assert.ok(Math.abs(body(sim, r).a) < 0.6, `held: ${body(sim, r).a}`); assert.ok(Math.abs(body(sim, motor).a) < 1, 'and holds the motor'); }
  }
});

test('a Geneva drive steps and rests', () => {
  near(genevaSteps(0.0001) - genevaSteps(-0.0001), 0, 0.01); near(genevaSteps(Math.PI * 2) - genevaSteps(0), 1, 1e-9);
  const t = bench(); const m = t.add('motor', 0, 3, { speed: 30 }); const g = t.add('geneva', 0, 3, { steps: 4 }); const sim = t.sim(); const out = []; for (let i = 0; i < 240; i++) { sim.step(1 / 60); out.push(body(sim, g, 'out').a); }
  const moving = out.slice(1).filter((a, i) => Math.abs(a - out[i]) > 0.003).length; assert.ok(moving > 20 && moving < 100, `moves only part of the time: ${moving}`); near(Math.abs(out.at(-1)), Math.PI, 0.1, 'two turns in, half a turn out'); assert.ok(m);
});

test('a clutch drives its second side when engaged, and lets go when tapped', () => {
  const t = bench(); const motor = t.add('motor', -2.3, 3, { speed: 30 }); const c = t.add('clutch', 0, 3); const far = t.add('pulley', 2.5, 3); t.join('belt', motor, 'wheel', c, 'wheel'); t.join('belt', c, 'drive', far, 'wheel');
  const sim = run(t.sim(), 3); near(speed(sim, c, 'out'), speed(sim, c), 0.1); assert.ok(Math.abs(speed(sim, far)) > 1);
  sim.poke(c.id); run(sim, 12); assert.ok(Math.abs(speed(sim, far)) < 0.4, `coasts to rest: ${speed(sim, far)}`); assert.ok(Math.abs(speed(sim, c)) > 1);
});

test('a pendulum clock ticks to its own beat', () => {
  const t = bench(); const c = t.add('escapement', 0, 3, { period: 1 }); const sim = run(t.sim(), 10);
  const ticks = count(sim, t.doc, 'escapement', 'tick'); assert.ok(ticks >= 19 && ticks <= 22, `${ticks}`); near(Math.abs(body(sim, c).a), 20 * (Math.PI * 2 / 15), 0.9);
});

test('water, wind, a spring and a hand all turn things', () => {
  const t = bench(); const water = t.add('waterwheel', -4, 3, { flow: 1 }); const wind = t.add('windmill', 0, 3); const spring = t.add('clockwork', 3, 3, { turns: 4, speed: 60 }); const crank = t.add('handcrank', 5, 3);
  const sim = run(t.sim(), 3); assert.ok(speed(sim, water) < -0.5); assert.ok(speed(sim, wind) > 0.5); assert.ok(speed(sim, spring) > 3); near(speed(sim, crank), 0, 1e-6);
  sim.poke(crank.id); run(sim, 0.2); assert.ok(Math.abs(speed(sim, crank)) > 3, 'a tap spins the crank');
  run(sim, 6); assert.ok(Math.abs(speed(sim, spring)) < 0.2, 'the spring has run down'); sim.poke(spring.id); run(sim, 1); assert.ok(speed(sim, spring) > 3, 'wound again');
  const calm = bench(); const still = calm.add('windmill', 0, 3); calm.doc.world.wind = 0; near(speed(run(calm.sim(), 2), still), 0, 1e-6);
});

test('a dynamo lights lamps through a switch, and a battery keeps one on after it stops', () => {
  const t = bench(); const m = t.add('m_motor', -4, 0.8); const d = t.add('m_dynamo', -2, 0.8); const k = t.add('switch', 0, 3); const lights = t.add('bulbs', 2, 4); const cell = t.add('battery', 2, 2, { start: 0, capacity: 8 }); const lamp = t.add('lamp', 4, 2);
  t.join('wire', d, 'out', k, 'in'); t.join('wire', k, 'out', lights, 'in'); t.join('wire', d, 'out', cell, 'in'); t.join('wire', cell, 'out', lamp, 'in');
  const sim = t.sim(); assert.equal(sim.parts.get(lamp.id).active, false, 'nothing yet');
  run(sim, 6); assert.equal(sim.parts.get(lights.id).active, true); assert.equal(sim.parts.get(lamp.id).active, true); assert.ok(sim.parts.get(cell.id).clock > 0.9);
  sim.poke(k.id); run(sim, 0.2); assert.equal(sim.parts.get(lights.id).active, false, 'the switch opens the circuit');
  sim.poke(m.id); run(sim, 4); assert.equal(sim.parts.get(lamp.id).active, true, 'on the battery'); run(sim, 20); assert.equal(sim.parts.get(lamp.id).active, false, 'until it is flat');
});

test('each workshop module makes its own thing', () => {
  for (const [type, code] of [['m_press', 1], ['m_mill', 2], ['m_saw', 3], ['m_bottler', 4]]) {
    const t = bench(); t.add('m_hopper', -6, 0.8, { interval: 1 }); t.add(type, -4, 0.8); t.add('m_belt', -2, 0.8); t.add('m_motor', 0, 0.8, { speed: 30 });
    const sim = run(t.sim(), 9); assert.ok(sim.ore.some((b) => b.active && b.stamped === code), `${type}: ${sim.ore.filter((b) => b.active).map((b) => b.stamped)}`);
  }
});

test('a bucket lift carries things up to the belt above, and a take shows it', () => {
  const t = bench(); t.add('m_hopper', -6, 0.8, { interval: 2 }); const lift = t.add('m_lift', -4, 0.8); t.add('m_motor', -2, 0.8, { speed: 40 }); t.add('m_belt', -4, 2.4); t.add('m_belt', -2, 2.4);
  const sim = t.sim(); let up = false; let carried = false; for (let i = 0; i < 900; i++) { sim.step(1 / 60); for (const b of sim.ore) if (b.active) { if (b.carry != null) carried = true; if (b.y > 2.0 && b.carry == null && b.x > -3.7) up = true; } }
  assert.ok(carried && up, `carried ${carried}, arrived ${up}`); assert.ok(count(sim, t.doc, 'm_lift', 'click') >= 2); assert.ok(lift);
});

test('a water pump fills its tank', () => { const t = bench(); t.add('m_motor', -4, 0.8, { speed: 60 }); const pump = t.add('m_pump', -2, 0.8); const sim = run(t.sim(), 8); assert.ok(sim.parts.get(pump.id).clock > 0.9); });

test('the cat looks up at a bell and purrs when tapped; decor touches nothing', () => {
  const t = bench(); const cat = t.add('cat', 0, 0.3); const bell = t.add('bell', 3, 3); const ball = t.add('ball', 0, 2); const sim = t.sim();
  sim.poke(cat.id); assert.equal(count(sim, t.doc, 'cat', 'purr'), 1); sim.poke(bell.id); assert.ok(sim.t - sim.loud < 0.1);
  run(sim, 2); near(body(sim, ball).y, 0.18, 0.01, 'the ball falls straight past the cat');
  for (const [type, def] of Object.entries(PARTS)) if (def.group === 'decor') for (const b of def.make(Object.fromEntries(def.props.map((d) => [d.k, d.def]))).bodies) assert.equal(b.solid, false, type);
});

test('the hour of the day, and what glows', () => {
  assert.deepEqual(daylight('day'), { dark: 0, gold: 0 }); assert.ok(daylight('night').dark > daylight('evening').dark);
  const noon = daylight('cycle', 27); const midnight = daylight('cycle', 27 + 75); assert.ok(noon.dark < 0.05 && midnight.dark > 0.9, `${noon.dark} ${midnight.dark}`);
  const t = bench(); t.add('lantern', 0, 2); const off = t.add('lamp', 2, 2); const sim = t.sim(); assert.equal(glows(sim).length, 1); sim.poke(off.id); assert.equal(glows(sim).length, 2);
});

test('every event worth hearing has a sound, and silence is safe without a browser', () => {
  const part = { p: { pitch: 500 } };
  for (const what of ['ring', 'whistle', 'tick', 'stamp', 'burn', 'purr', 'click', 'drop']) assert.ok(soundOf(part, what), what);
  assert.equal(soundOf(part, 'out'), null); const s = createSound(); assert.equal(s.ready, false); s.play('bell'); s.setLevel(0.2);
});

test('the workshop and the mechanism bench run for two minutes', () => {
  for (const id of ['cozy', 'bench']) {
    const doc = EXAMPLES.find((e) => e.id === id).make(); assert.deepEqual(cleanDoc(JSON.parse(JSON.stringify(doc))), doc, `${id} saves`);
    const sim = createSim(doc); assert.equal(sim.jammed.size, 0, id); run(sim, 120);
    for (const b of sim.bodies) assert.ok(Number.isFinite(b.x + b.y + b.a), `${id} ${b.id}`);
    const turning = (type) => [...sim.parts.values()].filter((P) => P.part.type === type).every((P) => Math.abs((P.bodies.shaft || P.bodies.main).w) > 0.2);
    if (id === 'cozy') { assert.ok(turning('m_engine') && turning('windmill') && turning('waterwheel') && turning('m_cogs'), 'the workshop keeps turning'); assert.ok(count(sim, doc, 'm_mill', 'stamp') > 10 && count(sim, doc, 'escapement', 'tick') > 150); assert.ok([...sim.parts.values()].filter((P) => P.part.type === 'bulbs').every((P) => P.active)); } else { assert.equal(sim.racks.length, 1); assert.ok(turning('worm') && turning('waterwheel'), 'the bench turns'); assert.ok(count(sim, doc, 'ratchet', 'click') > 5); }
  }
});

test('a take of the workshop plays back as it ran', () => { const doc = EXAMPLES.find((e) => e.id === 'cozy').make(); const take = makeTake(doc, 8, 24); const view = viewerFor(take); view.apply(take.frames.at(-1)); assert.deepEqual(view.snapshot(), take.frames.at(-1)); });
