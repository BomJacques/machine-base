// The house on screen: going in and out (the house and the workshop are saved apart), the old-fashioned text box
// where Professor Quill and Dennis speak, the three easy ways of connecting, and the House tab.
import { houseDoc, furnish, isHouse, newProgress, cleanProgress, openingLines, react, hintLines, showOneWay, roomUnder, stageOf, goalOf, PEOPLE, HOUSE_WORLD } from './house.js';
import { ITEMS, ITEM_TYPES, FLOWS, RANGE, isAppliance } from './appliances.js';
import { feeds, suppliers, joinNeed, unjoin, connectPair, autoJoin, chains, offers, cluster } from './houselinks.js';
import { PARTS } from './parts.js';
import { cleanDoc, partById } from './doc.js';
import { footprint, SUPPORT_MODES } from './supports.js';
import { pen, palette, LOOK_DEFAULTS } from './draw.js';
import { dennis, quill, itemBox } from './housedraw.js';

const HOUSE_KEY = 'machinebase.house'; const PROGRESS_KEY = 'machinebase.house.progress'; const WORKSHOP_KEY = 'machinebase.workshop'; const OPTIONS_KEY = 'machinebase.house.options';
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };

/** The view that leaves room under the house for the text box. */
export const houseView = () => ({ x: 0, y: HOUSE_WORLD.height / 2 - 1.7, zoom: 0.86 });
/** Nothing is built through the floor boards: anything poking above them is lowered. */
export function keepUnder(doc) {
  if (!isHouse(doc)) return;
  const top = roomUnder(doc.world);
  for (const q of doc.parts) { if (isAppliance(q.type)) continue; const over = footprint(q).y1 - top; if (over > 0.001) q.y = Math.round((q.y - over) * 1000) / 1000; }
}

const MAKERS = { power: 'a dynamo', turn: 'a steam engine', heat: 'a boiler', cold: 'an air compressor', water: 'a water pump' };
const PARTS_FOR = { power: ['m_boiler', 'm_engine', 'm_dynamo'], turn: ['m_boiler', 'm_engine'], heat: ['m_boiler', 'm_furnace'], cold: ['m_boiler', 'm_engine', 'm_compressor'], water: ['m_boiler', 'm_engine', 'm_pump'] };
const SHORT = { m_boiler: 'Boiler', m_engine: 'Steam engine', m_dynamo: 'Dynamo', m_furnace: 'Furnace', m_compressor: 'Compressor', m_pump: 'Water pump' };

