// The house game: the cutaway house, what its people want next, what they say about it, and one way to build each job.
// Pure, so that it can be tested without a screen. Progress is kept apart from the machine, so undo never rewinds the story.
import { newDoc, addPart, addLink } from './doc.js';

export const HOUSE_WORLD = Object.freeze({ width: 16, height: 14, ground: 8.4 });
export const isHouse = (doc) => Number.isFinite(doc?.world?.ground);
/** The highest a machine may stand: under the floor boards. */
export const roomUnder = (world) => world.ground - 0.3;

export const PEOPLE = { owner: 'Professor Quill', orb: 'Dennis the orb' };

export const GOALS = [
  { id: 'light', title: 'Light the kitchen', needs: 'Make electricity with a turning dynamo and wire it to the kitchen light socket under the floor.' },
  { id: 'micro', title: 'Cook the frozen dinner', needs: 'Belt a turning wheel to the microwave drive, and pipe steam into its heat inlet.' },
  { id: 'free', title: 'The kitchen is yours', needs: 'Build whatever you like down there. More is more. More rooms are coming later.' },
];

/** The kitchen with nothing built under it yet. */
export function houseDoc() {
  const doc = newDoc('The house');
  doc.world = { ...doc.world, ...HOUSE_WORLD };
  for (const [type, x, y] of [['h_light', -2.6, 7.75], ['h_micro', 2.6, 7.7]]) addPart(doc, type, x, y).locked = true;
  return doc;
}
export const newProgress = () => ({ stage: 0, said: {} });
export const cleanProgress = (raw) => ({ stage: [0, 1, 2].includes(raw?.stage) ? raw.stage : 0, said: raw?.said && typeof raw.said === 'object' ? Object.fromEntries(Object.entries(raw.said).filter(([, v]) => Number.isInteger(v)).slice(0, 40)) : {} });

const owner = (text) => ({ who: 'owner', text }); const orb = (text) => ({ who: 'orb', text });

/** What is said on arriving, for where the story has got to. */
export function openingLines(progress) {
  if (progress.stage === 0) return [orb('Good evening. I am Dennis. I float. Up there is the house; down here is a great deal of nothing.'), owner('Dennis, I cannot find my own elbows. Somebody light this kitchen!'), orb('Build something down here that makes electricity, and wire it to the light socket. Then press Run.')];
  if (progress.stage === 1) return [owner('The light is a triumph. The dinner is still a brick.'), orb('The microwave wants a belt on its drive wheel and a steam pipe for its heat.')];
  return [orb('The kitchen runs. Build as much as you please down here. I will be floating.')];
}

// what is said when something happens; several of a kind are taken in turn
const REMARKS = {
  pop: [[owner('POP! Now I am in the dark with glass in my slippers.'), orb('Rather too much electricity. The bulb comes back shortly.')], [owner('That was my last good bulb. It was also my last bad one.')]],
  plate: [[owner('My plate has left! It went past at tremendous speed.'), orb('The turntable is spinning too fast. A bigger wheel on the microwave end, or a slower engine.')], [owner('Duck! Crockery!')]],
  boom: [[owner('BANG. The door is in the hall and dinner is on the ceiling.'), orb('Far too much heat. Magnificent, but too much.')], [owner('I have eyebrows no longer.')]],
  burnt: [[owner('This is charcoal. I asked for lasagne.'), orb('Hot enough to burn. Ease off the steam.')], [owner('Crunchy. Black. Regrettable.')]],
  cold: [[orb('That pipe is blowing cold air into the microwave. Heat has to be steam.')]],
  uneven: [[owner('One side is lava and the other is a glacier.'), orb('There is heat but the turntable is not turning. Belt something to its wheel.')]],
  chilly: [[owner('Round and round it goes, perfectly frozen.'), orb('It turns, but there is no heat. Pipe in some steam.')]],
};

