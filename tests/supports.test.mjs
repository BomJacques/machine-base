// What holds the machines up: scaffolding, wall brackets and hangers that fit themselves to the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newDoc, addPart, cleanDoc } from '../src/doc.js';
import { planSupports, footprint, supportable } from '../src/supports.js';
import { EXAMPLES } from '../src/examples.js';

const LOOK = { support: 'auto', supportStyle: 'mixed', supportLoose: false };
const build = (...rows) => { const doc = newDoc(); const parts = rows.map(([type, x, y, over]) => addPart(doc, type, x, y, over)); return { doc, parts }; };
const plan = (doc, look = {}) => planSupports(doc.parts, doc.world, { ...LOOK, ...look });

test('a machine on the floor needs nothing, and so does one standing on it', () => {
  const { doc } = build(['m_engine', 0, 0.8], ['m_cogs', 0, 2.4]);
  assert.equal(plan(doc).length, 0);
});

test('a machine in the air gets a scaffold down to the floor that grows with height', () => {
  const low = plan(build(['m_cogs', 0, 2]).doc)[0]; const high = plan(build(['m_cogs', 0, 4.8]).doc)[0];
  assert.equal(low.mode, 'scaffold');
  assert.ok(low.legs.length >= 2); assert.ok(low.legs.every((l) => l.foot === 0 && Math.abs(l.top - 1.2) < 1e-9));
  assert.ok(high.bays.length > low.bays.length, 'a taller one has more bays');
  assert.ok(high.platforms.length > low.platforms.length, 'and platforms');
  assert.ok(high.thick > low.thick, 'and heavier timber');
});

test('a wider machine gets more legs and neighbours share one structure', () => {
  const one = plan(build(['m_cogs', 0, 2.4]).doc);
  const three = plan(build(['m_cogs', -2, 2.4], ['m_engine', 0, 2.4], ['m_flywheel', 2, 2.4]).doc);
  assert.equal(three.length, 1); assert.equal(three[0].units.length, 3);
  assert.ok(three[0].legs.length > one[0].legs.length);
});

test('legs stop on whatever is underneath', () => {
  const { doc } = build(['m_engine', 0, 0.8], ['m_cogs', 0, 3.4]);
  const [s] = plan(doc);
  assert.ok(s.legs.every((l) => Math.abs(l.foot - 1.6) < 1e-9), 'they stand on the machine below, not through it');
});

test('what is stacked on a supported machine adds to the load and is not supported twice', () => {
  const [s, ...rest] = plan(build(['m_cogs', 0, 2.4], ['m_cogs', 0, 4], ['m_cogs', 0, 5.6]).doc);
  assert.equal(rest.length, 0); assert.equal(s.load, 3);
});

test('machines on different depth layers do not hold each other up', () => {
  const { doc } = build(['m_engine', 0, 0.8, { layer: 0 }], ['m_cogs', 0, 2.4, { layer: 2 }]);
  const [s] = plan(doc);
  assert.equal(s.layer, 2); assert.ok(s.legs.every((l) => l.foot === 0));
});

test('automatic picks the wall beside it, the roof above it, or the floor', () => {
  const wall = plan(build(['m_cogs', -5.8, 3]).doc)[0];
  assert.equal(wall.mode, 'wall'); assert.equal(wall.side, -1); assert.equal(wall.beam.from, -7); assert.ok(wall.anchors.length >= 1);
  assert.equal(plan(build(['m_cogs', 5.8, 3]).doc)[0].side, 1);
  const hung = plan(build(['m_cogs', 0, 6]).doc)[0];
  assert.equal(hung.mode, 'hung'); assert.ok(hung.hangers.length >= 2); assert.ok(hung.hangers.every((h) => h.to > 7.7 && h.to <= 8)); assert.ok(hung.beam.y > 7.7 && hung.beam.y < 8, 'the girder is under the roof, inside the room');
  assert.equal(plan(build(['m_cogs', 0, 2.4]).doc)[0].mode, 'scaffold');
});

