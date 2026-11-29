// Ready-made machines. Each is built with the same calls the screen uses, so anything here can be taken apart and changed.
import { newDoc, addPart, addLink, dominoRow } from './doc.js';

/** The Grand engine: three storeys of modules on one drive, with loose works in front of and behind them. */
function grandEngine() {
  const { doc, add, join } = builder('Grand engine');
  const back = (type, x, y, p = {}) => addPart(doc, type, x, y, { p, layer: 0 });
  const front = (type, x, y, p = {}, a = 0) => addPart(doc, type, x, y, { p, a, layer: 2 });
  // ground floor: ore goes in at the left, is stamped, and is burned to keep the boiler company
  const row1 = [['m_hopper', { interval: 1.4, count: 12, full: 'reuse' }], ['m_press'], ['m_belt'], ['m_furnace', { value: 1.2 }], ['m_boiler', { heat: 3, max: 4.2 }], ['m_engine', { power: 70, speed: 32 }], ['m_flywheel', { weight: 3 }]];
  row1.forEach(([type, p], i) => add(type, -6 + i * 2, 0.8, p));
  // first floor
  const row2 = [['m_cogs', { count: 6, seed: 3 }], ['m_pistons', { supply: 'steam', count: 3 }], ['m_gearbox', { ratio: '2' }], ['m_compressor', { rate: 1.1 }], ['m_pistons', { supply: 'air', count: 4 }], ['m_cogs', { count: 5, seed: 8 }], ['m_gauges']];
  const second = row2.map(([type, p], i) => add(type, -6 + i * 2, 2.4, p));
  // top floor
  const left = add('m_whistle', -4, 4.0, { interval: 5, pitch: 480 });
  add('m_cogs', -2, 4.0, { count: 7, seed: 5 });
  const mid = add('m_whistle', 0, 4.0, { interval: 3.5, pitch: 700 });
  add('m_pistons', 2, 4.0, { supply: 'air', count: 5 });
  // behind: great slow wheels turned by the shafts they sit on
  back('cog', -2, 4.0, { teeth: 44 }); back('cog', -2 + (44 + 20) * 0.03, 4.0, { teeth: 20 });
  back('cog', 6, 2.4, { teeth: 36 });
  back('cog', -6, 2.4, { teeth: 30 }); back('cog', -6, 2.4 + 56 * 0.03, { teeth: 26 });
  // in front: a belt up to the roof, a crank working a ram, and a pair of cogs
  const drive = front('crank', 4.6, 5.7, { radius: 0.55, pin: 0.65 });
  const takeoff = second[5];
  join('belt', takeoff, 'wheel', drive, 'wheel', { p: { style: 'vee', thick: 1.3, color: '#2e2e33', trim: '#e7a91f' } });
  const ram = front('slider', 2.4, 5.7, { travel: 1.4, start: 0.5, w: 0.65, h: 0.34 });
  join('rod', drive, 'pin', ram, 'head');
  front('cog', -5.6, 5.5, { teeth: 22 }); front('cog', -5.6 + (22 + 14) * 0.03, 5.5, { teeth: 14 });
  const wheel = front('pulley', -5.6, 5.5, { radius: 0.3 });
  join('belt', left, 'wheel', wheel, 'wheel', { p: { style: 'chain', marks: 'tracer' } });
  const jet = front('nozzle', 0.2, 5.35, { force: 5, reach: 2, solid: true }, 90);
  join('pipe', mid, 'air', jet, 'a');
  for (const x of [-0.25, 0.65]) front('block', x, 6.25, { w: 0.08, h: 1.5 });
  front('ball', 0.2, 6.2, { radius: 0.2, material: 'cork' });
  add('label', -2.4, 7.25, { text: 'THE GRAND ENGINE', size: 0.36 });
  return doc;
}

/** The smallest engine that runs: a good place to start adding to. */
function boilerHouse() {
  const { doc, add } = builder('Boiler house');
  add('m_boiler', -3, 0.8);
  add('m_engine', -1, 0.8, { power: 50 });
  add('m_compressor', 1, 0.8);
  add('m_whistle', 3, 0.8, { interval: 3 });
  add('m_gauges', 1, 2.4);
  return doc;
}

