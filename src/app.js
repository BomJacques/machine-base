// Machine Base: draw up a machine, connect it, run it, record it, export it.
// The screen is the layout of Walk Base and Vehicle Base: a stage, a tabbed inspector and a timeline.
import { PARTS, GROUPS, EXTRA_GROUPS, DECOR_GROUPS, ITEM_GROUPS, EMITTABLE, MODULE, templateOf, describe, cleanProps } from './parts.js';
import { leverKnob, leverLevel } from './items.js';
import { SUPPORT_MODES, SUPPORT_CHOICES, SUPPORT_STYLES, supportable } from './supports.js';
import { loadRenders } from './rendered.js';
import { createHouse, keepUnder, houseView } from './houseui.js';
import { isHouse } from './house.js';
import { isAppliance, FLOWS } from './appliances.js';
import { itemBox } from './housedraw.js';
import { mainPorts } from './houselinks.js';
import { LIGHTS } from './cozy.js';
import { createSound, soundOf } from './sound.js';
import { isModule, couplings, DRIVE_PROPS, CASINGS } from './modules.js';
import { newDoc, addPart, addLink, partById, cleanTemplate, portsOf, removeParts, copyParts, pasteParts, addStroke, snapPart, dominoRow, nextSlot, pruneLinks, cleanDoc, fitRail, autoLink, linkFits, LINKS, LINK_TYPES, MAX_PARTS } from './doc.js';
import { createSim, worldShapes, ropePathOrder, WORLD_DEFAULTS } from './sim.js';
import { PINNABLE, MAX_PINS, snapPin } from './route.js';
import { autoConnect, removeAuto, pairKey } from './network.js';
import { drawMachine, camera, hitDistance, inkFrame, colorOf, linkRoute, beltShape, drawBeltSample, LOOK_DEFAULTS, STYLES } from './draw.js';
import { BELT_PRESETS } from './belt.js';
import { EXAMPLES, exampleById } from './examples.js';
import { newTake, recordFrame, makeTake, viewerFor, cleanTake, plainTake, MAX_SECONDS, FPS_CHOICES } from './take.js';
import { EXPORT_DEFAULTS, SIZES, exportPngZip, exportMp4, videoSupport, contactSheet, renderFrame, toBlob, deliver, frameList, sizeOf, slug } from './export.js';
import { place, unplace, rad, clamp, inShape } from './geom.js';
import { History } from './history.js';
import { menuButton, closeMenus, openMenuAt } from './menu.js';
import { icon } from './icons.js';

const SESSION_KEY = 'machinebase.session';
const LAYOUT_KEY = 'machinebase.layout';
const TABS = ['Engine', 'Goldberg', 'Items', 'House', 'Part', 'Links', 'Run', 'Look', 'Draw', 'Export'];
const LAYERS = [['0', 'Back'], ['1', 'Middle'], ['2', 'Front']];
const SPEEDS = [0.25, 0.5, 1, 2];
const INKS = ['#1c1c20', '#ffffff', '#cf4a3c', '#e7a91f', '#3f8f83', '#2b67e8'];
const PART_COLOURS = ['#d3a03c', '#c8703f', '#8f9bab', '#5d6572', '#b98a55', '#cf4a3c', '#3f8f83', '#4a73c9', '#7a5fb5', '#efe6cf', '#2e2e33'];
const WORLDS = { Earth: { gravity: 12, air: 0.05, grip: 1, bounce: 1 }, Moon: { gravity: 2, air: 0, grip: 1, bounce: 1 }, Treacle: { gravity: 12, air: 2.2, grip: 1.3, bounce: 0.3 }, 'Rubber room': { gravity: 12, air: 0.02, grip: 1, bounce: 1.2 }, 'Greasy floor': { gravity: 12, air: 0.05, grip: 0.15, bounce: 1 } };

const S = {
  doc: newDoc(), look: { ...LOOK_DEFAULTS }, view: { x: 0, y: undefined, zoom: 1 }, snap: { grid: 0, gears: true },
  tab: 'Engine', layer: 1, tool: 'select', linkType: 'auto', pair: null, pending: null, pointer: null, sel: null, pin: null,
  mode: 'edit', playing: false, armed: false, recording: false, fps: 30, length: 20, rate: 1,
  sim: null, take: null, viewer: null, frame: 0,
  pen: { color: INKS[0], width: 0.05, erase: false }, x: { ...EXPORT_DEFAULTS }, sound: false, volume: 0.6, stageOnly: false, message: 'Welcome in. Press Run to wake the workshop, or tap parts to add your own.', busy: null,
};
const LAYOUT = { panelW: 390, stageH: null, density: 'auto', theme: 'auto', resume: true, rows: 'auto', collapsed: {} };
let stage; let wrapEl; let clip = null; let panelFilter = ''; let raf = 0; let drawQueued = false; let acc = 0; let last = 0; let saveTimer = 0; let helpEl = null; let heard = 0; const audio = createSound(); const beats = new Map();

// ---------------------------------------------------------------------------------------------------------------
// Elements
// ---------------------------------------------------------------------------------------------------------------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'testid') el.dataset.testid = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(2)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const btn = (label, testid, onClick, extra = {}) => h('button', { type: 'button', class: 'btn', testid, onClick, ...extra }, label);
const iconBtn = (name, label, testid, onClick, extra = {}) => h('button', { type: 'button', class: 'btn ghost icon', testid, 'aria-label': label, title: label, onClick, ...extra }, icon(name), h('span', { class: 'sr' }, label));
const section = (title, ...kids) => h('section', { class: 'group' }, h('h3', null, title), ...kids);
const hint = (text, testid) => h('p', { class: 'hint', testid }, text);

/** Dragging a row's label sideways changes its value. It drives the row's slider, so undo sees an ordinary slider move. */
function scrubLabel(b) {
  let st = null;
  b.addEventListener('pointerdown', (e) => { const rng = b.closest('.row')?.querySelector('input[type="range"]'); if (rng) st = { x: e.clientX, v: Number(rng.value), rng, moved: false, id: e.pointerId }; });
  b.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x;
    if (!st.moved) { if (Math.abs(dx) < 6) return; st.moved = true; b.setPointerCapture?.(e.pointerId); b.dataset.scrubbed = '1'; }
    const min = Number(st.rng.min); const max = Number(st.rng.max); const step = Number(st.rng.step) || (max - min) / 100;
    const v = Math.min(max, Math.max(min, Math.round((st.v + (dx / 320) * (max - min) * (e.shiftKey ? 0.1 : 1)) / step) * step));
    if (String(+v.toFixed(6)) !== st.rng.value) { st.rng.value = String(+v.toFixed(6)); st.rng.dispatchEvent(new Event('input', { bubbles: true })); }
    e.preventDefault();
  });
  const end = (e) => { if (!st || e.pointerId !== st.id) return; const s = st; st = null; if (s.moved) { s.rng.dispatchEvent(new Event('change', { bubbles: true })); setTimeout(() => delete b.dataset.scrubbed, 0); } };
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
}
function labButton(name, unit) {
  const b = h('button', { type: 'button', class: 'lab', 'aria-expanded': 'false', title: 'Tap for help. Drag sideways to change the value.', onClick: (e) => {
    if (b.dataset.scrubbed) { delete b.dataset.scrubbed; return; }
    const r = e.currentTarget.closest('.row'); const open = r.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', String(open));
  } }, h('span', { class: 'name' }, name, unit ? h('small', null, ` ${unit}`) : null));
  scrubLabel(b);
  return b;
}
const resetBtn = (label, testid, onClick) => h('button', { type: 'button', class: 'btn tiny', 'aria-label': `Reset ${label}`, title: 'Reset', testid, onClick }, icon('reset'), h('span', { class: 'sr' }, 'Reset'));
/** set(value) is called as it moves; done() once it is let go, to redraw the panel. */
function numRow({ label, id, value, min, max, step = 0.01, unit = '', help = '', def, set, done }) {
  const show = (v) => String(+Number(v).toFixed(3));
  const num = h('input', { type: 'number', class: 'num', inputmode: 'decimal', min, max, step, value: show(value), 'aria-label': label, testid: `num-${id}` });
  const rng = h('input', { type: 'range', class: 'rng', min, max, step, value: show(value), 'aria-label': `${label} slider`, testid: `rng-${id}` });
  rng.addEventListener('input', () => { num.value = rng.value; set(Number(rng.value)); });
  rng.addEventListener('change', () => done?.());
  num.addEventListener('change', () => { const v = Number(num.value); if (num.value !== '' && Number.isFinite(v)) set(clamp(v, min, max)); done?.(); });
  return h('div', { class: `row row-number${def == null ? ' noreset' : ''}` }, labButton(label, unit), h('div', { class: 'ctl' }, rng, num), def == null ? null : resetBtn(label, `reset-${id}`, () => { set(def); done?.(); }), help ? h('p', { class: 'help' }, help) : null);
}
function boolRow({ label, id, value, help = '', set }) {
  return h('div', { class: 'row row-bool noreset' }, labButton(label), h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: value, testid: `chk-${id}`, onChange: (e) => set(e.target.checked) }), h('span', null, value ? 'On' : 'Off')), help ? h('p', { class: 'help' }, help) : null);
}
function enumRow({ label, id, value, options, help = '', set }) {
  return h('div', { class: 'row row-enum noreset' }, labButton(label), h('div', { class: `seg${options.length >= 5 ? ' many' : ''}`, role: 'group', 'aria-label': label }, options.map(([k, l]) => h('button', { type: 'button', class: 'segbtn', 'aria-pressed': String(k === value), testid: `opt-${id}-${k}`, onClick: () => set(k) }, l))), help ? h('p', { class: 'help' }, help) : null);
}
function textRow({ label, id, value, set }) {
  return h('div', { class: 'row row-text noreset' }, labButton(label), h('input', { type: 'text', value, maxlength: 60, testid: `txt-${id}`, 'aria-label': label, onChange: (e) => set(e.target.value) }));
}
const swatches = (list, value, testid, set, label) => h('div', { class: 'swatches', role: 'group', 'aria-label': label },
  list.map((c) => h('button', { type: 'button', class: 'swatch', style: `background:${c}`, 'aria-label': c, 'aria-pressed': String(c === value), testid: `${testid}-${c.slice(1)}`, onClick: () => set(c) })),
  h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(value) ? value : '#888888', 'aria-label': `${label}: any colour`, testid: `${testid}-pick`, onChange: (e) => set(e.target.value) }));

// ---------------------------------------------------------------------------------------------------------------
// Undo, saving, and changing the machine
// ---------------------------------------------------------------------------------------------------------------
const hist = new History({ gap: 250 });
const snapState = () => JSON.stringify({ doc: S.doc, look: S.look });
/** merge: this change is part of a slider being dragged, and folds into the step before if that was a moment ago. */
function remember(merge = false) { if (!merge) hist.last = -Infinity; hist.record(snapState()); if (!merge) hist.last = -Infinity; refreshHistory(); }
function refreshHistory() { for (const [id, ok] of [['undo', hist.canUndo], ['redo', hist.canRedo]]) { const b = document.querySelector(`[data-testid="${id}"]`); if (b) b.disabled = !ok; } }
function applySnapshot(json) {
  const v = JSON.parse(json); S.doc = v.doc; S.look = v.look; toEdit({ quiet: true }); tidySelection(); renderPanel(); render(); save(); refreshMachinePill();
}
function undo() { const s = hist.undo(); if (s != null) { applySnapshot(s); setMessage('Undone.'); refreshHistory(); } }
function redo() { const s = hist.redo(); if (s != null) { applySnapshot(s); setMessage('Redone.'); refreshHistory(); } }

