// The machine as it is drawn up: parts, connections and drawing. Everything saved or undone is this.
import { PARTS, TOOTHED, MODULE, EMITTABLE, cleanProps, defaultsFor, describe } from './parts.js';
import { MOD_W, MOD_H, isModule } from './modules.js';
import { PINNABLE, MAX_PINS } from './route.js';
import { BELT_STYLES, BELT_MARKS } from './belt.js';
import { WORM_R, RACK_PITCH } from './mechanisms.js';
import { place, rad, clamp } from './geom.js';
import { WORLD_DEFAULTS } from './sim.js';

export const FORMAT = 'machine-base';
/** Auto connect as a new machine has it. */
const AUTO_START = Object.freeze({ on: false, drive: true, steam: true, air: true, signals: false, reach: 8 });
export const MAX_PARTS = 250;

export const LINKS = {
  belt: { label: 'Belt', ends: ['wheel', 'wheel'], hint: 'Axle to axle: the two wheels turn together, geared by their sizes.', props: [{ k: 'crossed', label: 'Crossed (turns the other way)', kind: 'bool', def: false }] },
  rod: { label: 'Rod', ends: ['point', 'point'], hint: 'A stiff bar between two points, as on a crank or a linkage.', props: [] },
  rope: { label: 'Rope', ends: ['point|wheel', 'point|wheel'], hint: 'Tap the start, any pulleys or pegs it goes over, then the end. An axle at one end winds it like a winch.', props: [{ k: 'slack', label: 'Slack', kind: 'num', def: 0, min: 0, max: 3, step: 0.05 }] },
  spring: { label: 'Spring', ends: ['point', 'point'], hint: 'Pulls or pushes two points back to its resting length.', props: [{ k: 'stiff', label: 'Stiffness', kind: 'num', def: 30, min: 2, max: 400, step: 1 }, { k: 'rest', label: 'Resting length', kind: 'num', def: 1, min: 0.2, max: 2, step: 0.05, unit: '×' }] },
  pipe: { label: 'Pipe', ends: ['air', 'air'], hint: 'Carries compressed air.', props: [] },
  water: { label: 'Water pipe', ends: ['water', 'water'], hint: 'Carries water from a pump to a sink.', props: [] },
  wire: { label: 'Wire', ends: ['out', 'in'], hint: 'From a trigger’s signal to a part’s switch.', props: [{ k: 'delay', label: 'Delay', kind: 'num', def: 0, min: 0, max: 10, step: 0.1, unit: 's' }] },
};
export const LINK_TYPES = Object.keys(LINKS);

// how a connection looks: every kind can be thicker, thinner or coloured, and the ones that can be pinned can be shaped
const THICK = { k: 'thick', label: 'Thickness', kind: 'num', def: 1, min: 0.3, max: 3, step: 0.1, unit: '×', look: true };
const bend = (def) => ({ k: 'bend', label: 'Bendiness', kind: 'num', def, min: 0, max: 1, step: 0.05, look: true });
const ROUTE = { k: 'route', label: 'Route', kind: 'enum', def: 'curve', options: [['curve', 'Curved'], ['straight', 'Straight'], ['square', 'Square']], look: true };
const COLOUR = { k: 'color', label: 'Colour', kind: 'color', def: null, look: true };
LINKS.pipe.props.push(ROUTE, bend(0.5), THICK, COLOUR);
LINKS.wire.props.push(ROUTE, bend(0.5), THICK, COLOUR);
LINKS.water.props.push(ROUTE, bend(0.5), THICK, COLOUR);
LINKS.belt.props.push(
  { k: 'style', label: 'Style', kind: 'enum', def: 'flat', options: BELT_STYLES, look: true },
  { ...THICK, label: 'Width' },
  { k: 'pitch', label: 'Tooth and link spacing', kind: 'num', def: 1, min: 0.6, max: 2.5, step: 0.1, unit: '×', look: true },
  { k: 'marks', label: 'Marks', kind: 'enum', def: 'tracer', options: BELT_MARKS, look: true },
  COLOUR, { k: 'trim', label: 'Mark colour', kind: 'color', def: null, look: true },
  bend(0.5));
for (const t of ['rope', 'rod', 'spring']) LINKS[t].props.push(THICK, COLOUR);