/** The workshop: a grain mill and its engine, light made from the shaft, and somewhere to sit. */
function tinkererWorkshop() {
  const { doc, add, join } = builder('Tinkerer’s workshop');
  const back = (type, x, y, p = {}) => addPart(doc, type, x, y, { p, layer: 0 });
  const front = (type, x, y, p = {}) => addPart(doc, type, x, y, { p, layer: 2 });
  [['m_hopper', { load: 'grain', interval: 1.6, count: 12, full: 'reuse' }], ['m_mill'], ['m_belt'], ['m_furnace', { value: 0.8 }], ['m_boiler', { heat: 3.2, max: 4.2 }], ['m_engine', { power: 70, speed: 24 }], ['m_flywheel', { weight: 3 }]].forEach(([type, p], i) => add(type, -6 + i * 2, 0.8, p));
  const upper = [['m_pump'], ['m_cogs', { count: 6, seed: 2 }], ['m_dynamo'], ['m_pistons', { supply: 'steam', count: 3 }], ['m_whistle', { interval: 9, pitch: 520 }], ['m_compressor'], ['m_cogs', { count: 5, seed: 9 }]].map(([type, p], i) => add(type, -6 + i * 2, 2.4, p));
  back('window', -3.6, 5.5, { w: 2, h: 1.7 }); back('window', 1.5, 5.8, { w: 1.6, h: 1.5 }); back('shelf', -0.9, 4.4, { w: 1.6 });
  add('label', -0.7, 7.55, { text: 'THE TINKERER’S WORKSHOP', size: 0.3 });
  front('plant', -6.4, 3.6, { kind: 'fern' }); front('tinkerer', -4.7, 3.77); front('lantern', -2.9, 3.5); front('cat', 2.2, 3.47); front('kettle', 3.7, 3.45); front('plant', 6.5, 3.6, { kind: 'cactus' });
  front('rug', 0.2, 3.27, { w: 2.2 });
  // light from the dynamo, through a switch, and a battery to carry a lamp over
  const switchOn = add('switch', -0.9, 3.55);
  const lights = front('bulbs', -3.4, 7.0, { length: 4.5, sag: 0.4 }); const more = front('bulbs', 3.1, 7.0, { length: 4.5, sag: 0.4 });
  const dynamo = upper[2];
  join('wire', dynamo, 'out', switchOn, 'in', { p: { route: 'square', color: '#5d6572' } });
  join('wire', switchOn, 'out', lights, 'in'); join('wire', switchOn, 'out', more, 'in');
  const cell = add('battery', 0.4, 3.62); const lamp = add('lamp', 0.4, 4.9, { hue: 'amber' });
  join('wire', dynamo, 'out', cell, 'in', { p: { route: 'square' } }); join('wire', cell, 'out', lamp, 'in');
  // wind, water and a clock
  add('windmill', -6, 5.9, { size: 0.9 });
  add('escapement', -1.9 + 0.1, 5.7);
  add('waterwheel', 5.6, 5.5, { flow: 0.9 });
  const step = add('geneva', 3.1, 4.4);
  join('belt', upper[5], 'wheel', step, 'wheel', { p: { style: 'flat', marks: 'stitch', color: '#8a5a34', trim: '#efe6cf' } });
  return doc;
}