function session() { return { layer: S.layer, doc: S.doc, look: S.look, view: S.view, snap: S.snap, fps: S.fps, length: S.length, rate: S.rate, x: S.x, sound: S.sound, volume: S.volume }; }
function writeSession() {
  clearTimeout(saveTimer); saveTimer = 0;
  house.stash();
  try {
    const take = plainTake(S.take); let text = JSON.stringify({ ...session(), take });
    if (text.length > 2_500_000) text = JSON.stringify(session()); // a long take is too big to keep in the browser: save it to a file
    localStorage.setItem(SESSION_KEY, text);
    savedState(take && text.length <= 2_500_000 ? 'Saved' : take ? 'Saved, not the take' : 'Saved');
  } catch { savedState('Not saved'); }
}
function save() { savedState('Saving…', true); clearTimeout(saveTimer); saveTimer = setTimeout(writeSession, 400); }
function savedState(text, dirty = false) { const el = document.getElementById('savestate'); if (el) { el.textContent = text; el.dataset.state = dirty ? 'dirty' : 'clean'; } }
function adopt(raw) {
  const doc = cleanDoc(raw?.doc || raw); if (!doc) return false;
  S.doc = doc;
  const look = raw.look || {};
  S.look = { ...LOOK_DEFAULTS };
  if (STYLES.some(([k]) => k === look.style)) S.look.style = look.style;
  if (Number.isFinite(look.line)) S.look.line = clamp(look.line, 0.2, 6);
  if (Number.isFinite(look.mains)) S.look.mains = clamp(look.mains, 0.4, 2.5);
  if ([0, 1, 2].includes(raw.layer)) S.layer = raw.layer;
  for (const k of ['grid', 'shadow', 'effects', 'pipes', 'wires', 'labels', 'haze', 'network']) if (typeof look[k] === 'boolean') S.look[k] = look[k];
  if (/^#[0-9a-f]{6}$/i.test(look.paper)) S.look.paper = look.paper;
  const v = raw.view || {}; S.view = { x: Number.isFinite(v.x) ? v.x : 0, y: Number.isFinite(v.y) ? v.y : undefined, zoom: Number.isFinite(v.zoom) ? clamp(v.zoom, 0.4, 8) : 1 };
  if (raw.snap) S.snap = { grid: [0, 0.1, 0.25, 0.5].includes(raw.snap.grid) ? raw.snap.grid : 0, gears: raw.snap.gears !== false };
  if (FPS_CHOICES.includes(raw.fps)) S.fps = raw.fps;
  if (Number.isFinite(raw.length)) S.length = clamp(raw.length, 1, MAX_SECONDS);
  if (SPEEDS.includes(raw.rate)) S.rate = raw.rate;
  if (raw.x) S.x = { ...EXPORT_DEFAULTS, size: SIZES.some(([k]) => k === raw.x.size) ? raw.x.size : EXPORT_DEFAULTS.size, view: raw.x.view === 'screen' ? 'screen' : 'stage', background: raw.x.background === 'transparent' ? 'transparent' : 'solid', every: [1, 2, 3, 4].includes(raw.x.every) ? raw.x.every : 1, wires: raw.x.wires !== false };
  if (typeof raw.sound === 'boolean') S.sound = raw.sound;
  if (Number.isFinite(raw.volume)) S.volume = clamp(raw.volume, 0, 1);
  if (LIGHTS.some(([k]) => k === look.light)) S.look.light = look.light;
  if (CASINGS.some(([k]) => k !== 'auto' && k === look.casing)) S.look.casing = look.casing;
  if (SUPPORT_MODES.some(([k]) => k === look.support)) S.look.support = look.support;
  if (SUPPORT_STYLES.some(([k]) => k === look.supportStyle)) S.look.supportStyle = look.supportStyle;
  if (typeof look.supportLoose === 'boolean') S.look.supportLoose = look.supportLoose;
  if (typeof look.flow === 'boolean') S.look.flow = look.flow;
  S.take = cleanTake(raw.take); S.viewer = null; S.frame = 0;
  return true;
}

/** Every change to the drawing of the machine goes through here: it resets the run, redraws, saves and can be undone. */
function change(fn, { panel = true } = {}) {
  if (S.mode !== 'edit') toEdit({ quiet: true });
  fn();
  keepUnder(S.doc); rejoin(); rebuild(); remember(!panel); save();
  if (panel) renderPanel();
  render();
}
/** With auto connect on, the automatic connections follow the parts about. */
function rejoin() { if (S.doc.auto?.on) autoConnect(S.doc); if (S.sel?.kind === 'link' && !S.doc.links.some((l) => l.id === S.sel.id)) S.sel = null; }
function connectNow() {
  let r; change(() => { r = autoConnect(S.doc); });
  setMessage(r.total ? `Auto connect: ${r.total} connection${r.total > 1 ? 's' : ''} in place${r.added ? `, ${r.added} new` : ''}.` : 'Auto connect found nothing to join within reach. Lengthen the reach, or add something that makes power.');
}
function setAuto(k, v) { change(() => { S.doc.auto[k] = v; if (k === 'on' && !v) return; if (k !== 'on' && !S.doc.auto.on && S.doc.links.some((l) => l.auto)) autoConnect(S.doc); }); if (k === 'on') setMessage(v ? 'Auto connect is on: add or move a machine and it wires itself in.' : 'Auto connect is off. The connections it made stay until you remove them.'); }
function rebuild() { S.sim = createSim(S.doc); if (S.sim.jammed.size) setMessage('Some cogs are jammed: that arrangement of teeth and belts asks one wheel to turn two ways at once.'); }
function tidySelection() { if (S.sel && !(S.sel.kind === 'part' ? partById(S.doc, S.sel.id) : S.doc.links.find((l) => l.id === S.sel.id))) S.sel = null; S.pending = null; }
function setMessage(m) { S.message = m; const el = document.getElementById('msg'); if (el) el.textContent = m; }

// ---------------------------------------------------------------------------------------------------------------
// Running, recording and playing back
// ---------------------------------------------------------------------------------------------------------------
const shown = () => (S.mode === 'take' ? (S.viewer ||= viewerFor(S.take)) : S.sim);
function toEdit({ quiet = false } = {}) {
  const was = S.mode;
  endRecording(); S.playing = false; S.mode = 'edit'; S.frame = 0; stopLoop(); rebuild(); heard = 0;
  if (!quiet) setMessage(was === 'edit' ? 'The machine is as drawn.' : 'Reset: everything is back where you put it.');
  refreshTransport(); buildStrip(); render();
}
function reset() { toEdit(); renderPanel(); }
function startLive() {
  S.mode = 'live'; S.sim = createSim(S.doc); S.frame = 0; heard = 0; S.pending = null;
  if (S.armed) beginRecording();
}
function beginRecording() { S.take = newTake(S.doc, S.fps, S.sim); S.viewer = null; S.recording = true; buildStrip(); }
function endRecording() {
  if (!S.recording) return;
  S.recording = false; S.armed = false;
  if (S.take.frames.length < 2) S.take = null; else save();
}
function play() {
  if (S.busy) return;
  closeMenus(); unlockAudio();
  if (S.mode === 'edit') { startLive(); renderPanel(); }
  if (S.mode === 'take' && S.frame >= S.take.frames.length - 1) setFrame(0);
  S.playing = true; last = performance.now(); acc = 0; refreshTransport(); startLoop(); render();
}
function pause() { S.playing = false; stopLoop(); refreshTransport(); if (S.tab === 'Run') renderPanel(); render(); }
const toggle = () => (S.playing ? pause() : play());
function setArmed(on) {
  if (on) {
    S.armed = true;
    if (S.mode === 'live') { beginRecording(); setMessage('Recording from here.'); } else { if (S.mode === 'take') toEdit({ quiet: true }); setMessage('Record is armed: press Run and the run is written to the timeline.'); }
  } else if (S.recording) { const n = S.take.frames.length; endRecording(); setMessage(`Take recorded: ${n} frames. Tap the timeline to play it back.`); } else S.armed = false;
  refreshTransport(); buildStrip(); renderPanel(); render();
}
function recordTake() { toEdit({ quiet: true }); S.armed = true; play(); setMessage(`Recording up to ${S.length} s. Press Pause or the record button to stop.`); renderPanel(); }
function instantTake() {
  setMessage('Running the machine…');
  setTimeout(() => { toEdit({ quiet: true }); S.take = makeTake(S.doc, S.length, S.fps); S.viewer = null; showTake(0); save(); setMessage(`Take recorded: ${S.take.frames.length} frames (${S.length} s).`); renderPanel(); }, 30);
}
function showTake(frame = S.frame) {
  if (!S.take) return;
  if (S.recording) endRecording();
  S.playing = false; stopLoop(); S.mode = 'take'; S.viewer ||= viewerFor(S.take); S.pending = null;
  buildStrip(); setFrame(frame); refreshTransport();
}
function setFrame(i) {
  if (!S.take) return;
  if (S.mode !== 'take') { S.playing = false; stopLoop(); S.mode = 'take'; S.viewer ||= viewerFor(S.take); refreshTransport(); }
  S.frame = clamp(Math.round(i) || 0, 0, S.take.frames.length - 1);
  S.viewer.apply(S.take.frames[S.frame]);
  markStrip(); render();
}
/** One frame on: of the run, writing it down if recording. */
function tickLive() {
  S.sim.step(1 / S.fps); S.frame += 1;
  playSounds(S.sim); house.listen(S.sim);
  if (S.recording) {
    recordFrame(S.take, S.sim); addCell(S.take.frames.length - 1);
    if (S.take.frames.length >= Math.round(S.length * S.fps)) { const n = S.take.frames.length; endRecording(); showTake(n - 1); setMessage(`Take recorded: ${n} frames (${S.length} s). Press Play to watch it, or Reset to go back to the drawing.`); renderPanel(); }
  }
}
function step(dir) {
  if (S.mode === 'edit') { if (dir < 0) { if (S.take) showTake(S.take.frames.length - 1); return; } startLive(); tickLive(); refreshTransport(); renderPanel(); render(); return; }
  if (S.mode === 'live') { S.playing = false; stopLoop(); if (dir > 0) tickLive(); else if (S.take) { showTake(S.take.frames.length - 1); return; } refreshTransport(); render(); return; }
  S.playing = false; stopLoop(); refreshTransport(); setFrame(S.frame + dir);
}
function startLoop() { if (!raf) raf = requestAnimationFrame(loop); }
function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
function loop(now) {
  raf = 0; if (!S.playing) return;
  acc += Math.min(0.12, Math.max(0, (now - last) / 1000)) * S.rate; last = now;
  const dt = 1 / (S.mode === 'take' ? S.take.fps : S.fps); let moved = false; let n = 0;
  while (acc >= dt && S.playing && n++ < 8) {
    acc -= dt; moved = true;
    if (S.mode === 'live') tickLive();
    else if (S.frame >= S.take.frames.length - 1) { S.playing = false; refreshTransport(); } else { setFrame(S.frame + 1); playTakeSounds(); }
  }
  if (moved) paint();
  if (S.playing) raf = requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------------------------------------------
// Sound: gentle workshop noises, made on the spot
// ---------------------------------------------------------------------------------------------------------------
/** Browsers only let sound begin from a tap, so every tap that might lead to it calls this. */
function unlockAudio() { if (!S.sound) return; if (audio.wake()) { audio.setLevel(S.volume); audio.running(S.playing); } }
function setSound(on) { S.sound = on; if (on) unlockAudio(); else if (audio.ready) { audio.running(false); audio.setLevel(0); } save(); refreshTransport(); renderPanel(); setMessage(on ? 'Sound is on.' : 'Sound is off.'); }
function sayEvent(doc, e) { const part = partById(doc, e.id); const s = part && soundOf(part, e.what); if (s) audio.play(...s); }
/** An engine chuffs twice a turn. */
function chuffs(sim) {
  for (const P of sim.parts.values()) {
    if (P.part.type !== 'm_engine') continue;
    const beat = Math.floor(P.bodies.shaft.a / Math.PI); if (beats.has(P.part.id) && beats.get(P.part.id) !== beat) audio.play('chuff'); beats.set(P.part.id, beat);
  }
}
function playSounds(sim) { const n = sim.logged - heard; heard = sim.logged; if (!S.sound) return; chuffs(sim); if (n > 0) for (const e of sim.events.slice(-Math.min(n, 4))) sayEvent(S.doc, e); }
function playTakeSounds() { if (!S.sound) return; chuffs(S.viewer); for (const e of S.take.events) if (e.frame === S.frame) sayEvent(S.take.doc, e); }

// ---------------------------------------------------------------------------------------------------------------
// The stage
// ---------------------------------------------------------------------------------------------------------------
const sizeCss = () => { const r = stage.getBoundingClientRect(); return { w: Math.max(1, r.width), h: Math.max(1, r.height), left: r.left, top: r.top }; };
const worldNow = () => (shown() || S.sim).world;
/** The view on screen leaves room at the top for the tool and run buttons. */
const screenView = (view = S.view) => ({ ...view, top: Math.min(0.18, 58 / sizeCss().h) });
const cam = () => { const s = sizeCss(); return camera(worldNow(), screenView(), s.w, s.h); };
const toWorld = (e) => { const s = sizeCss(); return cam().toWorld(e.clientX - s.left, e.clientY - s.top); };
const docShown = () => (S.mode === 'take' ? S.take.doc : S.doc);

function render() { if (drawQueued || !stage) return; drawQueued = true; requestAnimationFrame(() => { drawQueued = false; paint(); }); }
function paint() {
  if (!stage || !S.sim) return;
  const s = sizeCss(); const d = Math.min(2, window.devicePixelRatio || 1);
  if (stage.width !== Math.round(s.w * d) || stage.height !== Math.round(s.h * d)) { stage.width = Math.round(s.w * d); stage.height = Math.round(s.h * d); }
  const ctx = stage.getContext('2d'); const sim = shown();
  const edit = S.mode === 'edit';
  drawMachine(ctx, sim, { look: S.look, view: screenView(), live: !edit, guide: house.guide() }, stage.width, stage.height);
  const c = cam(); ctx.setTransform(d, 0, 0, d, 0, 0);
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2b67e8';
  paintSelection(ctx, c, sim, accent);
  if (S.tool === 'connect' && edit) paintPorts(ctx, c, sim, accent);
  paintChip(); house.meters();
  const tc = document.getElementById('tc');
  if (tc) tc.textContent = edit ? 'Drawing' : S.mode === 'live' ? `${S.recording ? 'Recording' : 'Running'} ${sim.t.toFixed(1)} s` : `Take ${S.frame + 1}/${S.take.frames.length}  ${(S.frame / S.take.fps).toFixed(2)} s`;
  const fn = document.getElementById('frameNum'); if (fn && document.activeElement !== fn) fn.value = S.mode === 'edit' ? 1 : S.frame + 1;
}
function paintChip() {
  const el = document.getElementById('modechip'); if (!el) return;
  let text = '';
  if (S.tool === 'connect' && S.mode === 'edit') text = S.pending ? connectPrompt() : house.inside() ? 'Tap a machine, then a household item' : 'Connect: tap a dot, then another';
  else if (S.tool === 'draw') text = S.pen.erase ? 'Erase: drag over lines' : 'Draw: lines started on a part stay with it';
  else if (S.mode === 'live') text = `${S.recording ? '● Recording' : S.playing ? 'Running' : 'Paused'}: drag things, tap switches`;
  else if (S.mode === 'take') text = 'Playing back a take. Reset to edit.';
  if (el.textContent !== text) el.textContent = text;
  el.dataset.mode = S.mode;
}
function boundsOf(sim, part) {
  const P = sim.parts.get(part.id); if (!P) return null;
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const body of Object.values(P.bodies)) { if (!body.active || body.spawn) continue; worldShapes(body); b = [Math.min(b[0], body.box[0]), Math.min(b[1], body.box[1]), Math.max(b[2], body.box[2]), Math.max(b[3], body.box[3])]; }
  if (part.type === 'slider') { const a = rad(part.a); for (const t of [0, part.p.travel]) { const x = part.x + Math.cos(a) * t; const y = part.y + Math.sin(a) * t; b = [Math.min(b[0], x - 0.1), Math.min(b[1], y - 0.1), Math.max(b[2], x + 0.1), Math.max(b[3], y + 0.1)]; } }
  return Number.isFinite(b[0]) ? b : null;
}
/** Whether a world point is within a part's dashed selection box. */
function inBox(part, x, y) { const b = boundsOf(S.sim, part); return Boolean(b) && x >= b[0] - 0.05 && x <= b[2] + 0.05 && y >= b[1] - 0.05 && y <= b[3] + 0.05; }
/** Where each part's size handle sits (in the part's own frame) and what dragging it to a point sets. */
const SIZERS = {
  wire: [(p) => [p.length / 2, 0], (p, x) => ({ length: 2 * Math.abs(x) })], saw: [(p) => [p.radius, 0], (p, x, y) => ({ radius: Math.hypot(x, y) })], chopper: [(p) => [p.radius, 0], (p, x, y) => ({ radius: Math.hypot(x, y) })], guillotine: [(p) => [0.75, p.drop + 0.16], (p, x, y) => ({ drop: y - 0.16 })], triangle: [(p) => [0.3 * p.size, 0], (p, x, y) => ({ size: Math.hypot(x, y) / 0.3 })], stone: [(p) => [0.25 * p.size, 0.18 * p.size], (p, x) => ({ size: Math.abs(x) / 0.25 })], board: [(p) => [0.6 * p.size, 0], (p, x) => ({ size: Math.abs(x) / 0.6 })], log: [(p) => [0.42 * p.size, 0], (p, x) => ({ size: Math.abs(x) / 0.42 })],
  rack: [(p) => [p.length / 2, 0], (p, x) => ({ length: 2 * Math.abs(x) })], bulbs: [(p) => [p.length / 2, 0], (p, x) => ({ length: 2 * Math.abs(x) })], window: [(p) => [p.w / 2, p.h / 2], (p, x, y) => ({ w: 2 * Math.abs(x), h: 2 * Math.abs(y) })], shelf: [(p) => [p.w / 2, 0], (p, x) => ({ w: 2 * Math.abs(x) })], rug: [(p) => [p.w / 2, 0], (p, x) => ({ w: 2 * Math.abs(x) })], ratchet: [(p) => [p.radius, 0], (p, x, y) => ({ radius: Math.hypot(x, y) })], handcrank: [(p) => [p.radius, 0], (p, x, y) => ({ radius: Math.hypot(x, y) })], windmill: [(p) => [p.size, 0], (p, x, y) => ({ size: Math.hypot(x, y) })],
  cog: [(p) => [p.teeth * MODULE, 0], (p, x, y) => ({ teeth: Math.hypot(x, y) / MODULE })], motor: [(p) => [p.teeth * MODULE, 0], (p, x, y) => ({ teeth: Math.hypot(x, y) / MODULE })],
  pulley: [(p) => [p.radius, 0], (p, x, y) => ({ radius: Math.hypot(x, y) })], crank: [(p) => [p.radius, 0], (p, x, y) => ({ radius: Math.hypot(x, y) })], peg: [(p) => [p.radius + 0.05, 0], (p, x, y) => ({ radius: Math.hypot(x, y) - 0.05 })],
  ball: [(p) => [p.radius, 0], (p, x, y) => ({ radius: Math.hypot(x, y) })], cam: [(p) => [0, p.radius], (p, x, y) => ({ radius: Math.abs(y) })], paddle: [(p) => [p.length, 0], (p, x, y) => ({ length: Math.hypot(x, y) })],
  lever: [(p) => [Math.max(0.2, (1 - p.pivot) * p.length), 0], (p, x) => ({ length: x / Math.max(0.1, 1 - p.pivot) })], hammer: [(p) => [0, -p.length - p.head * 0.35], (p, x, y) => ({ length: -y - p.head * 0.35 })],
  slider: [(p) => [p.travel + 0.08, 0], (p, x) => ({ travel: x - 0.08 })], piston: [(p) => [p.travel + 0.3, 0], (p, x) => ({ travel: x - 0.3 })], nozzle: [(p) => [p.reach, 0], (p, x) => ({ reach: x })],
  plank: [(p) => [p.length / 2, 0], (p, x) => ({ length: 2 * Math.abs(x) })], gate: [(p) => [p.length / 2, 0], (p, x) => ({ length: 2 * Math.abs(x) })], conveyor: [(p) => [p.length / 2, 0], (p, x) => ({ length: 2 * Math.abs(x) })], pad: [(p) => [p.width / 2, 0], (p, x) => ({ width: 2 * Math.abs(x) })],
  sensor: [(p) => [p.length / 2 + 0.08, 0.2], (p, x) => ({ length: 2 * (Math.abs(x) - 0.08) })], block: [(p) => [p.w / 2, p.h / 2], (p, x, y) => ({ w: 2 * Math.abs(x), h: 2 * Math.abs(y) })], box: [(p) => [p.w / 2, p.h / 2], (p, x, y) => ({ w: 2 * Math.abs(x), h: 2 * Math.abs(y) })],
  funnel: [(p) => [p.top / 2, p.height / 2], (p, x, y) => ({ top: 2 * Math.abs(x), height: 2 * Math.abs(y) })], domino: [(p) => [0, p.height / 2], (p, x, y) => ({ height: 2 * Math.abs(y) })], bellows: [(p) => [p.width / 2, p.height + 0.05], (p, x, y) => ({ width: 2 * Math.abs(x), height: y - 0.05 })],
};
function handles(c, sim, part) {
  if (S.mode !== 'edit' || S.tool !== 'select' || part.locked) return [];
  if (isModule(part.type)) {
    // the drive wheel: both knobs stand off it, so that the unit can still be dragged by its middle
    const centre = c.toScreen(part.x + part.p.px, part.y + part.p.py); const away = Math.max(part.p.psize * c.k + (touchy() ? 22 : 15), touchy() ? 42 : 30); const k = Math.SQRT1_2;
    return [{ kind: 'wheel', x: centre[0] - away * k, y: centre[1] - away * k, from: centre, ring: part.p.psize * c.k }, { kind: 'wheelsize', x: centre[0] + away * k, y: centre[1] + away * k, from: centre }];
  }
  const a = rad(part.a); const b = boundsOf(sim, part); if (!b) return [];
  const [sx, sy] = c.toScreen(part.x, part.y);
  // a guillotine stands up from its feet, so its knob goes clear over the top
  const reach = part.type === 'guillotine' ? (part.p.drop + 0.22) * c.k + 30 : Math.max(0.15, Math.min((b[3] - b[1]) / 2, 0.8)) * c.k + 30;
  const out = [{ kind: 'turn', x: sx - Math.sin(a) * reach, y: sy - Math.cos(a) * reach, from: [sx, sy] }];
  const z = SIZERS[part.type];
  if (z) {
    const [lx, ly] = z[0](part.p); let [x, y] = c.toScreen(...place(part.x, part.y, a, lx, ly));
    // the handle stands off the part, further on a small one, so that the part itself is free to drag it by
    const far = touchy() ? 42 : 28; const off = touchy() ? 22 : 16; const d = Math.hypot(x - sx, y - sy);
    const [ux, uy] = d > 0.5 ? [(x - sx) / d, (y - sy) / d] : [1, 0]; const out_ = Math.max(far, d + off); x = sx + ux * out_; y = sy + uy * out_;
    out.push({ kind: 'size', x, y });
  }
  return out;
}
function paintSelection(ctx, c, sim, accent) {
  if (!S.sel) return;
  ctx.save(); ctx.strokeStyle = accent; ctx.lineWidth = 1.5;
  if (S.sel.kind === 'part') {
    const part = partById(docShown(), S.sel.id); const b = part && boundsOf(sim, part);
    if (b) {
      const [x0, y0] = c.toScreen(b[0], b[3]); const [x1, y1] = c.toScreen(b[2], b[1]);
      ctx.setLineDash([5, 4]); ctx.strokeRect(x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 10); ctx.setLineDash([]);
      for (const g of handles(c, sim, part)) {
        if (g.kind === 'wheel' || g.kind === 'wheelsize') {
          ctx.beginPath(); ctx.moveTo(...g.from); ctx.lineTo(g.x, g.y); ctx.stroke();
          if (g.ring) { ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(g.from[0], g.from[1], g.ring, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
          ctx.beginPath(); if (g.kind === 'wheel') ctx.arc(g.x, g.y, 10, 0, Math.PI * 2); else ctx.rect(g.x - 7, g.y - 7, 14, 14); ctx.fillStyle = g.kind === 'wheel' ? accent : '#fff'; ctx.fill(); ctx.stroke();
          if (g.kind === 'wheel') { ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(g.x - 6, g.y); ctx.lineTo(g.x + 6, g.y); ctx.moveTo(g.x, g.y - 6); ctx.lineTo(g.x, g.y + 6); ctx.stroke(); ctx.restore(); }
          continue;
        }
        if (g.kind === 'turn') { ctx.beginPath(); ctx.moveTo(...g.from); ctx.lineTo(g.x, g.y); ctx.stroke(); }
        ctx.beginPath(); if (g.kind === 'turn') ctx.arc(g.x, g.y, 9, 0, Math.PI * 2); else ctx.rect(g.x - 7, g.y - 7, 14, 14); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
      }
    }
  } else {
    const link = docShown().links.find((l) => l.id === S.sel.id); const pts = link && linkPoints(sim, link);
    // a belt is left uncovered, so that its style can be seen while choosing it: its rings show that it is picked
    if (pts && link.type !== 'belt') { ctx.lineWidth = 6; ctx.globalAlpha = 0.45; ctx.beginPath(); pts.forEach((p, i) => { const q = c.toScreen(...p); if (i) ctx.lineTo(...q); else ctx.moveTo(...q); }); ctx.stroke(); ctx.globalAlpha = 1; }
    for (const h_ of pinHandles(c, sim)) {
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(h_.x, h_.y, h_.kind === 'pin' ? 8 : 6, 0, Math.PI * 2);
      ctx.fillStyle = h_.kind === 'pin' ? (S.pin === h_.index ? accent : '#fff') : 'rgba(255,255,255,.75)'; ctx.fill(); ctx.stroke();
      if (h_.kind === 'ring') { ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(h_.x - 3, h_.y); ctx.lineTo(h_.x + 3, h_.y); ctx.moveTo(h_.x, h_.y - 3); ctx.lineTo(h_.x, h_.y + 3); ctx.stroke(); }
    }
  }
  ctx.restore();
}
/** A connection as a run of world points, for picking and highlighting. */
function linkPoints(sim, link) {
  if (link.type === 'rope') { const l = sim.links.find((q) => q.link.id === link.id); if (!l) return null; const g = sim.ropePath(l); const pts = []; for (const s of g.segs) pts.push([s.ax, s.ay], [s.bx, s.by]); return pts; }
  if (link.type === 'pipe' || link.type === 'wire') return linkRoute(sim, link);
  // out along one run of a belt and back along the other
  if (link.type === 'belt') { const b = beltShape(sim, link); return b ? [...b.runs[0].pts, ...b.runs[1].pts.slice().reverse()] : null; }
  const a = sim.portWorld(link.a); const b = sim.portWorld(link.b); return a && b ? [a, b] : null;
}

// ---------- pins ----------
const selectedLink = () => (S.sel?.kind === 'link' ? S.doc.links.find((l) => l.id === S.sel.id) || null : null);
/** The stretches of a connection that can take a new pin: where its ring goes, where it sits among the pins, and its neighbours. */
function stretches(sim, link) {
  if (!PINNABLE.has(link.type)) return [];
  if (link.type === 'belt') {
    const b = beltShape(sim, link); if (!b) return [];
    return b.runs.map((r) => { const m = Math.floor((r.pts.length - 1) / 2); const mid = r.pts.length === 2 ? [(r.from[0] + r.to[0]) / 2, (r.from[1] + r.to[1]) / 2] : r.pts[m]; return { mid, index: link.pins.length, ends: [r.from, r.to] }; });
  }
  const a = sim.portWorld(link.a); const b = sim.portWorld(link.b); if (!a || !b) return [];
  if (link.type === 'rope') {
    const l = sim.links.find((q) => q.link.id === link.id); if (!l) return [];
    const nodes = [{ at: a }, ...ropePathOrder(l.via, link.pins).map((n) => ({ ...n, at: n.via ? [n.via.body.x, n.via.body.y] : [n.pin[0], n.pin[1]] })), { at: b }];
    const g = sim.ropePath(l); let pins = 0; let vias = 0;
    return g.segs.map((seg, i) => { if (i > 0) { if (nodes[i].via) vias++; else pins++; } return { mid: [(seg.ax + seg.bx) / 2, (seg.ay + seg.by) / 2], index: pins, via: vias, ends: [nodes[i].at, nodes[i + 1].at] }; });
  }
  const pts = [a, ...link.pins, b]; const route = linkRoute(sim, link);
  return pts.slice(0, -1).map((p, i) => {
    const q = pts[i + 1]; const guess = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    // the ring sits on the line itself, at its closest to half way
    const mid = route.reduce((m, r) => (Math.hypot(r[0] - guess[0], r[1] - guess[1]) < Math.hypot(m[0] - guess[0], m[1] - guess[1]) ? r : m), route[0]);
    return { mid: pts.length === 2 ? route[Math.floor(route.length / 2)] : mid, index: i, ends: [p, q] };
  });
}
/** What a pin lines up with: the points either side of it. */
function pinNeighbours(sim, link, index) {
  const a = sim.portWorld(link.a); const b = sim.portWorld(link.b);
  if (link.type === 'belt') return [a, b, ...link.pins.filter((_, i) => i !== index)];
  return [index > 0 ? link.pins[index - 1] : a, index + 1 < link.pins.length ? link.pins[index + 1] : b];
}
/** The pins of the picked connection and the rings that make new ones, on screen. */
function pinHandles(c, sim) {
  const link = selectedLink(); if (!link || S.mode !== 'edit' || S.tool !== 'select' || !PINNABLE.has(link.type)) return [];
  const out = link.pins.map((p, i) => { const [x, y] = c.toScreen(p[0], p[1]); return { kind: 'pin', index: i, x, y }; });
  if (link.pins.length < MAX_PINS) for (const s of stretches(sim, link)) { const [x, y] = c.toScreen(...s.mid); if (!out.some((q) => Math.hypot(q.x - x, q.y - y) < 20)) out.push({ kind: 'ring', x, y, stretch: s }); }
  return out;
}
function insertPin(link, stretch, point) {
  const pin = link.type === 'rope' ? [point[0], point[1], stretch.via] : [point[0], point[1]];
  delete link.auto; link.pins.splice(stretch.index, 0, pin.map((v) => Math.round(v * 1000) / 1000)); return stretch.index;
}
function addPin() {
  const link = selectedLink(); if (!link) return;
  const list = stretches(S.sim, link); if (!list.length || link.pins.length >= MAX_PINS) return;
  const longest = list.reduce((m, s) => (Math.hypot(s.ends[1][0] - s.ends[0][0], s.ends[1][1] - s.ends[0][1]) > Math.hypot(m.ends[1][0] - m.ends[0][0], m.ends[1][1] - m.ends[0][1]) ? s : m), list[0]);
  change(() => { S.pin = insertPin(link, longest, longest.mid); }); setMessage('Pin added. Drag it where you want the line to go.');
}
function removePin(index) { const link = selectedLink(); if (!link || index == null || !link.pins[index]) return; change(() => { link.pins.splice(index, 1); S.pin = null; }); setMessage('Pin taken out.'); }
function tidyPins() {
  const link = selectedLink(); if (!link) return;
  change(() => {
    const grid = S.snap.grid || 0.25;
    link.pins.forEach((p, i) => { const [x, y] = snapPin(p, pinNeighbours(S.sim, link, i), grid, 0.3); p[0] = x; p[1] = y; });
    if (link.p.route != null) link.p.route = 'square';
  });
  setMessage('Pins lined up.');
}
function distToPath(c, pts, sx, sy) {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) { const a = c.toScreen(...pts[i]); const b = c.toScreen(...pts[i + 1]); const ex = b[0] - a[0]; const ey = b[1] - a[1]; const t = clamp(((sx - a[0]) * ex + (sy - a[1]) * ey) / (ex * ex + ey * ey || 1), 0, 1); best = Math.min(best, Math.hypot(sx - a[0] - ex * t, sy - a[1] - ey * t)); }
  return best;
}
/** What is under a screen point: a connection when it is the closer, otherwise the topmost part. */
function pick(sx, sy, coarse = false) {
  const c = cam(); const sim = shown(); const doc = docShown(); const [wx, wy] = c.toWorld(sx, sy); const margin = (coarse ? 14 : 7) / c.k;
  let part = null; let best = Infinity; let broad = false;
  for (const q of doc.parts) {
    const d = hitDistance(sim, q, wx, wy, margin); if (d == null) continue;
    // right on it beats near it; then the nearer layer; then the smaller thing, so a button is not lost behind a long board
    const b = boundsOf(sim, q); const area = b ? (b[2] - b[0]) * (b[3] - b[1]) : 1;
    const score = (d > 0 ? 1000 + d * 100 : -100 * (q.layer ?? 1)) + area * 0.01;
    if (score <= best) { best = score; part = q; broad = d > 0 || area > 1.2; }
  }
  for (const l of doc.links) { const pts = linkPoints(sim, l); if (pts && distToPath(c, pts, sx, sy) < (!part ? (coarse ? 10 : 6) : broad ? (coarse ? 7 : 3.5) : 0)) return { kind: 'link', id: l.id }; }
  return part ? { kind: 'part', id: part.id } : null;
}

// ---------- connecting ----------
function allPorts(sim) {
  const out = [];
  for (const part of docShown().parts) {
    for (const p of portsOf(part)) { const at = sim.portWorld({ part: part.id, port: p.name }); if (at) out.push({ part, def: p, end: { part: part.id, port: p.name }, at }); }
  }
  return out;
}
const PORT_COLOUR = { wheel: '#e7a91f', point: '#2b67e8', air: '#2f9e8f', out: '#2fa14f', in: '#cf4a3c', water: '#3573d6' };
/** The colour of a dot: in a house, the colour of what goes through it. */
function portColour(def) {
  if (!house.inside()) return PORT_COLOUR[def.kind];
  const need = { wheel: 'turn', in: 'power', out: 'power', water: 'water' }[def.kind] || (def.kind === 'air' ? (/steam|heat/.test(def.name) ? 'heat' : 'cold') : null);
  return need ? FLOWS[need].colour : PORT_COLOUR[def.kind];
}
/** Outlines the thing picked for joining, and everything that would go with it. */
function paintPair(ctx, c, sim) {
  const first = S.pair && partById(S.doc, S.pair); if (!first) return;
  const box = (x0, y0, x1, y1) => { const [a, b] = c.toScreen(x0, y1); const [d, e] = c.toScreen(x1, y0); ctx.strokeRect(a - 4, b - 4, d - a + 8, e - b + 8); };
  for (const q of [first, ...house.matches(first.id)]) {
    const held = q === first; ctx.lineWidth = held ? 4 : 3; ctx.strokeStyle = held ? '#2b67e8' : '#17a34a'; ctx.setLineDash(held ? [] : [8, 5]);
    const r = boundsOf(sim, q); if (r) box(r[0], r[1], r[2], r[3]);
    if (isAppliance(q.type)) { const i = itemBox(sim.world, q.type); box(i.x0, i.y0, i.x1, i.y1); }
  }
  ctx.setLineDash([]);
}
/** The dots on offer: all of them, or in a house just the ones that matter. */
const connectPorts = (sim) => (house.simple() ? allPorts(sim).filter((q) => isAppliance(q.part.type) || mainPorts(q.part).includes(q.def.name)) : allPorts(sim));
const goesOver = (part) => part.type === 'pulley' || part.type === 'peg' || part.type === 'crank';
const ropeInHand = () => S.pending && (S.linkType === 'rope' || (S.linkType === 'auto' && S.pending.kind === 'point'));
function portFits(port) {
  if (!S.pending) return S.linkType === 'auto' || LINKS[S.linkType].ends.some((e) => e.split('|').includes(port.def.kind));
  if (port.end.part === S.pending.end.part) return false;
  if (ropeInHand() && goesOver(port.part)) return true;
  return S.linkType === 'auto' ? Boolean(autoLink(S.pending.kind, port.def.kind, S.pending.end.port, port.end.port)) : linkFits(S.linkType, S.pending.kind, port.def.kind);
}
function paintPorts(ctx, c, sim) {
  ctx.save();
  if (S.pending) {
    const a = sim.portWorld(S.pending.end);
    if (a && S.pointer) {
      const pts = [a, ...ropePathOrder(S.pending.via, S.pending.pins).map((n) => { if (n.pin) return [n.pin[0], n.pin[1]]; const q = partById(S.doc, n.via); return [q.x, q.y]; })];
      ctx.beginPath(); pts.forEach((p, i) => { const q = c.toScreen(...p); if (i) ctx.lineTo(...q); else ctx.moveTo(...q); }); ctx.lineTo(...S.pointer); ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.strokeStyle = '#2b67e8'; ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // in a house the dots shrink with the picture, so that they do not bury the machines
  const dot = house.inside() ? Math.max(5, Math.min(touchy() ? 10 : 8, c.k * 0.22)) : touchy() ? 10 : 8;
  for (const port of connectPorts(sim)) {
    const [x, y] = c.toScreen(...port.at); const ok = portFits(port); const held = S.pending && S.pending.end.part === port.end.part && S.pending.end.port === port.end.port;
    if (!ok && !held) { ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fillStyle = portColour(port.def); ctx.fill(); ctx.globalAlpha = 1; continue; }
    ctx.beginPath(); ctx.arc(x, y, held ? dot + 4 : dot, 0, Math.PI * 2); ctx.fillStyle = portColour(port.def); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
  }
  paintPair(ctx, c, sim);
  ctx.restore();
}
function connectPrompt() {
  const q = partById(S.doc, S.pending.end.part); const p = q && portsOf(q).find((x) => x.name === S.pending.end.port);
  const from = q ? `${PARTS[q.type].label}: ${p?.label}` : '';
  return ropeInHand() ? `Rope from ${from}. ${S.pending.via.length ? `Over ${S.pending.via.length}. ` : ''}Tap pulleys on the way, then the end` : `From ${from}. Tap the other end, or empty spots to pin the way`;
}
function portsNear(sx, sy) {
  const c = cam(); const list = [];
  // in a house a tap near a thing picks the thing; only right on a dot does the dot answer
  const reach = house.inside() && !S.pending ? (touchy() ? 15 : 10) : touchy() ? 30 : 22;
  for (const port of connectPorts(shown())) { const [x, y] = c.toScreen(...port.at); const d = Math.hypot(sx - x, sy - y); if (d < reach) list.push({ ...port, d, ok: portFits(port) }); }
  const fit = list.filter((p) => p.ok); const near = (fit.length ? fit : []).sort((a, b) => a.d - b.d);
  return near.filter((p) => p.d < near[0]?.d + 3);
}
function startPending(port) { S.pending = { end: port.end, kind: port.def.kind, via: [], pins: [] }; setMessage(connectPrompt()); render(); }
function finishPending(port) {
  const { end, via, pins } = S.pending; let result;
  change(() => { result = addLink(S.doc, S.linkType, end, port.end, { via, pins }); if (result.link) { S.sel = { kind: 'link', id: result.link.id }; S.pin = null; } });
  S.pending = null;
  setMessage(result.error || result.note || `${LINKS[result.link.type].label} joined.`); render();
}
/** In a house, tapping two things joins them: a machine and a household item, in either order. */
function houseTap(sx, sy) {
  if (!S.pair && portsNear(sx, sy).length) return false;
  const item = house.itemAt(...cam().toWorld(sx, sy));
  const hit = item ? null : pick(sx, sy, true);
  const part = item || (hit?.kind === 'part' ? partById(S.doc, hit.id) : null);
  if (!part) { if (!S.pair) return false; S.pair = null; setMessage('Nothing picked.'); render(); return true; }
  const first = S.pair && partById(S.doc, S.pair);
  if (first && isAppliance(first.type) !== isAppliance(part.type)) { S.pair = null; house.pair(first, part); render(); return true; }
  if (first?.id === part.id) { S.pair = null; setMessage('Put down again.'); render(); return true; }
  S.pair = part.id; setMessage(isAppliance(part.type) ? `${PARTS[part.type].label} picked. Now tap a machine to feed it.` : `${PARTS[part.type].label} picked. Now tap a household item.`); render(); return true;
}
/**
 * In a house, a first tap often lands on a dot (a module's middle is one). A second tap on a thing of the other
 * sort, away from the dots, then joins everything the two can share.
 */
function pairFromDot(sx, sy) {
  const c = cam(); const tight = touchy() ? 15 : 10;
  if (connectPorts(S.sim).some((q) => { const [x, y] = c.toScreen(...q.at); return Math.hypot(sx - x, sy - y) < tight && portFits(q); })) return false;
  const first = partById(S.doc, S.pending.end.part);
  const under = () => { const h = pick(sx, sy, true); return h?.kind === 'part' ? partById(S.doc, h.id) : null; };
  const thing = house.itemAt(...c.toWorld(sx, sy)) || under();
  if (!first || !thing || isAppliance(first.type) === isAppliance(thing.type)) return false;
  S.pending = null; house.pair(first, thing); render(); return true;
}
/** A tap while connecting. Returns whether it did anything. */
function connectTap(sx, sy) {
  if (house.inside() && (S.pending ? pairFromDot(sx, sy) : houseTap(sx, sy))) return true;
  const near = portsNear(sx, sy);
  if (S.pending && ropeInHand()) {
    // a pulley or peg on the way goes into the route; tapping the last one again ties the rope off there
    const hit = near.length ? near[0].part : (() => { const p = pick(sx, sy, true); return p?.kind === 'part' ? partById(S.doc, p.id) : null; })();
    if (hit && goesOver(hit) && hit.id !== S.pending.end.part) {
      if (S.pending.via[S.pending.via.length - 1] !== hit.id) { if (!S.pending.via.includes(hit.id)) S.pending.via.push(hit.id); setMessage(`${connectPrompt()} (tap the same one again to tie off there)`); render(); return true; }
      S.pending.via.pop(); const port = allPorts(S.sim).find((p) => p.part.id === hit.id && (p.def.kind === 'wheel' || p.def.name === 'peg')); finishPending(port); return true;
    }
  }
  if (!near.length) {
    if (!S.pending) return false;
    // a tap on an empty spot pins the route there
    const pins = S.pending.pins; const last = pins.length ? pins[pins.length - 1] : S.sim.portWorld(S.pending.end);
    if (pins.length < MAX_PINS) { const [x, y] = snapPin(cam().toWorld(sx, sy), [last], S.snap.grid, 14 / cam().k); pins.push([x, y, S.pending.via.length]); setMessage(`Pinned (${pins.length}). Tap on to the end dot, or tap the first dot to give up.`); render(); }
    return true;
  }
  const choose = (port) => { if (!S.pending) startPending(port); else if (port.end.part === S.pending.end.part && port.end.port === S.pending.end.port) { S.pending = null; render(); } else finishPending(port); };
  if (near.length > 1) { const s = sizeCss(); openMenuAt(s.left + sx, s.top + sy, near.map((p, i) => ({ label: `${PARTS[p.part.type].label}${p.part.p.teeth ? ` (${p.part.p.teeth} teeth)` : ''}: ${p.def.label}`, testid: `port-choice-${i}`, onClick: () => choose(p) })), 'Which one?', 'port-menu'); } else choose(near[0]);
  return true;
}

// ---------- adding, copying, removing ----------
const selectedPart = () => (S.sel?.kind === 'part' ? partById(S.doc, S.sel.id) : null);
function selectIt(sel, { tab = false } = {}) { if (sel?.id !== S.sel?.id) S.pin = null; S.sel = sel; if (tab && sel) S.tab = sel.kind === 'part' ? 'Part' : 'Links'; renderPanel(); render(); }
function freeSpot(x, y) { let n = 0; while (n < 12 && S.doc.parts.some((q) => Math.hypot(q.x - x, q.y - y) < 0.35)) { x += 0.45; n++; } return [x, y]; }
function addAt(type, wx, wy) {
  if (S.doc.parts.length >= MAX_PARTS) { setMessage(`A machine holds up to ${MAX_PARTS} parts.`); return null; }
  let made = null;
  change(() => {
    if (type === 'row') { const list = dominoRow(S.doc, wx - 1.4, Math.max(0, wy - 0.35), 8); for (const q of list) q.layer = S.layer; made = list[0]; return; }
    const y = Math.max(0, wy);
    made = addPart(S.doc, type, wx, y, { layer: PARTS[type].layer ?? S.layer });
    const s = snapPart(S.doc, made, wx, y, S.snap); made.x = Math.round(s.x * 1000) / 1000; made.y = Math.round(s.y * 1000) / 1000;
    if (s.note) setMessage({ mesh: 'The cogs are meshed.', shaft: 'Set on the same shaft.', coupled: 'Bolted on: the mains pass straight across.' }[s.note]);
  }, { panel: false });
  if (!made) return null;
  S.sel = { kind: 'part', id: made.id }; S.tool = 'select'; refreshStageTools();
  if (!/meshed|same shaft|Bolted on/.test(S.message)) setMessage(`${type === 'row' ? 'Dominoes' : PARTS[type].label} added. Drag it into place. ${PARTS[type]?.hint || ''}`);
  house.dropped(made.id); renderPanel(); render(); return made;
}
function addAtCentre(type) {
  // a tapped module bolts on to the end of the engine
  if (isModule(type)) { const slot = nextSlot(S.doc, selectedPart()?.id, S.layer); return addAt(type, slot.x, slot.y); }
  const s = sizeCss(); let [x, y] = cam().toWorld(s.w / 2, s.h / 2);
  const grounded = ['bellows', 'pad', 'compressor'].includes(type);
  if (grounded) y = type === 'bellows' ? 0 : type === 'pad' ? 0.05 : 0.3;
  [x, y] = freeSpot(Math.round(x * 4) / 4, Math.round(y * 4) / 4);
  return addAt(type, x, y);
}
function copySelection() { const p = selectedPart(); if (p && isAppliance(p.type)) { setMessage('The house has only the one.'); return; } if (!p) { setMessage('Select a part to copy it.'); return; } clip = copyParts(S.doc, [p.id]); setMessage('Copied.'); }
function pasteClipboard() {
  if (!clip) return; let made;
  change(() => {
    const from = clip.parts.length === 1 && isModule(clip.parts[0].type) ? clip.parts[0] : null;
    made = pasteParts(S.doc, clip);
    if (from && made[0]) Object.assign(made[0], nextSlot({ ...S.doc, parts: S.doc.parts.filter((q) => q !== made[0]) }, from.id, from.layer));
    if (made[0]) S.sel = { kind: 'part', id: made[0].id };
  });
  clip = copyParts(S.doc, made.map((q) => q.id)); setMessage('Pasted.');
}
function moveLayer(by) {
  const q = selectedPart(); if (!q || q.locked) return;
  const layer = clamp((q.layer ?? 1) + by, 0, 2); if (layer === q.layer) { setMessage(by > 0 ? 'Already at the front.' : 'Already at the back.'); return; }
  change(() => { q.layer = layer; }); setMessage(`Moved to the ${LAYERS[layer][1].toLowerCase()} layer.`);
}
function duplicateSelection() { const p = selectedPart(); if (p && isAppliance(p.type)) { setMessage('The house has only the one.'); return; } if (!p) { setMessage('Select a part to duplicate it.'); return; } clip = copyParts(S.doc, [p.id]); pasteClipboard(); }
function deleteSelection() {
  if (!S.sel) return;
  const { kind, id } = S.sel;
  if (kind === 'part' && isAppliance(partById(S.doc, id)?.type || '')) { setMessage('That belongs to the house. Disconnect it instead.'); return; }
  if (kind === 'part' && partById(S.doc, id)?.locked) { setMessage('That part is locked. Unlock it first.'); return; }
  change(() => {
    if (kind === 'part') removeParts(S.doc, [id]); else { const l = S.doc.links.find((q) => q.id === id); if (l?.auto) S.doc.blocked.push(pairKey(l)); S.doc.links = S.doc.links.filter((q) => q.id !== id); }
    S.sel = null;
  });
  setMessage(kind === 'part' ? 'Part removed.' : 'Connection removed.');
}
function loadExample(id) {
  const e = exampleById(id); if (!e) return;
  house.stash(); dropTake();
  change(() => { S.doc = e.make(); S.sel = null; S.pending = null; S.view = { x: 0, y: undefined, zoom: 1 }; });
  buildStrip(); refreshMachinePill(); house.settle();
  setMessage(`${e.name}: ${e.about} Press Run.`);
}
const dropTake = () => { toEdit({ quiet: true }); S.take = null; S.viewer = null; };
function newMachine() { house.stash(); dropTake(); change(() => { S.doc = newDoc(); S.sel = null; S.pending = null; S.view = { x: 0, y: undefined, zoom: 1 }; }); buildStrip(); refreshMachinePill(); setMessage('A clean workshop. Add parts from the Add tab. Undo brings the last machine back.'); }
function refreshMachinePill() { const sel = document.getElementById('machine'); if (!sel) return; const e = EXAMPLES.find((x) => x.name === S.doc.name); sel.value = e ? e.id : 'mine'; sel.querySelector('option[value="mine"]').textContent = e ? 'My machine' : S.doc.name; }

// ---------- stage gestures ----------
function zoomAt(factor, sx, sy) {
  const s = sizeCss(); const [wx, wy] = cam().toWorld(sx, sy);
  const zoom = clamp((S.view.zoom || 1) * factor, 0.4, 8);
  const next = camera(worldNow(), screenView({ ...S.view, zoom }), s.w, s.h);
  S.view = { zoom, x: wx - (sx - s.w / 2) / next.k, y: wy + (sy - next.mid) / next.k };
  render(); save();
}
function fit() { S.view = isHouse(S.doc) ? houseView() : { x: 0, y: undefined, zoom: 1 }; render(); save(); }
function panBy(dx, dy) { const c = cam(); S.view = { zoom: S.view.zoom, x: c.cx - dx / c.k, y: c.cy + dy / c.k }; render(); }
function eraseAt(sx, sy) {
  const c = cam(); const sim = S.sim; const before = S.doc.ink.length;
  S.doc.ink = S.doc.ink.filter((s) => {
    let pts = s.pts; if (s.part) { const f = inkFrame(sim, s.part); if (f) pts = s.pts.map(([x, y]) => place(f.x, f.y, f.a, x, y)); }
    return distToPath(c, pts.length > 1 ? pts : [pts[0], pts[0]], sx, sy) > 10;
  });
  if (S.doc.ink.length !== before) { render(); return true; }
  return false;
}
function gestures() {
  const touches = new Map(); let g = null; let pinch = null; let pressTimer = 0; let penDown = false;
  const local = (e) => { const s = sizeCss(); return [e.clientX - s.left, e.clientY - s.top]; };
  const clearPress = () => { clearTimeout(pressTimer); pressTimer = 0; };
  const finishEdit = () => { rejoin(); rebuild(); remember(); save(); renderPanel(); render(); };
  stage.addEventListener('pointerdown', (e) => {
    if (e.button > 1 || S.busy) return;
    if (penDown && e.pointerType === 'touch') return; // a resting palm
    e.preventDefault(); closeMenus(); unlockAudio();
    try { stage.setPointerCapture(e.pointerId); } catch { /* gone */ }
    const [sx, sy] = local(e);
    if (e.pointerType === 'pen') penDown = true;
    if (e.pointerType === 'touch') {
      if (e.isPrimary) { touches.clear(); pinch = null; } // a first finger: nothing else can still be down
      touches.set(e.pointerId, [sx, sy]);
      if (touches.size === 2) {
        clearPress(); if (g) cancel(); g = null;
        const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
        return;
      }
      if (touches.size > 2) return;
    }
    const coarse = e.pointerType === 'touch'; const [wx, wy] = toWorld(e);
    g = { id: e.pointerId, sx, sy, x: sx, y: sy, moved: false, type: 'pan', coarse, t: performance.now() };
    if (S.tool === 'pan' || e.button === 1) return;
    if (S.tool === 'draw') {
      if (S.mode !== 'edit') toEdit({ quiet: true });
      if (S.pen.erase) { g.type = 'erase'; g.changed = eraseAt(sx, sy); return; }
      const hit = pick(sx, sy, coarse); const on = hit?.kind === 'part' ? hit.id : null; const f = on ? inkFrame(S.sim, on) : null;
      const pt = f ? unplace(f.x, f.y, f.a, wx, wy) : [wx, wy];
      g.type = 'ink'; g.frame = f; g.stroke = addStroke(S.doc, { part: on, color: S.pen.color, width: S.pen.width, pts: [pt.map((v) => Math.round(v * 1000) / 1000)] }); render(); return;
    }
    if (S.tool === 'select' && S.mode !== 'take') {
      const knob = leverAt(sx, sy, coarse);
      if (knob) { g.type = 'lever'; g.part = knob; if (S.mode === 'edit') { S.sel = { kind: 'part', id: knob.id }; renderPanel(); } render(); return; }
    }
    if (S.tool === 'connect' && S.mode === 'edit') { g.type = 'connect'; S.pointer = [sx, sy]; const near = portsNear(sx, sy); if (!S.pending && near.length === 1) { startPending(near[0]); g.started = true; } return; }
    if (S.mode === 'edit') {
      // the pins of the picked connection come first: drag one, or drag a ring to make a new one
      const reach = coarse ? 20 : 11;
      const onPin = pinHandles(cam(), S.sim).map((q) => ({ ...q, d: Math.hypot(sx - q.x, sy - q.y) })).filter((q) => q.d < reach).sort((a, b) => a.d - b.d)[0];
      if (onPin) {
        g.type = 'pin'; g.link = selectedLink(); g.ring = onPin.kind === 'ring' ? onPin.stretch : null; g.index = onPin.kind === 'pin' ? onPin.index : null;
        if (g.index != null) { S.pin = g.index; renderPanel(); render(); if (coarse || e.pointerType === 'pen') { const press = g; pressTimer = setTimeout(() => { if (g === press && !g.moved) { g = null; removePin(press.index); } }, 700); } }
        return;
      }
      const sel = selectedPart();
      const onSel = Boolean(sel) && hitDistance(S.sim, sel, wx, wy, (coarse ? 14 : 7) / cam().k) != null;
      if (sel) { const grab = handles(cam(), S.sim, sel).find((q) => Math.hypot(sx - q.x, sy - q.y) < (onSel ? (coarse ? 15 : 8) : (coarse ? 24 : 13))); if (grab) { g.type = grab.kind; g.part = sel; if (grab.kind === 'wheel') g.off = [sel.p.px - wx, sel.p.py - wy]; if (grab.kind === 'wheelsize') g.off = sel.p.psize - Math.hypot(wx - sel.x - sel.p.px, wy - sel.y - sel.p.py); if (grab.kind === 'size') { const at = SIZERS[sel.type][0](sel.p); const from = unplace(sel.x, sel.y, rad(sel.a), wx, wy); g.off = [at[0] - from[0], at[1] - from[1]]; } return; } }
      const hit = pick(sx, sy, coarse); g.hit = hit;
      // the part already picked keeps hold, even with others under it; inside its dashed box counts too, where nothing else is
      const part = onSel ? sel : hit?.kind === 'part' ? partById(S.doc, hit.id) : !hit && sel && inBox(sel, wx, wy) ? sel : null;
      if (part) { g.type = part.locked ? 'pan' : 'move'; g.part = part; g.off = [part.x - wx, part.y - wy]; if (part !== sel) { S.sel = hit; renderPanel(); render(); } }
      if (part && (coarse || e.pointerType === 'pen')) {
        const press = g; pressTimer = setTimeout(() => { if (g === press && !g.moved) { g.menu = true; contextFor(part.id, e.clientX, e.clientY); } }, 600);
      }
      return;
    }
    const hit = pick(sx, sy, coarse); g.hit = hit;
    if (hit?.kind !== 'part') return;
    // while it runs, anything lying loose can be picked up, made and sliced things included
    if (S.mode === 'live' && S.playing) { const free = looseAt(wx, wy, (coarse ? 12 : 5) / cam().k); if (free) { g.type = 'grab'; g.body = free.i; g.part = hit?.kind === 'part' ? partById(S.doc, hit.id) : null; return; } }
    // while it runs, loose things and levers are picked up; anything else that is dragged goes back to the drawing and moves
    g.target = hit.id; g.world = [wx, wy];
    if (S.mode === 'live') {
      g.type = 'poke';
      const P = S.sim.parts.get(hit.id);
      const movable = !S.playing ? [] : Object.values(P.bodies).filter((b) => b.active && (b.dof === 'free' || b.dof === 'slide' || (b.dof === 'pin' && !b.train?.motors.length)) && Math.hypot(b.x - wx, b.y - wy) < b.radiusOut + 0.25);
      if (movable.length) { const b = movable.reduce((m, q) => (Math.hypot(q.x - wx, q.y - wy) < Math.hypot(m.x - wx, m.y - wy) ? q : m)); g.type = 'grab'; g.body = b.i; g.part = partById(S.doc, hit.id); }
    }
  });
  stage.addEventListener('pointermove', (e) => {
    const [sx, sy] = local(e);
    if (touches.has(e.pointerId)) touches.set(e.pointerId, [sx, sy]);
    if (pinch && touches.size >= 2) {
      const [a, b] = [...touches.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      panBy(mid[0] - pinch.mid[0], mid[1] - pinch.mid[1]); if (pinch.d > 0 && d > 0) zoomAt(d / pinch.d, mid[0], mid[1]); pinch = { d, mid }; return;
    }
    if (S.tool === 'connect' && S.pending) { S.pointer = [sx, sy]; render(); }
    if (!g || e.pointerId !== g.id) return;
    const dx = sx - g.x; const dy = sy - g.y; g.x = sx; g.y = sy;
    if (!g.moved && Math.hypot(sx - g.sx, sy - g.sy) < (g.menu ? 14 : g.coarse ? 8 : 4) && g.type !== 'ink') return;
    const first = !g.moved; g.moved = true; clearPress();
    if (g.menu) { g.menu = false; closeMenus(); } // held, then dragged: it is a drag
    const [wx, wy] = toWorld(e);
    if (first && g.target && g.type !== 'grab') {
      const part = partById(S.doc, g.target);
      if (part && !part.locked) {
        toEdit({ quiet: true }); S.sel = { kind: 'part', id: part.id }; g.type = 'move'; g.part = part; g.off = [part.x - g.world[0], part.y - g.world[1]];
        setMessage('Back to the drawing, so that it can be moved. Press Run to try it again.'); renderPanel();
      } else g.type = 'pan';
    }
    if (g.type === 'pan') panBy(dx, dy);
    else if (g.type === 'lever') {
      const q = g.part; const [lx, ly] = unplace(q.x, q.y, rad(q.a), wx, wy); const level = Math.round(leverLevel(lx, ly) * 100) / 100;
      if (S.mode === 'edit') { q.p = cleanProps('throttle', { ...q.p, level }); S.sim = createSim(S.doc); } else S.sim.setLever(q.id, level);
      setMessage(`Lever at ${(level * q.p.max).toFixed(1)}×.`); render();
    }
    else if (g.type === 'pin') {
      if (g.index == null) { g.index = insertPin(g.link, g.ring, [wx, wy]); S.pin = g.index; }
      const pin = g.link.pins[g.index]; const [x, y] = snapPin([wx, wy], pinNeighbours(S.sim, g.link, g.index), S.snap.grid, 9 / cam().k);
      pin[0] = clamp(x, -30, 30); pin[1] = clamp(y, -2, 30); S.sim = createSim(S.doc); render();
    }
    else if (g.type === 'move') {
      const s = snapPart(S.doc, g.part, wx + g.off[0], wy + g.off[1], { ...S.snap, reach: g.coarse ? 0.2 : 0.14 });
      g.part.x = Math.round(clamp(s.x, -30, 30) * 1000) / 1000; g.part.y = Math.round(clamp(s.y, -2, 30) * 1000) / 1000;
      keepUnder(S.doc);
      if (s.note) setMessage(s.note === 'mesh' ? 'Meshed.' : 'On the same shaft.');
      rejoin(); S.sim = createSim(S.doc); render();
    } else if (g.type === 'turn') {
      const part = g.part; let a = (Math.atan2(wy - part.y, wx - part.x) * 180) / Math.PI - 90; const near = Math.round(a / 15) * 15; if (Math.abs(a - near) < 4) a = near;
      part.a = Math.round((((a + 540) % 360) - 180) * 10) / 10; S.sim = createSim(S.doc); render(); setMessage(`Turned to ${part.a}°.`);
    } else if (g.type === 'size') {
      const part = g.part; const [px, py] = unplace(part.x, part.y, rad(part.a), wx, wy); const lx = px + g.off[0]; const ly = py + g.off[1];
      part.p = cleanProps(part.type, { ...part.p, ...Object.fromEntries(Object.entries(SIZERS[part.type][1](part.p, lx, ly)).map(([k, v]) => [k, Math.round(v * 100) / 100])) }); S.sim = createSim(S.doc); render();
    } else if (g.type === 'wheel' || g.type === 'wheelsize') {
      const part = g.part; const round = (v) => Math.round(v * 100) / 100;
      let next;
      if (g.type === 'wheel') { let px = wx + g.off[0]; let py = wy + g.off[1]; if (Math.hypot(px, py) < 0.07) { px = 0; py = 0; } next = { px: round(px), py: round(py) }; } else next = { psize: round(Math.hypot(wx - part.x - part.p.px, wy - part.y - part.p.py) + g.off) };
      part.p = cleanProps(part.type, { ...part.p, ...next }); rejoin(); S.sim = createSim(S.doc); render();
      setMessage(g.type === 'wheel' ? `Drive wheel ${part.p.px || part.p.py ? `moved ${part.p.px} across, ${part.p.py} up` : 'in the middle'}.` : `Drive wheel size ${part.p.psize}.`);
    } else if (g.type === 'grab') {
      if (first) S.sim.grab(g.body, ...cam().toWorld(g.sx, g.sy));
      S.sim.drag(wx, wy); if (!S.playing) setMessage('Paused: press Run and it will follow.');
    } else if (g.type === 'ink') {
      const events = e.getCoalescedEvents?.() || []; const list = events.length ? events : [e]; const f = g.frame; const c = cam();
      for (const q of list) {
        const w = toWorld(q); const pt = (f ? unplace(f.x, f.y, f.a, ...w) : w).map((v) => Math.round(v * 1000) / 1000); const prev = g.stroke.pts[g.stroke.pts.length - 1];
        if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) * c.k > 1.5 && g.stroke.pts.length < 2000) g.stroke.pts.push(pt);
      }
      render();
    } else if (g.type === 'erase') g.changed = eraseAt(sx, sy) || g.changed;
  });
  const cancel = () => { if (!g) return; if (g.type === 'pin' && g.moved) finishEdit(); if (g.type === 'grab') S.sim.letGo(); if (['move', 'turn', 'size', 'wheel', 'wheelsize'].includes(g.type) && g.moved) finishEdit(); if (g.type === 'ink') { S.doc.ink = S.doc.ink.filter((s) => s !== g.stroke); render(); } if (g.type === 'erase' && g.changed) finishEdit(); };
  const up = (e) => {
    if (e.pointerType === 'pen') penDown = false;
    touches.delete(e.pointerId); if (touches.size < 2) pinch = null;
    if (!g || e.pointerId !== g.id) return;
    clearPress(); const was = g; g = null;
    if (was.menu) return; // the menu is open
    if (e.type === 'pointercancel') { g = was; cancel(); g = null; return; }
    if (was.type === 'connect') {
      S.pointer = null;
      if (!was.started) { connectTap(was.sx, was.sy); if (was.moved && S.pair) connectTap(was.x, was.y); } // in a house, dragged from one thing to the other
      else if (was.moved) connectTap(was.x, was.y); // dragged from one dot to another
      return;
    }
    if (was.type === 'ink' || (was.type === 'erase' && was.changed)) { finishEdit(); return; }
    if (was.type === 'pin') {
      if (was.moved) finishEdit();
      else if (was.ring) { setMessage('Drag a ring to pin the line there.'); S.tab = 'Links'; renderPanel(); }
      else setMessage('Pin picked. Drag it to move it; double-click or hold it to take it out.');
      return;
    }
    if (['move', 'turn', 'size', 'wheel', 'wheelsize'].includes(was.type) && was.moved) {
      if (was.type !== 'turn') { const p = was.part; for (const l of S.doc.links) if (l.type === 'rod' && (l.a.part === p.id || l.b.part === p.id)) { const note = fitRail(S.doc, l); if (note) setMessage(note); } }
      finishEdit(); if (was.type === 'move') house.dropped(was.part.id); return;
    }
    if (was.type === 'grab') { S.sim.letGo(); if (!was.moved && was.part) poke(was.part.id); render(); return; }
    if (was.type === 'lever') { if (S.mode === 'edit') finishEdit(); else setMessage(`Lever at ${(S.sim.parts.get(was.part.id).clock * was.part.p.max).toFixed(1)}×.`); return; }
    if (was.type === 'poke' && !was.moved) { poke(was.hit.id); return; }
    if (!was.moved) {
      // a tap on a household thing, below the floor or above it, lists what could feed it
      if (S.tool === 'select' && S.mode === 'edit') {
        const tapped = was.hit?.kind === 'part' ? partById(S.doc, was.hit.id) : null;
        const item = tapped && isAppliance(tapped.type) ? tapped : was.hit ? null : house.itemAt(...cam().toWorld(was.sx, was.sy));
        if (item) { selectIt({ kind: 'part', id: item.id }); house.openNeeds(item.id, e.clientX, e.clientY); return; }
      }
      if (was.hit) { if (was.hit.id !== S.sel?.id) S.pin = null; selectIt(was.hit, { tab: was.hit.kind === 'link' }); }
      else if (was.type === 'pan' && S.sel) selectIt(null);
    } else if (was.type === 'pan') save();
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  // Safari follows a lifted finger with a click on whatever is under it by then, such as a list that has just opened
  stage.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
  // if the screen ever loses a finger or Pencil without saying it lifted, let go of it all the same
  stage.addEventListener('lostpointercapture', (e) => { if ((g && e.pointerId === g.id) || touches.has(e.pointerId)) up({ type: 'pointercancel', pointerId: e.pointerId, pointerType: e.pointerType }); });
  stage.addEventListener('wheel', (e) => { e.preventDefault(); const [sx, sy] = local(e); zoomAt(Math.exp(-e.deltaY * 0.0015), sx, sy); }, { passive: false });
  stage.addEventListener('contextmenu', (e) => { e.preventDefault(); if (S.mode !== 'edit' || e.pointerType === 'touch') return; const [sx, sy] = local(e); const hit = pick(sx, sy); if (hit?.kind === 'part') contextFor(hit.id, e.clientX, e.clientY); });
  stage.addEventListener('dblclick', (e) => { const [sx, sy] = local(e); const onPin = pinHandles(cam(), S.sim).find((q) => q.kind === 'pin' && Math.hypot(sx - q.x, sy - q.y) < 14); if (onPin) { removePin(onPin.index); return; } const hit = pick(sx, sy); if (hit && S.mode === 'edit' && S.tool === 'select') selectIt(hit, { tab: true }); });
}
/** The throttle whose knob is under a screen point. */
function leverAt(sx, sy, coarse) {
  const c = cam();
  for (const q of S.doc.parts) {
    if (q.type !== 'throttle' || q.locked) continue; const P = S.sim.parts.get(q.id); if (!P) continue;
    const [x, y] = c.toScreen(...place(q.x, q.y, rad(q.a), ...leverKnob(P.clock)));
    if (Math.hypot(sx - x, sy - y) < Math.max(coarse ? 24 : 12, 0.16 * c.k)) return q;
  }
  return null;
}
/** A loose thing under a world point, while the machine runs: the smallest, if several are. */
function looseAt(x, y, margin) {
  let best = null;
  for (const b of S.sim.bodies) {
    if (b.dof !== 'free' || !b.active || Math.hypot(b.x - x, b.y - y) > b.radiusOut + margin) continue;
    if (worldShapes(b).some((s) => inShape(s, x, y, margin)) && (!best || b.radiusOut < best.radiusOut)) best = b;
  }
  return best;
}
const sweep = () => { if (S.mode !== 'live') { reset(); return; } S.sim.sweep(); setMessage('Swept up.'); render(); };
function poke(id) { if (S.sim.poke(id)) { const q = partById(S.doc, id); setMessage(`${PARTS[q.type].label} poked.`); if (!S.playing) render(); } }
function contextFor(id, x, y) {
  const part = partById(S.doc, id); if (!part) return;
  if (isAppliance(part.type)) { house.openNeeds(id, x, y); return; }
  S.sel = { kind: 'part', id }; renderPanel(); render();
  openMenuAt(x, y, [
    { label: 'Settings…', testid: 'ctx-settings', onClick: () => selectIt({ kind: 'part', id }, { tab: true }) },
    { label: 'Duplicate', testid: 'ctx-dup', onClick: duplicateSelection },
    { label: 'Bring forward', testid: 'ctx-forward', shortcut: ']', disabled: part.locked || part.layer === 2, onClick: () => moveLayer(1) },
    { label: 'Send back', testid: 'ctx-back', shortcut: '[', disabled: part.locked || part.layer === 0, onClick: () => moveLayer(-1) },
    { label: 'Turn 15° left', testid: 'ctx-left', disabled: part.locked || isModule(part.type), onClick: () => change(() => { part.a = ((part.a + 15 + 540) % 360) - 180; }) },
    { label: 'Turn 15° right', testid: 'ctx-right', disabled: part.locked || isModule(part.type), onClick: () => change(() => { part.a = ((part.a - 15 + 540) % 360) - 180; }) },
    { label: part.locked ? 'Unlock' : 'Lock in place', testid: 'ctx-lock', onClick: () => change(() => { part.locked = !part.locked; }) },
    { separator: true },
    { label: 'Delete', testid: 'ctx-delete', disabled: part.locked, onClick: deleteSelection },
  ], PARTS[part.type].label, 'part-menu');
}
function setTool(t) {
  if (t === 'connect' || t === 'draw') { if (S.mode !== 'edit') toEdit({ quiet: true }); }
  S.tool = t; S.pending = null; S.pair = null; S.pointer = null; refreshStageTools(); if (S.tab === 'Links' || S.tab === 'Draw') renderPanel(); render();
}
function refreshStageTools() {
  for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === S.tool));
  const bar = document.getElementById('toolbar2'); if (!bar) return;
  bar.textContent = ''; bar.hidden = !((S.tool === 'connect' && !house.simple()) || S.tool === 'draw');
  if (S.tool === 'connect') bar.append(h('button', { type: 'button', class: 'btn vb', testid: 'bar-auto', onClick: connectNow }, 'Connect all'), ...['auto', ...LINK_TYPES].map((t) => h('button', { type: 'button', class: 'btn vb', testid: `bar-link-${t}`, 'aria-pressed': String(S.linkType === t), onClick: () => setLinkType(t) }, t === 'auto' ? 'Auto' : LINKS[t].label)));
  if (S.tool === 'draw') bar.append(...INKS.map((c) => h('button', { type: 'button', class: 'swatch', style: `background:${c}`, 'aria-label': `Pen colour ${c}`, 'aria-pressed': String(!S.pen.erase && S.pen.color === c), testid: `bar-ink-${c.slice(1)}`, onClick: () => { S.pen.color = c; S.pen.erase = false; refreshStageTools(); renderPanel(); render(); } })), h('button', { type: 'button', class: 'btn vb', testid: 'bar-erase', 'aria-pressed': String(S.pen.erase), onClick: () => { S.pen.erase = !S.pen.erase; refreshStageTools(); renderPanel(); render(); } }, 'Erase'));
}
function setLinkType(t) { S.linkType = t; S.pending = null; if (S.tool !== 'connect') setTool('connect'); else refreshStageTools(); setMessage(t === 'auto' ? 'Tap two dots: the right kind of connection is chosen for you.' : LINKS[t].hint); renderPanel(); render(); }

// ---------------------------------------------------------------------------------------------------------------
// The inspector
// ---------------------------------------------------------------------------------------------------------------
/** A little picture of a part for the palette. */
function chipArt(canvas, type) {
  const doc = newDoc(); doc.world = { ...WORLD_DEFAULTS, width: 20, height: 20 };
  if (type === 'row') dominoRow(doc, -0.7, 0, 4); else addPart(doc, type, 0, 5, type === 'label' ? { p: { text: 'ABC' } } : type === 'feeder' ? { p: { count: 1 } } : {});
  const sim = createSim(doc); let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of doc.parts) { const r = boundsOf(sim, q); if (r) b = [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])]; }
  const W = canvas.width; const H = canvas.height; const pad = type === 'sensor' ? 0.1 : 0.24;
  const fitK = Math.min(W / (sim.world.width + 0.5), H / (sim.world.height + 0.7));
  const k = Math.min(W / (b[2] - b[0] + pad), H / (b[3] - b[1] + pad), 150);
  drawMachine(canvas.getContext('2d'), sim, { look: { ...S.look, casing: 'glass', light: 'day', network: false, grid: false, shadow: false, labels: false, line: 1.3, support: 'off', supportLoose: false }, view: { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, zoom: k / fitK }, transparent: !['blueprint', 'night'].includes(S.look.style) }, W, H);
}
const chipCache = new Map();
/** Puts a part's little picture on a canvas, drawing it only once for each look. */
function drawChip(canvas, type) {
  const key = `${type}|${S.look.style}|${S.look.paper}`;
  if (!chipCache.has(key)) { const art = h('canvas', { width: 128, height: 80 }); chipArt(art, type); chipCache.set(key, art); }
  canvas.getContext('2d').drawImage(chipCache.get(key), 0, 0);
}
function chip(type, label) {
  const cv = h('canvas', { width: 128, height: 80, 'aria-hidden': 'true' });
  const b = h('button', { type: 'button', class: 'chipbtn', testid: `add-${type}`, title: PARTS[type]?.hint || `Add ${label}` }, cv, h('span', null, label));
  drawChip(cv, type);
  let drag = null;
  // a mouse or Pencil can drag a part straight onto the stage; a finger taps (so that the list still scrolls)
  b.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch' && !e.button) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null }; b.setPointerCapture(e.pointerId); } });
  b.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) { drag.ghost = h('div', { class: 'ghost-chip' }, label); document.body.append(drag.ghost); }
    if (drag.ghost) { drag.ghost.style.left = `${e.clientX}px`; drag.ghost.style.top = `${e.clientY}px`; }
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (!d.ghost) return;
    d.ghost.remove(); b.dataset.dragged = '1'; setTimeout(() => delete b.dataset.dragged, 0);
    const s = sizeCss(); if (e.type === 'pointerup' && e.clientX >= s.left && e.clientX <= s.left + s.w && e.clientY >= s.top && e.clientY <= s.top + s.h) addAt(type, ...toWorld(e));
  };
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
  b.addEventListener('click', () => { if (!b.dataset.dragged) addAtCentre(type); });
  return b;
}
const partName = (q) => `${PARTS[q.type].label}${q.type === 'label' ? `: ${q.p.text}` : q.p.teeth ? ` · ${q.p.teeth}t` : ''}`;
const examplesSection = (tab) => section(tab === 'Engine' ? 'Engines' : 'Chain reactions', h('div', { class: 'btnrow' }, EXAMPLES.filter((e) => e.tab === tab).map((e) => btn(e.name, `example-${e.id}`, () => loadExample(e.id), { title: e.about }))),
  enumRow({ label: 'Add to', id: `layer-${tab}`, value: String(S.layer), options: LAYERS, help: 'Depth. Things only touch, mesh and couple with others on their own layer; belts, rods, ropes and pipes reach across.', set: (v) => { S.layer = Number(v); save(); renderPanel(); } }));
