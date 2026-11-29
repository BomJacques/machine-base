// The house game: what really counts as feeding each thing in the kitchen, what goes wrong when there is too much,
// the easy ways of connecting, the colour coding behind it, and the story.
import test from 'node:test';
import assert from 'node:assert/strict';
import { houseDoc, furnish, isHouse, showOneWay, newProgress, cleanProgress, openingLines, react, hintLines, roomUnder, stageOf, goalOf, GOALS, PEOPLE, MISHAPS, HOUSE_WORLD } from '../src/house.js';
import { ITEMS, ITEM_TYPES, RANGE, FLOWS } from '../src/appliances.js';
import { gives, outletOf, feeds, suppliers, joinNeed, connectPair, autoJoin, unjoin, serving, chains, cluster, UNDER } from '../src/houselinks.js';
import { createSim } from '../src/sim.js';
import { newDoc, addPart, addLink, cleanDoc, autoLink } from '../src/doc.js';
import { autoConnect } from '../src/network.js';
import { planSupports, footprint } from '../src/supports.js';
import { makeTake, viewerFor, cleanTake } from '../src/take.js';

const run = (doc, seconds) => { const sim = createSim(doc); for (let i = 0; i < seconds * 30; i++) sim.step(1 / 30); return sim; };
const of = (sim, type) => [...sim.parts.values()].find((P) => P.part.type === type);
const happened = (sim, what) => sim.events.filter((e) => e.what === what).length;
const part = (doc, type) => doc.parts.find((q) => q.type === type);
const join = (doc, type, a, ap, b, bp) => { const r = addLink(doc, type, { part: a.id, port: ap }, { part: b.id, port: bp }); assert.ok(r.link, r.error); return r.link; };
/** A boiler, then an engine, then whatever it turns, bolted in a row; returns the last. */
const row = (doc, types, x, y) => types.map((t, i) => addPart(doc, t, x + i * 2, y)).at(-1);
const stage = (type) => GOALS.findIndex((g) => g.item === type);
const built = (...types) => { const doc = houseDoc(); for (const t of types) assert.ok(showOneWay(doc, stage(t)), t); return doc; };

test('the empty house has six things upstairs, is dark, and nothing happens by itself', () => {
  const doc = houseDoc(); assert.ok(isHouse(doc)); assert.deepEqual(doc.parts.map((q) => q.type).sort(), [...ITEM_TYPES].sort());
  assert.ok(doc.parts.every((q) => q.locked && q.y < roomUnder(doc.world)));
  const xs = doc.parts.map((q) => q.x).sort((a, b) => a - b); assert.ok(xs.every((x, i) => !i || x - xs[i - 1] > 2), 'sockets stand clear of one another');
  const sim = run(doc, 5); assert.ok(sim.homes.every((P) => P.h.cook === 0 && !P.active)); assert.equal(sim.events.length, 0);
});

test('every job can be done by itself', () => {
  for (const type of ITEM_TYPES) {
    const sim = run(built(type), 18);
    assert.ok(happened(sim, ITEMS[type].done) >= 1, `${type}: ${ITEMS[type].needs.map((n) => `${n} ${of(sim, type).h[n].toFixed(2)}`)}`);
    for (const need of ITEMS[type].needs) { const v = of(sim, type).h[need]; assert.ok(v >= RANGE[need].min && v <= RANGE[need].max, `${type} ${need} ${v}`); }
  }
});

test('Dennis can build all six side by side, and they all work at once without bolting into one', () => {
  const doc = built(...ITEM_TYPES);
  const mods = doc.parts.filter((q) => q.type.startsWith('m_'));
  for (const a of mods) for (const b of mods) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= 1.99 || Math.abs(a.y - b.y) >= 2, `${a.type} ${a.x},${a.y} / ${b.type} ${b.x},${b.y}`);
  assert.ok(mods.every((q) => footprint(q).y1 <= roomUnder(doc.world) && Math.abs(q.x) <= doc.world.width / 2 - 1));
  const sim = run(doc, 22); assert.equal(sim.jammed.size, 0);
  for (const type of ITEM_TYPES) assert.ok(happened(sim, ITEMS[type].done) >= 1, type);
});

