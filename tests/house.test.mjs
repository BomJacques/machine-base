// The house game: what really counts as feeding the kitchen, what goes wrong when there is too much, and the story.
import test from 'node:test';
import assert from 'node:assert/strict';
import { houseDoc, isHouse, showOneWay, newProgress, cleanProgress, openingLines, react, hintLines, roomUnder, PEOPLE } from '../src/house.js';
import { createSim } from '../src/sim.js';
import { addPart, addLink, cleanDoc } from '../src/doc.js';
import { autoConnect } from '../src/network.js';
import { planSupports, footprint } from '../src/supports.js';
import { makeTake, viewerFor, cleanTake } from '../src/take.js';
import { LIGHT, MICRO } from '../src/appliances.js';

const run = (doc, seconds) => { const sim = createSim(doc); for (let i = 0; i < seconds * 30; i++) sim.step(1 / 30); return sim; };
const of = (sim, type) => [...sim.parts.values()].find((P) => P.part.type === type);
const happened = (sim, what) => sim.events.filter((e) => e.what === what).length;
const id = (doc, type) => doc.parts.find((q) => q.type === type).id;
const join = (doc, type, a, ap, b, bp) => { const r = addLink(doc, type, { part: a, port: ap }, { part: b, port: bp }); assert.ok(r.link, r.error); return r.link; };
/** A boiler, an engine and a dynamo bolted in a row; returns the dynamo. */
const powerStation = (doc, x = -6, y = 0.8) => { addPart(doc, 'm_boiler', x, y); addPart(doc, 'm_engine', x + 2, y); return addPart(doc, 'm_dynamo', x + 4, y); };

test('the empty house is dark and nothing happens by itself', () => {
  const doc = houseDoc(); assert.ok(isHouse(doc)); assert.equal(doc.parts.length, 2); assert.ok(doc.parts.every((q) => q.locked && q.y < roomUnder(doc.world)));
  const sim = run(doc, 5);
  assert.equal(of(sim, 'h_light').h.power, 0); assert.equal(of(sim, 'h_micro').h.cook, 0); assert.equal(sim.events.length, 0);
});

test('a turning dynamo lights the kitchen', () => {
  const doc = houseDoc(); const d = powerStation(doc); join(doc, 'wire', d.id, 'out', id(doc, 'h_light'), 'in');
  const sim = run(doc, 6); const L = of(sim, 'h_light');
  assert.ok(L.active && L.h.power > 0.8 && L.h.power < 1.2, `${L.h.power}`); assert.equal(happened(sim, 'lit'), 1);
});

test('electricity has to be real: switches, pads and batteries cannot make it', () => {
  for (const [type, port] of [['switch', 'out'], ['battery', 'out'], ['timer', 'out']]) {
    const doc = houseDoc(); const q = addPart(doc, type, 0, 3, type === 'battery' ? { p: { start: 1 } } : {}); join(doc, 'wire', q.id, port, id(doc, 'h_light'), 'in');
    const sim = run(doc, 5); assert.equal(of(sim, 'h_light').h.power, 0, type); assert.equal(happened(sim, 'lit'), 0, type);
  }
});

test('a switch or a battery passes real power on', () => {
  const doc = houseDoc(); const d = powerStation(doc); const sw = addPart(doc, 'switch', 0, 3);
  join(doc, 'wire', d.id, 'out', sw.id, 'in'); join(doc, 'wire', sw.id, 'out', id(doc, 'h_light'), 'in');
  const sim = run(doc, 6); assert.equal(happened(sim, 'lit'), 1);
  sim.poke(sw.id); for (let i = 0; i < 30; i++) sim.step(1 / 30); assert.equal(of(sim, 'h_light').h.power, 0, 'opening the switch cuts it');
});

test('more dynamos make it brighter, and three pop the bulb', () => {
  const two = houseDoc(); const three = houseDoc();
  for (const [doc, n] of [[two, 2], [three, 3]]) for (let i = 0; i < n; i++) { const d = powerStation(doc, -7, 0.8 + i * 1.7); join(doc, 'wire', d.id, 'out', id(doc, 'h_light'), 'in'); }
  const a = run(two, 6); assert.ok(of(a, 'h_light').h.power > 1.7); assert.equal(happened(a, 'pop'), 0); assert.equal(happened(a, 'lit'), 1);
  const b = run(three, 6); assert.ok(happened(b, 'pop') >= 1); assert.equal(happened(b, 'lit'), 0);
});