const fits = (want, kind) => want.split('|').includes(kind);
/** Whether a connection of this type can run from one kind of port to the other, either way round. */
export function linkFits(type, a, b) { const [x, y] = LINKS[type].ends; return (fits(x, a) && fits(y, b)) || (fits(x, b) && fits(y, a)); }
/** The connection that makes most sense between two ports, or null. */
export function autoLink(a, b, nameA = '', nameB = '') {
  if (a === 'wheel' && b === 'wheel') return 'belt';
  if (a === 'air' && b === 'air') return 'pipe';
  if (a === 'water' && b === 'water') return 'water';
  if ((a === 'out' && b === 'in') || (a === 'in' && b === 'out')) return 'wire';
  const point = (k) => k === 'point';
  if (point(a) && point(b)) return [nameA, nameB].some((n) => n === 'pin' || n === 'tip' || n === 'plate') ? 'rod' : 'rope';
  if ((a === 'wheel' && point(b)) || (b === 'wheel' && point(a))) return 'rope';
  return null;
}
const linkDefaults = (type) => Object.fromEntries(LINKS[type].props.map((d) => [d.k, d.def]));
function cleanLinkProps(type, raw = {}) {
  if (type === 'belt' && raw?.chain && !raw.style) raw = { ...raw, style: 'chain' };
  const out = {};
  for (const d of LINKS[type].props) {
    const v = raw?.[d.k];
    if (d.kind === 'bool') out[d.k] = Boolean(v ?? d.def);
    else if (d.kind === 'enum') out[d.k] = d.options.some(([k]) => k === v) ? v : d.def;
    else if (d.kind === 'color') out[d.k] = /^#[0-9a-f]{6}$/i.test(v) ? v : null;
    else out[d.k] = Number.isFinite(v) ? clamp(v, d.min, d.max) : d.def;
  }
  return out;
}
/** Pins are [x, y], or for a rope [x, y, how many of its pulleys come before it]. */
function cleanPins(type, raw, vias = 0) {
  if (!PINNABLE.has(type) || !Array.isArray(raw)) return [];
  const list = raw.slice(0, MAX_PINS).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => (type === 'rope' ? [clamp(p[0], -100, 100), clamp(p[1], -100, 100), clamp(Math.round(p[2]) || 0, 0, vias)] : [clamp(p[0], -100, 100), clamp(p[1], -100, 100)]));
  return type === 'rope' ? list.sort((a, b) => a[2] - b[2]) : list;
}

export function newDoc(name = 'My machine') {
  return { format: FORMAT, version: 1, name, world: { ...WORLD_DEFAULTS }, parts: [], links: [], ink: [], next: 1, auto: { ...AUTO_START }, blocked: [], styles: {} };
}
const freshId = (doc, prefix) => `${prefix}${doc.next++}`;
const num = (v, d, lo = -1000, hi = 1000) => (Number.isFinite(v) ? clamp(v, lo, hi) : d);

export function addPart(doc, type, x, y, over = {}) {
  if (!PARTS[type] || doc.parts.length >= MAX_PARTS) return null;
  const part = { id: over.id ?? freshId(doc, 'p'), type, x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, a: isModule(type) ? 0 : over.a ?? 0, layer: over.layer ?? 1, support: over.support ?? 'auto', color: over.color ?? null, locked: false, p: cleanProps(type, { ...defaultsFor(type), ...over.p }) };
  if (type === 'emitter' && over.tpl) part.tpl = cleanTemplate(over.tpl);
  doc.parts.push(part);
  return part;
}
export const partById = (doc, id) => doc.parts.find((q) => q.id === id) || null;
/** A thing an emitter has been told to copy. */
export function cleanTemplate(t) { return t && EMITTABLE.includes(t.type) ? { type: t.type, p: cleanProps(t.type, { ...t.p, held: false }), color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : null } : null; }
export const portsOf = (part) => describe(part).ports;
const portDef = (doc, end) => { const part = partById(doc, end?.part); return part ? portsOf(part).find((q) => q.name === end.port) || null : null; };

