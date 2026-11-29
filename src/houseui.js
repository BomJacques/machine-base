// The house on screen: going in and out (the house and the workshop are saved apart), the old-fashioned text box
// where Professor Quill and Dennis speak, and the House tab.
import { houseDoc, isHouse, newProgress, cleanProgress, openingLines, react, hintLines, showOneWay, roomUnder, GOALS, PEOPLE, HOUSE_WORLD } from './house.js';
import { MICRO, LIGHT, isAppliance } from './appliances.js';
import { cleanDoc } from './doc.js';
import { footprint, SUPPORT_MODES } from './supports.js';
import { pen, palette, LOOK_DEFAULTS } from './draw.js';
import { dennis, quill } from './housedraw.js';

const HOUSE_KEY = 'machinebase.house'; const PROGRESS_KEY = 'machinebase.house.progress'; const WORKSHOP_KEY = 'machinebase.workshop';
const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };

/** The view that leaves room under the house for the text box. */
export const houseView = () => ({ x: 0, y: HOUSE_WORLD.height / 2 - 2, zoom: 0.82 });
/** Nothing is built through the floor boards: anything poking above them is lowered. */
export function keepUnder(doc) {
  if (!isHouse(doc)) return;
  const top = roomUnder(doc.world);
  for (const q of doc.parts) { if (isAppliance(q.type)) continue; const over = footprint(q).y1 - top; if (over > 0.001) q.y = Math.round((q.y - over) * 1000) / 1000; }
}

