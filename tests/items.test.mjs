// Heaps that stay, emitters, slicing and the throttle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, run, body, near } from './helpers.mjs';
import { createSim, MAX_LOOSE } from '../src/sim.js';
import { slice, leverKnob, leverLevel, bladeFall, OBJECTS } from '../src/items.js';
import { massOf, box, circle, signedArea } from '../src/geom.js';
import { PARTS, EMITTABLE } from '../src/parts.js';
import { cleanDoc, copyParts, pasteParts } from '../src/doc.js';
import { makeTake, viewerFor, cleanTake, plainTake, newTake, recordFrame } from '../src/take.js';
import { EXAMPLES } from '../src/examples.js';

const live = (sim) => sim.bodies.filter((b) => b.dof === 'free' && b.active);
const count = (sim, doc, type, what) => sim.events.filter((e) => e.what === what && doc.parts.find((q) => q.id === e.id).type === type).length;
const area = (shapes) => massOf(shapes, 1).m;

test('a slice makes two pieces that add up to the whole, and misses leave things alone', () => {
  const crate = [box(0, 0, 0.6, 0.4)];
  const [a, b] = slice(crate, [-1, 0.05], [1, 0.05]); near(area(a) + area(b), 0.24, 1e-9); near(Math.min(area(a), area(b)), 0.09, 1e-9);
  for (const s of [...a, ...b]) assert.ok(signedArea(s.v) > 0, 'pieces stay wound the right way');
  assert.equal(slice(crate, [-1, 0.5], [1, 0.5]), null, 'a blade that passes by'); assert.equal(slice(crate, [-1, 0], [-0.5, 0]), null, 'a blade that stops short'); assert.equal(slice(crate, [-1, 0.199], [1, 0.199]), null, 'too thin a sliver');
  const halves = slice([circle(0, 0, 0.3)], [0, -1], [0, 1]); near(area(halves[0]), area(halves[1]), 1e-6);
  const axe = OBJECTS.axe.make({ size: 1, held: false }).bodies[0].shapes; const parts = slice(axe, [-1, 0], [1, 0]); near(area(parts[0]) + area(parts[1]), area(axe), 1e-9);
});

test('every object can be placed, emitted and cut', () => {
  for (const type of EMITTABLE) {
    const t = bench(); const e = t.add('emitter', 0, 5, { emits: type, every: 0.5, keep: 3, speed: 0, spread: 0 }); t.add(type, 3, 3);
    const sim = run(t.sim(), 2); const made = Object.values(sim.parts.get(e.id).bodies).filter((b) => b.spawn && b.active);
    assert.ok(made.length >= 2, `${type} emitted ${made.length}`); for (const b of live(sim)) assert.ok(Number.isFinite(b.x + b.y + b.a), type); assert.ok(PARTS[type].label);
  }
});

test('things heap up and stay: nothing is taken back, and a settled heap goes to sleep', () => {
  const t = bench(); t.add('block', -1.7, 1.5, { w: 0.2, h: 3 }); t.add('block', 1.7, 1.5, { w: 0.2, h: 3 });
  const e = t.add('emitter', 0, 6, { emits: 'ball', every: 0.15, keep: 80, speed: 0.5, spread: 1 });
  const sim = t.sim(); run(sim, 20); const mine = Object.values(sim.parts.get(e.id).bodies).filter((b) => b.spawn);
  assert.equal(mine.filter((b) => b.active).length, 80); assert.equal(count(sim, t.doc, 'emitter', 'drop'), 80, 'it stops when full');
  run(sim, 8);
  assert.ok(mine.every((b) => b.y > 0.1 && Math.abs(b.x) < 1.65), 'all still in the bin');
  assert.ok(mine.filter((b) => b.asleep).length > 70, `asleep: ${mine.filter((b) => b.asleep).length}`);
  const heights = mine.map((b) => b.y); assert.ok(Math.max(...heights) > 0.9, 'piled high');
  const t0 = performance.now(); run(sim, 5); assert.ok(performance.now() - t0 < 1500, 'a sleeping heap is cheap');
});