/** One of everything that is new: turn the crank, wind the spring, throw the switch. */
function mechanismBench() {
  const { doc, add, join } = builder('Mechanism bench');
  add('label', 0, 7.4, { text: 'THE MECHANISM BENCH', size: 0.34 });
  // a hand crank slides a rack
  add('handcrank', -5.3, 5.6, { radius: 0.6 }); add('cog', -5.3, 5.6, { teeth: 12 }); add('rack', -5.3, 5.17, { length: 2.4, travel: 1.4, start: 0.5, solid: false });
  add('motor', -3.0, 5.6, { teeth: 8, speed: 60, power: 60 }); add('worm', -3.0, 5.6); add('cog', -3.0 + 0.16 + 0.72, 5.6, { teeth: 24 });
  add('motor', -0.2, 5.6, { teeth: 8, speed: 24 }); const g = add('geneva', -0.2, 5.6, { steps: 4 }); const shown = add('pulley', 1.7, 6.4, { radius: 0.35, pin: 0.7 }); join('belt', g, 'drive', shown, 'wheel', { p: { style: 'toothed' } });
  const spring = add('clockwork', 3.0, 5.0, { turns: 30, speed: 20 }); const catchWheel = add('ratchet', 4.4, 5.9, { radius: 0.36 }); join('belt', spring, 'wheel', catchWheel, 'wheel', { p: { style: 'chain' } });
  add('escapement', 6.0, 5.4);
  // water through a clutch, wind on its own
  const water = add('waterwheel', -5.4, 2.3, { flow: 1 }); const plates = add('clutch', -3.2, 2.3); const driven = add('paddle', -1.4, 2.3, { arms: 4, length: 0.5, solid: false });
  join('belt', water, 'wheel', plates, 'wheel', { p: { style: 'cord' } }); join('belt', plates, 'drive', driven, 'wheel', { p: { style: 'vee' } });
  add('windmill', 0.6, 3.3, { size: 1 });
  // electricity
  add('m_motor', 2.0, 0.8, { speed: 24 }); const dynamo = add('m_dynamo', 4.0, 0.8);
  const knife = add('switch', 3.4, 2.3); const lights = add('bulbs', 4.8, 3.6, { length: 3 }); const cell = add('battery', 5.4, 2.2); const lamp = add('lamp', 6.4, 2.4, { hue: 'green' });
  join('wire', dynamo, 'out', knife, 'in'); join('wire', knife, 'out', lights, 'in'); join('wire', dynamo, 'out', cell, 'in'); join('wire', cell, 'out', lamp, 'in');
  addPart(doc, 'window', -0.9, 4.0, { p: { w: 1.4, h: 1.1 }, layer: 0 });
  addPart(doc, 'cat', -2.4, 0.3, { p: { coat: 'black' }, layer: 2 }); addPart(doc, 'plant', -6.3, 0.42, { p: { kind: 'ivy' }, layer: 2 });
  return doc;
}

/** Things pour in, get sliced, chopped and cleft, and heap up. One lever sets the pace of all of it. */
function choppingYard() {
  const { doc, add, join } = builder('Chopping yard');
  const emit = (x, y, p, a = 0) => add('emitter', x, y, p, a);
  add('label', -0.2, 7.5, { text: 'THE CHOPPING YARD', size: 0.32 });
  // boxes dropped through a wire
  const boxes = emit(-5.6, 6.5, { emits: 'box', every: 1.9, keep: 14, scale: 0.9 });
  add('wire', -5.6, 4.7, { length: 1.5 }, 12);
  add('plank', -5.3, 3.3, { length: 1.9 }, -22);
  add('block', -6.6, 1.0, { w: 0.14, h: 2 }); add('block', -3.6, 0.6, { w: 0.14, h: 1.2 });
  // cheese into the knives
  const cheese = emit(-2.2, 6.5, { emits: 'cheese', every: 1.8, keep: 13, scale: 1.2, speed: 0.6 });
  add('chopper', -2.2, 4.0, { blades: 3, radius: 0.7, speed: 45 });
  add('funnel', -2.2, 2.4, { top: 2, gap: 0.7, height: 0.8 });
  add('block', -0.9, 0.5, { w: 0.14, h: 1 });
  // boards carried under the guillotine
  const boards = emit(0.0, 2.6, { emits: 'board', every: 2.8, keep: 9, scale: 0.8, speed: 0.4, spread: 0 });
  add('conveyor', 1.6, 0.9, { length: 4, speed: 0.7 });
  add('guillotine', 2.2, 1.2, { drop: 1.1, every: 1.6 });
  // stone and odd shapes through a saw, into a bin
  const stones = emit(5.2, 6.7, { emits: 'stone', every: 2.2, keep: 12 });
  add('saw', 5.2, 4.7, { radius: 0.65, speed: 90 }, -25);
  add('block', 4.2, 1.1, { w: 0.14, h: 2.2 }); add('block', 6.8, 1.1, { w: 0.14, h: 2.2 });
  const odd = emit(1.9, 6.6, { emits: 'star', every: 2.6, keep: 9, speed: 1.2, spread: 0.7 }, 25);
  const axes = addPart(doc, 'emitter', 3.4, 5.4, { p: { emits: 'axe', every: 3.6, keep: 6 }, a: 20 });
  // one lever for everything that pours
  const lever = add('throttle', -0.1, 4.9, { level: 0.34 });
  for (const e of [boxes, cheese, boards, stones, odd, axes]) join('wire', lever, 'out', e, 'in', { p: { route: 'square', bend: 0.6, color: '#5d6572' } });
  return doc;
}