test('a belt and one pipe of steam cook the dinner', () => {
  const doc = houseDoc(); assert.ok(showOneWay(doc, 1)); const sim = run(doc, 14); const M = of(sim, 'h_micro');
  assert.ok(Math.abs(M.h.spin - 36) < 2, `${M.h.spin}`); assert.ok(M.h.heat > 0.8 && M.h.heat < 1.25, `${M.h.heat}`);
  assert.ok(happened(sim, 'ding') >= 1); assert.equal(happened(sim, 'burnt') + happened(sim, 'boom') + happened(sim, 'plate'), 0);
});

const piped = (n) => { const doc = houseDoc(); showOneWay(doc, 1); for (let i = 1; i < n; i++) { const b = addPart(doc, 'm_boiler', -7 + i * 2.5, 0.8); join(doc, 'pipe', b.id, 'steam', id(doc, 'h_micro'), 'heat'); } return doc; };
test('more is more: two boilers burn it and three blow the microwave up', () => {
  const two = run(piped(2), 14); assert.ok(happened(two, 'burnt') >= 1); assert.equal(happened(two, 'ding') + happened(two, 'boom'), 0);
  const three = run(piped(3), 8); assert.ok(happened(three, 'boom') >= 1); assert.ok(of(three, 'h_micro').h.heat > MICRO.boom);
});

test('a turntable spun too fast throws the plate', () => {
  const doc = houseDoc(); showOneWay(doc, 1); doc.parts.find((q) => q.type === 'm_engine').p.speed = 120;
  const sim = run(doc, 6); assert.ok(happened(sim, 'plate') >= 1);
});

test('half a job says which half is missing', () => {
  const noHeat = houseDoc(); showOneWay(noHeat, 1); noHeat.links = noHeat.links.filter((l) => l.type !== 'pipe');
  assert.ok(happened(run(noHeat, 9), 'chilly') >= 1);
  const noTurn = houseDoc(); showOneWay(noTurn, 1); noTurn.links = noTurn.links.filter((l) => l.type !== 'belt');
  const sim = run(noTurn, 9); assert.ok(happened(sim, 'uneven') >= 1); assert.equal(happened(sim, 'ding'), 0);
});

test('compressed air is not heat', () => {
  const doc = houseDoc(); showOneWay(doc, 1); doc.links = doc.links.filter((l) => l.type !== 'pipe');
  const tank = addPart(doc, 'tank', -3, 3, { p: { charge: 4 } }); join(doc, 'pipe', tank.id, 'a', id(doc, 'h_micro'), 'heat');
  const sim = run(doc, 4); assert.ok(of(sim, 'h_micro').h.heat < 0.05); assert.ok(happened(sim, 'cold') >= 1);
});

test('steam still counts after going through loose pipework', () => {
  const doc = houseDoc(); showOneWay(doc, 1); doc.links = doc.links.filter((l) => l.type !== 'pipe');
  const tank = addPart(doc, 'tank', -3, 3, { p: { charge: 1 } }); join(doc, 'pipe', id(doc, 'm_boiler'), 'steam', tank.id, 'a'); join(doc, 'pipe', tank.id, 'b', id(doc, 'h_micro'), 'heat');
  assert.ok(of(run(doc, 6), 'h_micro').h.heat > 0.3);
});

test('Dennis can build both jobs beside each other without overlapping', () => {
  const doc = houseDoc(); assert.ok(showOneWay(doc, 0) && showOneWay(doc, 1));
  const mods = doc.parts.filter((q) => q.type.startsWith('m_'));
  for (const a of mods) for (const b of mods) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= 1.99 || Math.abs(a.y - b.y) >= 1.59, `${a.id} ${b.id}`);
  assert.ok(mods.every((q) => footprint(q).y1 <= roomUnder(doc.world)));
  const sim = run(doc, 14); assert.equal(happened(sim, 'lit'), 1); assert.ok(happened(sim, 'ding') >= 1);
});