test('an emitter buried by its own heap waits, and blows nothing about', () => {
  const t = bench(); t.add('block', -1.1, 3.9, { w: 0.2, h: 2.6 }); t.add('block', 1.1, 3.9, { w: 0.2, h: 2.6 }); t.add('block', 0, 2.7, { w: 2.4, h: 0.2 });
  const e = t.add('emitter', 0, 5.5, { emits: 'box', every: 0.3, keep: 30, speed: 0.5, spread: 0.8 });
  const sim = t.sim(); const mine = Object.values(sim.parts.get(e.id).bodies).filter((b) => b.spawn); let fastest = 0;
  for (let i = 0; i < 600; i++) { sim.step(1 / 30); for (const b of mine) if (b.active) fastest = Math.max(fastest, Math.hypot(b.vx, b.vy)); }
  const made = mine.filter((b) => b.active);
  assert.ok(made.length >= 8 && made.length < 16, `it stopped when the bin was full: ${made.length}`); assert.ok(fastest < 8, `nothing thrown: ${fastest}`);
  assert.ok(made.every((b) => Math.abs(b.x) < 1.05 && b.y > 2.8), 'all still in the bin');
});

test('by default things pile up under the mouth instead of rolling away', () => {
  const spread = (land) => { const t = bench(); const e = t.add('emitter', 0, 6, { emits: 'ball', every: 0.3, keep: 80, ...(land ? { land } : {}) }); const sim = run(t.sim(), 40); const mine = Object.values(sim.parts.get(e.id).bodies).filter((b) => b.spawn && b.active); assert.equal(mine.length, 80); return { far: mine.reduce((s, b) => s + Math.abs(b.x), 0) / mine.length, top: Math.max(...mine.map((b) => b.y)) }; };
  const heap = spread(); const free = spread('free'); assert.ok(heap.far < free.far * 0.8, `${heap.far} against ${free.far}`); assert.ok(heap.top > 0.8, `a mound: ${heap.top}`);
});

test('an emitter saved with the old limits gets the new ones, and chosen ones are kept', () => {
  const t = bench(); t.add('emitter', 0, 5); t.add('emitter', 3, 5); const raw = JSON.parse(JSON.stringify(t.doc));
  Object.assign(raw.parts[0].p, { keep: 60, speed: 1.5, spread: 0.3 }); delete raw.parts[0].p.land; Object.assign(raw.parts[1].p, { keep: 25, speed: 4, spread: 0.3 }); delete raw.parts[1].p.land;
  const [a, b] = cleanDoc(raw).parts; assert.deepEqual([a.p.keep, a.p.speed, a.p.spread, a.p.land], [150, 0.8, 0.5, 'heap']); assert.deepEqual([b.p.keep, b.p.speed], [25, 4]);
});

test('a sleeping heap wakes and falls when its floor slides away', () => {
  const t = bench(); t.add('block', -1.1, 3.5, { w: 0.2, h: 1.8 }); t.add('block', 1.1, 3.5, { w: 0.2, h: 1.8 }); const gate = t.add('gate', 0, 2.8, { length: 2.2 });
  const e = t.add('emitter', 0, 5.5, { emits: 'box', every: 0.3, keep: 14, speed: 0.5, spread: 0.8 });
  const sim = run(t.sim(), 12); const mine = Object.values(sim.parts.get(e.id).bodies).filter((b) => b.spawn && b.active);
  assert.ok(mine.length >= 10 && mine.some((b) => b.asleep) && mine.every((b) => b.y > 2.8), 'resting on the gate');
  sim.poke(gate.id); run(sim, 4); assert.ok(mine.filter((b) => b.y < 1.5).length >= 10, `fell: ${mine.filter((b) => b.y < 1.5).length}`);
});

test('an emitter set to reuse keeps pouring; one with a blocked mouth waits; there is a limit to everything', () => {
  const t = bench(); const e = t.add('emitter', 0, 4, { emits: 'ball', every: 0.3, keep: 4, full: 'reuse' }); const sim = run(t.sim(), 4); assert.ok(count(sim, t.doc, 'emitter', 'drop') > 8); assert.ok(e);
  const c = bench(); c.add('emitter', 0, 4, { emits: 'box', every: 0.2, keep: 10, speed: 0, spread: 0 }); c.add('block', 0, 3, { w: 1, h: 0.1 }); c.add('block', -0.42, 3.8, { w: 0.1, h: 1.6 }); c.add('block', 0.42, 3.8, { w: 0.1, h: 1.6 }); const s2 = run(c.sim(), 4); assert.ok(count(s2, c.doc, 'emitter', 'drop') < 10);
  const many = bench(); for (let i = 0; i < 4; i++) many.add('emitter', -5 + i * 3, 7, { emits: 'triangle', every: 0.15, keep: 200, spread: 1 }); const s3 = run(many.sim(), 22); assert.ok(live(s3).length <= MAX_LOOSE);
});

