// Auto connect.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, run, body, near } from './helpers.mjs';
import { createSim } from '../src/sim.js';
import { autoConnect, removeAuto, pairKey, AUTO_DEFAULTS } from '../src/network.js';
import { cleanDoc, newDoc } from '../src/doc.js';
import { EXAMPLES } from '../src/examples.js';

const types = (doc) => doc.links.map((l) => l.type).sort();

test('separate machines are joined by belts and pipes, and then run', () => {
  const t = bench(); t.add('m_boiler', -6, 0.8); t.add('m_engine', -4, 0.8); const far = t.add('m_compressor', 0, 2.4); const bank = t.add('m_pistons', 3, 0.8); const wheel = t.add('pulley', -1, 4);
  assert.equal(createSim(t.doc).trains.filter((q) => q.motors.length).length >= 1, true);
  const r = autoConnect(t.doc); assert.ok(r.total >= 5, JSON.stringify(t.doc.links.map(pairKey)));
  assert.ok(t.doc.links.every((l) => l.auto)); assert.equal(t.doc.links.filter((l) => l.type === 'belt').length, 3, 'one belt for each thing without drive, and no loops');
  const sim = run(t.sim(), 8); assert.equal(sim.jammed.size, 0);
  for (const q of [far, bank]) assert.ok(Math.abs(body(sim, q, 'shaft').w) > 1, `${q.type} turns`); assert.ok(Math.abs(body(sim, wheel).w) > 1);
  assert.ok(sim.pressure(far.id, 'steam') > 2.5, 'steam arrived'); assert.ok(sim.pressure(bank.id, 'air') > 1.2, 'air arrived');
});

test('running it again changes nothing, and keeps each connection as it was', () => {
  const t = bench(); t.add('m_motor', -4, 0.8); t.add('m_belt', 1, 0.8); autoConnect(t.doc); const first = structuredClone(t.doc.links);
  const again = autoConnect(t.doc); assert.equal(again.added, 0); assert.deepEqual(t.doc.links, first);
});

test('it leaves joined things alone, keeps to its reach, and honours what you removed or switched off', () => {
  const t = bench(); t.add('m_motor', -4, 0.8); t.add('m_belt', -2, 0.8); autoConnect(t.doc); assert.equal(t.doc.links.length, 0, 'touching modules need nothing');
  const lone = t.add('pulley', 5, 5); t.doc.auto.reach = 3; autoConnect(t.doc); assert.equal(t.doc.links.length, 0, 'out of reach');
  t.doc.auto.reach = 15; autoConnect(t.doc); assert.deepEqual(types(t.doc), ['belt']);
  t.doc.blocked.push(pairKey(t.doc.links[0])); autoConnect(t.doc); assert.ok(t.doc.links.every((l) => !t.doc.blocked.includes(pairKey(l))), 'it finds another way');
  t.doc.auto.drive = false; autoConnect(t.doc); assert.equal(t.doc.links.length, 0); assert.ok(lone);
});

test('hand-made connections are never touched', () => {
  const t = bench(); const m = t.add('motor', -4, 3); const a = t.add('pulley', 0, 3); const b = t.add('pulley', 3, 3); const mine = t.join('belt', m, 'wheel', b, 'wheel');
  autoConnect(t.doc); assert.equal(t.doc.links.filter((l) => !l.auto).length, 1); assert.equal(t.doc.links[0].id, mine.id); assert.equal(t.doc.links.length, 2);
  assert.equal(removeAuto(t.doc), 1); assert.deepEqual(t.doc.links, [mine]); assert.ok(a);
});

test('nothing powered means no belts; signals only when asked for', () => {
  const t = bench(); t.add('pulley', -2, 3); t.add('pulley', 2, 3); t.add('button', 0, 1); const lamp = t.add('lamp', 1, 1);
  autoConnect(t.doc); assert.equal(t.doc.links.length, 0);
  t.doc.auto.signals = true; autoConnect(t.doc); assert.deepEqual(types(t.doc), ['wire']); assert.equal(t.doc.links[0].b.part, lamp.id);
});

test('loose air parts take the air main, or steam when there is no air', () => {
  const steam = bench(); steam.add('m_boiler', -4, 0.8); const p = steam.add('piston', 0, 3); autoConnect(steam.doc); assert.equal(steam.doc.links[0].type, 'pipe'); assert.ok([steam.doc.links[0].a.port, steam.doc.links[0].b.port].some((q) => q.startsWith('steam')));
  const sim = run(steam.sim(), 4); near(body(sim, p).s, p.p.travel, 0.05, 'steam pushes the piston out');
  const air = bench(); air.add('m_boiler', -4, 0.8); air.add('compressor', 2, 0.3); const w = air.add('whistle', 0, 3); autoConnect(air.doc); const l = air.doc.links.find((q) => q.a.part === w.id || q.b.part === w.id); assert.ok(![l.a.port, l.b.port].some((q) => q.startsWith('steam')));
});

test('auto connect settings are saved, and it never jams the ready-made machines', () => {
  const doc = newDoc(); assert.deepEqual(doc.auto, { ...AUTO_DEFAULTS }); doc.auto.on = true; doc.blocked = ['p1.wheel|p2.wheel']; const back = cleanDoc(JSON.parse(JSON.stringify(doc))); assert.deepEqual([back.auto, back.blocked], [doc.auto, doc.blocked]);
  for (const e of EXAMPLES) { const d = e.make(); d.auto.signals = true; autoConnect(d); const sim = run(createSim(d), 3); assert.equal(sim.jammed.size, 0, e.id); }
});