test('the Look setting and the part setting choose the kind, and either can switch it off', () => {
  const { doc, parts } = build(['m_cogs', 0, 2.4]);
  assert.equal(plan(doc, { support: 'off' }).length, 0);
  assert.equal(plan(doc, { support: 'hung' })[0].mode, 'hung');
  const back = plan(doc, { support: 'wall' })[0]; assert.equal(back.mode, 'wall'); assert.equal(back.side, 0, 'far from the sides it bolts to the back wall'); assert.ok(back.anchors.length >= 2);
  parts[0].support = 'scaffold'; assert.equal(plan(doc, { support: 'off' })[0].mode, 'scaffold', 'the part wins');
  parts[0].support = 'off'; assert.equal(plan(doc, { support: 'hung' }).length, 0);
});

test('a hanger takes hold of the machine above when there is one', () => {
  const { doc, parts } = build(['m_cogs', 0, 5.6], ['m_cogs', 0, 3]);
  parts[1].support = 'hung';
  const s = plan(doc).find((q) => q.units.includes(parts[1].id));
  assert.equal(s.beam, null); assert.ok(s.hangers.every((h) => Math.abs(h.to - 4.8) < 1e-9));
});

test('loose machines are held up only when asked', () => {
  const { doc, parts } = build(['motor', 0, 3], ['sign', 3, 3]);
  assert.equal(plan(doc).length, 0);
  const held = plan(doc, { supportLoose: true }); assert.equal(held.length, 1); assert.deepEqual(held[0].units, [parts[0].id]);
  parts[0].support = 'wall'; assert.equal(plan(doc)[0].mode, 'wall', 'asked for on the part itself');
  assert.ok(supportable('emitter')); assert.ok(!supportable('ball'));
});

test('the material is chosen or varies, and the same machine always looks the same', () => {
  const { doc } = build(['m_cogs', -6, 2.4], ['m_cogs', -3, 2.4], ['m_cogs', 0, 2.4], ['m_cogs', 3, 2.4], ['m_cogs', 6, 2.4], ['m_cogs', -4.5, 4.4]);
  const a = plan(doc); assert.deepEqual(plan(doc), a);
  assert.ok(new Set(a.map((s) => s.style)).size > 1, 'mixed gives variety');
  assert.ok(plan(doc, { supportStyle: 'iron' }).every((s) => s.style === 'iron'));
});

test('the document keeps the choice and drops nonsense', () => {
  const { doc, parts } = build(['m_cogs', 0, 2.4]);
  assert.equal(parts[0].support, 'auto');
  parts[0].support = 'hung'; assert.equal(cleanDoc(JSON.parse(JSON.stringify(doc))).parts[0].support, 'hung');
  parts[0].support = 'balloons'; assert.equal(cleanDoc(JSON.parse(JSON.stringify(doc))).parts[0].support, 'auto');
});

test('every example plans cleanly and the gantry shows all three', () => {
  for (const e of EXAMPLES) {
    const doc = e.make();
    for (const mode of ['auto', 'scaffold', 'wall', 'hung']) {
      for (const s of planSupports(doc.parts, doc.world, { ...LOOK, support: mode, supportLoose: true })) assert.ok(!JSON.stringify(s).includes('null,null') && [s.x0, s.x1, s.y0, s.y1, s.thick].every(Number.isFinite), `${e.id} ${mode}`);
    }
  }
  const doc = EXAMPLES.find((e) => e.id === 'gantry').make();
  assert.deepEqual([...new Set(plan(doc).map((s) => s.mode))].sort(), ['hung', 'scaffold', 'wall']);
  assert.ok(footprint(doc.parts.find((q) => q.type === 'm_boiler')).y0 < 0.01);
});