/** Machines on three levels: some on scaffolding, some bolted to the walls, one hung from the roof. */
function gantry() {
  const { doc, add, join } = builder('Hanging gantry');
  add('label', 0.2, 7.55, { text: 'THE HANGING GANTRY', size: 0.3 });
  add('m_boiler', -1, 0.8, { heat: 3.5 }); add('m_engine', 1, 0.8, { power: 70, speed: 28 }); add('m_flywheel', 3, 0.8, { weight: 3 });
  // a tall scaffold carries a two storey tower
  const tower = add('m_gearbox', -1.2, 3.6, { ratio: '1' }); add('m_cogs', 0.8, 3.6, { count: 6, seed: 4 }); add('m_pistons', -1.2, 5.2, { supply: 'air' });
  // bolted to the side walls
  const left = add('m_whistle', -6, 3.1, { interval: 5 }); add('m_gauges', -6, 4.7);
  const right = add('m_compressor', 6, 3.4);
  // hung under the roof
  const roof = add('m_cogs', 3.9, 5.9, { count: 5, seed: 7 });
  const low = doc.parts.find((q) => q.type === 'm_engine'); const wheel = doc.parts.find((q) => q.type === 'm_flywheel');
  join('belt', low, 'wheel', tower, 'wheel', { p: { style: 'chain' } });
  join('belt', wheel, 'wheel', right, 'wheel', { p: { style: 'flat', marks: 'stitch', color: '#8a5a34', trim: '#efe6cf' } });
  join('belt', right, 'wheel', roof, 'wheel', { p: { style: 'vee' } });
  join('belt', tower, 'wheel', left, 'wheel', { p: { style: 'toothed' } });
  join('pipe', doc.parts.find((q) => q.type === 'm_boiler'), 'steam', left, 'steam_r', { p: { route: 'square', bend: 0.5, thick: 0.8 } });
  join('pipe', right, 'air', doc.parts.find((q) => q.type === 'm_pistons'), 'air_r', { p: { route: 'square', bend: 0.5, thick: 0.8 } });
  return doc;
}

function builder(name) {
  const doc = newDoc(name);
  const add = (type, x, y, p = {}, a = 0) => addPart(doc, type, x, y, { p, a });
  const join = (type, a, aPort, b, bPort, over = {}) => {
    const r = addLink(doc, type, { part: a.id, port: aPort }, { part: b.id, port: bPort }, over);
    if (r.error) throw new Error(`${name}: ${r.error} (${a.type}.${aPort} to ${b.type}.${bPort})`);
    return r.link;
  };
  return { doc, add, join };
}