const palettes = (groups) => groups.map(([g, title]) => section(title, h('div', { class: 'palette' }, Object.keys(PARTS).filter((t) => PARTS[t].group === g).map((t) => chip(t, PARTS[t].label)), g === 'loose' ? chip('row', 'Domino row') : null)));
function engineSections() {
  return [examplesSection('Engine'), autoSection('eng-auto'), ...palettes(GROUPS), partListSection()];
}
function goldbergSections() {
  return [examplesSection('Goldberg'), section('Join them up', connectChips('gb-link'), h('div', { class: 'btnrow' }, btn(S.tool === 'connect' ? 'Done connecting' : 'Start connecting', 'gb-connect', () => setTool(S.tool === 'connect' ? 'select' : 'connect'), { class: `btn${S.tool === 'connect' ? '' : ' primary'}` })), hint('Cogs, levers and pneumatics from the Engine tab work here too.')), ...palettes(EXTRA_GROUPS), partListSection()];
}
function itemsSections() {
  const count = S.mode === 'live' ? S.sim.bodies.filter((b) => b.dof === 'free' && b.active).length : null;
  return [
    examplesSection('Items'),
    section('Tidy', h('div', { class: 'btnrow' }, btn('Sweep up', 'sweep', sweep, { disabled: S.mode !== 'live', title: 'Clears away everything that has been made or sliced' })), hint(count == null ? 'Things stay where they fall. While the machine runs you can sweep them away; Reset clears them too.' : `${count} loose things in play.`, 'loose-count')),
    ...palettes(ITEM_GROUPS), section('Cutting module', h('div', { class: 'palette' }, chip('m_chopper', PARTS.m_chopper.label))),
    section('Things', h('div', { class: 'palette' }, EMITTABLE.map((t) => chip(t, PARTS[t].label)), chip('row', 'Domino row'))),
    partListSection(),
  ];
}
/** What an emitter makes, chosen from the list or copied from a thing in the machine. */
function emitterSection(q) {
  const now = templateOf(q); const mine = S.doc.parts.filter((x) => EMITTABLE.includes(x.type));
  return section('What it makes', hint(`Now: ${PARTS[now.type].label}${q.tpl ? ', copied from a part' : ''}.`, 'emits-now'),
    h('div', { class: 'palette', role: 'group', 'aria-label': 'Things to make' }, EMITTABLE.map((t) => { const cv = h('canvas', { width: 128, height: 80, 'aria-hidden': 'true' }); drawChip(cv, t); return h('button', { type: 'button', class: 'chipbtn', testid: `emits-${t}`, 'aria-pressed': String(!q.tpl && q.p.emits === t), onClick: () => change(() => { delete q.tpl; q.p.emits = t; }) }, cv, h('span', null, PARTS[t].label)); })),
    mine.length ? h('div', { class: 'btnrow' }, mine.slice(0, 12).map((x) => btn(`Copy ${partName(x)}`, `copy-${x.id}`, () => change(() => { q.tpl = cleanTemplate({ type: x.type, p: x.p, color: x.color }); })))) : hint('To copy a thing exactly, size and colour and all, add one to the machine and it will be offered here.'),
    h('div', { class: 'btnrow' }, btn('Add a throttle', 'add-throttle', () => addThrottle(q), { disabled: S.doc.links.some((l) => l.type === 'wire' && l.b.part === q.id && partById(S.doc, l.a.part)?.type === 'throttle') })));
}
/** A lever beside a part, wired to it; one already in the machine is used if there is one. */
function addThrottle(q) {
  change(() => {
    const lever = S.doc.parts.find((x) => x.type === 'throttle') || addPart(S.doc, 'throttle', clamp(q.x + (q.x > 0 ? -1.6 : 1.6), -6.3, 6.3), Math.max(0.5, q.y), { layer: q.layer });
    if (lever) addLink(S.doc, 'wire', { part: lever.id, port: 'out' }, { part: q.id, port: 'in' });
  });
  setMessage('Wired to the throttle. Drag its red knob, even while the machine runs.');
}
/** Puts an emitter above a thing, set to make copies of it. */
function emitCopies(q) {
  let made;
  change(() => { made = addPart(S.doc, 'emitter', q.x, Math.min(S.doc.world.height - 0.6, q.y + 1.4), { layer: q.layer, tpl: { type: q.type, p: q.p, color: q.color } }); if (made) S.sel = { kind: 'part', id: made.id }; });
  if (made) setMessage(`An emitter now makes copies of that ${PARTS[q.type].label.toLowerCase()}. Run to see them pour.`);
}
const connectChips = (prefix) => h('div', { class: 'chips', role: 'group', 'aria-label': 'Kind of connection' }, ['auto', ...LINK_TYPES].map((t) => h('button', { type: 'button', class: 'pchip', testid: `${prefix}-${t}`, 'aria-pressed': String(S.linkType === t), onClick: () => setLinkType(t) }, t === 'auto' ? 'Auto' : LINKS[t].label)));
function partListSection() {
  return section('In this machine', S.doc.parts.length ? h('div', { class: 'scene-list', testid: 'part-list' }, S.doc.parts.map((q) => h('div', { class: 'scene-line' },
    h('button', { type: 'button', class: 'scene-row', testid: `part-${q.id}`, 'aria-selected': String(S.sel?.id === q.id), onClick: () => selectIt({ kind: 'part', id: q.id }, { tab: true }) }, h('span', null, partName(q)), h('small', null, q.locked ? 'locked' : '')),
    iconBtn(q.locked ? 'lock' : 'unlock', q.locked ? 'Unlock' : 'Lock', `lock-${q.id}`, () => change(() => { q.locked = !q.locked; }), { 'aria-pressed': String(q.locked) }),
    iconBtn('close', 'Delete', `del-${q.id}`, () => { S.sel = { kind: 'part', id: q.id }; deleteSelection(); }, { disabled: q.locked })))) : hint('Nothing yet. Tap a part above to add it.', 'empty-hint'));
}
function partProps(q, only = null) {
  const list = PARTS[q.type].props.filter((d) => (only ? only.includes(d.k) : !(isModule(q.type) && (d.k === 'casing' || DRIVE_PROPS.some((x) => x.k === d.k)))));
  return list.map((d) => {
    const id = d.k; const value = q.p[d.k];
    const apply = (v) => { q.p = cleanProps(q.type, { ...q.p, [d.k]: v }); pruneLinks(S.doc); };
    if (d.kind === 'num') return numRow({ label: d.label, id, value, min: d.min, max: d.max, step: d.step, unit: d.unit, help: d.help, def: d.def, set: (v) => change(() => apply(v), { panel: false }), done: () => renderPanel() });
    if (d.kind === 'bool') return boolRow({ label: d.label, id, value, help: d.help, set: (v) => change(() => apply(v)) });
    if (d.kind === 'enum') return enumRow({ label: d.label, id, value, options: d.options, help: d.help, set: (v) => change(() => apply(v)) });
    return textRow({ label: d.label, id, value, set: (v) => change(() => apply(v)) });
  });
}
function endName(end) { const q = partById(S.doc, end.part); if (!q) return '?'; const p = portsOf(q).find((x) => x.name === end.port); return `${PARTS[q.type].label} ${p?.label || ''}`; }
function linkRow(l) {
  return h('div', { class: 'linkrow' }, h('button', { type: 'button', class: 'scene-row', testid: `link-${l.id}`, 'aria-selected': String(S.sel?.id === l.id), onClick: () => selectIt({ kind: 'link', id: l.id }, { tab: true }) }, h('span', null, `${endName(l.a)} → ${endName(l.b)}`), h('small', null, l.auto ? `${LINKS[l.type].label} · auto` : LINKS[l.type].label)),
    iconBtn('close', l.auto ? 'Remove this automatic connection' : 'Remove this connection', `del-${l.id}`, () => { S.sel = { kind: 'link', id: l.id }; deleteSelection(); }));
}
function partSections() {
  const q = selectedPart();
  if (q && isAppliance(q.type)) return [section(PARTS[q.type].label, hint(PARTS[q.type].hint, 'appliance-hint'))];
  if (!q) {
    return [section('No part selected', hint('Tap a part on the stage to set it up. Drag it to move it, the round handle to turn it and the square one to size it.'), h('div', { class: 'btnrow' }, btn('Add parts', 'goto-add', () => { S.tab = 'Engine'; renderPanel(); })))];
  }
  const def = PARTS[q.type]; const links = S.doc.links.filter((l) => l.a.part === q.id || l.b.part === q.id || l.via?.includes(q.id)); const ports = portsOf(q);
  return [
    section(def.label, def.hint ? hint(def.hint) : null, h('div', { class: 'btnrow' }, btn('Duplicate', 'part-dup', duplicateSelection), btn(q.locked ? 'Unlock' : 'Lock', 'part-lock', () => change(() => { q.locked = !q.locked; })), btn('Delete', 'part-delete', deleteSelection, { disabled: q.locked })), ...partProps(q)),
    q.type === 'emitter' ? emitterSection(q) : null,
    EMITTABLE.includes(q.type) ? section('Make more of these', h('div', { class: 'btnrow' }, btn('Emit copies of this', 'emit-copies', () => emitCopies(q)))) : null,
    ['motor', 'conveyor', 'saw', 'chopper', 'guillotine', 'm_motor', 'm_engine', 'm_hopper', 'feeder'].includes(q.type) ? section('Speed', h('div', { class: 'btnrow' }, btn('Add a throttle', 'add-throttle', () => addThrottle(q), { disabled: S.doc.links.some((l) => l.type === 'wire' && l.b.part === q.id && partById(S.doc, l.a.part)?.type === 'throttle') || !portsOf(q).some((p) => p.name === 'in') }))) : null,
    isModule(q.type) ? driveSection(q) : null,
    supportable(q.type) ? section('Support', enumRow({ label: 'Held up by', id: 'support', value: q.support ?? 'auto', options: SUPPORT_CHOICES, help: 'Scaffolding goes to the floor or the unit below; a wall bracket uses the nearer wall, or the back wall; hangers go up to the roof or the unit above.', set: (v) => change(() => { q.support = v; }) })) : null,
    isModule(q.type) ? section('Casing', ...partProps(q, ['casing']), hint('Anything but Solid lets you see the units behind. To stack one over another, give them different depths.')) : null,
    isModule(q.type) ? section('Coupled to', hint(coupledText(q), 'coupled')) : null,
    section('Place',
      enumRow({ label: 'Depth', id: 'depth', value: String(q.layer ?? 1), options: LAYERS, set: (v) => change(() => { q.layer = Number(v); }) }),
      numRow({ label: 'Across', id: 'x', value: q.x, min: -12, max: 12, step: 0.05, set: (v) => change(() => { q.x = v; }, { panel: false }), done: () => renderPanel() }),
      numRow({ label: 'Height', id: 'y', value: q.y, min: -1, max: 16, step: 0.05, set: (v) => change(() => { q.y = v; }, { panel: false }), done: () => renderPanel() }),
      isModule(q.type) ? null : numRow({ label: 'Turn', id: 'a', value: q.a, min: -180, max: 180, step: 1, unit: '°', def: 0, set: (v) => change(() => { q.a = v; }, { panel: false }), done: () => renderPanel() })),
    section('Connections', ports.length ? h('div', { class: 'btnrow' }, ports.map((p) => btn(`Join ${p.label}`, `join-${p.name}`, () => { setTool('connect'); S.linkType = 'auto'; refreshStageTools(); S.pending = { end: { part: q.id, port: p.name }, kind: p.kind, via: [], pins: [] }; setMessage(connectPrompt()); render(); }))) : hint('This part has nothing to join.'), h('div', { class: 'scene-list' }, links.map(linkRow))),
    section('Colour', swatches(PART_COLOURS, q.color || colorOf(q), 'colour', (c) => change(() => { q.color = c; }), 'Part colour'), h('div', { class: 'btnrow' }, btn('Usual colour', 'colour-reset', () => change(() => { q.color = null; }), { disabled: !q.color }))),
  ].filter(Boolean);
}
const WHEEL_SPOTS = [['centre', 'Middle', 0, 0], ['top', 'Top', 0, 0.45], ['bottom', 'Bottom', 0, -0.45], ['left', 'Left', -0.62, 0], ['right', 'Right', 0.62, 0]];
/** The wheel a belt runs on: where it sits on the unit, how big, and in front or behind. */
function driveSection(q) {
  const others = S.doc.parts.filter((x) => isModule(x.type) && x !== q);
  return section('Drive wheel', hint('Belts run on this wheel. Drag its round knob on the stage to move it and the square one to size it.'),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Where the drive wheel sits' }, WHEEL_SPOTS.map(([id, label, px, py]) => h('button', { type: 'button', class: 'pchip', testid: `wheel-${id}`, 'aria-pressed': String(q.p.px === px && q.p.py === py), onClick: () => change(() => { Object.assign(q.p, { px, py }); }) }, label))),
    ...partProps(q, DRIVE_PROPS.map((d) => d.k)),
    h('div', { class: 'btnrow' }, btn('Same on every unit', 'wheel-all', () => change(() => { for (const x of others) for (const d of DRIVE_PROPS) x.p[d.k] = q.p[d.k]; }), { disabled: !others.length })));
}
function coupledText(q) {
  const list = couplings(S.doc.parts).filter((c) => c.a === q || c.b === q).map((c) => { const other = c.a === q ? c.b : c.a; const side = c.dir === 'h' ? (c.a === q ? 'right' : 'left') : (c.a === q ? 'above' : 'below'); return `${PARTS[other.type].label} (${side})`; });
  return list.length ? `${list.join(', ')}.` : 'Nothing. Drag it against the side, top or underside of another module.';
}
function autoSection(prefix) {
  const o = S.doc.auto; const made = S.doc.links.filter((l) => l.auto).length;
  const flagRow = (label, k, help) => boolRow({ label, id: `${prefix}-${k}`, value: o[k], help, set: (v) => setAuto(k, v) });
  return section('Auto connect', hint('Joins machines into one network: belts take drive to whatever has none, pipes link up the steam and air, wires reach unwired switches.'),
    h('div', { class: 'btnrow' }, btn('Connect now', `${prefix}-now`, connectNow, { class: 'btn primary' }), btn('Remove auto', `${prefix}-remove`, () => change(() => { removeAuto(S.doc); S.doc.auto.on = false; }), { disabled: !made }), btn(S.look.network ? 'Hide network' : 'Network view', `${prefix}-view`, () => { S.look.network = !S.look.network; remember(); save(); renderPanel(); render(); }, { 'aria-pressed': String(S.look.network) })),
    flagRow('Keep connected', 'on', 'Wires each machine in as you add or move it.'), flagRow('Drive belts', 'drive'), flagRow('Steam pipes', 'steam'), flagRow('Air pipes', 'air'), flagRow('Signal wires', 'signals', 'From the nearest trigger to every switch without a wire of your own.'),
    numRow({ label: 'Reach', id: `${prefix}-reach`, value: o.reach, min: 1, max: 20, step: 0.5, def: 8, help: 'The longest connection it will make.', set: (v) => change(() => { S.doc.auto.reach = v; }, { panel: false }), done: () => renderPanel() }),
    hint(`${made} automatic connection${made === 1 ? '' : 's'}. Shape or recolour one and it becomes yours to keep.`, `${prefix}-count`),
    S.doc.blocked.length ? h('div', { class: 'btnrow' }, btn(`Allow the ${S.doc.blocked.length} removed again`, `${prefix}-allow`, () => change(() => { S.doc.blocked = []; }))) : null);
}
/** Ready-made belts to tap, each with a little picture. */
function beltChoices(sel) {
  return h('div', { class: 'palette belts', role: 'group', 'aria-label': 'Ready-made belts' }, BELT_PRESETS.map(([id, name, look]) => {
    const cv = h('canvas', { width: 150, height: 56, 'aria-hidden': 'true' });
    drawBeltSample(cv.getContext('2d'), S.look, look, 150, 56);
    return h('button', { type: 'button', class: 'chipbtn', testid: `belt-${id}`, 'aria-pressed': String(Object.entries(look).every(([k, v]) => sel.p[k] === v)), onClick: () => change(() => { delete sel.auto; Object.assign(sel.p, look); }) }, cv, h('span', null, name));
  }));
}
function linkSections() {
  const sel = S.sel?.kind === 'link' ? S.doc.links.find((l) => l.id === S.sel.id) : null;
  const out = [section('Connect', connectChips('link-type'),
    hint(S.linkType === 'auto' ? 'Tap a dot, then another. Axle to axle makes a belt, air to air a pipe, signal to switch a wire, crank pin to a point a rod, and other points a rope.' : LINKS[S.linkType].hint),
    h('div', { class: 'btnrow' }, btn(S.tool === 'connect' ? 'Done connecting' : 'Start connecting', 'connect-toggle', () => setTool(S.tool === 'connect' ? 'select' : 'connect'), { class: `btn${S.tool === 'connect' ? '' : ' primary'}` })),
    hint('Dots: gold axle · blue point · teal air · green signal · red switch. Cogs need no belt: set their teeth together, or one on another’s centre.'))];
  if (sel) {
    const spec = LINKS[sel.type];
    const row = (d) => {
      const id = `link-${d.k}`; const set = (v) => change(() => { delete sel.auto; sel.p[d.k] = v; });
      if (d.kind === 'bool') return boolRow({ label: d.label, id, value: sel.p[d.k], set });
      if (d.kind === 'enum') return enumRow({ label: d.label, id, value: sel.p[d.k], options: d.options, set });
      if (d.kind === 'color') { const tid = d.k === 'color' ? 'link-colour' : `link-${d.k}`; return h('div', { class: 'colour-row' }, h('small', null, d.label), h('div', { class: 'btnrow' }, swatches(PART_COLOURS, sel.p[d.k], tid, set, d.label), btn('Usual', `${tid}-reset`, () => set(null), { disabled: !sel.p[d.k] }))); }
      return numRow({ label: d.label, id, value: sel.p[d.k], min: d.min, max: d.max, step: d.step, unit: d.unit, def: d.def, set: (v) => change(() => { delete sel.auto; sel.p[d.k] = v; }, { panel: false }), done: () => renderPanel() });
    };
    const looks = spec.props.filter((d) => d.look); const others = S.doc.links.filter((l) => l.type === sel.type && l !== sel);
    out.unshift(section(`This ${spec.label.toLowerCase()}`, hint(`${endName(sel.a)} → ${endName(sel.b)}${sel.via?.length ? `, over ${sel.via.length}` : ''}`),
      sel.type === 'belt' ? beltChoices(sel) : null,
      ...spec.props.filter((d) => !d.look).map(row), ...looks.map(row),
      h('div', { class: 'btnrow' }, btn(`Give every ${spec.label.toLowerCase()} this look`, 'link-look-all', () => change(() => { for (const l of [sel, ...others]) { delete l.auto; for (const d of looks) l.p[d.k] = sel.p[d.k]; } }), { disabled: !others.length }), btn(`Use for new ${spec.label.toLowerCase()}s`, 'link-look-default', () => { change(() => { S.doc.styles[sel.type] = Object.fromEntries(looks.map((d) => [d.k, sel.p[d.k]])); }); setMessage(`New ${spec.label.toLowerCase()}s will look like this one.`); }, { 'aria-pressed': String(Boolean(S.doc.styles[sel.type]) && looks.every((d) => S.doc.styles[sel.type][d.k] === sel.p[d.k])) }), S.doc.styles[sel.type] ? btn('Back to plain new ones', 'link-look-plain', () => change(() => { delete S.doc.styles[sel.type]; })) : null, btn('Remove', 'link-delete', deleteSelection))),
      PINNABLE.has(sel.type) ? section(`Pins (${sel.pins.length})`, hint('Drag a ring on the line to pin it there; drag pins to shape the run. They line up level and upright by themselves. Double-click or hold a pin to take it out.', 'pin-hint'),
        h('div', { class: 'btnrow' }, btn('Add a pin', 'pin-add', addPin, { disabled: sel.pins.length >= MAX_PINS }), btn('Take out the picked pin', 'pin-remove', () => removePin(S.pin), { disabled: S.pin == null || !sel.pins[S.pin] }), btn('Tidy', 'pin-tidy', tidyPins, { disabled: !sel.pins.length }), btn('Clear pins', 'pin-clear', () => change(() => { sel.pins = []; S.pin = null; }), { disabled: !sel.pins.length }))) : null);
  }
  out.push(autoSection('auto'));
  out.push(section(`All connections (${S.doc.links.length})`, S.doc.links.length ? h('div', { class: 'scene-list', testid: 'link-list' }, S.doc.links.map(linkRow)) : hint('None yet.')));
  return out.filter(Boolean);
}
function runSections() {
  const sim = shown(); const w = S.doc.world;
  const setWorld = (k) => (v) => change(() => { S.doc.world[k] = v; }, { panel: false });
  const n = (label, k, min, max, step, help) => numRow({ label, id: `world-${k}`, value: w[k], min, max, step, help, def: WORLD_DEFAULTS[k], set: setWorld(k), done: () => renderPanel() });
  const events = (S.mode === 'take' ? S.take.events.filter((e) => e.frame <= S.frame).map((e) => ({ ...e, t: e.frame / S.take.fps })) : sim.events).filter((e) => e.what !== 'out').slice(-7).reverse();
  return [
    section('Run', h('div', { class: 'btnrow' }, btn(S.playing ? 'Pause' : 'Run', 'run-toggle', () => { toggle(); renderPanel(); }, { class: 'btn primary' }), btn('Reset', 'run-reset', reset), btn('Step', 'run-step', () => { step(1); renderPanel(); })),
      boolRow({ label: 'Sound', id: 'sound', value: S.sound, help: 'Chuffing, ticking, bells and whistles.', set: setSound }),
      sim.jammed.size ? hint(`${sim.jammed.size} wheels are jammed.`, 'jam-warning') : null,
      sim.slips.length ? hint(`${sim.slips.length} stacked joint${sim.slips.length > 1 ? 's are' : ' is'} left out of gear, where two routes would turn a shaft at different speeds.`, 'slip-note') : null),
    section('Record', h('div', { class: 'btnrow' }, btn(S.recording ? 'Stop recording' : 'Record a take', 'rec-take', () => (S.recording ? setArmed(false) : recordTake())), btn('Make a take now', 'rec-instant', instantTake, { title: 'Runs the machine at once, without showing it' }), btn('Play the take', 'rec-view', () => { showTake(0); play(); renderPanel(); }, { disabled: !S.take || S.recording })),
      numRow({ label: 'Take length', id: 'take-length', value: S.length, min: 1, max: MAX_SECONDS, step: 1, unit: 's', def: 20, set: (v) => { S.length = v; save(); }, done: () => renderPanel() }),
      hint(S.take ? `Take on the timeline: ${S.take.frames.length} frames at ${S.take.fps} fps (${(S.take.frames.length / S.take.fps).toFixed(1)} s).${S.take.doc && JSON.stringify(S.take.doc.parts) !== JSON.stringify(S.doc.parts) ? ' The machine has changed since it was recorded.' : ''}` : 'A take is written to the timeline, to scrub through and export.', 'take-info')),
    section('The world', h('div', { class: 'chips' }, Object.entries(WORLDS).map(([name, v]) => h('button', { type: 'button', class: 'pchip', testid: `world-${slug(name)}`, 'aria-pressed': String(Object.entries(v).every(([k, x]) => w[k] === x)), onClick: () => change(() => Object.assign(S.doc.world, v)) }, name))),
      n('Wind', 'wind', 0, 3, 0.1, 'Turns windmills. It comes in gusts.'), n('Gravity', 'gravity', 0, 40, 0.5, 'Earth is 12 here.'), n('Air thickness', 'air', 0, 3, 0.05), n('Grip', 'grip', 0, 2, 0.05, 'Friction everywhere.'), n('Bounce', 'bounce', 0, 1.2, 0.05), n('Stage width', 'width', 6, 40, 1), n('Stage height', 'height', 4, 24, 1),
      boolRow({ label: 'Side walls', id: 'walls', value: w.walls, set: (v) => change(() => { S.doc.world.walls = v; }) })),
    section('What happened', events.length ? h('ul', { class: 'events', testid: 'events' }, events.map((e) => { const q = partById(docShown(), e.id); const words = { on: 'switched on', ring: 'rang', release: 'let go', drop: 'dropped a ball', whistle: 'whistled' }; return h('li', null, `${e.t.toFixed(1)} s  ${q ? PARTS[q.type].label : '?'} ${words[e.what] || e.what}`); })) : hint('Nothing yet.')),
  ];
}
function lookSections() {
  const set = (k, v, panel = true) => { S.look[k] = v; remember(!panel); save(); if (panel) renderPanel(); render(); };
  const flagRow = (label, k, help) => boolRow({ label, id: `look-${k}`, value: S.look[k], help, set: (v) => set(k, v) });
  return [
    section('Style', h('div', { class: 'chips' }, STYLES.map(([k, l]) => h('button', { type: 'button', class: 'pchip', testid: `style-${k}`, 'aria-pressed': String(S.look.style === k), onClick: () => set('style', k) }, l))),
      numRow({ label: 'Line weight', id: 'look-line', value: S.look.line, min: 0.2, max: 6, step: 0.1, def: LOOK_DEFAULTS.line, set: (v) => set('line', v, false), done: () => renderPanel() }),
      swatches(['#efe9da', '#ffffff', '#1d4e86', '#17181d', '#dfe8d8', '#f2d9c9'], S.look.paper, 'paper', (c) => set('paper', c), 'Paper colour'),
      h('div', { class: 'btnrow' }, btn('Style’s own paper', 'paper-reset', () => set('paper', null), { disabled: !S.look.paper }))),
    section('Light', h('div', { class: 'chips', role: 'group', 'aria-label': 'Time of day' }, LIGHTS.map(([k, l]) => h('button', { type: 'button', class: 'pchip', testid: `light-${k}`, 'aria-pressed': String(S.look.light === k), onClick: () => set('light', k) }, l))), hint('Lamps, lights, lanterns, the furnace and the fire glow as it gets dark. A passing day takes a few minutes while the machine runs. The house keeps its own light.')),
    ...palettes(DECOR_GROUPS),
    section('Sound', boolRow({ label: 'Sound', id: 'cozy-sound', value: S.sound, set: setSound }), numRow({ label: 'Volume', id: 'volume', value: S.volume, min: 0, max: 1, step: 0.05, def: 0.6, set: (v) => { S.volume = v; if (audio.ready) audio.setLevel(v); save(); }, done: () => renderPanel() })),
    section('Module casing', h('div', { class: 'chips', role: 'group', 'aria-label': 'Casing of every module' }, CASINGS.filter(([k]) => k !== 'auto').map(([k, l]) => h('button', { type: 'button', class: 'pchip', testid: `casing-${k}`, 'aria-pressed': String(S.look.casing === k), onClick: () => set('casing', k) }, l))), hint('For every module left on “As in Look”. A single module can differ: see its Part settings.')),
    section('Supports',
      h('div', { class: 'chips', role: 'group', 'aria-label': 'How machines are held up' }, SUPPORT_MODES.map(([k, l]) => h('button', { type: 'button', class: 'pchip', testid: `support-${k}`, 'aria-pressed': String(S.look.support === k), onClick: () => set('support', k) }, l))),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'What supports are made of' }, SUPPORT_STYLES.map(([k, l]) => h('button', { type: 'button', class: 'pchip', testid: `support-style-${k}`, 'aria-pressed': String(S.look.supportStyle === k), onClick: () => set('supportStyle', k) }, l))),
      flagRow('Loose machines too', 'supportLoose', 'Also holds up motors, saws, emitters, ramps and the like.'),
      hint('They build themselves to fit the height and width of what they carry. Set one part differently in its Part settings.')),
    section('Pipes in modules', numRow({ label: 'Main thickness', id: 'look-mains', value: S.look.mains, min: 0.4, max: 2.5, step: 0.1, unit: '×', def: 1, help: 'The steam and air mains that run through every module. Single connections are shaped in the Links tab.', set: (v) => set('mains', v, false), done: () => renderPanel() })),
    section('Show', flagRow('Network view', 'network', 'Shows what joins to what: gold drive, orange steam, teal air, green signals.'), flagRow('Dim what is further back', 'haze', 'Veils each layer behind the one in front.'), flagRow('Grid', 'grid'), flagRow('Shadows', 'shadow'), flagRow('Steam, glow and gusts', 'effects'), flagRow('Pipes', 'pipes', 'Hide them for a cleaner picture. They still carry air.'), flagRow('Wires', 'wires', 'Signal wires: dashed lines.'), flagRow('Part names', 'labels')),
    section('Placing', enumRow({ label: 'Snap to grid', id: 'grid-snap', value: String(S.snap.grid), options: [['0', 'Off'], ['0.1', '0.1'], ['0.25', '¼'], ['0.5', '½']], set: (v) => { S.snap.grid = Number(v); save(); renderPanel(); } }),
      boolRow({ label: 'Cogs click together', id: 'gear-snap', value: S.snap.gears, help: 'A dragged cog snaps into mesh with a neighbour, or onto its shaft.', set: (v) => { S.snap.gears = v; save(); renderPanel(); } }),
      h('div', { class: 'btnrow' }, btn('Fit the stage', 'look-fit', fit))),
  ];
}
function drawSections() {
  return [section('Draw on the machine', hint('Paint signs, faces, rust or anything else. A line started on a part moves with that part; one started on the backdrop stays put.'),
    h('div', { class: 'btnrow' }, btn(S.tool === 'draw' ? 'Done drawing' : 'Start drawing', 'draw-toggle', () => setTool(S.tool === 'draw' ? 'select' : 'draw'), { class: `btn${S.tool === 'draw' ? '' : ' primary'}` }), btn('Erase', 'draw-erase', () => { S.pen.erase = !S.pen.erase; if (S.tool !== 'draw') setTool('draw'); else { refreshStageTools(); renderPanel(); } }, { 'aria-pressed': String(S.pen.erase) })),
    swatches(INKS, S.pen.color, 'ink', (c) => { S.pen.color = c; S.pen.erase = false; refreshStageTools(); renderPanel(); }, 'Pen colour'),
    numRow({ label: 'Pen width', id: 'pen-width', value: S.pen.width, min: 0.01, max: 0.4, step: 0.01, def: 0.05, set: (v) => { S.pen.width = v; }, done: () => renderPanel() }),
    h('div', { class: 'btnrow' }, btn('Clear the selected part’s lines', 'draw-clear-part', () => change(() => { S.doc.ink = S.doc.ink.filter((s) => s.part !== S.sel.id); }), { disabled: !selectedPart() || !S.doc.ink.some((s) => s.part === S.sel?.id) }), btn('Clear all lines', 'draw-clear', () => change(() => { S.doc.ink = []; }), { disabled: !S.doc.ink.length })),
    hint(`${S.doc.ink.length} lines.`, 'ink-count'))];
}
function exportSections() {
  const take = S.take; const x = S.x; const { width, height } = sizeOf(x);
  const set = (k, v) => { S.x[k] = v; save(); renderPanel(); };
  const frames = take ? frameList(take, x).length : 0;
  const videoNote = h('p', { class: 'hint', testid: 'video-note' });
  const video = btn('MP4 video', 'export-mp4', () => runExport('mp4'), { disabled: true });
  if (take && !S.busy) videoSupport(take, x).then((r) => { video.disabled = !r.supported; videoNote.textContent = r.supported ? '' : r.reason; });
  return [
    section('Frames', hint(take ? `${frames} frames, ${width} × ${height}, ${(take.fps / x.every).toFixed(take.fps % x.every ? 1 : 0)} fps.` : 'Record a take first: the timeline is what gets exported.', 'export-summary'),
      !take ? h('div', { class: 'btnrow' }, btn('Make a take now', 'export-make-take', instantTake, { class: 'btn primary' })) : null,
      h('div', { class: 'row noreset' }, h('span', { class: 'lab' }, 'Size'), h('select', { class: 'select', testid: 'export-size', 'aria-label': 'Picture size', onChange: (e) => set('size', e.target.value) }, SIZES.map(([k, l]) => h('option', { value: k, selected: k === x.size }, l)))),
      enumRow({ label: 'Camera', id: 'export-view', value: x.view, options: [['stage', 'Whole stage'], ['screen', 'As on screen']], set: (v) => set('view', v) }),
      enumRow({ label: 'Background', id: 'export-bg', value: x.background, options: [['solid', 'Solid'], ['transparent', 'Clear']], help: 'Clear leaves out the paper, grid and floor. MP4 is always solid.', set: (v) => set('background', v) }),
      enumRow({ label: 'Take every', id: 'export-every', value: String(x.every), options: [['1', 'frame'], ['2', '2nd'], ['3', '3rd'], ['4', '4th']], set: (v) => set('every', Number(v)) }),
      boolRow({ label: 'Wires', id: 'export-wires', value: x.wires, set: (v) => set('wires', v) }),
      h('div', { class: 'btnrow' }, btn('PNG frames (ZIP)', 'export-zip', () => runExport('zip'), { disabled: !take || Boolean(S.busy), class: 'btn primary' }), video, btn('Contact sheet', 'export-sheet', () => runExport('sheet'), { disabled: !take || Boolean(S.busy) }), btn('Cancel', 'export-cancel', () => S.busy?.abort(), { hidden: !S.busy })),
      h('progress', { id: 'progress', max: 1, value: 0, hidden: !S.busy }), videoNote),
    section('Single picture and files', h('div', { class: 'btnrow' }, btn('This picture (PNG)', 'export-still', () => runExport('still')), btn('Machine file', 'export-machine', saveFile), btn('Event list (JSON)', 'export-events', () => { const kinds = new Map(take.doc.parts.map((q) => [q.id, q.type])); deliver(new Blob([JSON.stringify({ format: 'machine-base-events', fps: take.fps, events: take.events.map((e) => ({ frame: e.frame + 1, part: kinds.get(e.id), id: e.id, event: e.what })) }, null, 1)], { type: 'application/json' }), `${slug(take.doc.name)}_events.json`); }, { disabled: !take }))),
  ];
}
async function runExport(kind) {
  if (S.busy) return;
  const x = { ...S.x }; const view = { ...S.view };
  if (S.playing) pause();
  try {
    if (kind === 'still') {
      const canvas = renderFrame(shown(), S.look, x, view);
      await deliver(await toBlob(canvas), `${slug(docShown().name)}.png`); setMessage('Picture saved.'); return;
    }
    S.busy = new AbortController(); renderPanel(); setMessage('Exporting…');
    const opts = { signal: S.busy.signal, onProgress: ({ done, total }) => { const p = document.getElementById('progress'); if (p) p.value = done / total; setMessage(`Exporting ${done} of ${total}`); } };
    const r = kind === 'zip' ? await exportPngZip(S.take, S.look, x, view, opts) : kind === 'mp4' ? await exportMp4(S.take, S.look, x, view, opts) : await contactSheet(S.take, S.look, x, view);
    await deliver(r.blob, r.name);
    setMessage(`Exported ${r.name} (${(r.blob.size / 1048576).toFixed(1)} MB).`);
  } catch (e) { setMessage(e.name === 'AbortError' ? 'Export cancelled.' : `Export failed: ${e.message}`); } finally { S.busy = null; renderPanel(); }
}