test('a slicing wire, a saw, knives, a guillotine and the chopper module all cut', () => {
  const wire = bench(); wire.add('wire', 0, 2, { length: 2 }); const c = wire.add('box', 0.2, 4, { w: 0.6, h: 0.6 }); let sim = run(wire.sim(), 2);
  assert.equal(body(sim, c).active, false, 'the crate is gone'); assert.equal(live(sim).filter((b) => b.dynamic).length, 2); near(live(sim).reduce((s, b) => s + b.mass, 0), 0.36 * 1.6, 0.01, 'nothing lost');
  const saw = bench(); saw.add('saw', 0, 2.5, { radius: 0.8 }, 0); saw.add('stone', 0, 4); sim = run(saw.sim(), 2); assert.ok(count(sim, saw.doc, 'saw', 'chop') >= 1);
  const off = bench(); const idle = off.add('saw', 0, 2.5, { radius: 0.8, motor: false }); off.add('stone', 0, 4); sim = run(off.sim(), 2); assert.equal(count(sim, off.doc, 'saw', 'chop'), 0, 'a still saw does not cut'); assert.ok(idle);
  const knives = bench(); knives.add('chopper', 0, 2.5, { radius: 0.8 }); knives.add('cheese', 0.3, 4.5, { size: 1.6 }); sim = run(knives.sim(), 3); assert.ok(count(sim, knives.doc, 'chopper', 'chop') >= 1);
  const drop = bench(); drop.add('guillotine', 0, 0, { drop: 1.4, every: 1.5 }); const log = drop.add('board', 0.1, 0.07); sim = run(drop.sim(), 3); assert.equal(body(sim, log).active, false); assert.ok(count(sim, drop.doc, 'guillotine', 'chop') >= 1);
  const line = bench(); line.add('m_hopper', -4, 0.8, { interval: 1 }); line.add('m_chopper', -2, 0.8); line.add('m_belt', 0, 0.8); line.add('m_motor', 2, 0.8, { speed: 30 }); sim = run(line.sim(), 12); assert.ok(count(sim, line.doc, 'm_chopper', 'chop') >= 2, 'ore is chopped');
});

test('pieces can be cut again but never to dust, and a switched off wire cuts nothing', () => {
  const t = bench(); t.add('wire', 0, 4, { length: 2 }); t.add('wire', 0.05, 2.6, { length: 2 }, 80); t.add('wire', 0, 1.4, { length: 2 }, -6); t.add('box', 0.1, 5.5, { w: 0.5, h: 0.5 });
  const sim = run(t.sim(), 3); const pieces = live(sim); assert.ok(pieces.length >= 3, `${pieces.length}`); for (const b of pieces) assert.ok(b.mass / b.density >= 0.0108, 'no dust');
  const off = bench(); const w = off.add('wire', 0, 2, { length: 2 }); const c = off.add('box', 0, 4); const s2 = off.sim(); s2.poke(w.id); run(s2, 2); assert.equal(body(s2, c).active, true);
});

test('a throttle lever speeds up, slows down and stops what it is wired to', () => {
  near(leverLevel(...leverKnob(0.2)), 0.2, 1e-9); assert.ok(leverKnob(0)[0] < 0 && leverKnob(1)[0] > 0);
  const t = bench(); const lever = t.add('throttle', -4, 1, { level: 0.5, max: 2 }); const e = t.add('emitter', 0, 6, { emits: 'ball', every: 1, keep: 100 }); const motor = t.add('motor', 3, 3, { speed: 20 }); t.join('wire', lever, 'out', e, 'in'); t.join('wire', lever, 'out', motor, 'in');
  const rate = (level) => { const sim = t.sim(); sim.setLever(lever.id, level); run(sim, 10); return { drops: count(sim, t.doc, 'emitter', 'drop'), speed: body(sim, motor).w }; };
  const stop = rate(0); const half = rate(0.5); const full = rate(1);
  assert.equal(stop.drops, 0); near(stop.speed, 0, 0.05); assert.ok(half.drops >= 8 && half.drops <= 11, `${half.drops}`); assert.ok(full.drops > half.drops * 1.6, `${full.drops}`); near(full.speed, half.speed * 2, 0.1);
});