function chainReaction() {
  const { doc, add, join } = builder('Chain reaction');
  add('label', 0, 7.2, { text: 'ONE THING AFTER ANOTHER', size: 0.34 });
  // 1: a ball rolls down a ramp into a row of dominoes on a shelf
  add('plank', -5.6, 3.62, { length: 2.2 }, -24);
  add('ball', -6.35, 4.35, { radius: 0.2, material: 'steel' });
  add('block', -3.15, 2.9, { w: 3.5, h: 0.2 });
  dominoRow(doc, -4.0, 3.0, 6, 0.6, 0.4);
  const b1 = add('button', -1.4, 3.3, {}, 90);
  // 2: the last domino opens a gate that holds a ball
  const gate = add('gate', 0.1, 5.2, { length: 0.9, rate: 6 });
  add('ball', 0.1, 5.46, { radius: 0.2, material: 'steel' });
  join('wire', b1, 'out', gate, 'in');
  add('plank', 1.1, 3.75, { length: 3.2 }, -17);
  // 3: the ball lands on a pad, which opens the air valve
  const pad = add('pad', 4.0, 2.2, { width: 1.1 });
  add('block', 4.7, 2.45, { w: 0.14, h: 0.7 });
  const comp = add('compressor', 6.2, 3.3, { rate: 1.5, max: 4 });
  const tank = add('tank', 6.1, 1.75, { size: 1, charge: 4 });
  const valve = add('valve', 5.4, 1.0, { when: 'latch' });
  const piston = add('piston', 4.75, 0.3, { travel: 0.8, bore: 0.4, head: 0.45 }, 180);
  join('pipe', comp, 'a', tank, 'b');
  join('pipe', tank, 'a', valve, 'in_');
  join('pipe', valve, 'out_', piston, 'a');
  join('wire', pad, 'out', valve, 'in', { p: { delay: 0.3 } });
  // 4: the piston strikes a ball into the dominoes on the floor
  add('ball', 4.32, 0.22, { radius: 0.22, material: 'wood' });
  dominoRow(doc, 3.1, 0, 6, 0.8, 0.45, -1);
  const b2 = add('button', 0.25, 0.45, {}, -90);
  // 5: which lets go of a hammer, which rings a bell, which starts the winch
  const hammer = add('hammer', -2.2, 2.2, { length: 1.4, held: true }, -90);
  join('wire', b2, 'out', hammer, 'in');
  const bell = add('bell', -0.92, 1.14, { when: 'on' });
  const lamp = add('lamp', -0.9, 2.2, { when: 'latch', hue: 'amber' });
  join('wire', bell, 'out', lamp, 'in');
  const winch = add('motor', -5.4, 2.0, { teeth: 10, speed: 24, power: 80, when: 'latch' });
  const bucket = add('weight', -5.1, 0.35, { mass: 3 });
  join('rope', winch, 'wheel', bucket, 'hook');
  join('wire', bell, 'out', winch, 'in', { p: { delay: 0.6 } });
  const lamp2 = add('lamp', -4.2, 2.0, { when: 'latch', hue: 'green' });
  join('wire', bell, 'out', lamp2, 'in', { p: { delay: 1.4 } });
  return doc;
}

function cogWorks() {
  const { doc, add, join } = builder('Cog works');
  add('label', -4.6, 6.9, { text: 'COG WORKS', size: 0.4 });
  const motor = add('motor', -5.2, 4.6, { teeth: 12, speed: 36, power: 90 });
  const big = add('cog', -4.12, 4.6, { teeth: 24 });
  const small = add('cog', -4.12, 4.6, { teeth: 10 });
  const top = add('cog', -3.029, 5.23, { teeth: 32 });
  const crank = add('crank', -0.4, 5.9, { radius: 0.55, pin: 0.7 });
  join('belt', top, 'wheel', crank, 'wheel', { p: { style: 'toothed' } });
  const ram = add('slider', 1.7, 5.9, { travel: 1.4, start: 0.5, w: 0.7, h: 0.35 });
  join('rod', crank, 'pin', ram, 'head');
  // a cam on a belt lifts a striker into a bell
  const cam = add('cam', -5.2, 1.7, { radius: 0.35, lift: 0.4 });
  join('belt', motor, 'wheel', cam, 'wheel');
  add('slider', -5.2, 2.05, { travel: 1.2, start: 0.35, w: 0.22, h: 0.6 }, 90);
  const bell = add('bell', -5.2, 2.9, { solid: false });
  const lamp = add('lamp', -6.2, 3.0, { hue: 'red' });
  join('wire', bell, 'out', lamp, 'in');
  // balls ride a conveyor driven off the big cog, and turn a paddle wheel on the way down
  const belt = add('conveyor', 0.4, 2.5, { length: 4.4, motor: false });
  join('belt', big, 'wheel', belt, 'wheel', { p: { style: 'chain', marks: 'tracer' } });
  add('feeder', -1.2, 3.8, { interval: 1.6, count: 10, full: 'reuse', radius: 0.17, material: 'wood' });
  add('paddle', 3.55, 1.2, { arms: 5, length: 0.75 });
  add('plank', 5.6, 0.45, { length: 2.4 }, 9);
  // a weight bouncing on a spring
  const peg = add('peg', 5.2, 6.6);
  const bob = add('weight', 5.2, 4.2, { mass: 3 });
  join('spring', peg, 'peg', bob, 'hook', { p: { stiff: 22, rest: 0.8 } });
  return doc;
}

