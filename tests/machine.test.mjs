// Air, signals, the document, takes and the ready-made machines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, run, body, near } from './helpers.mjs';
import { createSim } from '../src/sim.js';
import { newDoc, addPart, addLink, removeParts, copyParts, pasteParts, snapPart, cleanDoc, autoLink } from '../src/doc.js';
import { EXAMPLES } from '../src/examples.js';
import { makeTake, cleanTake, viewerFor, newTake, recordFrame } from '../src/take.js';
import { History } from '../src/history.js';

const times = (sim, doc, type, what) => sim.events.filter((e) => e.what === what && doc.parts.find((q) => q.id === e.id).type === type).length;

test('a valve lets tank air into a piston, which pushes out; shut, it vents and the spring brings it home', () => {
  const t = bench(); const tank = t.add('tank', -3, 2, { charge: 4 }); const valve = t.add('valve', -1.5, 2); const piston = t.add('piston', 0.5, 1);
  t.join('pipe', tank, 'b', valve, 'in_'); t.join('pipe', valve, 'out_', piston, 'a');
  const sim = run(t.sim(), 1); near(body(sim, piston).s, 0, 1e-6, 'shut');
  sim.poke(valve.id); run(sim, 1); near(body(sim, piston).s, 0.8, 0.01, 'open'); assert.ok(sim.pressure(tank.id) < 4, 'air was used');
  sim.poke(valve.id); run(sim, 2); near(body(sim, piston).s, 0, 0.01, 'vented');
});

test('a compressor fills a tank up to its top pressure, and only while switched on', () => {
  const t = bench(); const c = t.add('compressor', -3, 0.3, { rate: 3, max: 3 }); const tank = t.add('tank', 0, 2);
  t.join('pipe', c, 'a', tank, 'a'); const sim = t.sim(); sim.poke(c.id); run(sim, 1); near(sim.pressure(tank.id), 1, 1e-6, 'off');
  sim.poke(c.id); run(sim, 4); near(sim.pressure(tank.id), 3, 0.05, 'full');
});

test('a weight on a bellows pumps air into a tank, and the air does not come back', () => {
  const t = bench(); const b = t.add('bellows', 0, 0); const w = t.add('weight', 0, 1.2, { mass: 5 }); const tank = t.add('tank', 2, 1);
  t.join('pipe', b, 'a', tank, 'a'); const sim = run(t.sim(), 2);
  assert.ok(body(sim, b).s > 0.3 && sim.pressure(tank.id) > 1.2, `${body(sim, b).s} ${sim.pressure(tank.id)}`);
  removeParts(t.doc, []); assert.ok(body(sim, w).y < 0.7);
});

test('an air jet holds a cork ball up, without flinging it away', () => {
  const t = bench(); const c = t.add('compressor', 3, 0.3, { rate: 3, max: 4 }); const jet = t.add('nozzle', 0, 0.9, { force: 5, reach: 3.6 }, 90); t.add('block', -0.5, 3.4, { w: 0.1, h: 3.4 }); t.add('block', 0.5, 3.4, { w: 0.1, h: 3.4 });
  const ball = t.add('ball', 0, 2.6, { radius: 0.26, material: 'cork' }); t.join('pipe', c, 'a', jet, 'a');
  const sim = run(t.sim(), 8); assert.ok(body(sim, ball).y > 2.2 && body(sim, ball).y < 5, `hovering at ${body(sim, ball).y}`);
});

test('a pad opens a gate after the wire’s delay, and the ball falls through to ring a bell that releases a hammer', () => {
  const t = bench(); const gate = t.add('gate', 0, 3); const ball = t.add('ball', 0, 3.3); const pad = t.add('pad', 3, 0.05); t.add('ball', 3, 1);
  t.join('wire', pad, 'out', gate, 'in', { p: { delay: 1 } }); const bell = t.add('bell', 0, 0.8); const hammer = t.add('hammer', 4.8, 3, { held: true }, 90); t.join('wire', bell, 'out', hammer, 'in');
  const sim = run(t.sim(), 1); near(body(sim, ball).y, 3.24, 0.05, 'held up'); near(body(sim, hammer).a, Math.PI / 2, 1e-9, 'cocked');
  run(sim, 2.5); assert.ok(body(sim, ball).y < 2); assert.ok(times(sim, t.doc, 'bell', 'ring') >= 1); assert.equal(times(sim, t.doc, 'hammer', 'release'), 1);
  const open = sim.events.find((e) => e.id === gate.id && e.what === 'on').t; const pressed = sim.events.find((e) => e.id === pad.id && e.what === 'out').t; near(open - pressed, 1, 0.02, 'delay');
});