test('the guillotine drops once for each pulse when wired', () => {
  assert.equal(bladeFall(0), 0); near(bladeFall(0.25), 1, 1e-9); assert.ok(bladeFall(0.1) > 0 && bladeFall(0.6) < 1);
  const t = bench(); const g = t.add('guillotine', 0, 0); const k = t.add('button', -3, 3, { mode: 'hold' }); t.join('wire', k, 'out', g, 'in'); const sim = run(t.sim(), 3); near(sim.parts.get(g.id).clock, 0, 1e-9); sim.poke(k.id); run(sim, 0.2); assert.ok(sim.parts.get(g.id).clock > 0); run(sim, 2); near(sim.parts.get(g.id).clock, 0, 1e-9);
});

test('an emitter can copy a thing exactly, and that is saved and pasted with it', () => {
  const t = bench(); const crate = t.add('box', 3, 3, { w: 0.9, h: 0.2, material: 'steel' }); crate.color = '#7a5fb5';
  const e = t.add('emitter', 0, 5, { keep: 3, every: 0.5 }); e.tpl = { type: 'box', p: crate.p, color: crate.color };
  const sim = run(t.sim(), 1); const made = Object.values(sim.parts.get(e.id).bodies).find((b) => b.spawn && b.active); assert.equal(made.item.color, '#7a5fb5'); near(made.mass, 0.18 * 6, 1e-6);
  const back = cleanDoc(JSON.parse(JSON.stringify(t.doc))); assert.deepEqual(back.parts[1].tpl, { type: 'box', p: { ...crate.p, held: false }, color: '#7a5fb5' });
  assert.equal(pasteParts(t.doc, copyParts(t.doc, [e.id]))[0].tpl.color, '#7a5fb5');
  back.parts[1].tpl = { type: 'm_boiler' }; assert.equal(cleanDoc(back).parts[1].tpl, undefined);
});

test('sweeping clears what was made and sliced', () => { const t = bench(); t.add('wire', 0, 2, { length: 2 }); t.add('box', 0, 4); t.add('emitter', 3, 5, { keep: 5, every: 0.3 }); const sim = run(t.sim(), 3); assert.ok(live(sim).length >= 4); sim.sweep(); assert.equal(live(sim).length, 0); run(sim, 1); assert.ok(live(sim).length > 0, 'and the emitter starts again'); });

test('a take with sliced pieces plays back exactly, also recorded live and after saving', () => {
  const doc = EXAMPLES.find((e) => e.id === 'yard').make(); const take = makeTake(doc, 8, 24); assert.ok(take.born.length >= 6, `${take.born.length} pieces`);
  const sim = createSim(doc); const rec = newTake(doc, 24, sim); for (let i = 1; i < take.frames.length; i++) { sim.step(1 / 24); recordFrame(rec, sim); } assert.deepEqual(rec.frames.at(-1), take.frames.at(-1)); assert.equal(rec.born.length, take.born.length);
  const back = cleanTake(JSON.parse(JSON.stringify(plainTake(take)))); const view = viewerFor(back);
  for (const i of [take.frames.length - 1, 30, 100]) { view.apply(back.frames[i]); assert.deepEqual(view.snapshot(), take.frames[i], `frame ${i}`); }
});

test('the chopping yard runs on without trouble, cutting all the way', () => {
  const doc = EXAMPLES.find((e) => e.id === 'yard').make(); const sim = createSim(doc); const t0 = performance.now(); run(sim, 45); const ms = (performance.now() - t0) / 2700;
  for (const b of sim.bodies) assert.ok(Number.isFinite(b.x + b.y + b.a), b.id);
  for (const type of ['wire', 'saw', 'chopper', 'guillotine']) assert.ok(count(sim, doc, type, 'chop') >= 3, `${type}: ${count(sim, doc, type, 'chop')}`);
  assert.ok(ms < 20, `${ms.toFixed(2)} ms a frame`);
});