function pneumaticFolly() {
  const { doc, add, join } = builder('Pneumatic folly');
  add('label', 0, 7.2, { text: 'HOT AIR DEPARTMENT', size: 0.34 });
  const comp = add('compressor', -6.2, 0.35, { rate: 4, max: 4.5 });
  const tank = add('tank', -4.9, 0.55, { size: 2, charge: 3.5 });
  join('pipe', comp, 'a', tank, 'a');
  // two pistons bat rubber balls up their chutes in turn
  for (const [x, period, delay] of [[-2.8, 2.2, 0], [-0.7, 3.1, 0.5]]) {
    const valve = add('valve', x - 0.85, 0.5);
    const piston = add('piston', x, 1.5, { travel: 0.7, bore: 0.4, head: 0.5, spring: 16 }, 90);
    const timer = add('timer', x - 0.95, 2.2, { period, duty: 0.25 });
    join('pipe', tank, 'b', valve, 'in_');
    join('pipe', valve, 'out_', piston, 'a');
    join('wire', timer, 'out', valve, 'in', { p: { delay } });
    add('block', x - 0.48, 3.7, { w: 0.1, h: 3.4 });
    add('block', x + 0.48, 3.7, { w: 0.1, h: 3.4 });
    add('ball', x, 2.1, { radius: 0.22, material: 'rubber' });
    const eye = add('sensor', x, 3.2, { length: 0.8 });
    const lamp = add('lamp', x, 5.9, { hue: delay ? 'blue' : 'green' });
    join('wire', eye, 'out', lamp, 'in');
  }
  // a cork ball riding a jet of air
  const fan = add('compressor', 3.2, 0.35, { rate: 3, max: 4 });
  const jet = add('nozzle', 1.7, 0.9, { force: 5, reach: 3.6 }, 90);
  join('pipe', fan, 'a', jet, 'a');
  add('block', 1.2, 3.4, { w: 0.1, h: 3.4 });
  add('block', 2.2, 3.4, { w: 0.1, h: 3.4 });
  add('ball', 1.7, 2.6, { radius: 0.26, material: 'cork' });
  // a cam pumps a pair of bellows that blow a whistle
  const cam = add('cam', 5.1, 1.42, { radius: 0.32, lift: 0.5 });
  const motor = add('motor', 5.1, 1.42, { teeth: 8, speed: 36, power: 100 });
  const bellows = add('bellows', 5.1, 0, { width: 0.9, height: 0.7, spring: 14 });
  const gauge = add('gauge', 6.3, 2.2);
  const whistle = add('whistle', 6.3, 3.6, { pitch: 620 });
  join('pipe', bellows, 'a', gauge, 'a');
  join('pipe', gauge, 'a', whistle, 'a');
  // and one more whistle, because there was one spare
  const valve = add('valve', -5.6, 3.5);
  const timer = add('timer', -5.6, 4.7, { period: 4.5, duty: 0.2 });
  const horn = add('whistle', -4.4, 4.5, { pitch: 980 });
  join('pipe', tank, 'b', valve, 'in_');
  join('pipe', valve, 'out_', horn, 'a');
  join('wire', timer, 'out', valve, 'in');
  return doc;
}

