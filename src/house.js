// The house game: the cutaway house, what its people want next, what they say about it, and one way to build each job.
// Pure, so that it can be tested without a screen. Progress is kept apart from the machine, so undo never rewinds the story.
import { newDoc, addPart } from './doc.js';
import { ITEMS, ITEM_TYPES, FLOWS, isAppliance } from './appliances.js';
import { feeds, joinNeed, chains, gives } from './houselinks.js';

export const HOUSE_WORLD = Object.freeze({ width: 18, height: 14, ground: 9.6 });
/** How far under the ground line the middle of each socket hangs. */
export const SOCKET_DROP = 0.58;
export const isHouse = (doc) => Number.isFinite(doc?.world?.ground);
/** The highest a machine may stand: under the floor boards. */
export const roomUnder = (world) => world.ground - 0.3;

export const PEOPLE = { owner: 'Professor Quill', orb: 'Dennis the orb' };

/** The jobs in the order they are asked for. After the light, they can be finished in any order. */
export const GOALS = [
  { item: 'h_light', title: 'Light the kitchen', needs: 'Make electricity with a turning dynamo and wire it to the light socket under the floor.' },
  { item: 'h_micro', title: 'Cook the frozen dinner', needs: 'The microwave wants a turning wheel belted to its drive, and steam piped in for heat.' },
  { item: 'h_toaster', title: 'Make some toast', needs: 'The toaster wants electricity, and a turning drive to wind its spring.' },
  { item: 'h_kettle', title: 'Boil the kettle', needs: 'The kettle wants steam to boil it, and electricity for its whistle lamp.' },
  { item: 'h_sink', title: 'Fill the sink', needs: 'The sink wants water, piped from a pump on a turning shaft.' },
  { item: 'h_fridge', title: 'Chill the fridge', needs: 'The fridge wants a turning drive, and plain air piped from a compressor.' },
];
export const FREE = { item: null, title: 'The kitchen is yours', needs: 'Build whatever you like down there. More is more. More rooms are coming later.' };

/** Puts the house, its size and its household things where they belong; used for new houses and for older saved ones. */
export function furnish(doc) {
  doc.world = { ...doc.world, ...HOUSE_WORLD };
  for (const type of ITEM_TYPES) {
    let q = doc.parts.find((x) => x.type === type);
    if (!q) q = addPart(doc, type, ITEMS[type].x, HOUSE_WORLD.ground - SOCKET_DROP);
    q.x = ITEMS[type].x; q.y = Math.round((HOUSE_WORLD.ground - SOCKET_DROP) * 1000) / 1000; q.a = 0; q.layer = 1; q.locked = true;
  }
  return doc;
}
/** The kitchen with nothing built under it yet. */
export const houseDoc = () => furnish(newDoc('The house'));

export const newProgress = () => ({ done: {}, said: {} });
export function cleanProgress(raw) {
  const done = {};
  for (const type of ITEM_TYPES) if (raw?.done?.[type] === true) done[type] = true;
  // houses saved when there were only two jobs kept a number
  if (!raw?.done && raw?.stage >= 1) done.h_light = true;
  if (!raw?.done && raw?.stage === 2) done.h_micro = true;
  const said = raw?.said && typeof raw.said === 'object' ? Object.fromEntries(Object.entries(raw.said).filter(([, v]) => Number.isInteger(v)).slice(0, 60)) : {};
  return { done, said };
}
/** The number of the job now wanted; GOALS.length once all are done. */
export const stageOf = (progress) => { const i = GOALS.findIndex((g) => !progress.done[g.item]); return i < 0 ? GOALS.length : i; };
export const goalOf = (progress) => GOALS[stageOf(progress)] || FREE;

const owner = (text) => ({ who: 'owner', text }); const orb = (text) => ({ who: 'orb', text });