/** Joins two ports. Returns { link } or { error } saying why not. */
export function addLink(doc, type, a, b, over = {}) {
  const A = portDef(doc, a); const B = portDef(doc, b);
  if (!A || !B) return { error: 'That connection point is not there.' };
  if (a.part === b.part) return { error: 'Join two different parts.' };
  const t = type === 'auto' ? autoLink(A.kind, B.kind, a.port, b.port) : type;
  if (!t || !linkFits(t, A.kind, B.kind)) return { error: type === 'auto' ? `Nothing joins ${A.label} to ${B.label}.` : `A ${LINKS[type].label.toLowerCase()} cannot join ${A.label} to ${B.label}.` };
  if (t === 'wire' && A.kind === 'in') [a, b] = [b, a];
  const same = (p, q) => p.part === q.part && p.port === q.port;
  if (doc.links.some((l) => l.type === t && ((same(l.a, a) && same(l.b, b)) || (same(l.a, b) && same(l.b, a))))) return { error: 'Those two are already joined that way.' };
  const via = t === 'rope' ? (over.via || []).filter((id) => { const q = partById(doc, id); return q && portsOf(q).some((s) => s.kind === 'wheel' || s.name === 'peg') && id !== a.part && id !== b.part; }) : undefined;
  const swapped = over.pins && t === 'wire' && A.kind === 'in';
  const link = { id: freshId(doc, 'l'), type: t, a: { part: a.part, port: a.port }, b: { part: b.part, port: b.port }, ...(via ? { via } : {}), pins: cleanPins(t, swapped ? over.pins.slice().reverse() : over.pins, via?.length), p: cleanLinkProps(t, { ...linkDefaults(t), ...over.p, ...doc.styles?.[t] }) };
  doc.links.push(link);
  return { link, note: t === 'rod' ? fitRail(doc, link) : null };
}

/**
 * A rod from a crank pin to a rail block only turns if the rail is long enough for the whole circle.
 * Lengthens (never shortens) the rail to suit, leaving the block where it is. Returns what to tell the person, or null.
 */
export function fitRail(doc, link) {
  const ends = [link.a, link.b].map((e) => ({ e, part: partById(doc, e.part) }));
  const crank = ends.find((q) => q.e.port === 'pin'); const rail = ends.find((q) => q.part?.type === 'slider');
  if (!crank || !rail) return null;
  const c = crank.part; const R = Math.hypot(...[0, 1].map((i) => designPort(doc, crank.e)[i] - [c.x, c.y][i]));
  const s = rail.part; const a = rad(s.a || 0); const ux = Math.cos(a); const uy = Math.sin(a);
  const s0 = s.p.start * s.p.travel; const head = [s.x + ux * s0, s.y + uy * s0];
  const pin = designPort(doc, crank.e); const L = Math.hypot(head[0] - pin[0], head[1] - pin[1]);
  const along = (c.x - s.x) * ux + (c.y - s.y) * uy; const off = (c.x - s.x) * -uy + (c.y - s.y) * ux;
  const side = s0 >= along ? 1 : -1;
  let lo = s0; let hi = s0;
  for (let i = 0; i < 90; i++) {
    const t = (i / 90) * Math.PI * 2; const pa = along + R * Math.cos(t); const po = off + R * Math.sin(t);
    if (Math.abs(po) > L) return 'That rod is too short for the crank to go all the way round. Move the block further off, or nearer the line of the axle.';
    const at = pa + side * Math.sqrt(L * L - po * po); lo = Math.min(lo, at); hi = Math.max(hi, at);
  }
  if (lo >= -1e-6 && hi <= s.p.travel + 1e-6) return null;
  const from = Math.min(0, lo - 0.05); const to = Math.max(s.p.travel, hi + 0.05); const travel = Math.min(5, Math.ceil((to - from) * 20) / 20);
  s.x = Math.round((s.x + ux * from) * 1000) / 1000; s.y = Math.round((s.y + uy * from) * 1000) / 1000;
  s.p.travel = travel; s.p.start = clamp((s0 - from) / travel, 0, 1);
  return 'The rail was lengthened so the crank can go all the way round.';
}

/** Drops connections whose ports have gone (a pin turned to nothing, a release that is no longer held). */
export function pruneLinks(doc) {
  const before = doc.links.length;
  doc.links = doc.links.filter((l) => { const A = portDef(doc, l.a); const B = portDef(doc, l.b); return A && B && linkFits(l.type, A.kind, B.kind); });
  for (const l of doc.links) if (l.via) l.via = l.via.filter((id) => partById(doc, id));
  doc.ink = doc.ink.filter((s) => !s.part || partById(doc, s.part));
  return before - doc.links.length;
}

export function removeParts(doc, ids) {
  const gone = new Set(ids);
  doc.parts = doc.parts.filter((q) => !gone.has(q.id));
  pruneLinks(doc);
}