/** Something happened in the machine. Moves the story on if it should, and returns what is said. */
export function react(progress, what) {
  if (what === 'lit') {
    if (progress.stage !== 0) return [];
    progress.stage = 1;
    return [owner('Let there be me! Oh, look at this kitchen. Dreadful.'), owner('And now I can see the microwave. There has been a dinner in it since spring.'), orb('The microwave wants two things: a belt turning its drive wheel, and a steam pipe for heat.')];
  }
  if (what === 'ding') {
    if (progress.stage === 0) return [owner('Something went ping in the dark. I do not eat what I cannot see.')];
    if (progress.stage === 1) { progress.stage = 2; return [owner('DING! Hot all the way through, and only slightly dizzy.'), orb('Kitchen complete. Build whatever you please: more is more. Other rooms are coming later.')]; }
    return [owner('Ding! Seconds!')];
  }
  const list = REMARKS[what]; if (!list) return [];
  const n = progress.said[what] || 0; progress.said[what] = n + 1;
  return list[n % list.length];
}

/** Dennis looks at what is really arriving and says what is missing. sim may be null before the first run. */
export function hintLines(progress, sim) {
  const part = (type) => sim && [...sim.parts.values()].find((P) => P.part.type === type);
  const wired = (id, port) => sim?.doc.links.some((l) => (l.a.part === id && l.a.port === port) || (l.b.part === id && l.b.port === port));
  if (progress.stage === 0) {
    const L = part('h_light'); const has = (t) => sim?.doc.parts.some((q) => q.type === t);
    if (!has('m_dynamo')) return [orb('Electricity comes from a dynamo. A boiler feeds a steam engine, and the engine turns the dynamo. Bolt the three side by side.')];
    if (!L || !wired(L.part.id, 'in')) return [orb('There is a dynamo but no wire. Choose the connect tool, then tap the dynamo’s power dot and the light socket.')];
    if (sim.t < 1) return [orb('It is wired. Press Run.')];
    if (L.h.power < 0.35) return [orb('The wire is on, but little is coming down it. Is the dynamo’s shaft turning? The engine needs steam.')];
    return [orb('Power is arriving. Keep it running a moment.')];
  }
  if (progress.stage === 1) {
    const M = part('h_micro');
    if (!M || !wired(M.part.id, 'wheel')) return [orb('Belt any turning wheel to the round drive under the microwave.')];
    if (!wired(M.part.id, 'heat')) return [orb('Now a pipe from a steam port to the microwave’s other inlet.')];
    if (sim.t < 1) return [orb('Both are connected. Press Run.')];
    if (M.h.spin < 6) return [orb('The drive is barely turning. Is the engine at the other end of that belt going?')];
    if (M.h.heat < 0.3) return [orb('Not enough heat. More boilers, or more pipes. Cold air will not do.')];
    return [orb('It is cooking. Listen for the ding.')];
  }
  return [orb('Try three boilers on the microwave. For science.')];
}

/** The first free spot along the bottom for a row of modules. */
function freeRow(doc, count, from) {
  const taken = (x, y) => doc.parts.some((q) => Math.abs(q.x - x) < 1.8 && Math.abs(q.y - y) < 1.4);
  const half = doc.world.width / 2;
  for (let y = 0.8; y < doc.world.ground - 2; y += 1.6) {
    const starts = []; for (let x = -half + 1; x + (count - 1) * 2 <= half - 1 + 0.01; x += 1) starts.push(x);
    starts.sort((a, b) => Math.abs(a - from) - Math.abs(b - from));
    const x = starts.find((s) => Array.from({ length: count }, (_, i) => s + i * 2).every((q) => !taken(q, y)));
    if (x != null) return { x, y };
  }
  return null;
}

/** Dennis builds one way of doing the present job, beside whatever is already there. Returns whether there was room. */
export function showOneWay(doc, stage) {
  const find = (type) => doc.parts.find((q) => q.type === type);
  const row = (types, from) => { const at = freeRow(doc, types.length, from); return at && types.map((t, i) => addPart(doc, t, at.x + i * 2, at.y)); };
  const join = (type, a, ap, b, bp, over = {}) => addLink(doc, type, { part: a.id, port: ap }, { part: b.id, port: bp }, over);
  if (stage === 0) {
    const light = find('h_light'); const made = light && row(['m_boiler', 'm_engine', 'm_dynamo'], -7);
    if (!made || made.some((q) => !q)) return false;
    join('wire', made[2], 'out', light, 'in');
    return true;
  }
  const micro = find('h_micro'); const made = micro && row(['m_boiler', 'm_engine'], 1);
  if (!made || made.some((q) => !q)) return false;
  join('belt', made[1], 'wheel', micro, 'wheel');
  join('pipe', made[0], 'steam', micro, 'heat', { p: { route: 'square', bend: 0.4, thick: 0.9 } });
  return true;
}