test('buttons latch, toggle or hold, as set', () => {
  for (const [mode, after1, after2] of [['latch', true, true], ['toggle', true, false], ['hold', false, false]]) {
    const t = bench(); const b = t.add('button', 0, 2, { mode }); const lamp = t.add('lamp', 2, 2); t.join('wire', b, 'out', lamp, 'in');
    const sim = t.sim(); sim.poke(b.id); run(sim, 1); assert.equal(sim.parts.get(lamp.id).active, after1, `${mode} once`); sim.poke(b.id); run(sim, 1); assert.equal(sim.parts.get(lamp.id).active, after2, `${mode} twice`);
  }
});

test('a wire can stop a motor, flip it, or latch it', () => {
  const t = bench(); const b = t.add('button', -4, 2, { mode: 'hold' }); const off = t.add('motor', -2, 3, { when: 'off' }); const on = t.add('motor', 0, 3, { when: 'on' }); const latch = t.add('motor', 2, 3, { when: 'latch' });
  for (const m of [off, on, latch]) t.join('wire', b, 'out', m, 'in');
  const sim = run(t.sim(), 0.2); const active = () => [off, on, latch].map((m) => sim.parts.get(m.id).active);
  assert.deepEqual(active(), [true, false, false]); sim.poke(b.id); run(sim, 0.1); assert.deepEqual(active(), [false, true, true]); run(sim, 1); assert.deepEqual(active(), [true, false, true]);
});

test('a ball dropper drops on its clock and brings the oldest ball back when all are out', () => {
  const t = bench(); const f = t.add('feeder', 0, 4, { interval: 0.5, count: 3, full: 'reuse' }); const sim = run(t.sim(), 4);
  assert.equal(times(sim, t.doc, 'feeder', 'drop'), 8); assert.equal(Object.values(sim.parts.get(f.id).bodies).filter((b) => b.spawn && b.active).length, 3);
});

test('connections only join ports that suit them', () => {
  const t = bench(); const motor = t.add('motor', 0, 3); const pulley = t.add('pulley', 2, 3); const tank = t.add('tank', -3, 2); const lamp = t.add('lamp', 0, 1); const button = t.add('button', 2, 1);
  const join = (type, a, ap, b, bp) => addLink(t.doc, type, { part: a.id, port: ap }, { part: b.id, port: bp });
  assert.equal(join('auto', motor, 'wheel', pulley, 'wheel').link.type, 'belt');
  assert.ok(join('belt', pulley, 'wheel', motor, 'wheel').error, 'no second belt between the same two');
  assert.ok(join('pipe', motor, 'wheel', tank, 'a').error);
  const wire = join('auto', lamp, 'in', button, 'out').link; assert.equal(wire.type, 'wire'); assert.equal(wire.a.part, button.id, 'a wire runs from the signal');
  assert.ok(join('auto', tank, 'a', tank, 'b').error, 'not to itself');
  assert.equal(autoLink('point', 'point', 'pin', 'head'), 'rod'); assert.equal(autoLink('point', 'point', 'hook', 'peg'), 'rope'); assert.equal(autoLink('air', 'out'), null);
});

test('removing a part takes its connections; copying keeps those among the copied', () => {
  const t = bench(); const a = t.add('motor', 0, 3); const b = t.add('pulley', 2, 3); const c = t.add('pulley', 4, 3);
  t.join('belt', a, 'wheel', b, 'wheel'); t.join('belt', b, 'wheel', c, 'wheel');
  const made = pasteParts(t.doc, copyParts(t.doc, [a.id, b.id]), 0, 2); assert.equal(made.length, 2); assert.equal(t.doc.links.length, 3); assert.equal(new Set(t.doc.parts.map((q) => q.id)).size, 5);
  removeParts(t.doc, [b.id]); assert.equal(t.doc.links.length, 1);
});

test('turning a crank pin to nothing drops the rod on it', () => {
  const t = bench(); const m = t.add('motor', 0, 3, { pin: 0.5 }); const s = t.add('slider', 1.5, 3); t.join('rod', m, 'pin', s, 'head');
  const copy = cleanDoc({ ...t.doc, parts: t.doc.parts.map((q) => (q.id === m.id ? { ...q, p: { ...q.p, pin: 0 } } : q)) }); assert.equal(copy.links.length, 0);
});

test('a dragged cog clicks into mesh or onto a shaft', () => {
  const t = bench(); t.add('cog', 0, 3, { teeth: 16 }); const q = t.add('cog', 3, 3, { teeth: 10 });
  const mesh = snapPart(t.doc, q, 0.85, 3.02); assert.equal(mesh.note, 'mesh'); near(Math.hypot(mesh.x, mesh.y - 3), 26 * 0.03, 1e-9);
  const shaft = snapPart(t.doc, q, 0.05, 3.03); assert.equal(shaft.note, 'shaft'); near(shaft.x, 0, 1e-9);
  assert.deepEqual(snapPart(t.doc, q, 2.13, 3.12, { grid: 0.25 }), { x: 2.25, y: 3, note: null });
});