test('the story goes light, then dinner, then free play', () => {
  const p = newProgress(); assert.ok(openingLines(p).some((l) => l.who === 'orb'));
  assert.ok(react(p, 'ding').length); assert.equal(p.stage, 0, 'a ding in the dark does not count');
  assert.ok(react(p, 'lit').some((l) => /microwave/i.test(l.text))); assert.equal(p.stage, 1);
  assert.equal(react(p, 'lit').length, 0);
  assert.ok(react(p, 'boom').length); assert.equal(p.stage, 1);
  react(p, 'ding'); assert.equal(p.stage, 2);
  for (const what of ['pop', 'plate', 'boom', 'burnt', 'cold', 'uneven', 'chilly']) { const lines = react(p, what); assert.ok(lines.length && lines.every((l) => PEOPLE[l.who] && l.text.length < 140), what); }
  assert.equal(react(p, 'whistle').length, 0);
  assert.deepEqual(cleanProgress({ stage: 9, said: { pop: 'x' } }), { stage: 0, said: {} }); assert.equal(cleanProgress(p).stage, 2);
});

test('Dennis’s hints follow what is really connected', () => {
  const doc = houseDoc(); const p = newProgress();
  assert.match(hintLines(p, createSim(doc))[0].text, /dynamo/i);
  const d = powerStation(doc); assert.match(hintLines(p, createSim(doc))[0].text, /wire/i);
  join(doc, 'wire', d.id, 'out', id(doc, 'h_light'), 'in'); assert.match(hintLines(p, createSim(doc))[0].text, /Run/);
  p.stage = 1; assert.match(hintLines(p, createSim(doc))[0].text, /drive/i);
  assert.ok(hintLines(p, null).length);
});

test('a house is saved and opened as a house, and auto connect leaves its inlets to you', () => {
  const doc = houseDoc(); showOneWay(doc, 0);
  const again = cleanDoc(JSON.parse(JSON.stringify(doc))); assert.ok(isHouse(again)); assert.equal(again.world.ground, 8.4); assert.ok(again.parts[0].locked);
  showOneWay(doc, 1); doc.links = []; autoConnect(doc);
  assert.ok(doc.links.every((l) => ![l.a.part, l.b.part].some((q) => doc.parts.find((x) => x.id === q).type.startsWith('h_'))));
});

test('under the house, supports of all three kinds stop at the floor boards', () => {
  const doc = houseDoc(); const a = addPart(doc, 'm_cogs', -5, 5.9, { support: 'hung' }); const b = addPart(doc, 'm_cogs', 0, 4, { support: 'scaffold' }); const c = addPart(doc, 'm_cogs', 6.8, 4, { support: 'wall' });
  const plan = planSupports(doc.parts, doc.world, { support: 'auto', supportStyle: 'mixed', supportLoose: false });
  const kind = (q) => plan.find((s) => s.units.includes(q.id))?.mode;
  assert.deepEqual([kind(a), kind(b), kind(c)], ['hung', 'scaffold', 'wall']);
  const hung = plan.find((s) => s.mode === 'hung'); assert.ok(hung.hangers.every((h) => h.to < doc.world.ground) && hung.beam.y < doc.world.ground && hung.ties.length >= 1);
  assert.ok(plan.find((s) => s.mode === 'wall').lattice.length >= 2); assert.ok(plan.find((s) => s.mode === 'scaffold').knees.length >= 2);
});

test('nothing loose is flung up into the house', () => {
  const doc = houseDoc(); addPart(doc, 'emitter', 0, 6.5, { a: 180, p: { emits: 'ball', speed: 10, every: 0.3 } });
  const sim = run(doc, 5); const balls = sim.bodies.filter((b) => b.dof === 'free' && b.active);
  assert.ok(balls.length > 3); assert.ok(balls.every((b) => b.y < doc.world.ground));
});

test('a take of the kitchen plays back the light and the dinner', () => {
  const doc = houseDoc(); showOneWay(doc, 0); showOneWay(doc, 1);
  const take = makeTake(doc, 8, 30); const clean = cleanTake(JSON.parse(JSON.stringify(take))); assert.ok(clean);
  const view = viewerFor(clean); view.apply(clean.frames[200]);
  assert.ok(of(view, 'h_light').h.power > 0.8); assert.ok(of(view, 'h_micro').h.cook > 0.2);
  view.apply(clean.frames[0]); assert.equal(of(view, 'h_light').h.power, 0);
  assert.ok(of(view, 'h_light').h.power <= LIGHT.pop);
});