/** A copy of some parts with the connections and drawing among them. */
export function copyParts(doc, ids) {
  const set = new Set(ids);
  return structuredClone({ parts: doc.parts.filter((q) => set.has(q.id)), links: doc.links.filter((l) => set.has(l.a.part) && set.has(l.b.part)), ink: doc.ink.filter((s) => set.has(s.part)) });
}
export function pasteParts(doc, clip, dx = 0.4, dy = 0.4) {
  const map = new Map(); const made = [];
  for (const q of clip.parts || []) {
    if (!PARTS[q.type] || doc.parts.length >= MAX_PARTS) continue;
    const part = { ...structuredClone(q), id: freshId(doc, 'p'), x: q.x + dx, y: q.y + dy, locked: false };
    map.set(q.id, part.id); doc.parts.push(part); made.push(part);
  }
  for (const l of clip.links || []) {
    if (!map.has(l.a.part) || !map.has(l.b.part)) continue;
    doc.links.push({ ...structuredClone(l), id: freshId(doc, 'l'), a: { ...l.a, part: map.get(l.a.part) }, b: { ...l.b, part: map.get(l.b.part) }, ...(l.via ? { via: l.via.map((v) => map.get(v) ?? v) } : {}), pins: (l.pins || []).map(([x, y, ...rest]) => [x + dx, y + dy, ...rest]) });
  }
  for (const s of clip.ink || []) if (map.has(s.part)) doc.ink.push({ ...structuredClone(s), id: freshId(doc, 's'), part: map.get(s.part) });
  return made;
}

export function addStroke(doc, stroke) { const s = { ...stroke, id: freshId(doc, 's') }; doc.ink.push(s); return s; }

/** Where a dragged part should settle: cogs click into mesh or onto a shaft; otherwise the grid, if it is on. */
export function snapPart(doc, part, x, y, { grid = 0, gears = true, reach = 0.16 } = {}) {
  if (isModule(part.type)) {
    // a module clicks on to a side, the top or the underside of another, or stands on the floor
    let best = null; const layer = part.layer ?? 1;
    const others = doc.parts.filter((q) => q.id !== part.id && isModule(q.type) && (q.layer ?? 1) === layer);
    const taken = (px, py) => others.some((q) => Math.abs(q.x - px) < MOD_W * 0.6 && Math.abs(q.y - py) < MOD_H * 0.6);
    for (const q of others) {
      for (const [px, py] of [[q.x + MOD_W, q.y], [q.x - MOD_W, q.y], [q.x, q.y + MOD_H], [q.x, q.y - MOD_H]]) {
        const err = Math.hypot(x - px, y - py);
        if (err < reach * 4 && py > MOD_H / 2 - 0.05 && !taken(px, py) && (!best || err < best.err)) best = { x: Math.round(px * 1000) / 1000, y: Math.round(py * 1000) / 1000, err, note: 'coupled', with: q.id };
      }
    }
    if (best) return best;
    const floor = Math.abs(y - MOD_H / 2) < reach * 2.5 || y < MOD_H / 2;
    const step = grid > 0 ? grid : 0;
    return { x: step ? Math.round(x / step) * step : x, y: floor ? MOD_H / 2 : step ? Math.round(y / step) * step : y, note: null };
  }
  // a rack and a cog click together tooth to tooth
  const pitchR = (q) => (q.type === 'worm' ? WORM_R : q.p.teeth * MODULE);
  if (gears && (part.type === 'rack' || TOOTHED.has(part.type))) {
    let best = null;
    for (const q of doc.parts) {
      if (q.id === part.id || (q.layer ?? 1) !== (part.layer ?? 1) || !(part.type === 'rack' ? TOOTHED.has(q.type) : q.type === 'rack')) continue;
      const rack = part.type === 'rack' ? { ...part, x, y } : q; const cog = part.type === 'rack' ? q : { ...part, x, y };
      const a = rad(rack.a || 0); const nx = -Math.sin(a); const ny = Math.cos(a);
      const u = (cog.x - rack.x) * ny - (cog.y - rack.y) * nx; const v = (cog.x - rack.x) * nx + (cog.y - rack.y) * ny; const want = cog.p.teeth * MODULE + RACK_PITCH;
      const err = Math.abs(Math.abs(v) - want);
      if (Math.abs(u) <= rack.p.length / 2 && err < reach && (!best || err < best.err)) { const move = (Math.sign(v) * want - v) * (part.type === 'rack' ? -1 : 1); best = { x: x + nx * move, y: y + ny * move, err, note: 'mesh', with: q.id }; }
    }
    if (best) return best;
  }
  const wheelish = (q) => portsOf(q).some((s) => s.name === 'wheel' && (s.body === 'main' || (isModule(q.type) && s.body)));
  if (gears && wheelish(part)) {
    let best = null;
    for (const q of doc.parts) {
      if (q.id === part.id || !wheelish(q)) continue;
      // on a module, wheels click on to its drive wheel wherever that has been put
      const qx = q.x + (isModule(q.type) ? q.p.px : 0); const qy = q.y + (isModule(q.type) ? q.p.py : 0);
      const d = Math.hypot(x - qx, y - qy);
      if (d < reach) { if (!best || d < best.err) best = { x: qx, y: qy, err: d, note: 'shaft', with: q.id }; continue; }
      const geared = (TOOTHED.has(part.type) || part.type === 'worm') && (TOOTHED.has(q.type) || q.type === 'worm') && (TOOTHED.has(part.type) || TOOTHED.has(q.type));
      if (!geared) continue;
      const want = pitchR(part) + pitchR(q); const err = Math.abs(d - want);
      if (err < reach && (!best || err < best.err)) best = { x: q.x + ((x - q.x) / d) * want, y: q.y + ((y - q.y) / d) * want, err, note: 'mesh', with: q.id };
    }
    if (best) return best;
  }
  if (grid > 0) return { x: Math.round(x / grid) * grid, y: Math.round(y / grid) * grid, note: null };
  return { x, y, note: null };
}