test('saved machines come back the same, and rubbish is refused or cleaned', () => {
  for (const e of EXAMPLES) { const doc = e.make(); assert.deepEqual(cleanDoc(JSON.parse(JSON.stringify(doc))), doc, e.id); }
  assert.equal(cleanDoc(null), null); assert.equal(cleanDoc({ format: 'vehicle-base' }), null);
  const bad = cleanDoc({ format: 'machine-base', parts: [{ id: 'p1', type: 'ball', x: 'a', y: 1e9, p: { radius: 99, material: 'cheese' } }, { id: 'p1', type: 'cog' }, { id: 'p2', type: 'rocket' }], links: [{ id: 'l1', type: 'belt', a: { part: 'p1', port: 'wheel' }, b: { part: 'zz', port: 'wheel' } }], ink: [{ pts: 'no' }] });
  assert.equal(bad.parts.length, 1); assert.equal(bad.parts[0].p.radius, 0.8); assert.equal(bad.parts[0].p.material, 'wood'); assert.equal(bad.parts[0].x, 0); assert.equal(bad.links.length, 0); assert.equal(bad.ink.length, 0);
});

test('a take plays back what happened, frame for frame, also after saving', () => {
  const doc = EXAMPLES.find((e) => e.id === 'chain').make(); const take = makeTake(doc, 3, 24); assert.equal(take.frames.length, 72); assert.ok(take.events.some((e) => e.what === 'on'));
  const live = createSim(doc); const rec = newTake(doc, 24, live); for (let i = 1; i < 72; i++) { live.step(1 / 24); recordFrame(rec, live); }
  assert.deepEqual(rec.frames, take.frames, 'recording live and at once agree'); assert.deepEqual(rec.events, take.events);
  const back = cleanTake(JSON.parse(JSON.stringify(take))); const view = viewerFor(back);
  for (const i of [0, 40, 71, 5]) { view.apply(back.frames[i]); assert.deepEqual(view.snapshot(), take.frames[i]); }
  assert.equal(cleanTake({ doc, frames: [{ t: 0, m: [1], air: [], parts: [], w: [] }] }), null);
});

test('the chain reaction runs all the way to the winch', () => {
  const doc = EXAMPLES.find((e) => e.id === 'chain').make(); const sim = run(createSim(doc), 14);
  const first = (type, what) => sim.events.find((e) => e.what === what && doc.parts.find((q) => q.id === e.id).type === type)?.t;
  const order = [first('button', 'out'), first('gate', 'on'), first('pad', 'out'), first('valve', 'on'), first('hammer', 'release'), first('bell', 'ring'), first('lamp', 'on'), first('motor', 'on')];
  order.forEach((v, i) => assert.ok(v != null && (i === 0 || v >= order[i - 1]), `step ${i}: ${order}`));
  const bucket = doc.parts.find((q) => q.type === 'weight'); assert.ok(sim.parts.get(bucket.id).bodies.main.y > 0.8, 'the winch raised the weight');
});

test('the other ready-made machines keep working', () => {
  const go = (id, s = 16) => { const doc = EXAMPLES.find((e) => e.id === id).make(); const sim = createSim(doc); assert.equal(sim.jammed.size, 0, id); return { doc, sim: run(sim, s) }; };
  const cogs = go('cogs'); assert.ok(times(cogs.sim, cogs.doc, 'bell', 'ring') >= 8); assert.ok(Math.abs(cogs.sim.parts.get(cogs.doc.parts.find((q) => q.type === 'paddle').id).bodies.main.a) > 3, 'balls turn the paddle wheel');
  const air = go('air'); assert.ok(times(air.sim, air.doc, 'sensor', 'out') >= 4, 'pistons bat balls through the beams'); assert.ok(times(air.sim, air.doc, 'whistle', 'whistle') >= 4);
  const doc = EXAMPLES.find((e) => e.id === 'pulleys').make(); const sim = createSim(doc); const lever = doc.parts.find((q) => q.type === 'lever'); let lo = 0; let hi = 0;
  for (let i = 0; i < 960; i++) { sim.step(1 / 60); const a = sim.parts.get(lever.id).bodies.main.a; lo = Math.min(lo, a); hi = Math.max(hi, a); }
  assert.ok(lo < -0.2 && hi > 0.2, `the seesaw tips both ways ${lo} ${hi}`);
  for (const p of doc.parts.filter((q) => q.type === 'paddle')) assert.ok(Math.abs(sim.parts.get(p.id).bodies.main.a) > 3);
});

test('undo steps back and forward', () => { const h = new History({ gap: 0 }); h.reset('a'); h.record('b', 1); h.record('c', 2); assert.equal(h.undo(), 'b'); assert.equal(h.redo(), 'c'); });