function collapsible(host) {
  let hue = 0;
  host.querySelectorAll(':scope > section.group').forEach((sec) => {
    const hd = sec.firstElementChild; if (!hd || hd.tagName !== 'H3') return;
    sec.dataset.hue = String(hue++ % 6);
    const title = hd.textContent; const key = `${S.tab}:${S.tab === 'Part' ? hue : title}`;
    const folded = LAYOUT.collapsed?.[key] ?? title === 'In this machine';
    const body = h('div', { class: 'group-body' }); while (hd.nextSibling) body.append(hd.nextSibling);
    sec.append(body); body.hidden = folded;
    const b = h('button', { type: 'button', class: 'sec-toggle', 'aria-expanded': String(!folded), onClick: () => { const now = !body.hidden; body.hidden = now; b.setAttribute('aria-expanded', String(!now)); (LAYOUT.collapsed ||= {})[key] = now; layoutSave(); } }, icon('chevronDown', 12), title);
    hd.textContent = ''; hd.append(b);
  });
}
function applyPanelFilter() {
  const host = document.getElementById('panel-body'); if (!host) return;
  const q = panelFilter.trim().toLowerCase(); let n = 0;
  host.querySelectorAll(':scope > section.group').forEach((sec) => {
    const body = sec.querySelector(':scope > .group-body'); if (!body) return;
    const titleHit = q && sec.querySelector('.sec-toggle')?.textContent.toLowerCase().includes(q);
    let any = !q || titleHit;
    const items = [...body.querySelectorAll('.row, .chipbtn, .scene-line, .linkrow, .btnrow > .btn, .pchip')];
    for (const it of items) { const hit = !q || titleHit || it.textContent.toLowerCase().includes(q); it.style.display = hit ? '' : 'none'; if (hit && q) { any = true; n++; } }
    sec.hidden = !any;
    if (q && any) body.hidden = false;
  });
  const count = document.querySelector('[data-testid="panel-search-count"]'); if (count) count.textContent = q ? `${n} found` : '';
}
// the house game keeps to its own file; this is all it is given
const house = createHouse({
  S, h, btn, section, hint, boolRow: (q) => boolRow(q), render: () => render(), menu: (x, y, items, label, id) => openMenuAt(x, y, items, label, id),
  refreshTools: () => refreshStageTools(),
  startPairing: () => { S.linkType = 'auto'; setTool('connect'); renderPanel(); setMessage('Tap a machine, then a household item. Or the other way round.'); }, chip: (type, label) => chip(type, label), change: (fn) => change(fn), setMessage: (m) => setMessage(m), renderPanel: () => renderPanel(), shownSim: () => shown(),
  setLook: (k, v) => { S.look[k] = v; save(); renderPanel(); render(); },
  workshopDoc: () => exampleById('cozy').make(),
  replaceDoc: (doc, view) => { dropTake(); S.doc = doc; S.sel = null; S.pending = null; S.view = view; rebuild(); hist.reset(snapState()); save(); buildStrip(); refreshMachinePill(); house.settle(); setTool('select'); render(); },
});
const SECTIONS = { House: () => house.sections(), Engine: engineSections, Goldberg: goldbergSections, Items: itemsSections, Part: partSections, Links: linkSections, Run: runSections, Look: lookSections, Draw: drawSections, Export: exportSections };
function renderPanel() {
  const host = document.getElementById('panel-body'); if (!host) return;
  for (const t of document.querySelectorAll('.tab')) t.setAttribute('aria-selected', String(t.dataset.tab === S.tab));
  const top = host.dataset.tab === S.tab ? host.scrollTop : 0;
  host.textContent = ''; host.dataset.tab = S.tab;
  host.append(...SECTIONS[S.tab]().filter(Boolean));
  collapsible(host); if (panelFilter) applyPanelFilter();
  host.scrollTop = top; refreshHistory();
}

