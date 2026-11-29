// Engine modules and depth layers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, run, body, near } from './helpers.mjs';
import { createSim } from '../src/sim.js';
import { addPart, nextSlot, snapPart, cleanDoc, newDoc } from '../src/doc.js';
import { MODULES, couplings } from '../src/modules.js';
import { EXAMPLES } from '../src/examples.js';
import { makeTake, viewerFor } from '../src/take.js';

const rpm = (sim, q, key = 'shaft') => (-body(sim, q, key).w * 60) / (2 * Math.PI);
const row = (t, types, y = 0.8) => types.map((q, i) => { const [type, p] = Array.isArray(q) ? q : [q]; return t.add(type, -6 + i * 2, y, p); });
const count = (sim, doc, type, what) => sim.events.filter((e) => e.what === what && doc.parts.find((q) => q.id === e.id).type === type).length;

test('modules couple side to side and top to bottom, only on the same layer', () => {
  const t = bench(); const [a, b] = row(t, ['m_boiler', 'm_engine']); const c = t.add('m_gauges', -4, 2.4); const apart = t.add('m_whistle', 2, 0.8);
  assert.deepEqual(couplings(t.doc.parts).map((x) => [x.a.id, x.b.id, x.dir]), [[a.id, b.id, 'h'], [b.id, c.id, 'v']]);
  const sim = run(t.sim(), 3); assert.ok(sim.pressure(c.id, 'steam') > 2, 'steam climbs to the board above'); near(sim.pressure(apart.id, 'steam'), 1, 1e-6, 'apart');
  b.layer = 2; assert.equal(couplings(t.doc.parts).length, 0, 'a module on another layer is not joined');
});

test('a boiler drives a steam engine, which turns everything coupled to it; without steam it stands still', () => {
  const t = bench(); const [, engine, wheel] = row(t, ['m_boiler', ['m_engine', { speed: 30 }], 'm_belt']);
  const sim = run(t.sim(), 8); near(rpm(sim, engine), 30, 1); near(rpm(sim, wheel), 30, 1);
  const cold = bench(); const [e2] = row(cold, ['m_engine']); const s2 = run(cold.sim(), 3); near(rpm(s2, e2), 0, 0.01);
  const off = bench(); const [boiler, , far] = row(off, ['m_boiler', ['m_engine', { shaft: false }], 'm_belt']); const s3 = run(off.sim(), 6); near(rpm(s3, far), 0, 0.01, 'shaft not coupled'); assert.ok(s3.pressure(boiler.id, 'steam') > 3);
});

test('a flywheel is slow to spin up', () => {
  const at = (extra) => { const t = bench(); const parts = row(t, ['m_motor', ...extra]); const sim = run(t.sim(), 0.25); return rpm(sim, parts[0]); };
  assert.ok(at([['m_flywheel', { weight: 12 }]]) < at([]) * 0.6);
});

test('a gearbox changes the speed to its right, and can reverse it', () => {
  const t = bench(); const [motor, box_, after] = row(t, [['m_motor', { speed: 20 }], ['m_gearbox', { ratio: '4' }], 'm_gauges']);
  let sim = run(t.sim(), 4); near(rpm(sim, motor), 20, 0.5); near(rpm(sim, after), 80, 2);
  box_.p.reverse = true; box_.p.ratio = '0.5'; sim = run(createSim(t.doc), 4); near(rpm(sim, after), -10, 0.5);
});

test('stacked joints that disagree are left out of gear instead of jamming the engine', () => {
  const t = bench(); const low = row(t, [['m_motor', { speed: 20 }], 'm_belt', 'm_belt']); const high = row(t, ['m_cogs', ['m_gearbox', { ratio: '2' }], 'm_cogs'], 2.4);
  const sim = run(t.sim(), 4); assert.equal(sim.jammed.size, 0); assert.ok(sim.slips.length >= 1);
  near(rpm(sim, low[2]), 20, 0.5); near(rpm(sim, high[2]), 40, 1);
});

test('a compressor pumps the air main only while the shaft turns, and pistons run on it', () => {
  const t = bench(); const [motor, comp, bank] = row(t, ['m_motor', 'm_compressor', 'm_pistons']);
  const sim = run(t.sim(), 6); assert.ok(sim.pressure(comp.id, 'air') > 1.5); assert.ok(sim.parts.get(bank.id).clock > 5, 'pistons have moved');
  const rate = () => { const a = sim.parts.get(bank.id).clock; run(sim, 3); return sim.parts.get(bank.id).clock - a; };
  const busy = rate(); sim.poke(motor.id); run(sim, 60); assert.ok(rate() < busy * 0.3, 'and wind down once the motor stops');
});

test('whistles sound on their clock when there is steam', () => {
  const t = bench(); row(t, ['m_boiler', ['m_whistle', { interval: 2 }]]); const sim = run(t.sim(), 9); const n = count(sim, t.doc, 'm_whistle', 'whistle'); assert.ok(n >= 3 && n <= 5, `${n}`);
  const quiet = bench(); row(quiet, [['m_whistle', { interval: 2 }]]); assert.equal(count(run(quiet.sim(), 9), quiet.doc, 'm_whistle', 'whistle'), 0);
});