/**
 * Where the next module goes when it is added by a tap: on the right-hand end of the row of the one picked (or the last one),
 * on a new row above when the stage is full, or at the bottom left of an empty stage.
 */
export function nextSlot(doc, fromId = null, layer = 1) {
  const half = doc.world.width / 2; const first = Math.round((-half + MOD_W / 2) * 100) / 100;
  const mods = doc.parts.filter((q) => isModule(q.type) && (q.layer ?? 1) === layer);
  const at = (x, y) => mods.find((q) => Math.abs(q.x - x) < MOD_W * 0.9 && Math.abs(q.y - y) < MOD_H * 0.9);
  const from = mods.find((q) => q.id === fromId) || mods[mods.length - 1];
  if (!from) return { x: first, y: MOD_H / 2 };
  let x = from.x; const y = from.y;
  while (at(x + MOD_W, y)) x += MOD_W;
  if (x + MOD_W + MOD_W / 2 <= half + 0.05) return { x: Math.round((x + MOD_W) * 1000) / 1000, y };
  // the row is full: begin again above its left-hand end, going up until there is room
  let left = from.x; while (at(left - MOD_W, y)) left -= MOD_W;
  for (let up = y + MOD_H; up < 40; up += MOD_H) for (let px = left; px + MOD_W / 2 <= half + 0.05; px += MOD_W) if (!at(px, up)) return { x: Math.round(px * 1000) / 1000, y: Math.round(up * 1000) / 1000 };
  return { x: first, y: MOD_H / 2 };
}

/** A row of dominoes, each a step along. */
export function dominoRow(doc, x, y, count = 8, height = 0.7, gap = 0.45, dir = 1) {
  const made = [];
  for (let i = 0; i < count; i++) { const d = addPart(doc, 'domino', x + i * gap * dir, y + height / 2, { p: { height } }); if (d) made.push(d); }
  return made;
}

/** The world position of a port as drawn up (before anything moves). */
export function designPort(doc, end) {
  const part = partById(doc, end.part); if (!part) return null;
  const m = describe(part); const def = m.ports.find((q) => q.name === end.port); if (!def) return null;
  const body = def.body ? m.bodies.find((b) => b.key === def.body) : null;
  let ox = 0; let oy = 0;
  if (body) { ox = body.x; oy = body.y; if (body.dof === 'slide') { const ax = body.axis || 0; ox += Math.cos(ax) * (body.s0 || 0); oy += Math.sin(ax) * (body.s0 || 0); } }
  return place(part.x, part.y, rad(part.a || 0), ox + def.x, oy + def.y);
}