// ---------------------------------------------------------------------------------------------------------------
// The timeline
// ---------------------------------------------------------------------------------------------------------------
function marksOf(take) { const m = new Set(); for (const e of take.events) if (e.what !== 'out') m.add(e.frame); return m; }
function cell(i, marks) {
  const thin = S.take.frames.length > 240 || S.length * S.fps > 240;
  const major = i % (thin ? S.take.fps : 1) === 0;
  return h('button', { type: 'button', class: `cell${thin ? ' thin' : ''}${marks.has(i) ? ' mark' : ''}${i === S.frame && S.mode === 'take' ? ' on' : ''}`, 'data-f': i, 'aria-label': `Frame ${i + 1}`, title: `Frame ${i + 1} · ${(i / S.take.fps).toFixed(2)} s` }, h('span', null, thin ? (major ? '|' : '') : i + 1), h('span', { class: 'k' }, marks.has(i) ? '●' : ''));
}
function buildStrip() {
  const strip = document.getElementById('strip'); if (!strip) return;
  strip.textContent = '';
  if (!S.take) { strip.append(h('span', { class: 'empty', testid: 'strip-empty' }, 'No take yet. Press the record button, then Run.')); return; }
  const marks = marksOf(S.take);
  strip.append(...S.take.frames.map((_, i) => cell(i, marks)));
}
function addCell(i) { const strip = document.getElementById('strip'); if (!strip) return; strip.querySelector('.empty')?.remove(); const el = cell(i, new Set(S.take.events.filter((e) => e.frame === i && e.what !== 'out').map(() => i))); strip.append(el); if (i % 6 === 0) strip.scrollLeft = strip.scrollWidth; }
function markStrip() {
  const strip = document.getElementById('strip'); if (!strip) return;
  strip.querySelector('.cell.on')?.classList.remove('on');
  const el = strip.querySelector(`.cell[data-f="${S.frame}"]`); if (!el) return;
  el.classList.add('on');
  const a = el.offsetLeft - strip.offsetLeft; if (a < strip.scrollLeft + 20 || a > strip.scrollLeft + strip.clientWidth - 40) strip.scrollLeft = a - strip.clientWidth / 2;
}
function refreshTransport() {
  for (const id of ['play', 'stage-run']) {
    const b = document.querySelector(`[data-testid="${id}"]`); if (!b) continue;
    b.setAttribute('aria-pressed', String(S.playing)); const label = S.playing ? 'Pause' : S.mode === 'take' ? 'Play' : 'Run';
    b.setAttribute('aria-label', label); b.title = `${label} (space)`;
    b.replaceChildren(icon(S.playing ? 'pause' : 'play'), h('span', { class: id === 'play' ? 'sr' : 'lbl' }, label));
  }
  const speaker = document.querySelector('[data-testid="stage-sound"]'); if (speaker) { speaker.setAttribute('aria-pressed', String(S.sound)); const label = S.sound ? 'Sound is on' : 'Sound is off'; speaker.setAttribute('aria-label', label); speaker.title = label; speaker.replaceChildren(icon(S.sound ? 'sound' : 'mute'), h('span', { class: 'sr' }, label)); }
  if (audio.ready) audio.running(S.sound && S.playing);
  const rec = document.querySelector('[data-testid="rec"]'); if (rec) { rec.setAttribute('aria-pressed', String(S.armed)); rec.classList.toggle('live', S.recording && S.playing); }
}