const ASKING = {
  h_light: [orb('Good evening. I am Dennis. I float. Up there is the house; down here is a great deal of nothing.'), owner('Dennis, I cannot find my own elbows. Somebody light this kitchen!'), orb('Build something down here that makes electricity, and join it to the light. Then press Run.')],
  h_micro: [owner('Now I can see the microwave. There has been a dinner in it since spring.'), orb('The microwave wants two things: a belt turning its drive, and a steam pipe for heat.')],
  h_toaster: [owner('Civilised people have toast. I intend to be one.'), orb('The toaster wants electricity, and a turning drive to wind its spring.')],
  h_kettle: [owner('Toast without tea is a sort of crime.'), orb('The kettle wants steam to boil it, and electricity for its whistle lamp.')],
  h_sink: [owner('Look at these plates. I require water, in quantity but not too much.'), orb('Pipe water to the sink from a pump. A pump wants a turning shaft.')],
  h_fridge: [owner('The butter has become soup.'), orb('The fridge wants a turning drive and a pipe of plain air. Steam will only warm it.')],
};
const FINISHED = {
  h_light: [owner('Let there be me! Oh, look at this kitchen. Dreadful.')],
  h_micro: [owner('DING! Hot all the way through, and only slightly dizzy.')],
  h_toaster: [owner('Golden! A slice of pure engineering.')],
  h_kettle: [owner('Tea. At last I am myself again.')],
  h_sink: [owner('Clean plates! I had forgotten they were blue.')],
  h_fridge: [owner('Cold butter. I could weep, and it would freeze.')],
};
const ALL_DONE = orb('The whole kitchen works. Build whatever you please: more is more. Other rooms are coming later.');

/** What is said on arriving, for where the story has got to. */
export function openingLines(progress) {
  const goal = goalOf(progress);
  return goal.item ? ASKING[goal.item] : [orb('The kitchen runs. Build as much as you please down here. I will be floating.')];
}

// what is said when something happens; several of a kind are taken in turn
const REMARKS = {
  pop: [[owner('POP! Now I am in the dark with glass in my slippers.'), orb('Rather too much electricity. The bulb comes back shortly.')], [owner('That was my last good bulb. It was also my last bad one.')]],
  plate: [[owner('My plate has left! It went past at tremendous speed.'), orb('The turntable spins too fast. Use a slower engine, or a bigger wheel on the microwave end.')], [owner('Duck! Crockery!')]],
  boom: [[owner('BANG. The door is in the hall and dinner is on the ceiling.'), orb('Far too much heat. Magnificent, but too much.')], [owner('I have eyebrows no longer.')]],
  burnt: [[owner('This is charcoal. I asked for lasagne.'), orb('Hot enough to burn. Ease off the steam.')], [owner('Crunchy. Black. Regrettable.')]],
  stewed: [[owner('This tea is black and could tar a roof.'), orb('Hot enough to stew it. Ease off the steam.')]],
  launch: [[owner('The toast is on the ceiling. It seems happy there.'), orb('The drive is winding the spring too fast.')], [owner('Incoming breakfast!')]],
  charred: [[owner('That toast is a roof tile now.'), orb('Too much electricity in the toaster.')], [owner('I smell a small volcano.')]],
  geyser: [[owner('The kettle has become a fountain!'), orb('Too much steam. One boiler is plenty for one kettle.')], [owner('It is raining tea. Indoors.')]],
  zap: [[owner('ZZAP. My hair was already like this, mostly.'), orb('Too much electricity in the kettle.')]],
  flood: [[owner('I am paddling in my own kitchen!'), orb('Too much water. One pump is a tap; three are a river.')], [owner('Man the buckets! Woman the buckets! Orb the buckets!')]],
  iceberg: [[owner('There is a glacier where my fridge was.'), orb('Far too much cold air.')], [owner('A penguin has asked to move in.')]],
  walk: [[owner('The fridge is walking away with my cheese!'), orb('Its compressor drive is spinning too fast.')]],
  melt: [[orb('That pipe is putting steam into the fridge. It wants plain air from a compressor.')]],
  coldpipe: [[orb('That pipe is blowing cold air where heat belongs. It has to be steam.')]],
  want_power: [[orb('Something there still wants electricity.')]],
  want_turn: [[owner('Nothing is going round.'), orb('Something there still wants a turning drive.')]],
  want_heat: [[orb('Something there still wants steam.')]],
  want_cold: [[orb('Something there still wants plain air.')]],
  want_water: [[orb('Something there still wants water.')]],
};
export const MISHAPS = Object.keys(REMARKS);

/** Something happened in the machine. Moves the story on if it should, and returns what is said. */
export function react(progress, what) {
  const type = ITEM_TYPES.find((t) => ITEMS[t].done === what);
  if (type) {
    if (type !== 'h_light' && !progress.done.h_light) return [owner('Something happened in the dark. I do not trust what I cannot see.')];
    if (progress.done[type]) return type === 'h_light' ? [] : [owner(`${ITEMS[type].name}, again. Splendid.`)];
    progress.done[type] = true;
    const goal = goalOf(progress);
    return [...FINISHED[type], ...(goal.item ? ASKING[goal.item] : [ALL_DONE])];
  }
  const list = REMARKS[what]; if (!list) return [];
  const n = progress.said[what] || 0; progress.said[what] = n + 1;
  return list[n % list.length];
}