// every straight piece and deck of a structure must stay out of the other machines on its depth, and inside the room
const SKIP = new Set(['label', 'bulbs', 'window', 'rug', 'sensor', 'shelf']);
function trespass(doc, s) {
  const mine = new Set([...s.units, ...s.carried]);
  const others = doc.parts.filter((q) => !mine.has(q.id) && (q.layer ?? 1) === s.layer && supportable(q.type) && !SKIP.has(q.type)).map((q) => ({ q, ...footprint(q) }));
  const boxes = [];
  if (s.mode === 'scaffold') {
    for (const l of s.legs) boxes.push([l.x - 0.02, l.foot, l.x + 0.02, l.top, 'leg']);
    for (const b of s.bays) boxes.push([b.from + 0.1, b.low + 0.06, b.to - 0.1, b.high - 0.06, 'brace']);
    for (const p of s.platforms) boxes.push([p.x0, p.y - 0.03, p.x1, p.y + 0.02, 'deck']);
    if (s.ladder) boxes.push([s.ladder.x - 0.09, s.ladder.low + 0.05, s.ladder.x + 0.09, s.ladder.high, 'ladder']);
    for (const [[ax, ay], [bx, by]] of s.knees) boxes.push([Math.min(ax, bx) + 0.04, ay + 0.04, Math.max(ax, bx) - 0.04, by - 0.04, 'knee']);
  } else if (s.mode === 'hung') { for (const h of s.hangers) boxes.push([h.x - 0.02, h.from + 0.06, h.x + 0.02, h.to - 0.06, 'hanger']); for (const q of s.ties) boxes.push([q.a + 0.08, q.low + 0.04, q.b - 0.08, q.high - 0.04, 'tie']); }
  else if (s.side) boxes.push([Math.min(s.beam.from, s.beam.to), s.beam.y - 0.1, Math.max(s.beam.from, s.beam.to), s.beam.y - 0.02, 'bracket']);
  const bad = [];
  // only upright, level parts are checked against their boxes: a tilted one is mostly empty box
  for (const [x0, y0, x1, y1, what] of boxes) for (const o of others) if (!o.q.a && Math.min(x1, o.x1) - Math.max(x0, o.x0) > 0.03 && Math.min(y1, o.y1) - Math.max(y0, o.y0) > 0.06) bad.push(`${what} of ${s.units} through ${o.q.type} ${o.q.id}`);
  for (const [x0, y0, x1, y1, what] of boxes) if (x0 < -doc.world.width / 2 - 0.05 || x1 > doc.world.width / 2 + 0.05 || y0 < -0.05 || y1 > doc.world.height + 0.05) bad.push(`${what} of ${s.units} outside the room`);
  return bad;
}
const inTheWay = (doc, look) => plan(doc, look).flatMap((s) => trespass(doc, s));

test('no support in any example passes through a machine or leaves the room', () => {
  for (const e of EXAMPLES) { const doc = e.make(); for (const mode of ['auto', 'scaffold', 'wall', 'hung']) for (const supportLoose of [false, true]) assert.deepEqual(inTheWay(doc, { support: mode, supportLoose }), [], `${e.id} ${mode} ${supportLoose}`); }
});

test('uprights go round what is underneath, and hangers round what is overhead', () => {
  for (const rows of [[['m_engine', 0.5, 0.8], ['m_cogs', 0, 2.9]], [['block', 0, 0.5, { p: { w: 0.6, h: 1 } }], ['m_cogs', 0, 3.2]], [['waterwheel', 0, 1.5], ['m_cogs', 0, 4]], [['motor', 0.86, 2], ['m_cogs', 0, 4]], [['m_cogs', -5.9, 5], ['m_cogs', -3.4, 5.35]], [['m_cogs', -6, 3], ['m_cogs', -4, 3], ['m_cogs', -5, 4.6]], [['m_cogs', 0, 6], ['tank', 1.7, 5.475]], [['m_cogs', 0, 4], ['motor', 0.86, 6.5]], [['m_cogs', -6.6, 3, { support: 'scaffold' }]], [['m_cogs', 0, 7.4]]]) {
    const { doc } = build(...rows);
    for (const mode of ['auto', 'scaffold', 'wall', 'hung']) assert.deepEqual(inTheWay(doc, { support: mode, supportLoose: true }), [], `${JSON.stringify(rows)} ${mode}`);
  }
});

const holds = (doc, part, look) => plan(doc, look).some((s) => s.units.includes(part.id));