// ---------------------------------------------------------------------------------------------------------------
// Files, menus, help
// ---------------------------------------------------------------------------------------------------------------
function saveFile() {
  const text = JSON.stringify({ format: 'machine-base-file', version: 1, ...session(), take: plainTake(S.take) });
  deliver(new Blob([text], { type: 'application/json' }), `${slug(S.doc.name)}.json`); setMessage('Machine file saved.');
}
function saveAs() { const name = window.prompt('Name this machine', S.doc.name); if (!name?.trim()) return; change(() => { S.doc.name = name.trim().slice(0, 80); }); refreshMachinePill(); saveFile(); }
async function openFile(e) {
  const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    if (!cleanDoc(raw?.doc || raw)) throw new Error('not a Machine Base file');
    house.stash(); toEdit({ quiet: true }); adopt(raw); house.prepare(S.doc); S.sel = null; rebuild(); remember(); save(); buildStrip(); renderPanel(); render(); refreshMachinePill(); house.settle(); setMessage(`Opened ${S.doc.name}.`);
  } catch (err) { setMessage(`That file could not be opened: ${err.message}.`); }
}
function menuBar() {
  const mb = (label, testid, items) => menuButton({ label, testid, items, bar: 'main', className: 'btn mb', caret: false });
  return h('nav', { class: 'menubar', role: 'menubar', 'aria-label': 'Menus' },
    mb('File', 'menu-file', () => [
      { label: 'New: empty workshop', testid: 'file-new', onClick: newMachine },
      { label: 'Reopen with last session', testid: 'file-resume', radio: true, checked: LAYOUT.resume, onClick: () => { LAYOUT.resume = !LAYOUT.resume; layoutSave(); setMessage(LAYOUT.resume ? 'The next visit reopens where you left off.' : 'The next visit starts with the first example.'); } },
      { separator: true },
      { label: 'Save', testid: 'file-save', shortcut: 'Ctrl+S', onClick: saveFile },
      { label: 'Save as…', testid: 'file-save-as', onClick: saveAs },
      { label: 'Open…', testid: 'file-load', onClick: () => document.querySelector('[data-testid="file-input"]')?.click() },
      { separator: true },
      { heading: 'Examples' },
      ...EXAMPLES.map((e) => ({ label: e.tab === 'Goldberg' ? `Goldberg: ${e.name}` : e.name, testid: `file-ex-${e.id}`, onClick: () => loadExample(e.id) })),
      { separator: true },
      { label: 'Export…', testid: 'file-export', onClick: () => { S.tab = 'Export'; renderPanel(); } },
    ]),
    mb('Edit', 'menu-edit', () => [
      { label: 'Undo', testid: 'menu-undo', shortcut: 'Ctrl+Z', disabled: !hist.canUndo, onClick: undo },
      { label: 'Redo', testid: 'menu-redo', shortcut: 'Shift+Ctrl+Z', disabled: !hist.canRedo, onClick: redo },
      { separator: true },
      { label: 'Copy', testid: 'menu-copy', shortcut: 'Ctrl+C', onClick: copySelection },
      { label: 'Paste', testid: 'menu-paste', shortcut: 'Ctrl+V', disabled: !clip, onClick: pasteClipboard },
      { label: 'Duplicate', testid: 'menu-dup', shortcut: 'Ctrl+D', onClick: duplicateSelection },
      { label: 'Delete', testid: 'menu-delete', shortcut: 'Del', disabled: !S.sel, onClick: deleteSelection },
      { separator: true },
      { label: 'Remove all connections', testid: 'menu-unlink', disabled: !S.doc.links.length, onClick: () => change(() => { S.doc.links = []; }) },
    ]),
    mb('Run', 'menu-run', () => [
      { label: S.playing ? 'Pause' : 'Run', testid: 'rm-play', shortcut: 'Space', onClick: () => { toggle(); renderPanel(); } },
      { label: 'Reset', testid: 'rm-reset', shortcut: 'R', onClick: reset },
      { label: 'Step one frame', testid: 'rm-step', onClick: () => step(1) },
      { separator: true },
      { label: 'Record a take', testid: 'rm-record', onClick: recordTake },
      { label: 'Make a take now', testid: 'rm-instant', onClick: instantTake },
      { label: 'Sound', testid: 'rm-sound', checked: S.sound, onClick: () => setSound(!S.sound) },
    ]),
    mb('View', 'menu-view', () => [
      { label: 'Stage only', testid: 'stage-only', checked: S.stageOnly, onClick: () => setStageOnly(!S.stageOnly) },
      { label: 'Fit the stage', testid: 'menu-fit', onClick: fit },
      { separator: true }, { heading: 'Theme' },
      ...[['auto', 'Follow the device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => ({ label: l, testid: `theme-${v}`, radio: true, checked: LAYOUT.theme === v, onClick: () => { LAYOUT.theme = v; applyTheme(); layoutSave(); render(); } })),
      { separator: true }, { heading: 'Slider rows' },
      ...[['auto', 'Automatic'], ['compact', 'Compact'], ['roomy', 'Roomy: label above the slider']].map(([v, l]) => ({ label: l, testid: `rows-${v}`, radio: true, checked: (LAYOUT.rows || 'auto') === v, onClick: () => { LAYOUT.rows = v; applyRows(); layoutSave(); render(); } })),
      { separator: true }, { heading: 'Interface size' },
      ...[['auto', 'Automatic'], ['compact', 'Compact'], ['comfortable', 'Comfortable']].map(([v, l]) => ({ label: l, testid: `density-${v}`, radio: true, checked: LAYOUT.density === v, onClick: () => { LAYOUT.density = v; applyDensity(); layoutSave(); layoutApply(); renderPanel(); } })),
    ]));
}
function setStageOnly(on) { S.stageOnly = on; document.body.classList.toggle('stage-only', on); render(); }
function closeHelp() { helpEl?.remove(); helpEl = null; }
function openHelp() {
  if (helpEl) { closeHelp(); return; }
  const item = (n, title, text) => h('li', null, h('span', { class: 'help-badge' }, n), h('div', null, h('strong', null, title), h('p', null, text)));
  const keys = [['Space', 'Run or pause'], ['R', 'Reset'], ['V', 'Select tool'], ['C', 'Connect tool'], ['D', 'Draw tool'], ['Arrows', 'Nudge the part, or step frames'], ['[ and ]', 'Send back, bring forward'], ['Ctrl+C, V, D', 'Copy, paste, duplicate'], ['Delete', 'Remove'], ['Ctrl+Z', 'Undo'], ['Esc', 'Cancel']];
  helpEl = h('div', { class: 'help-overlay', testid: 'help-overlay', onClick: (e) => { if (e.target === helpEl) closeHelp(); } }, h('div', { class: 'help-card', role: 'dialog', 'aria-label': 'Help' },
    h('h2', null, 'How to build a machine'),
    h('ol', null,
      item('1', 'Add', 'Engine: modules that bolt together, mechanisms, wind, water and electricity. Goldberg: chain reactions. Look: light, sound, company and style. Tap a part, or drag it onto the stage.'),
      item('2', 'Place', 'Drag to move. Modules couple when their edges meet. Round handle turns, square handle sizes. Cogs click into mesh or onto a shaft. Hold on a part to change its depth and more.'),
      item('3', 'Connect', 'Pick the connect tool and tap two dots: belts, rods, ropes, springs, air pipes and signal wires.'),
      item('4', 'Run', 'Press Run. Drag loose things, tap switches, motors and valves. Reset puts it all back.'),
      item('5', 'Keep', 'Arm record and Run, or Make a take now. Scrub the timeline, then export frames or video.')),
    h('div', { class: 'help-keys' }, h('h3', null, 'Keys'), h('dl', null, keys.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]))),
    btn('Close', 'help-close', closeHelp)));
  document.body.append(helpEl);
}
function keys(e) {
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.pin != null && selectedLink()?.pins[S.pin] && !e.target.closest?.('input, select, textarea')) { e.preventDefault(); removePin(S.pin); return; }
  if (e.key === 'Escape') { if (helpEl) { closeHelp(); return; } if (S.pending) { S.pending = null; setMessage('Connection dropped.'); render(); return; } if (e.target.closest?.('input, select, textarea')) return; if (S.tool !== 'select') setTool('select'); else if (S.stageOnly) setStageOnly(false); else if (S.sel) selectIt(null); return; }
  if (e.target.closest?.('input, select, textarea, [role="menu"]')) return;
  const k = e.key.toLowerCase(); const mod = e.ctrlKey || e.metaKey;
  if (mod) {
    const act = { z: e.shiftKey ? redo : undo, y: redo, c: copySelection, v: pasteClipboard, d: duplicateSelection, s: saveFile }[k];
    if (act) { e.preventDefault(); act(); }
    return;
  }
  if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); toggle(); renderPanel(); } else if (e.key === 'F1' || e.key === '?') { e.preventDefault(); openHelp(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelection(); } else if (k === 'r') reset(); else if (k === 'v') setTool('select'); else if (k === 'c') setTool('connect'); else if (k === 'd') setTool('draw');
  else if (e.key === '[' || e.key === ']') moveLayer(e.key === ']' ? 1 : -1);
  else if (e.key.startsWith('Arrow') && !e.target.closest?.('[role="separator"], [role="tab"]')) {
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; const q = selectedPart();
    e.preventDefault();
    if (q && S.mode === 'edit' && !q.locked) { const by = e.shiftKey ? 0.25 : 0.02; change(() => { q.x = Math.round((q.x + dir[0] * by) * 1000) / 1000; q.y = Math.round((q.y + dir[1] * by) * 1000) / 1000; }); } else if (dir[0]) step(dir[0]);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The screen
// ---------------------------------------------------------------------------------------------------------------
function build() {
  const app = document.getElementById('app'); app.textContent = '';
  const pill = (label, select) => h('label', { class: 'pillfield' }, h('small', null, label), select);
  const header = h('header', { class: 'bar' },
    h('div', { class: 'brand' }, 'Machine Base'),
    h('span', { class: 'savestate', id: 'savestate', testid: 'savestate', role: 'status', 'aria-live': 'polite' }),
    menuBar(), h('span', { class: 'bar-sep', role: 'presentation' }),
    iconBtn('undo', 'Undo', 'undo', undo, { disabled: !hist.canUndo }), iconBtn('redo', 'Redo', 'redo', redo, { disabled: !hist.canRedo }), iconBtn('help', 'Help: a quick guide', 'help', openHelp),
    h('div', { class: 'bar-fields' },
      pill('Machine', h('select', { id: 'machine', class: 'select', 'aria-label': 'Which machine', testid: 'machine', onChange: (e) => { if (e.target.value !== 'mine') loadExample(e.target.value); } }, h('option', { value: 'mine' }, 'My machine'), EXAMPLES.map((x) => h('option', { value: x.id }, x.name)))),
      pill('Speed', h('select', { class: 'select', 'aria-label': 'Preview speed', testid: 'speed', onChange: (e) => { S.rate = Number(e.target.value); save(); } }, SPEEDS.map((r) => h('option', { value: r, selected: r === S.rate }, `${r}×`)))),
      pill('FPS', h('select', { class: 'select', 'aria-label': 'Frames each second', testid: 'fps', onChange: (e) => { if (S.recording) setArmed(false); S.fps = Number(e.target.value); save(); renderPanel(); } }, FPS_CHOICES.map((f) => h('option', { value: f, selected: f === S.fps }, String(f)))))),
    h('input', { type: 'file', accept: '.json,application/json', class: 'sr', tabindex: '-1', 'aria-label': 'Open a machine file', testid: 'file-input', onChange: openFile }));
  stage = h('canvas', { class: 'stage', testid: 'stage', 'aria-label': 'The machine. Drag parts to arrange them.', role: 'img' });
  const tool = (name, label, id) => h('button', { type: 'button', class: 'btn vb icon', testid: `tool-${id}`, 'data-tool': id, 'aria-label': label, title: label, 'aria-pressed': 'false', onClick: () => setTool(id) }, icon(name), h('span', { class: 'sr' }, label));
  const viewbar = h('div', { class: 'viewbar', role: 'toolbar', 'aria-label': 'Tools' },
    tool('select', 'Select and move (V). Two fingers pan and zoom.', 'select'), tool('link', 'Connect parts (C)', 'connect'), tool('pen', 'Draw (D)', 'draw'), tool('pan', 'Pan', 'pan'),
    h('span', { class: 'vsep', role: 'presentation' }),
    h('button', { type: 'button', class: 'btn vb icon', testid: 'fit', 'aria-label': 'Fit the stage', title: 'Fit the stage', onClick: fit }, icon('fit')),
    h('div', { class: 'viewbar-more', id: 'toolbar2', testid: 'toolbar2', hidden: true }));
  const stagebar = h('div', { class: 'stagebar' }, h('button', { type: 'button', class: 'btn icon', testid: 'stage-sound', onClick: () => setSound(!S.sound) }), h('button', { type: 'button', class: 'btn run', testid: 'stage-run', onClick: () => { toggle(); renderPanel(); } }), h('button', { type: 'button', class: 'btn', testid: 'stage-reset', title: 'Reset (R)', onClick: reset }, icon('reset'), 'Reset'));
  const back = h('button', { type: 'button', class: 'btn back', testid: 'stage-back', onClick: () => setStageOnly(false) }, 'Show controls');
  wrapEl = h('section', { class: 'stage-wrap' }, stage, viewbar, stagebar, h('div', { class: 'modechip', id: 'modechip', testid: 'modechip', 'aria-live': 'polite' }), house.element(), back);
  const tabs = h('nav', { class: 'tabs', role: 'tablist' }, TABS.map((t) => h('button', { type: 'button', class: 'tab', role: 'tab', 'data-tab': t, testid: `tab-${t}`, onClick: () => { S.tab = t; renderPanel(); } }, t)));
  const search = h('div', { class: 'panel-search' }, h('input', { type: 'search', class: 'psearch', placeholder: 'Find a control…', 'aria-label': 'Find a control in this tab', testid: 'panel-search', autocomplete: 'off', onInput: (e) => { panelFilter = e.target.value; if (!panelFilter) renderPanel(); else applyPanelFilter(); } }), h('span', { class: 'psearch-n', testid: 'panel-search-count', 'aria-live': 'polite' }));
  const panel = h('section', { class: 'panel' }, tabs, search, h('p', { id: 'msg', testid: 'msg', role: 'status', 'aria-live': 'polite' }, S.message), h('div', { id: 'panel-body', class: 'panel-body' }));
  const tl = h('footer', { class: 'timeline' },
    h('div', { class: 'transport', role: 'toolbar', 'aria-label': 'Playback' },
      h('span', { class: 'grp' },
        iconBtn('first', 'To the start', 'first', () => { if (S.mode === 'take') { pause(); setFrame(0); } else reset(); }),
        iconBtn('prev', 'Back one frame', 'prev', () => step(-1)),
        h('button', { type: 'button', class: 'btn primary icon', testid: 'play', onClick: () => { toggle(); renderPanel(); } }),
        iconBtn('next', 'Forward one frame', 'next', () => step(1)),
        iconBtn('last', 'Last frame of the take', 'last', () => { if (S.take) { showTake(S.take.frames.length - 1); renderPanel(); } })),
      h('button', { type: 'button', class: 'btn ghost rec icon', testid: 'rec', 'aria-pressed': 'false', 'aria-label': 'Record', title: 'Record the run to the timeline', onClick: () => setArmed(!S.armed) }, icon('rec'), h('span', { class: 'sr' }, 'Record')),
      h('button', { type: 'button', class: 'btn ghost', testid: 'tl-reset', onClick: reset }, icon('reset'), h('span', { class: 'lbl' }, 'Reset')),
      h('label', { class: 'field' }, h('span', null, 'Frame'), h('input', { id: 'frameNum', type: 'number', class: 'num', inputmode: 'numeric', min: 1, value: 1, testid: 'frame-input', onChange: (e) => { if (S.take) { pause(); setFrame(Number(e.target.value) - 1); } } })),
      menuButton({ label: 'Length', testid: 'length-menu', title: 'How long a take can run', items: () => [5, 10, 20, 30, 60].map((n) => ({ label: `${n} seconds`, testid: `len-${n}`, radio: true, checked: S.length === n, onClick: () => { S.length = n; save(); renderPanel(); } })) }),
      h('span', { class: 'tc', id: 'tc', testid: 'tc', 'aria-hidden': 'true' })),
    h('div', { id: 'strip', class: 'strip', role: 'group', 'aria-label': 'Frames of the take', onClick: (e) => { const c = e.target.closest('.cell'); if (c) { S.playing = false; stopLoop(); if (S.recording) endRecording(); setFrame(Number(c.dataset.f)); refreshTransport(); renderPanel(); } } }));
  const splitter = h('div', { class: 'splitter', role: 'separator', tabindex: '0', 'aria-label': 'Resize the stage. Drag, or use the arrow keys.', testid: 'splitter' }, h('span', { class: 'grip' }));
  app.append(header, h('main', { class: 'main', id: 'main' }, wrapEl, panel, splitter), tl);
  layoutInit(splitter);
  gestures(); buildStrip(); renderPanel(); refreshTransport(); refreshStageTools(); refreshMachinePill();
  new ResizeObserver(render).observe(wrapEl);
  const watched = document.getElementById('panel-body'); new ResizeObserver(() => { watched.dataset.wide = watched.clientWidth >= 700 ? '1' : '0'; }).observe(watched);
}

// ---------- the resizable stage, theme and sizes ----------
const applyRows = () => { document.documentElement.dataset.rows = ['compact', 'roomy'].includes(LAYOUT.rows) ? LAYOUT.rows : 'auto'; };
const applyTheme = () => { if (LAYOUT.theme === 'light' || LAYOUT.theme === 'dark') document.documentElement.dataset.theme = LAYOUT.theme; else delete document.documentElement.dataset.theme; };
const touchy = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const applyDensity = () => { document.documentElement.dataset.density = LAYOUT.density === 'compact' || LAYOUT.density === 'comfortable' ? LAYOUT.density : (touchy() ? 'comfortable' : 'compact'); };
const isPortraitLayout = () => matchMedia('(max-width: 900px), (orientation: portrait)').matches;
function layoutApply() {
  const m = document.getElementById('main'); if (!m) return;
  const r = m.getBoundingClientRect();
  if (isPortraitLayout()) {
    const max = Math.max(180, r.height - 200);
    const hh = LAYOUT.stageH == null ? Math.round(r.height * 0.46) : Math.min(max, Math.max(140, LAYOUT.stageH));
    m.style.setProperty('--stage-h', `${hh}px`); m.style.setProperty('--panel-w', '390px'); m.dataset.split = 'h';
  } else {
    const w = Math.min(Math.max(300, r.width - 260), Math.max(260, LAYOUT.panelW));
    m.style.setProperty('--panel-w', `${w}px`); m.dataset.split = 'v';
  }
  render();
}
const layoutSave = () => { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(LAYOUT)); } catch { /* storage unavailable */ } };
function layoutInit(el) {
  layoutApply();
  window.addEventListener('resize', layoutApply);
  let start = null;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); window.getSelection?.()?.removeAllRanges(); el.setPointerCapture(e.pointerId);
    const panel = document.querySelector('.panel').getBoundingClientRect(); const box = wrapEl.getBoundingClientRect();
    start = { x: e.clientX, y: e.clientY, panelW: Math.round(panel.width), stageH: Math.round(box.height), vertical: !isPortraitLayout() };
  });
  el.addEventListener('pointermove', (e) => { if (!start) return; if (start.vertical) LAYOUT.panelW = Math.round(start.panelW - (e.clientX - start.x)); else LAYOUT.stageH = Math.round(start.stageH + (e.clientY - start.y)); layoutApply(); });
  const end = () => { if (!start) return; start = null; layoutSave(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => { LAYOUT.panelW = 390; LAYOUT.stageH = null; layoutApply(); layoutSave(); });
  el.addEventListener('keydown', (e) => {
    const by = e.shiftKey ? 60 : 20; const vertical = !isPortraitLayout();
    const grow = vertical ? e.key === 'ArrowLeft' : e.key === 'ArrowDown'; const shrink = vertical ? e.key === 'ArrowRight' : e.key === 'ArrowUp';
    if (!grow && !shrink) return;
    e.preventDefault(); e.stopPropagation();
    if (vertical) LAYOUT.panelW = Math.round(document.querySelector('.panel').getBoundingClientRect().width) + (grow ? by : -by); else LAYOUT.stageH = Math.round(wrapEl.getBoundingClientRect().height) + (grow ? by : -by);
    layoutApply(); layoutSave();
  });
}