test('electricity has to be real: switches, timers and batteries cannot make it', () => {
  for (const [type, port] of [['switch', 'out'], ['battery', 'out'], ['timer', 'out']]) {
    const doc = houseDoc(); const q = addPart(doc, type, 0, 3, type === 'battery' ? { p: { start: 1 } } : {}); join(doc, 'wire', q, port, part(doc, 'h_light'), 'in');
    const sim = run(doc, 5); assert.equal(of(sim, 'h_light').h.power, 0, type); assert.equal(happened(sim, 'lit'), 0, type);
  }
});

test('a switch passes real power on', () => {
  const doc = houseDoc(); const d = row(doc, ['m_boiler', 'm_engine', 'm_dynamo'], -8, 0.8); const sw = addPart(doc, 'switch', 0, 3);
  join(doc, 'wire', d, 'out', sw, 'in'); join(doc, 'wire', sw, 'out', part(doc, 'h_light'), 'in');
  const sim = run(doc, 6); assert.equal(happened(sim, 'lit'), 1);
  sim.poke(sw.id); for (let i = 0; i < 30; i++) sim.step(1 / 30); assert.equal(of(sim, 'h_light').h.power, 0);
});

/** One job, then more of one supply piped or wired in, n lots altogether. */
function piled(item, type, port, n) {
  const doc = built(item); const into = { in: 'wire', water: 'water' }[ITEMS[item].needs.includes('water') ? 'water' : port === 'out' ? 'in' : port] || 'pipe';
  for (let i = 1; i < n; i++) {
    const y = 3.2 + (i - 1) * 2.4;
    const from = type === 'm_boiler' ? addPart(doc, type, 4, Math.min(y, 5.6) + (i > 1 ? 0 : 0)) : row(doc, ['m_boiler', 'm_engine', type], 2, y);
    const inlet = { out: 'in', steam: 'heat', air: 'cold', water: 'water' }[port];
    join(doc, port === 'out' ? 'wire' : port === 'water' ? 'water' : into === 'wire' ? 'wire' : 'pipe', from, port, part(doc, item), inlet);
  }
  return run(doc, 20);
}
test('more is more: one is right, two is too hot to eat, three is a disaster', () => {
  for (const [item, spoiled, disaster] of [['h_micro', 'burnt', 'boom'], ['h_kettle', 'stewed', 'geyser']]) {
    const two = piled(item, 'm_boiler', 'steam', 2); assert.ok(happened(two, spoiled) >= 1, `${item} two`); assert.equal(happened(two, disaster), 0);
    assert.ok(happened(piled(item, 'm_boiler', 'steam', 3), disaster) >= 1, `${item} three`);
  }
  for (const [item, type, port, disaster] of [['h_light', 'm_dynamo', 'out', 'pop'], ['h_sink', 'm_pump', 'water', 'flood'], ['h_fridge', 'm_compressor', 'air', 'iceberg']]) {
    assert.equal(happened(piled(item, type, port, 2), disaster), 0, `${item} two`);
    assert.ok(happened(piled(item, type, port, 3), disaster) >= 1, `${item} three`);
  }
});

test('drives spun too fast throw things about', () => {
  for (const [item, what] of [['h_micro', 'plate'], ['h_toaster', 'launch'], ['h_fridge', 'walk']]) {
    const doc = built(item); for (const q of doc.parts) if (q.type === 'm_engine') q.p.speed = 120;
    const sim = run(doc, 7); assert.ok(happened(sim, what) >= 1, item); assert.ok(of(sim, item).h.mess >= 1, 'it leaves a mark');
  }
});

test('half a job asks for the other half', () => {
  const doc = built('h_micro'); doc.links = doc.links.filter((l) => l.type !== 'pipe'); assert.ok(happened(run(doc, 10), 'want_heat') >= 1);
  const sink = built('h_toaster'); sink.links = sink.links.filter((l) => l.type !== 'wire'); assert.ok(happened(run(sink, 10), 'want_power') >= 1);
});

test('steam is not cold and air is not heat', () => {
  const fridge = built('h_fridge'); const F = part(fridge, 'h_fridge'); unjoin(fridge, F, 'cold'); join(fridge, 'pipe', part(fridge, 'm_boiler'), 'steam', F, 'cold');
  const a = run(fridge, 6); assert.ok(of(a, 'h_fridge').h.cold < 0.05); assert.ok(happened(a, 'melt') >= 1);
  const micro = built('h_micro'); const M = part(micro, 'h_micro'); unjoin(micro, M, 'heat'); const tank = addPart(micro, 'tank', -3, 6, { p: { charge: 4 } }); join(micro, 'pipe', tank, 'a', M, 'heat');
  const b = run(micro, 4); assert.ok(of(b, 'h_micro').h.heat < 0.05); assert.ok(happened(b, 'coldpipe') >= 1);
});