/** app: { S, h, btn, section, hint, chip, change, replaceDoc, workshopDoc, setMessage, renderPanel, pause } */
export function createHouse(app) {
  const { S, h, btn, section, hint } = app;
  let progress = cleanProgress(read(PROGRESS_KEY)); let queue = []; let box = null; let typing = 0; let waiting = 0; let shown = 0; let heard = { sim: null, n: 0 };
  const inside = () => isHouse(S.doc);
  const keep = () => write(PROGRESS_KEY, progress);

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
  function move() { clearTimeout(waiting); waiting = setTimeout(() => { if (!queue.length) return; if (S.playing) advance(); else move(); }, 7000); }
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
  function enter() {
    if (inside()) return;
    write(WORKSHOP_KEY, { doc: S.doc });
    const doc = cleanDoc(read(HOUSE_KEY)?.doc);
    app.replaceDoc(doc && isHouse(doc) ? doc : houseDoc(), houseView());
    S.tab = 'House'; app.renderPanel(); say(openingLines(progress), { now: true });
    app.setMessage('You are in the house. Build under the floor, then press Run.');
  }
  function leave() {
    if (!inside()) return;
    stash(); queue = []; showLine();
    app.replaceDoc(cleanDoc(read(WORKSHOP_KEY)?.doc) || app.workshopDoc(), { x: 0, y: undefined, zoom: 1 });
    S.tab = 'Engine'; app.renderPanel(); app.setMessage('Back in the workshop.');
  }
  function startOver() {
    if (!window.confirm('Start the kitchen over? The machines under it and the story go back to the beginning. Undo can bring the machines back.')) return;
    progress = newProgress(); keep();
    app.change(() => { S.doc = houseDoc(); S.sel = null; S.view = houseView(); });
    say(openingLines(progress), { now: true });
  }

  // ---------- as the machine runs ----------
  /** Hears what has just happened in a running machine. */
  function listen(sim) {
    if (!inside()) return;
    if (heard.sim !== sim) heard = { sim, n: 0 };
    const fresh = sim.logged - heard.n; heard.n = sim.logged; if (fresh <= 0) return;
    const was = progress.stage;
    for (const e of sim.events.slice(-fresh)) {
      const before = progress.stage; const lines = react(progress, e.what);
      // news that moves the story replaces the talk; a mishap pushes in ahead of it
      if (lines.length) say(lines, progress.stage !== before ? { now: true } : { first: !['lit', 'ding'].includes(e.what) });
    }
    keep(); if (progress.stage !== was && S.tab === 'House') app.renderPanel();
  }
  /** Brings the meters in the House tab up to date. */
  function meters() {
    if (!inside() || S.tab !== 'House') return;
    const sim = app.shownSim(); const find = (type) => sim && [...sim.parts.values()].find((P) => P.part.type === type);
    const L = find('h_light'); const M = find('h_micro');
    const set = (id, value, max, text, tone) => { const el = document.querySelector(`[data-testid="meter-${id}"]`); if (!el) return; el.querySelector('i').style.width = `${Math.max(0, Math.min(1, value / max)) * 100}%`; el.querySelector('b').textContent = text; el.dataset.tone = tone; };
    const tone = (v, lo, hi) => (v < lo ? 'low' : v > hi ? 'high' : 'good');
    const power = L?.h.power || 0; set('light', power, 3, L?.h.broken > 0 ? 'Popped' : power.toFixed(1), tone(power, LIGHT.on, LIGHT.pop));
    const spin = M?.h.spin || 0; set('spin', spin, 120, `${Math.round(spin)} rpm`, tone(spin, MICRO.turn, MICRO.fling));
    const heat = M?.h.heat || 0; set('heat', heat, 3.2, heat.toFixed(1), tone(heat, MICRO.warm, MICRO.char));
    set('dinner', M?.h.flash > 0 ? 1 : M?.h.cook || 0, 1, M?.h.broken > 0 ? 'Bang' : M?.h.flash > 0 ? 'Done' : `${Math.round((M?.h.cook || 0) * 100)}%`, 'good');
  }

  // ---------- the House tab ----------
  function sections() {
    if (!inside()) {
      return [section('The house', hint('An ordinary house above ground. Underneath, every household thing is worked by whatever machinery you care to build. Professor Quill asks; Dennis the orb explains.', 'house-about'),
        h('div', { class: 'btnrow' }, btn('Enter the house', 'house-enter', enter, { class: 'btn primary' })), hint('The workshop machine you have now is kept, and comes back when you leave.'))];
    }
    const goal = GOALS[progress.stage];
    const meter = (id, label) => h('div', { class: 'meter', testid: `meter-${id}` }, h('span', null, label), h('span', { class: 'bar-track' }, h('i', null)), h('b', null, '0'));
    const parts = [['m_boiler', 'm_engine', 'm_dynamo'], ['m_boiler', 'm_engine', 'm_flywheel', 'm_gearbox'], ['m_boiler', 'm_engine', 'm_dynamo', 'm_furnace']][progress.stage];
    const labels = { m_boiler: 'Boiler', m_engine: 'Steam engine', m_dynamo: 'Dynamo', m_flywheel: 'Flywheel', m_gearbox: 'Gearbox', m_furnace: 'Furnace' };
    return [
      section(`Wanted: ${goal.title}`, hint(goal.needs, 'house-goal'),
        h('div', { class: 'btnrow' }, btn('Ask Dennis', 'house-hint', () => say(hintLines(progress, app.shownSim()), { now: true }), { class: 'btn primary' }),
          btn('Dennis shows one way', 'house-show', () => { let ok = false; app.change(() => { ok = showOneWay(S.doc, progress.stage); }); app.setMessage(ok ? 'Dennis built one way of doing it. Press Run. Undo takes it away.' : 'There is no room left for Dennis to build in. Clear a space along the bottom.'); }, { disabled: progress.stage > 1 }))),
      section('Upstairs', meter('light', 'Light'), meter('spin', 'Turntable'), meter('heat', 'Heat'), meter('dinner', 'Dinner')),
      section('Parts for this', h('div', { class: 'palette', role: 'group', 'aria-label': 'Parts for this job' }, parts.map((t) => app.chip(t, labels[t]))), hint('Everything in the other tabs works down here too. Join things with the connect tool.')),
      section('Holding it up', h('div', { class: 'chips', role: 'group', 'aria-label': 'How machines are held up' }, SUPPORT_MODES.map(([k, l]) => h('button', { type: 'button', class: 'pchip', testid: `house-support-${k}`, 'aria-pressed': String(S.look.support === k), onClick: () => app.setLook('support', k) }, l))),
        hint('Scaffold, wall brackets and hangers can be mixed: set one unit differently in its Part settings.')),
      section('The story', h('div', { class: 'btnrow' }, btn('Say that again', 'house-again', () => say(openingLines(progress), { now: true })), btn('Start the kitchen over', 'house-reset', startOver), btn('Back to the workshop', 'house-leave', leave))),
    ];
  }

  /** After another machine is loaded, or on reopening: show or put away the text box to suit. */
  function settle() { if (!inside()) { queue = []; } showLine(); }

  /** Reopened in the house: carry on where the story was. */
  function resume() { if (inside()) { S.tab = 'House'; app.renderPanel(); say(openingLines(progress), { now: true }); } }

  return { element, sections, enter, leave, stash, listen, meters, settle, resume, get progress() { return progress; } };
}