/** Anything read from a file or from storage, made safe to use. */
export function cleanDoc(raw) {
  if (!raw || typeof raw !== 'object' || raw.format !== FORMAT) return null;
  const doc = newDoc(typeof raw.name === 'string' ? raw.name.slice(0, 80) : 'My machine');
  const w = raw.world || {};
  doc.world = { wind: num(w.wind, 1, 0, 3), width: num(w.width, 14, 6, 40), height: num(w.height, 8, 4, 24), gravity: num(w.gravity, 12, 0, 40), air: num(w.air, 0.05, 0, 3), walls: w.walls !== false, grip: num(w.grip, 1, 0, 2), bounce: num(w.bounce, 1, 0, 1.2) };
  // a house has a ground floor part way up, with the machinery under it
  if (Number.isFinite(w.ground)) doc.world.ground = num(w.ground, 8.4, 3, doc.world.height - 3);
  const ids = new Set(); let top = 0;
  for (const q of Array.isArray(raw.parts) ? raw.parts.slice(0, MAX_PARTS) : []) {
    if (!q || !PARTS[q.type] || typeof q.id !== 'string' || ids.has(q.id)) continue;
    ids.add(q.id);
    // emitters saved before heaps worked properly kept to the old, low limit and threw hard; unchanged ones move on
    if (q.type === 'emitter' && q.p && q.p.land === undefined) { q.p = { ...q.p }; for (const [k, was] of [['keep', 60], ['speed', 1.5], ['spread', 0.3]]) if (q.p[k] === was) delete q.p[k]; }
    doc.parts.push({ id: q.id, type: q.type, x: num(q.x, 0, -100, 100), y: num(q.y, 1, -20, 100), a: isModule(q.type) ? 0 : num(q.a, 0, -360, 360), layer: [0, 1, 2].includes(q.layer) ? q.layer : 1, support: ['auto', 'scaffold', 'wall', 'hung', 'off'].includes(q.support) ? q.support : 'auto', color: /^#[0-9a-f]{6}$/i.test(q.color) ? q.color : null, locked: Boolean(q.locked), p: cleanProps(q.type, q.p), ...(q.type === 'emitter' && cleanTemplate(q.tpl) ? { tpl: cleanTemplate(q.tpl) } : {}) });
  }
  for (const l of Array.isArray(raw.links) ? raw.links.slice(0, 600) : []) {
    if (!l || !LINKS[l.type] || typeof l.id !== 'string' || !l.a || !l.b) continue;
    doc.links.push({ id: l.id, type: l.type, a: { part: String(l.a.part), port: String(l.a.port) }, b: { part: String(l.b.part), port: String(l.b.port) }, ...(l.type === 'rope' ? { via: Array.isArray(l.via) ? l.via.filter((v) => ids.has(v)).slice(0, 8) : [] } : {}), pins: cleanPins(l.type, l.pins, Array.isArray(l.via) ? l.via.length : 0), p: cleanLinkProps(l.type, l.p), ...(l.auto === true ? { auto: true } : {}) });
  }
  let points = 0;
  for (const s of Array.isArray(raw.ink) ? raw.ink.slice(0, 600) : []) {
    if (!s || !Array.isArray(s.pts) || (points += s.pts.length) > 40000) continue;
    const pts = s.pts.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => [p[0], p[1]]);
    if (pts.length) doc.ink.push({ id: String(s.id), part: ids.has(s.part) ? s.part : null, color: /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#1c1c20', width: num(s.width, 0.04, 0.005, 0.5), pts });
  }
  for (const item of [...doc.parts, ...doc.links, ...doc.ink]) { const n = Number(String(item.id).replace(/^\D+/, '')); if (Number.isFinite(n)) top = Math.max(top, n); }
  doc.next = Math.max(top + 1, Number.isInteger(raw.next) ? raw.next : 1);
  const auto = raw.auto || {};
  for (const k of ['on', 'drive', 'steam', 'air', 'signals']) if (typeof auto[k] === 'boolean') doc.auto[k] = auto[k];
  doc.auto.reach = num(auto.reach, 8, 1, 20);
  for (const type of LINK_TYPES) if (raw.styles?.[type]) { const clean = cleanLinkProps(type, raw.styles[type]); doc.styles[type] = Object.fromEntries(LINKS[type].props.filter((d) => d.look && d.k in raw.styles[type]).map((d) => [d.k, clean[d.k]])); }
  doc.blocked = Array.isArray(raw.blocked) ? raw.blocked.filter((k) => typeof k === 'string' && k.length < 80).slice(0, 300) : [];
  pruneLinks(doc);
  return doc;
}