test('steam still counts after going through loose pipework', () => {
  const doc = built('h_micro'); const M = part(doc, 'h_micro'); const boiler = feeds(doc, M, 'heat')[0].from; unjoin(doc, M, 'heat');
  const tank = addPart(doc, 'tank', -3, 6, { p: { charge: 1 } }); join(doc, 'pipe', boiler, 'steam', tank, 'a'); join(doc, 'pipe', tank, 'b', M, 'heat');
  assert.ok(of(run(doc, 6), 'h_micro').h.heat > 0.3);
});

test('water only comes from a pump that is turning', () => {
  const doc = houseDoc(); const pump = addPart(doc, 'm_pump', 0, 0.8); join(doc, 'water', pump, 'water', part(doc, 'h_sink'), 'water');
  assert.equal(of(run(doc, 4), 'h_sink').h.water, 0, 'a pump with nothing turning it');
  assert.equal(autoLink('water', 'water'), 'water');
});

test('machines know what they make and where it comes out', () => {
  assert.deepEqual(gives('m_boiler'), ['heat']); assert.equal(gives('m_engine')[0], 'turn'); assert.equal(gives('m_dynamo')[0], 'power'); assert.equal(gives('m_pump')[0], 'water'); assert.equal(gives('m_compressor')[0], 'cold');
  assert.ok(gives('m_flywheel').includes('turn')); assert.deepEqual(gives('h_sink'), []); assert.deepEqual(gives('plank'), []);
  const doc = newDoc();
  for (const [type, need, port] of [['m_boiler', 'heat', 'steam'], ['m_compressor', 'cold', 'air'], ['m_pump', 'water', 'water'], ['m_dynamo', 'power', 'out'], ['m_engine', 'turn', 'wheel'], ['compressor', 'cold', 'a'], ['switch', 'power', 'out']]) assert.equal(outletOf(addPart(doc, type, 0, 1), need), port, `${type} ${need}`);
});

test('tap two things: a machine and a household thing join with the right connections', () => {
  const doc = houseDoc(); const engine = row(doc, ['m_boiler', 'm_engine'], -1, 0.8); const M = part(doc, 'h_micro');
  const r = connectPair(doc, engine, M); assert.deepEqual(r.made.map((m) => `${m.need}:${m.from.type}`), ['turn:m_engine', 'heat:m_boiler']); assert.deepEqual(r.lacking, []);
  assert.deepEqual(doc.links.map((l) => l.type).sort(), ['belt', 'pipe']);
  assert.deepEqual(connectPair(doc, engine, M), { made: [], lacking: [] }, 'nothing is joined twice');
  const t = connectPair(doc, engine, part(doc, 'h_toaster')); assert.deepEqual(t.made.map((m) => m.need), ['turn']); assert.deepEqual(t.lacking, ['power']);
  assert.ok(happened(run(doc, 14), 'ding') >= 1);
});

test('tap what is needed: suppliers are offered nearest first, joined and taken off', () => {
  const doc = houseDoc(); const near = addPart(doc, 'm_boiler', -1, 0.8); const far = addPart(doc, 'm_boiler', 7, 0.8); const engine = addPart(doc, 'm_engine', 3, 0.8); const M = part(doc, 'h_micro');
  assert.deepEqual(suppliers(doc, M, 'heat').map((q) => q.id), [near.id, far.id]); assert.equal(suppliers(doc, M, 'turn')[0].id, engine.id, 'what is made for turning comes first');
  assert.equal(suppliers(doc, M, 'water').length, 0);
  assert.ok(joinNeed(doc, M, 'heat', near).link); assert.equal(feeds(doc, M, 'heat')[0].from.id, near.id); assert.deepEqual(suppliers(doc, M, 'heat').map((q) => q.id), [far.id]);
  assert.equal(unjoin(doc, M, 'heat'), 1); assert.equal(feeds(doc, M, 'heat').length, 0);
  assert.match(joinNeed(doc, M, 'water', near).error, /gives no water/);
});