function start() {
  try { Object.assign(LAYOUT, JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}')); } catch { /* keep defaults */ }
  applyTheme(); applyDensity(); applyRows();
  let restored = false;
  if (LAYOUT.resume) { try { restored = adopt(JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')); } catch { /* start fresh */ } }
  if (!restored) { S.doc = exampleById('cozy').make(); S.look.light = 'evening'; }
  house.prepare(S.doc); rebuild(); hist.reset(snapState());
  build();
  loadRenders(() => render());
  house.resume();
  if (restored) setMessage('Reopened where you left off.');
  document.addEventListener('keydown', keys);
  window.addEventListener('pagehide', writeSession);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.playing) pause(); writeSession(); } });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', render);
  // For the browser tests.
  window.__machineBase = { S, play, pause, reset, step, setFrame, showTake, instantTake, recordTake, loadExample, newMachine, addAt, change, selectIt, setTool, setLinkType, renderPanel, render, paint, undo, redo, session, adopt, history: hist,
    stageToScreen: (x, y) => { const s = sizeCss(); const [px, py] = cam().toScreen(x, y); return { x: s.left + px, y: s.top + py }; },
    portScreen: (part, port) => { const at = S.sim.portWorld({ part, port }); const s = sizeCss(); const [px, py] = cam().toScreen(...at); return { x: s.left + px, y: s.top + py }; },
    handlesOf: (id) => handles(cam(), S.sim, partById(S.doc, id)).map((g) => ({ kind: g.kind, x: g.x + sizeCss().left, y: g.y + sizeCss().top })),
    exporters: { exportPngZip, contactSheet, exportMp4, videoSupport }, pinHandles: () => pinHandles(cam(), S.sim).map((q) => ({ kind: q.kind, index: q.index, x: q.x + sizeCss().left, y: q.y + sizeCss().top })) };
}
start();
