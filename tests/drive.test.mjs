// The drive wheel on a module, and units that overlap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, run, body, near } from './helpers.mjs';
import { createSim } from '../src/sim.js';
import { addPart, snapPart, cleanDoc } from '../src/doc.js';
import { makeTake, cleanTake, plainTake } from '../src/take.js';
import { EXAMPLES } from '../src/examples.js';

test('a drive wheel can be moved and sized: belts follow it, and a bigger wheel drives faster', () => {
  const at = (p) => { const t = bench(); const m = t.add('m_motor', -4, 0.8, { speed: 20, ...p }); const far = t.add('pulley', 1, 4, { radius: 0.28 }); const l = t.join('belt', m, 'wheel', far, 'wheel'); const sim = t.sim(); const port = sim.portWorld(l.a); run(sim, 3); return { port, ratio: body(sim, far).a / body(sim, m, 'shaft').a, jam: sim.jammed.size }; };
  const plain = at({}); assert.deepEqual(plain.port.map((v) => Math.round(v * 100) / 100), [-4, 0.8]); near(plain.ratio, 1, 1e-9);
  const moved = at({ px: 0.6, py: -0.4, psize: 0.56 }); near(moved.port[0], -3.4, 1e-9); near(moved.port[1], 0.4, 1e-9); near(moved.ratio, 2, 1e-9); assert.equal(moved.jam, 0);
});

test('a loose cog clicks on to the drive wheel wherever it is, and shares the shaft through it', () => {
  const t = bench(); const m = t.add('m_motor', -4, 0.8, { speed: 20, px: 0.5, py: 0.3 }); const cog = t.add('cog', 0, 3, { teeth: 14 });
  const s = snapPart(t.doc, cog, -3.45, 1.05); assert.equal(s.note, 'shaft'); near(s.x, -3.5, 1e-9); near(s.y, 1.1, 1e-9); cog.x = s.x; cog.y = s.y;
  const sim = run(t.sim(), 2); near(body(sim, cog).a, body(sim, m, 'shaft').a, 1e-9);
});

test('a gearbox’s drive wheel turns at its output speed, and a cog on it does not jam it', () => {
  const t = bench(); const m = t.add('m_motor', -4, 0.8, { speed: 20 }); const g = t.add('m_gearbox', -2, 0.8, { ratio: '2' }); const cog = t.add('cog', -2, 0.8, { teeth: 20 });
  const sim = run(t.sim(), 2); assert.equal(sim.jammed.size, 0); near(body(sim, g, 'take').a, body(sim, g, 'out').a, 1e-9); near(body(sim, cog).a, 2 * body(sim, m, 'shaft').a, 1e-6);
});

test('units stacked over one another on different depths stay separate', () => {
  const t = bench(); const a = t.add('m_motor', -2, 0.8, { speed: 20 }); const b = addPart(t.doc, 'm_gearbox', -2, 0.8, { layer: 2 }); const c = addPart(t.doc, 'm_belt', -1.2, 1.2, { layer: 0 });
  const sim = run(t.sim(), 2); assert.equal(sim.jammed.size, 0); assert.equal(sim.couplings.length, 0);
  for (const q of [b, c]) near(body(sim, q, 'shaft').a, 0, 1e-9); assert.ok(Math.abs(body(sim, a, 'shaft').a) > 3);
});

test('casing and drive wheel settings are saved; older takes are left out rather than played wrongly', () => {
  const t = bench(); t.add('m_boiler', 0, 0.8, { px: 0.4, pbehind: true, casing: 'bare' }); t.add('m_belt', 2, 0.8, { px: 9, casing: 'brick' });
  const back = cleanDoc(JSON.parse(JSON.stringify(t.doc))); assert.deepEqual([back.parts[0].p.px, back.parts[0].p.pbehind, back.parts[0].p.casing], [0.4, true, 'bare']); assert.deepEqual([back.parts[1].p.px, back.parts[1].p.casing], [0.85, 'auto']);
  const take = makeTake(EXAMPLES.find((e) => e.id === 'grand').make(), 1, 24); assert.ok(cleanTake(JSON.parse(JSON.stringify(plainTake(take))))); const old = { ...plainTake(take) }; delete old.v; assert.equal(cleanTake(old), null);
});

test('every ready-made machine still runs without a jam', () => { for (const e of EXAMPLES) { const sim = run(createSim(e.make()), 3); assert.equal(sim.jammed.size, 0, e.id); } });