const HOW = {
  power: 'Electricity comes from a dynamo. A boiler feeds a steam engine, and the engine turns the dynamo.',
  turn: 'Any turning wheel will do. A boiler and a steam engine bolted together make one.',
  heat: 'Steam comes from a boiler.',
  cold: 'Plain air comes from an air compressor, turned by an engine.',
  water: 'Water comes from a water pump, turned by an engine.',
};

/** Dennis looks at what is really joined and arriving, and says what is missing. sim may be null before the first run. */
export function hintLines(progress, doc, sim) {
  const goal = goalOf(progress);
  if (!goal.item) return [orb('Try three boilers on the microwave. For science.')];
  const chain = chains(doc, sim).find((c) => c.type === goal.item); const name = ITEMS[goal.item].name.toLowerCase();
  if (!chain) return [orb(`I cannot find the ${name}. Start the kitchen over.`)];
  const first = (state) => chain.needs.find((n) => n.state === state);
  const none = first('none');
  if (none) {
    const have = doc.parts.some((q) => !isAppliance(q.type) && gives(q.type)[0] === none.need);
    return [orb(have ? `Join something to the ${name} for ${FLOWS[none.need].label.toLowerCase()}. Tap its socket and pick from the list.` : `${HOW[none.need]} The ${name} wants it.`)];
  }
  if (first('joined')) return [orb('All joined. Press Run.')];
  const wait = first('wait');
  if (wait) return [orb(`The ${FLOWS[wait.need].label.toLowerCase()} is joined but too little arrives. Is that machine really running?`)];
  const much = first('much');
  if (much) return [orb(`Rather too much ${FLOWS[much.need].label.toLowerCase()}. Something will give.`)];
  return [orb(`The ${name} is working. Give it a moment.`)];
}

/** The first free spot for a row of modules, as near as can be to under x. */
function freeRow(doc, count, from) {
  const taken = (x, y) => doc.parts.some((q) => !isAppliance(q.type) && Math.abs(q.x - x) < 1.95 && Math.abs(q.y - y) < 1.55);
  const half = doc.world.width / 2;
  // rows keep clear of one another, so that one row never bolts itself to the next
  for (let y = 0.8; y < doc.world.ground - 2.2; y += 2.4) {
    const starts = []; for (let x = -half + 1; x + (count - 1) * 2 <= half - 1 + 0.01; x += 1) starts.push(x);
    const mid = (s) => Math.abs(s + (count - 1) - from);
    starts.sort((a, b) => mid(a) - mid(b));
    // leave a gap beside neighbours so that separate rows do not bolt themselves together
    const x = starts.find((s) => Array.from({ length: count + 2 }, (_, i) => s + (i - 1) * 2).every((q, i) => (i === 0 || i === count + 1 ? !doc.parts.some((p) => !isAppliance(p.type) && Math.abs(p.x - q) < 0.95 && Math.abs(p.y - y) < 0.8) : !taken(q, y))));
    if (x != null) return { x, y };
  }
  return null;
}

const ROWS = { power: ['m_boiler', 'm_engine', 'm_dynamo'], turn: ['m_boiler', 'm_engine'], heat: ['m_boiler'], cold: ['m_boiler', 'm_engine', 'm_compressor'], water: ['m_boiler', 'm_engine', 'm_pump'] };
const SOURCE = { power: 'm_dynamo', turn: 'm_engine', cold: 'm_compressor', water: 'm_pump' };

/** Dennis builds one way of doing the present job, using what is there where that is safe. Returns whether it all fitted. */
export function showOneWay(doc, stage) {
  const goal = GOALS[stage]; const item = goal && doc.parts.find((q) => q.type === goal.item); if (!item) return false;
  // the needs that bring a whole row come first, so that the others can share it
  const order = ['cold', 'water', 'power', 'turn', 'heat'];
  const needs = ITEMS[goal.item].needs.filter((need) => !feeds(doc, item, need).length).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  for (const need of needs) {
    // steam is used up, so every thing that wants heat has a boiler of its own
    let from = SOURCE[need] && doc.parts.find((q) => q.type === SOURCE[need]);
    if (!from) {
      const at = freeRow(doc, ROWS[need].length, item.x); if (!at) return false;
      const made = ROWS[need].map((type, i) => addPart(doc, type, at.x + i * 2, at.y)); if (made.some((q) => !q)) return false;
      from = made.at(-1);
    }
    if (!joinNeed(doc, item, need, from).link) return false;
  }
  return true;
}