test('snap: a machine set down under a thing joins what it can, and only there', () => {
  const doc = houseDoc(); const light = part(doc, 'h_light');
  const away = addPart(doc, 'm_dynamo', light.x + UNDER + 0.4, 0.8); assert.ok(autoJoin(doc, away.id).every((m) => m.item.type !== 'h_light'));
  doc.links = []; const under = addPart(doc, 'm_dynamo', light.x + 0.4, 3.2); assert.deepEqual(autoJoin(doc, under.id).map((m) => `${m.item.type}:${m.need}`), ['h_light:power']);
  assert.deepEqual(autoJoin(doc, light.id), []);
});

test('colour coding follows each chain back to everything that works for a thing', () => {
  const doc = built('h_light', 'h_sink'); const by = serving(doc);
  for (const type of ['m_dynamo', 'm_pump']) assert.ok(by.get(part(doc, type).id)?.length === 1, type);
  assert.deepEqual(by.get(part(doc, 'm_dynamo').id), ['h_light']); assert.deepEqual(by.get(part(doc, 'm_pump').id), ['h_sink']);
  assert.equal(by.get(part(doc, 'm_boiler').id)?.[0], 'h_light', 'the boiler at the start of the chain counts too');
  assert.equal(cluster(doc, part(doc, 'm_pump').id).length, 3);
  assert.equal(serving(houseDoc()).size, 0);
});