test('a stack with nothing real under it is held from the bottom', () => {
  const a = build(['plank', 0, 3], ['m_cogs', 0, 3.87]); assert.ok(holds(a.doc, a.parts[0]), 'the ramp a module sits on is held');
  const b = build(['m_cogs', 0, 3, { support: 'off' }], ['m_cogs', 0, 4.6]); assert.ok(holds(b.doc, b.parts[1]) && !holds(b.doc, b.parts[0]));
  const c = build(['plank', 0, 3], ['plank', 0.5, 3]); assert.equal(plan(c.doc, { supportLoose: true }).flatMap((s) => s.units).length, 2, 'two ramps side by side do not hold each other up');
});

test('a machine hanging over an edge is propped', () => {
  const a = build(['m_engine', 0, 0.8], ['m_cogs', 1.25, 2.4]); assert.ok(holds(a.doc, a.parts[1]));
  const b = build(['block', 0.93, 1, { p: { w: 0.14, h: 2 } }], ['m_cogs', 0, 2.8]); assert.ok(holds(b.doc, b.parts[1]));
  const c = build(['m_engine', 0, 0.8], ['m_cogs', 0.6, 2.4]); assert.ok(!holds(c.doc, c.parts[1]), 'well seated needs nothing');
});

test('dragging a machine does not change what its support looks like', () => {
  const { doc, parts } = build(['m_cogs', 0, 3]); const seen = new Set();
  for (let x = -1; x <= 0.001; x += 0.01) { parts[0].x = x; const [s] = plan(doc); seen.add(`${s.mode} ${s.style} ${s.bays.map((q) => q.brace)}`); }
  assert.equal(seen.size, 1, [...seen].join(' / '));
  parts[0].x = 0; const modes = [];
  for (let y = 4.8; y <= 5.8; y += 0.01) { parts[0].y = y; const m = plan(doc)[0].mode; if (m !== modes.at(-1)) modes.push(m); }
  assert.deepEqual(modes, ['scaffold', 'hung'], 'one change on the way up, no sliver of another kind between');
});

test('choosing wall or roof for everything leaves standing machines alone', () => {
  const { doc, parts } = build(['m_cogs', 0, 0.8], ['m_cogs', 0, 2.4]);
  assert.equal(plan(doc, { support: 'wall' }).length, 0); assert.equal(plan(doc, { support: 'hung' }).length, 0);
  parts[0].support = 'wall'; const [s] = plan(doc); assert.ok(s.anchors.every((q) => q.y > 1.6), 'asked for on a standing one, it is stayed from above, never under the floor');
});

test('near-level neighbours share one structure', () => {
  const [s, ...rest] = plan(build(['m_cogs', -2, 2.09], ['m_cogs', 0, 2.11], ['m_cogs', 2, 2.09]).doc);
  assert.equal(rest.length, 0); assert.equal(s.units.length, 3); assert.equal(s.packs.length, 1, 'the one a shade higher is packed up');
});

test('slides, pivots and tilted ramps are held where they really are', () => {
  const a = build(['slider', 0, 3, { p: { travel: 3 } }]); assert.ok(footprint(a.parts[0]).x1 > 3);
  const b = build(['hammer', 0, 5, { p: { length: 2 } }]); const [h] = plan(b.doc, { supportLoose: true }); assert.ok(h.legs ? h.legs.every((l) => Math.abs(l.top - 5) < 0.01) : true);
  const c = build(['plank', 0, 3.5, { a: 30, p: { length: 4 } }]); const [r] = plan(c.doc, { supportLoose: true }); assert.ok(r.legs.at(-1).top - r.legs[0].top > 1, 'longer at the high end'); assert.equal(r.beam, null);
});

test('planning a big machine again costs nothing when nothing has moved', () => {
  const rows = []; for (let i = 0; i < 120; i++) rows.push([i % 2 ? 'emitter' : 'm_cogs', -6 + (i % 12), 0.8 + Math.floor(i / 12) * 0.7]);
  const { doc } = build(...rows); plan(doc);
  const t0 = performance.now(); for (let i = 0; i < 100; i++) plan(doc); assert.ok((performance.now() - t0) / 100 < 2);
});