function pulleyParade() {
  const { doc, add, join } = builder('Pulley parade');
  add('label', 0.4, 7.3, { text: 'THE PULLEY PARADE', size: 0.34 });
  // a crank hauls a weight up and down over two pulleys
  const crank = add('motor', -5.4, 1.6, { teeth: 22, speed: 24, power: 100, pin: 0.75 });
  const p1 = add('pulley', -5.0, 5.6, { radius: 0.35 });
  const p2 = add('pulley', -3.6, 5.6, { radius: 0.35 });
  const lift = add('weight', -3.25, 3.0, { mass: 4 });
  join('rope', crank, 'pin', lift, 'hook', { via: [p1.id, p2.id] });
  // balls drop on a seesaw and tip it one way, then the other
  for (const [x, delay] of [[-0.95, 0], [0.95, 1.7]]) {
    const clock = add('timer', x * 2.1, 6.1, { period: 3.4, duty: 0.2 });
    const hopper = add('feeder', x, 4.9, { count: 6, full: 'reuse', radius: 0.18, material: 'steel' });
    join('wire', clock, 'out', hopper, 'in', { p: { delay } });
  }
  add('lever', 0, 3.2, { length: 3, pivot: 0.5, swing: 22, density: 0.8 });
  add('block', 0, 2.7, { w: 0.24, h: 0.7 });
  // whatever falls off the ends turns the wheels below
  add('paddle', -1.9, 1.3, { arms: 4, length: 0.7 });
  add('paddle', 1.9, 1.3, { arms: 4, length: 0.7 });
  // a counterweighted pair
  const p3 = add('pulley', 4.4, 6.2, { radius: 0.5 });
  const heavy = add('weight', 3.9, 4.6, { mass: 5 });
  const light = add('box', 4.9, 1.4, { w: 0.6, h: 0.6, material: 'wood' });
  join('rope', heavy, 'hook', light, 'hook', { via: [p3.id] });
  const eye = add('sensor', 3.9, 2.1, { length: 0.9 });
  const bell = add('bell', 4.9, 4.4);
  const lamp = add('lamp', 3.2, 2.2);
  join('wire', eye, 'out', lamp, 'in');
  // a springy bumper corner
  const pegA = add('peg', 5.5, 3.2);
  const knob = add('ball', 6.2, 2.0, { radius: 0.25, material: 'rubber' });
  join('spring', pegA, 'peg', knob, 'centre', { p: { stiff: 12 } });
  return doc;
}

export const EXAMPLES = [
  { id: 'cozy', tab: 'Engine', name: 'Tinkerer’s workshop', about: 'A grain mill and its engine, lights from the shaft, a windmill, a clock and a cat.', make: tinkererWorkshop },
  { id: 'gantry', tab: 'Engine', name: 'Hanging gantry', about: 'Machines on scaffolding, bolted to the walls and hung from the roof.', make: gantry },
  { id: 'bench', tab: 'Engine', name: 'Mechanism bench', about: 'Rack, worm, Geneva drive, ratchet, clutch, clock, water, wind and a lighting circuit, one beside another.', make: mechanismBench },
  { id: 'grand', tab: 'Engine', name: 'Grand engine', about: 'Three storeys of boiler, engine, cogs, pistons, whistles and an ore line, all on one drive.', make: grandEngine },
  { id: 'boiler', tab: 'Engine', name: 'Boiler house', about: 'Boiler, engine, compressor and whistle: a small engine to build on.', make: boilerHouse },
  { id: 'cogs', tab: 'Engine', name: 'Cog works', about: 'Loose parts: a gear train, belts, a crank ram, a cam striker and a conveyor of balls.', make: cogWorks },
  { id: 'air', tab: 'Engine', name: 'Pneumatic folly', about: 'Loose parts: pistons on timers, a ball on an air jet, bellows and whistles.', make: pneumaticFolly },
  { id: 'yard', tab: 'Items', name: 'Chopping yard', about: 'Emitters pour out things that get sliced, chopped and heaped up, all paced by one lever.', make: choppingYard },
  { id: 'chain', tab: 'Goldberg', name: 'Chain reaction', about: 'Ball, dominoes, gate, air piston, hammer, bell and winch, each setting off the next.', make: chainReaction },
  { id: 'pulleys', tab: 'Goldberg', name: 'Pulley parade', about: 'Ropes over pulleys, a seesaw, paddle wheels and springs.', make: pulleyParade },
];
export const exampleById = (id) => EXAMPLES.find((e) => e.id === id) || null;