test('the chains say what is joined, what is waiting and what is working', () => {
  const doc = built('h_micro'); const get = (sim) => chains(doc, sim).find((c) => c.type === 'h_micro');
  assert.deepEqual(get(null).needs.map((n) => n.state), ['joined', 'joined']); assert.ok(get(null).ready);
  assert.deepEqual(get(run(doc, 6)).needs.map((n) => n.state), ['good', 'good']);
  doc.parts.find((q) => q.type === 'm_engine').p.speed = 120; assert.equal(get(run(doc, 0.3)).needs[0].state, 'much');
  unjoin(doc, part(doc, 'h_micro'), 'heat'); assert.deepEqual([get(null).needs[1].state, get(null).ready], ['none', false]);
  for (const f of Object.values(FLOWS)) assert.match(f.colour, /^#[0-9a-f]{6}$/i);
  assert.equal(new Set(ITEM_TYPES.map((t) => ITEMS[t].colour)).size, 6);
});

test('the story asks for one thing after another, and takes them in any order once it is light', () => {
  const p = newProgress(); assert.ok(openingLines(p).some((l) => l.who === 'orb')); assert.equal(goalOf(p).item, 'h_light');
  assert.ok(react(p, 'ding').length); assert.equal(stageOf(p), 0, 'nothing counts in the dark');
  assert.ok(react(p, 'lit').some((l) => /microwave/i.test(l.text))); assert.equal(stageOf(p), 1); assert.equal(react(p, 'lit').length, 0);
  react(p, 'washed'); assert.equal(stageOf(p), 1, 'the sink early does not skip the dinner'); assert.ok(p.done.h_sink);
  for (const what of ['ding', 'toast', 'tea']) react(p, what); assert.equal(goalOf(p).item, 'h_fridge', 'the sink is already done');
  const last = react(p, 'chilled'); assert.equal(stageOf(p), GOALS.length); assert.ok(last.some((l) => /whole kitchen/i.test(l.text)));
  for (const what of MISHAPS) { const lines = react(p, what); assert.ok(lines.length && lines.every((l) => PEOPLE[l.who] && l.text.length < 140), what); }
  for (const type of ITEM_TYPES) for (const [what] of Object.values(ITEMS[type].over)) assert.ok(MISHAPS.includes(what), what);
  assert.equal(react(p, 'whistle').length, 0);
});

test('progress is kept, and progress saved when there were two jobs carries over', () => {
  assert.deepEqual(cleanProgress({ done: { h_light: true, h_x: true, h_sink: 'yes' }, said: { pop: 'x' } }), { done: { h_light: true }, said: {} });
  assert.equal(stageOf(cleanProgress({ stage: 2 })), 2); assert.equal(stageOf(cleanProgress({ stage: 1 })), 1); assert.equal(stageOf(cleanProgress(null)), 0);
});

test('Dennis’s hints follow what is really joined', () => {
  const doc = houseDoc(); const p = newProgress(); const say = () => hintLines(p, doc, createSim(doc))[0].text;
  assert.match(say(), /dynamo/i);
  const d = row(doc, ['m_boiler', 'm_engine', 'm_dynamo'], -8, 0.8); assert.match(say(), /socket/i);
  join(doc, 'wire', d, 'out', part(doc, 'h_light'), 'in'); assert.match(say(), /Run/);
  react(p, 'lit'); assert.match(say(), /microwave/i);
  assert.ok(hintLines(p, doc, null).length);
});

test('an older house is given the new size and the new things, keeping what was built', () => {
  const old = newDoc('The house'); old.world = { ...old.world, width: 16, height: 14, ground: 8.4 };
  const light = addPart(old, 'h_light', -2.6, 7.75); const micro = addPart(old, 'h_micro', 2.6, 7.7); const d = row(old, ['m_boiler', 'm_engine', 'm_dynamo'], -6, 0.8); join(old, 'wire', d, 'out', light, 'in');
  const doc = furnish(cleanDoc(JSON.parse(JSON.stringify(old))));
  assert.equal(doc.world.width, HOUSE_WORLD.width); assert.equal(doc.world.ground, HOUSE_WORLD.ground); assert.equal(doc.parts.filter((q) => q.type.startsWith('h_')).length, 6);
  assert.equal(part(doc, 'h_micro').id, micro.id); assert.equal(part(doc, 'h_light').x, ITEMS.h_light.x); assert.ok(part(doc, 'h_micro').locked);
  assert.equal(doc.links.length, 1); assert.equal(happened(run(doc, 6), 'lit'), 1);
});

test('a house is saved and opened as a house, and auto connect leaves its inlets to you', () => {
  const doc = built('h_light', 'h_sink');
  const again = cleanDoc(JSON.parse(JSON.stringify(doc))); assert.ok(isHouse(again)); assert.equal(again.world.ground, HOUSE_WORLD.ground); assert.ok(again.parts[0].locked);
  assert.equal(again.links.filter((l) => l.type === 'water').length, 1);
  doc.links = []; autoConnect(doc);
  assert.ok(doc.links.every((l) => ![l.a.part, l.b.part].some((q) => doc.parts.find((x) => x.id === q).type.startsWith('h_'))));
});

test('under the house, supports of all three kinds stop at the floor boards', () => {
  const doc = houseDoc(); const a = addPart(doc, 'm_cogs', -5, 6.9, { support: 'hung' }); const b = addPart(doc, 'm_cogs', 0, 4, { support: 'scaffold' }); const c = addPart(doc, 'm_cogs', 7.8, 4, { support: 'wall' });
  const plan = planSupports(doc.parts, doc.world, { support: 'auto', supportStyle: 'mixed', supportLoose: false });
  const kind = (q) => plan.find((s) => s.units.includes(q.id))?.mode;
  assert.deepEqual([kind(a), kind(b), kind(c)], ['hung', 'scaffold', 'wall']);
  const hung = plan.find((s) => s.mode === 'hung'); assert.ok(hung.hangers.every((h) => h.to < doc.world.ground));
  assert.ok(plan.find((s) => s.mode === 'scaffold').knees.length >= 2);
});

test('nothing loose is flung up into the house', () => {
  const doc = houseDoc(); addPart(doc, 'emitter', 0, 7.5, { a: 180, p: { emits: 'ball', speed: 10, every: 0.3 } });
  const sim = run(doc, 5); const balls = sim.bodies.filter((b) => b.dof === 'free' && b.active);
  assert.ok(balls.length > 3); assert.ok(balls.every((b) => b.y < doc.world.ground));
});

test('a take of the kitchen plays back the light and the dinner', () => {
  const doc = built('h_light', 'h_micro');
  const take = makeTake(doc, 8, 30); const clean = cleanTake(JSON.parse(JSON.stringify(take))); assert.ok(clean);
  const view = viewerFor(clean); view.apply(clean.frames[200]);
  assert.ok(of(view, 'h_light').h.power > 0.8); assert.ok(of(view, 'h_micro').h.cook > 0.2);
  view.apply(clean.frames[0]); assert.equal(of(view, 'h_light').h.power, 0);
});