test('ore drops on the belt, is stamped by the press, and burns in the furnace to make steam', () => {
  const t = bench(); const [, , , furnace] = row(t, [['m_hopper', { interval: 1 }], 'm_press', 'm_belt', 'm_furnace', ['m_motor', { speed: 40 }]]);
  const sim = run(t.sim(), 30);
  assert.ok(count(sim, t.doc, 'm_press', 'stamp') >= 5, `stamped ${count(sim, t.doc, 'm_press', 'stamp')}`); assert.ok(count(sim, t.doc, 'm_furnace', 'burn') >= 5, `burned ${count(sim, t.doc, 'm_furnace', 'burn')}`); assert.ok(sim.pressure(furnace.id, 'steam') > 2);
  const still = bench(); row(still, ['m_hopper', 'm_belt']); assert.equal(count(run(still.sim(), 5), still.doc, 'm_hopper', 'drop'), 0, 'no drive, no ore');
});

test('a loose cog on a module’s shaft turns with it, and a belt takes drive to loose wheels', () => {
  const t = bench(); const [motor] = row(t, [['m_motor', { speed: 20 }]]); const cog = t.add('cog', -6, 0.8, { teeth: 30 }); const far = t.add('pulley', 0, 4, { radius: 0.28 });
  t.join('belt', motor, 'wheel', far, 'wheel'); const sim = run(t.sim(), 3); near(body(sim, cog).a, body(sim, motor, 'shaft').a, 1e-9); near(body(sim, far).a, body(sim, motor, 'shaft').a, 1e-9);
});

test('depth layers: loose things and cogs only meet others on their own layer', () => {
  const t = bench(); const under = t.add('block', 0, 1, { w: 2, h: 0.3 }); const ball = addPart(t.doc, 'ball', 0, 3, { layer: 2 });
  const m = t.add('motor', -4, 3, { teeth: 16 }); const c = addPart(t.doc, 'cog', -4 + 32 * 0.03, 3, { layer: 0, p: { teeth: 16 } });
  let sim = run(t.sim(), 2); near(body(sim, ball).y, 0.18, 0.01, 'falls past the block in front of it'); assert.equal(sim.meshes.length, 0); near(body(sim, c).a, 0, 1e-9);
  ball.layer = under.layer; c.layer = m.layer; sim = run(createSim(t.doc), 2); near(body(sim, ball).y, 1.33, 0.02, 'lands on it'); assert.equal(sim.meshes.length, 1);
});

test('layers are kept when saved, and nonsense is set to the middle', () => {
  const doc = newDoc(); addPart(doc, 'ball', 0, 1, { layer: 0 }); addPart(doc, 'ball', 1, 1); doc.parts[1].layer = 7; const back = cleanDoc(JSON.parse(JSON.stringify(doc))); assert.deepEqual(back.parts.map((q) => q.layer), [0, 1]);
});

test('tapped modules go on the end of the row, then start a new one above', () => {
  const doc = newDoc(); const placed = [];
  for (let i = 0; i < 9; i++) { const s = nextSlot(doc, placed.at(-1)?.id); placed.push(addPart(doc, 'm_belt', s.x, s.y)); }
  assert.deepEqual(placed.slice(0, 7).map((q) => [q.x, q.y]), [-6, -4, -2, 0, 2, 4, 6].map((x) => [x, 0.8])); assert.deepEqual([placed[7].x, placed[7].y, placed[8].x], [-6, 2.4, -4]);
  assert.equal(couplings(doc.parts).filter((c) => c.dir === 'v').length, 2);
});

test('a dragged module clicks on to a neighbour or stands on the floor', () => {
  const doc = newDoc(); addPart(doc, 'm_boiler', 0, 0.8); const q = addPart(doc, 'm_engine', 5, 3);
  const side = snapPart(doc, q, 2.25, 0.95); assert.deepEqual([side.x, side.y, side.note], [2, 0.8, 'coupled']);
  const top = snapPart(doc, q, 0.2, 2.2); assert.deepEqual([top.x, top.y], [0, 2.4]);
  const floor = snapPart(doc, q, -5, 1.0); assert.deepEqual([floor.x, floor.y, floor.note], [-5, 0.8, null]);
});

test('the grand engine runs for two minutes with everything working', () => {
  const doc = EXAMPLES.find((e) => e.id === 'grand').make(); const sim = createSim(doc); assert.equal(sim.jammed.size, 0);
  const engine = doc.parts.find((q) => q.type === 'm_engine'); let low = 99;
  for (let i = 0; i < 120; i++) { run(sim, 1); if (i > 10) low = Math.min(low, rpm(sim, engine)); }
  assert.ok(low > 25, `the engine keeps turning: ${low}`);
  assert.ok(count(sim, doc, 'm_whistle', 'whistle') > 20 && count(sim, doc, 'm_press', 'stamp') > 15 && count(sim, doc, 'm_furnace', 'burn') > 25);
  for (const b of sim.bodies) assert.ok(Number.isFinite(b.x + b.y + b.a), b.id);
  assert.ok(['m_boiler', 'm_engine', 'm_furnace', 'm_flywheel', 'm_gearbox', 'm_cogs', 'm_compressor', 'm_pistons', 'm_whistle', 'm_gauges', 'm_hopper', 'm_belt', 'm_press'].every((type) => type in MODULES && doc.parts.some((q) => q.type === type)), 'the engine modules are all in it');
});

test('a take of the engine shows ore and ingots again', () => {
  const doc = EXAMPLES.find((e) => e.id === 'grand').make(); const take = makeTake(doc, 14, 24); const view = viewerFor(take);
  view.apply(take.frames.at(-1)); assert.ok(view.ore.some((b) => b.active)); assert.deepEqual(view.snapshot(), take.frames.at(-1));
  assert.ok(take.frames.some((f) => { view.apply(f); return view.ore.some((b) => b.active && b.stamped); }));
});