/** app: { S, h, btn, section, hint, boolRow, chip, change, replaceDoc, workshopDoc, setMessage, renderPanel, render, shownSim, setLook, menu, startPairing, toEdit } */
export function createHouse(app) {
  const { S, h, btn, section, hint } = app;
  let progress = cleanProgress(read(PROGRESS_KEY)); let queue = []; let box = null; let typing = 0; let shown = 0; let waiting = 0; let heard = { sim: null, n: 0 };
  const options = { snap: false, colours: true, guide: true, every: false, ...(read(OPTIONS_KEY) || {}) };
  const inside = () => isHouse(S.doc);
  const keep = () => write(PROGRESS_KEY, progress);
  const setOption = (k, v) => { options[k] = v; write(OPTIONS_KEY, options); if (k === 'colours') app.setLook('flow', v); else { if (k === 'every') app.refreshTools(); app.renderPanel(); app.render(); } };

  // ---------- the text box ----------
  function portrait(canvas, who) {
    const c = canvas.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height);
    const k = who === 'orb' ? canvas.width / 1.25 : canvas.width / 1.05;
    c.translate(canvas.width / 2, canvas.height / 2); c.scale(k, -k); c.lineJoin = 'round'; c.lineCap = 'round';
    const look = { ...LOOK_DEFAULTS, effects: false }; const p = pen(c, palette(look), look, 1.4 / k); p.look = look;
    if (who === 'orb') dennis(p, 0, 0, 1); else { c.translate(0, -1.46); quill(p, 0, 0, 1, 'happy'); }
  }
  function showLine() {
    clearInterval(typing); typing = 0;
    if (!box) return;
    const line = queue[0]; box.hidden = !line || !inside(); if (box.hidden) return;
    box.dataset.who = line.who; box.querySelector('strong').textContent = PEOPLE[line.who]; portrait(box.querySelector('canvas'), line.who);
    const p = box.querySelector('p'); const full = box.querySelector('.sr-line'); full.textContent = `${PEOPLE[line.who]}: ${line.text}`;
    shown = 0; p.textContent = ''; clearTimeout(waiting);
    typing = setInterval(() => { shown += 2; p.textContent = line.text.slice(0, shown); if (shown >= line.text.length) { clearInterval(typing); typing = 0; move(); } }, 24);
    box.querySelector('.talk-more').textContent = queue.length > 1 ? '▼' : '✕';
  }
  /** While the machine runs, the talk moves on by itself so that it does not sit over the works. */
  function move() { clearTimeout(waiting); waiting = setTimeout(() => { if (!queue.length) return; if (S.playing) advance(); else move(); }, 6000); }
  /** A tap finishes the sentence, then moves on. */
  function advance() {
    if (typing) { clearInterval(typing); typing = 0; box.querySelector('p').textContent = queue[0].text; move(); return; }
    queue.shift(); showLine();
  }
  function say(lines, { now = false, first = false } = {}) {
    if (!lines.length) return;
    const idle = !queue.length;
    queue = now ? [...lines] : (first ? [...lines, ...queue] : [...queue, ...lines]).slice(0, 8);
    if (idle || now || first) showLine();
  }
  const hush = () => { queue = []; showLine(); };
  function element() {
    box = h('div', { class: 'talk', testid: 'house-talk', hidden: true, onClick: advance },
      h('canvas', { width: 128, height: 128, 'aria-hidden': 'true' }),
      h('div', { class: 'talk-words' }, h('strong', null), h('p', { testid: 'house-line', 'aria-hidden': 'true' }), h('span', { class: 'sr sr-line', 'aria-live': 'polite' })),
      h('button', { type: 'button', class: 'talk-more', testid: 'house-next', 'aria-label': 'Next' }, '▼'));
    return box;
  }

  // ---------- going in and out ----------
  /** The house is written to its own place whenever it is the machine on screen. */
  function stash() { if (inside()) write(HOUSE_KEY, { doc: S.doc }); }
  /** Brings a house saved by an earlier version up to date. */
  const prepare = (doc) => { if (isHouse(doc)) furnish(doc); return doc; };
  function enter() {
    if (inside()) return;
    write(WORKSHOP_KEY, { doc: S.doc });
    const saved = cleanDoc(read(HOUSE_KEY)?.doc);
    app.replaceDoc(saved && isHouse(saved) ? prepare(saved) : houseDoc(), houseView());
    S.look.flow = options.colours; S.tab = 'House'; app.renderPanel(); app.render(); say(openingLines(progress), { now: true });
    app.setMessage('You are in the house. Build under the floor, then press Run.');
  }
  function leave() {
    if (!inside()) return;
    stash(); hush();
    app.replaceDoc(cleanDoc(read(WORKSHOP_KEY)?.doc) || app.workshopDoc(), { x: 0, y: undefined, zoom: 1 });
    S.tab = 'Engine'; app.renderPanel(); app.setMessage('Back in the workshop.');
  }
  function startOver() {
    if (!window.confirm('Start the kitchen over? The machines under it and the story go back to the beginning. Undo can bring the machines back.')) return;
    progress = newProgress(); keep();
    app.change(() => { S.doc = houseDoc(); S.sel = null; S.view = houseView(); });
    say(openingLines(progress), { now: true });
  }

  // ---------- connecting the easy ways ----------
  /** The household thing at a point of the stage, by its socket under the floor or by the thing itself upstairs. */
  function itemAt(x, y) {
    if (!inside()) return null;
    return S.doc.parts.find((q) => { if (!isAppliance(q.type)) return false; const b = itemBox(S.doc.world, q.type); return (Math.abs(x - q.x) <= 0.95 && y >= q.y - 0.65 && y <= q.y + 0.4) || (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1); }) || null;
  }
  const whereIs = (q, item) => { const dx = q.x - item.x; return Math.abs(dx) < 1.5 ? 'below' : dx < 0 ? `${Math.round(-dx)} to the left` : `${Math.round(dx)} to the right`; };
  /** Tap what is needed: a list of what could feed each inlet of a household thing. */
  function openNeeds(id, sx, sy) {
    const item = partById(S.doc, id); if (!item || !isAppliance(item.type)) return;
    const list = [];
    for (const need of ITEMS[item.type].needs) {
      const flow = FLOWS[need].label; const joined = feeds(S.doc, item, need);
      for (const f of joined) list.push({ label: `✓ ${flow} from ${PARTS[f.from.type].label} · take off`, testid: `unjoin-${need}`, onClick: () => { app.change(() => unjoin(S.doc, item, need)); app.setMessage(`${flow} taken off the ${ITEMS[item.type].name.toLowerCase()}.`); } });
      const able = suppliers(S.doc, item, need).slice(0, joined.length ? 2 : 3);
      able.forEach((q, i) => list.push({ label: `${joined.length ? 'Add more' : 'Join'} ${flow.toLowerCase()} from ${PARTS[q.type].label} (${whereIs(q, item)})`, testid: `join-${need}-${i}`, onClick: () => { let r; app.change(() => { r = joinNeed(S.doc, item, need, q); }); app.setMessage(r.error || `${flow} joined from the ${PARTS[q.type].label.toLowerCase()}.`); } }));
      if (!able.length && !joined.length) list.push({ label: `${flow}: nothing gives it yet. Add ${MAKERS[need]}`, testid: `lack-${need}`, disabled: true, onClick: () => {} });
    }
    app.menu(sx, sy, list, `${ITEMS[item.type].name}: ${ITEMS[item.type].needs.map((n) => FLOWS[n].label.toLowerCase()).join(' + ')}`, 'needs-menu');
  }
  /** Tap two things: joins a machine and a household thing, whichever was tapped first. */
  function pair(a, b) {
    const item = isAppliance(a.type) ? a : b; const machine = item === a ? b : a;
    let r; app.change(() => { r = connectPair(S.doc, machine, item); });
    const name = ITEMS[item.type].name.toLowerCase(); const list = (needs) => needs.map((n) => FLOWS[n].label.toLowerCase()).join(' and ');
    if (r.made.length) app.setMessage(`Joined to the ${name}: ${r.made.map((m) => `${FLOWS[m.need].label.toLowerCase()} from the ${PARTS[m.from.type].label.toLowerCase()}`).join(', ')}.${r.lacking.length ? ` Still wants ${list(r.lacking)}.` : ''}`);
    else app.setMessage(r.lacking.length ? `Nothing there gives the ${name} ${list(r.lacking)}.` : `The ${name} has everything joined already.`);
  }
  /** The parts that would take a connection from the one picked: [parts]. */
  function matches(id) {
    const q = partById(S.doc, id); if (!q) return [];
    const open = (item) => ITEMS[item.type].needs.filter((n) => !feeds(S.doc, item, n).length);
    if (isAppliance(q.type)) return S.doc.parts.filter((m) => !isAppliance(m.type) && open(q).some((n) => offers(S.doc, cluster(S.doc, m.id), n)));
    const group = cluster(S.doc, q.id);
    return S.doc.parts.filter((item) => isAppliance(item.type) && open(item).some((n) => offers(S.doc, group, n)));
  }
  /** Snap and auto-join: a machine just set down joins whatever it is under, if that is switched on. */
  function dropped(id) {
    if (!inside() || !options.snap || !partById(S.doc, id) || isAppliance(partById(S.doc, id).type)) return;
    const trial = structuredClone(S.doc); if (!autoJoin(trial, id).length) return;
    let made; app.change(() => { made = autoJoin(S.doc, id); });
    app.setMessage(`Joined by itself: ${made.map((m) => `${FLOWS[m.need].label.toLowerCase()} to the ${ITEMS[m.item.type].name.toLowerCase()}`).join(', ')}. Undo takes it off.`);
  }

  // ---------- as the machine runs ----------
  /** Hears what has just happened in a running machine. */
  function listen(sim) {
    if (!inside()) return;
    if (heard.sim !== sim) heard = { sim, n: 0 };
    const fresh = sim.logged - heard.n; heard.n = sim.logged; if (fresh <= 0) return;
    let moved = false;
    for (const e of sim.events.slice(-fresh)) {
      const before = stageOf(progress); const lines = react(progress, e.what); const on = stageOf(progress) !== before; moved ||= on;
      // news that moves the story replaces the talk; a mishap pushes in ahead of it
      if (lines.length) say(lines, on ? { now: true } : { first: !ITEM_TYPES.some((t) => ITEMS[t].done === e.what) });
    }
    keep(); if (moved && S.tab === 'House') app.renderPanel();
  }
  /** Brings the meters and the chains in the House tab up to date. */
  function meters() {
    if (!inside() || S.tab !== 'House') return;
    const sim = app.shownSim(); const goal = goalOf(progress).item;
    const set = (id, share, text, tone) => { const el = document.querySelector(`[data-testid="meter-${id}"]`); if (!el) return; el.querySelector('i').style.width = `${Math.max(0, Math.min(1, share)) * 100}%`; el.querySelector('b').textContent = text; el.dataset.tone = tone; };
    const P = goal && sim ? [...sim.parts.values()].find((q) => q.part.type === goal) : null;
    if (goal) {
      for (const need of ITEMS[goal].needs) { const v = P?.h[need] || 0; set(need, v / RANGE[need].full, need === 'turn' ? `${Math.round(v)} rpm` : v.toFixed(1), v < RANGE[need].min ? 'low' : v > (need === 'heat' ? RANGE.heat.good : RANGE[need].max) ? 'high' : 'good'); }
      const done = P?.h.flash > 0 ? 1 : P?.h.cook || 0; set('job', done, P?.h.broken > 0 ? 'Oh dear' : P?.h.flash > 0 ? 'Done' : `${Math.round(done * 100)}%`, 'good');
    }
    for (const c of chains(S.doc, S.mode === 'edit' ? null : sim)) for (const n of c.needs) { const el = document.querySelector(`[data-testid="chain-${c.type}-${n.need}"]`); if (el) el.dataset.state = n.state; }
  }

  // ---------- the House tab ----------
  const SIGN = { none: '○', joined: '●', wait: '…', good: '✓', much: '!' };
  function chainRows() {
    return chains(S.doc, S.mode === 'edit' ? null : app.shownSim()).map((c) => h('button', { type: 'button', class: 'chain', testid: `chain-${c.type}`, title: `Choose what feeds the ${ITEMS[c.type].name.toLowerCase()}`, onClick: (e) => { const r = e.currentTarget.getBoundingClientRect(); openNeeds(c.item.id, r.left + 20, r.bottom); } },
      h('span', { class: 'chain-name' }, h('i', { style: `background:${ITEMS[c.type].colour}` }), h('b', null, ITEMS[c.type].name)),
      h('span', { class: 'chain-needs' }, c.needs.map((n) => h('span', { class: 'need', testid: `chain-${c.type}-${n.need}`, 'data-state': n.state, style: `--flow:${FLOWS[n.need].colour}` }, `${FLOWS[n.need].short} ← ${n.from.length ? `${PARTS[n.from[0].type].label}${n.from.length > 1 ? ` +${n.from.length - 1}` : ''}` : 'nothing'}`)))));
  }
  function sections() {
    if (!inside()) {
      return [section('The house', hint('An ordinary house above ground. Underneath, every household thing is worked by whatever machinery you care to build. Professor Quill asks; Dennis the orb explains.', 'house-about'),
        h('div', { class: 'btnrow' }, btn('Enter the house', 'house-enter', enter, { class: 'btn primary' })), hint('The workshop machine you have now is kept, and comes back when you leave.'))];
    }
    const goal = goalOf(progress); const stage = stageOf(progress);
    const meter = (id, label) => h('div', { class: 'meter', testid: `meter-${id}` }, h('span', null, label), h('span', { class: 'bar-track' }, h('i', null)), h('b', null, '0'));
    const wanted = goal.item ? [...new Set(ITEMS[goal.item].needs.flatMap((n) => PARTS_FOR[n]))] : ['m_boiler', 'm_engine', 'm_dynamo', 'm_compressor', 'm_pump', 'm_furnace'];
    return [
      section(`Wanted: ${goal.title}`, hint(goal.needs, 'house-goal'),
        h('div', { class: 'btnrow' }, btn('Ask Dennis', 'house-hint', () => say(hintLines(progress, S.doc, S.mode === 'edit' ? null : app.shownSim()), { now: true }), { class: 'btn primary' }),
          btn('Dennis shows one way', 'house-show', () => { let ok = false; app.change(() => { ok = showOneWay(S.doc, stage); }); app.setMessage(ok ? 'Dennis built one way of doing it. Press Run. Undo takes it away.' : 'There is no room left for Dennis to build in. Clear a space.'); }, { disabled: !goal.item })),
        goal.item ? h('div', null, ...ITEMS[goal.item].needs.map((n) => meter(n, FLOWS[n].label)), meter('job', 'Job')) : null),
      section('What drives what', ...chainRows(), hint('Tap a row, or a household thing on the stage, to choose what feeds it.')),
      section('Connect', h('div', { class: 'btnrow' }, btn('Tap a machine, then an item', 'house-pair', () => app.startPairing(), { class: `btn${S.tool === 'connect' ? ' primary' : ''}` })),
        app.boolRow({ label: 'Join by itself', id: 'house-snap', value: options.snap, help: 'A machine set down under a household thing joins whatever that still needs.', set: (v) => setOption('snap', v) }),
        app.boolRow({ label: 'Colour coding', id: 'house-colours', value: options.colours, help: 'Connections take the colour of what flows. Machines are ringed in the colour of what they work for.', set: (v) => setOption('colours', v) }),
        app.boolRow({ label: 'Show every dot', id: 'house-every', value: options.every, help: 'All the connection points and kinds of connection, as in the workshop.', set: (v) => setOption('every', v) }),
        app.boolRow({ label: 'Point at what is needed', id: 'house-guide', value: options.guide, set: (v) => setOption('guide', v) }),
        h('div', { class: 'legend', testid: 'house-legend' }, Object.values(FLOWS).map((f) => h('span', null, h('i', { style: `background:${f.colour}` }), f.label)))),
      section('Parts for this', h('div', { class: 'palette', role: 'group', 'aria-label': 'Parts for this job' }, wanted.map((t) => app.chip(t, SHORT[t]))), hint('Everything in the other tabs works down here too.')),
      section('Holding it up', h('div', { class: 'chips', role: 'group', 'aria-label': 'How machines are held up' }, SUPPORT_MODES.map(([k, l]) => h('button', { type: 'button', class: 'pchip', testid: `house-support-${k}`, 'aria-pressed': String(S.look.support === k), onClick: () => app.setLook('support', k) }, l))),
        hint('Scaffold, wall brackets and hangers can be mixed: set one unit differently in its Part settings.')),
      section('The story', h('div', { class: 'btnrow' }, btn('Say that again', 'house-again', () => say(openingLines(progress), { now: true })), btn('Start the kitchen over', 'house-reset', startOver), btn('Back to the workshop', 'house-leave', leave))),
    ];
  }
  /** What the stage should point at just now, or null. */
  const guide = () => (inside() && options.guide && S.mode !== 'take' ? goalOf(progress).item : null);

  /** After another machine is loaded, or on reopening: show or put away the text box to suit. */
  function settle() { if (!inside()) { queue = []; } showLine(); }
  /** Reopened in the house: carry on where the story was. */
  function resume() { if (inside()) { S.look.flow = options.colours; S.tab = 'House'; app.renderPanel(); app.render(); say(openingLines(progress), { now: true }); } }

  /** Whether to connect the simple way: one dot a machine, and the kind of connection chosen for you. */
  const simple = () => inside() && !options.every;

  return { simple, element, sections, enter, leave, stash, prepare, listen, meters, settle, resume, guide, itemAt, openNeeds, pair, matches, dropped, inside, get progress() { return progress; } };
}
