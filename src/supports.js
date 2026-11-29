// What holds the machines up. Works out, from where the parts stand, the scaffolding, wall brackets and hangers
// that carry whatever would otherwise be floating. It is scenery that fits itself to the machine: nothing collides with it,
// but it keeps clear of the other machines on its own depth. Pure numbers, so that it can be tested without a screen.
import { describe, PARTS } from './parts.js';
import { isModule } from './modules.js';
import { place, rad, clamp } from './geom.js';

export const SUPPORT_MODES = [['auto', 'Automatic'], ['scaffold', 'Scaffold'], ['wall', 'Bolted to wall'], ['hung', 'Hung'], ['off', 'None']];
export const SUPPORT_CHOICES = [['auto', 'As in Look'], ['scaffold', 'Scaffold'], ['wall', 'Wall'], ['hung', 'Hung'], ['off', 'None']];
export const SUPPORT_STYLES = [['mixed', 'Mixed'], ['timber', 'Timber'], ['iron', 'Iron lattice'], ['steel', 'Steel beams']];

/** Fixed machinery that can be given a support. Loose things, strings of lights, signs and the like are left alone. */
export const SUPPORTABLE = new Set(['motor', 'cog', 'pulley', 'crank', 'cam', 'paddle', 'worm', 'ratchet', 'geneva', 'clutch', 'escapement', 'waterwheel', 'windmill', 'handcrank', 'clockwork', 'lever', 'hammer', 'slider', 'rack',
  'compressor', 'tank', 'valve', 'piston', 'bellows', 'nozzle', 'whistle', 'gauge', 'emitter', 'feeder', 'saw', 'chopper', 'guillotine', 'throttle', 'battery', 'switch', 'timer', 'plank', 'block', 'funnel', 'conveyor', 'shelf']);
export const supportable = (type) => isModule(type) || SUPPORTABLE.has(type);
/** Things other things can stand on, or hang from. */
const FIRM = new Set(['block', 'plank', 'conveyor', 'compressor', 'tank', 'battery', 'shelf']);
/** Wall decoration and light: supports may pass in front of these. */
const NOT_IN_THE_WAY = new Set(['label', 'bulbs', 'window', 'rug', 'sensor', 'shelf']);
/** Parts drawn with a stand of their own: half its width and how far below the part its feet are. */
const STAND = { waterwheel: () => [0.35, -0.8], windmill: (p) => [0.42, -p.size - 0.25], handcrank: (p) => [p.radius * 0.8, -p.radius - 0.16], lever: () => [0.17, -0.34], chopper: () => [0.28, -0.45], escapement: () => [0.47, -1.2] };

const TOUCH = 0.14;
const layerOf = (q) => q.layer ?? 1;
const loose = (type) => PARTS[type]?.group === 'loose' && type !== 'feeder';

const shapes = new WeakMap();
const keyOf = (q) => `${q.type}|${q.x}|${q.y}|${q.a}|${JSON.stringify(q.p)}`;
/** The outline of a part where it is drawn: polygons and circles, with the box round them. Kept until the part changes. */
function geometry(part) {
  const key = keyOf(part); const had = shapes.get(part); if (had?.key === key) return had;
  const list = []; let pivot = false; let seat = null;
  const a = isModule(part.type) ? 0 : rad(part.a || 0);
  const quad = (cx, cy, w, h) => list.push({ v: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => place(part.x, part.y, a, cx + x, cy + y)) });
  if (isModule(part.type)) quad(0, 0, 2, 1.6);
  else {
    for (const b of describe(part).bodies) {
      if (b.spawn || b.dof === 'free') continue;
      const slide = b.dof === 'slide' ? b.s0 || 0 : 0; const axis = b.axis || 0;
      const [ox, oy] = place(part.x, part.y, a, b.x + Math.cos(axis) * slide, b.y + Math.sin(axis) * slide);
      if (b.key === 'main' && b.dof === 'pin') pivot = true;
      for (const s of b.shapes) {
        if (s.r != null) { const [x, y] = place(ox, oy, a, s.x, s.y); list.push({ x, y, r: s.r }); } else list.push({ v: s.v.map(([x, y]) => place(ox, oy, a, x, y)) });
      }
    }
    // the rails some parts slide on are drawn, though nothing collides with them
    if (part.type === 'slider') quad(part.p.travel / 2, 0, part.p.travel + 0.16, 0.2);
    if (part.type === 'rack') quad((0.5 - part.p.start) * part.p.travel, -0.2, part.p.length * 0.55 + part.p.travel, 0.08);
    if (STAND[part.type]) { const [w, y] = STAND[part.type](part.p); quad(0, y / 2, w * 2, Math.abs(y)); seat = { x0: part.x - w, x1: part.x + w, y: part.y + y }; } else if (pivot) seat = { x0: part.x - 0.16, x1: part.x + 0.16, y: part.y };
  }
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const s of list) for (const [x, y, r] of s.r != null ? [[s.x, s.y, s.r]] : s.v.map((p) => [p[0], p[1], 0])) { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); }
  if (!Number.isFinite(x0)) { x0 = part.x - 0.2; x1 = part.x + 0.2; y0 = part.y - 0.2; y1 = part.y + 0.2; }
  const out = { key, list, seat, x0, y0, x1, y1 }; shapes.set(part, out); return out;
}

/** The room a part takes up where it is drawn: { x0, y0, x1, y1 }. */
export function footprint(part) { const { x0, y0, x1, y1 } = geometry(part); return { x0, y0, x1, y1 }; }

/** The lowest and highest points of a part straight above or below x: [low, high], or null if it is not there. */
function span(g, x) {
  let lo = Infinity; let hi = -Infinity;
  for (const s of g.list) {
    if (s.r != null) { const d = Math.abs(x - s.x); if (d > s.r) continue; const h = Math.sqrt(s.r * s.r - d * d); lo = Math.min(lo, s.y - h); hi = Math.max(hi, s.y + h); continue; }
    for (let i = 0; i < s.v.length; i++) {
      const [ax, ay] = s.v[i]; const [bx, by] = s.v[(i + 1) % s.v.length];
      if (x < Math.min(ax, bx) - 1e-9 || x > Math.max(ax, bx) + 1e-9) continue;
      const ys = Math.abs(bx - ax) < 1e-9 ? [ay, by] : [ay + ((by - ay) * (x - ax)) / (bx - ax)];
      for (const y of ys) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    }
  }
  return hi >= lo ? [lo, hi] : null;
}

/** A repeatable number from 0 to 1 for a name. */
const seeded = (name, n = 0) => { let h = 2166136261; for (const c of `${name}:${n}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h >>> 8) % 1000) / 1000; };
const overlap = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
/** Is there something on both sides of the middle of this? */
const covers = (xs, u) => { const mid = (u.x0 + u.x1) / 2; return xs.length > 0 && Math.min(...xs) <= mid + 0.05 && Math.max(...xs) >= mid - 0.05; };

const kept = { key: null, plan: [] };

/**
 * The structures for a machine. look: { support, supportStyle, supportLoose }.
 * Returns [{ mode: 'scaffold' | 'wall' | 'hung', layer, units: [ids], carried: [ids], x0, x1, y0, y1, load, style, seed, thick, ... }]:
 *   scaffold: legs [{ x, foot, top }], bays [{ from, to, low, high, brace }], beam { x0, x1, y } or null, packs [{ x, from, to }],
 *             platforms [{ y, x0, x1, rail }], ladder { x, low, high } or null
 *   wall:     side -1 | 0 | 1 (left wall, back wall, right wall), anchors [{ x, y, h }], beam { from, to, y } or null, struts [[a, b]], tie
 *   hung:     hangers [{ x, from, to }], beam { y, x0, x1 } under the roof (null if from a unit), kind 'chain' | 'rod', straps
 */
export function planSupports(parts, world, look) {
  const chosen = look.support ?? 'auto';
  /** What a part asks for: { mode, own } or null. own: it was asked on the part itself. */
  const asked = (q) => {
    if (!supportable(q.type) || q.support === 'off') return null;
    if (q.support && q.support !== 'auto') return { mode: q.support, own: true };
    return (isModule(q.type) || look.supportLoose) && chosen !== 'off' ? { mode: chosen, own: false } : null;
  };
  if (!parts.some(asked)) return [];
  const key = `${chosen}|${look.supportStyle}|${look.supportLoose}|${world.width}|${world.height}|${world.ground}|${world.walls}|${parts.map((q) => `${q.id}:${q.layer}:${q.support}:${keyOf(q)}`).join(';')}`;
  if (key !== kept.key) { kept.plan = build(parts.filter((q) => !loose(q.type)), world, look, asked); kept.key = key; }
  return kept.plan;
}

function build(parts, world, look, asked) {
  // under a house, the roof of the workings is the underside of the floor
  const W = world.width / 2; const H = world.ground ? world.ground - 0.15 : world.height; const walls = world.walls !== false;
  const units = parts.map((part) => { const g = geometry(part); return { part, layer: layerOf(part), g, x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1, firm: isModule(part.type) || FIRM.has(part.type), solid: !NOT_IN_THE_WAY.has(part.type) && !part.type.startsWith('h_') }; });
  // what it is held by: the stand or the pivot of a part that has one, otherwise all of its underside
  for (const u of units) u.base = u.g.seat ? { x0: u.g.seat.x0, x1: u.g.seat.x1, y0: u.g.seat.y } : { x0: u.x0, x1: u.x1, y0: u.y0 };
  const layers = new Map(); for (const u of units) { if (!layers.has(u.layer)) layers.set(u.layer, []); layers.get(u.layer).push(u); }

  // ---- from the floor up: what is held already, and what wants holding
  const held = new Set(); const want = new Map(); const seen = new Set();
  const touching = (u) => layers.get(u.layer).filter((o) => o !== u && o.firm && Math.abs(o.y1 - u.base.y0) <= TOUCH && o.y0 < u.base.y0 - 0.02 && overlap(o, u.base) > 0.02);
  const balanced = (u, on) => covers(on.flatMap((o) => [Math.max(o.x0, u.base.x0), Math.min(o.x1, u.base.x1)]), u.base);
  const visit = (u) => {
    if (seen.has(u)) return; seen.add(u);
    // whatever it stands on is settled first
    const below = touching(u); for (const o of below) visit(o);
    const w = asked(u.part); const rests = u.base.y0 <= TOUCH || balanced(u, below.filter((o) => held.has(o)));
    if (rests) { held.add(u); if (w?.own && (w.mode === 'wall' || w.mode === 'hung')) want.set(u, w.mode); return; }
    if (!w) return;
    // standing on something that floats and could be held: hold that, and this stands on it
    for (const o of below) if (!held.has(o) && o.part.support !== 'off') { want.set(o, w.mode); held.add(o); }
    if (!balanced(u, below.filter((o) => held.has(o)))) want.set(u, w.mode);
    held.add(u);
  };
  for (const u of units.slice().sort((a, b) => a.base.y0 - b.base.y0 || a.x0 - b.x0)) visit(u);

  // ---- neighbours at about the same height that want the same thing share one structure
  const wanting = [...want.keys()].sort((a, b) => a.x0 - b.x0);
  const root = new Map(wanting.map((u) => [u, u]));
  const find = (u) => { while (root.get(u) !== u) u = root.get(u); return u; };
  for (const a of wanting) for (const b of wanting) if (a !== b && a.layer === b.layer && want.get(a) === want.get(b) && !a.g.seat && !b.g.seat && Math.abs(a.base.y0 - b.base.y0) <= 0.15 && overlap(a, b) >= -0.3 && find(a) !== find(b)) root.set(find(b), find(a));
  const groups = new Map(); for (const u of wanting) { const r = find(u); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(u); }

  const out = [];
  for (const list of groups.values()) {
    const own = new Set(list); const layer = list[0].layer; const all = layers.get(layer);
    // everything stacked on these adds to the load
    const carried = new Set(); let grew = true;
    while (grew) { grew = false; for (const o of all) if (!own.has(o) && !carried.has(o) && o.firm && !want.has(o) && [...own, ...carried].some((c) => Math.abs(o.y0 - c.y1) <= TOUCH && overlap(o, c) > 0.2)) { carried.add(o); grew = true; } }
    const mine = (o) => own.has(o) || carried.has(o);
    const x0 = Math.min(...list.map((u) => u.base.x0)); const x1 = Math.max(...list.map((u) => u.base.x1)); const y0 = Math.min(...list.map((u) => u.base.y0)); const y1 = Math.max(...list.map((u) => u.y1));
    const cx = (x0 + x1) / 2; const load = own.size + carried.size;
    /** Is anything else in this box? */
    const blocked = (a, b, c, d) => all.some((o) => o.solid && !mine(o) && Math.min(b, o.x1) - Math.max(a, o.x0) > 0.02 && Math.min(d, o.y1) - Math.max(c, o.y0) > 0.02);
    /** Is an upright from y = low to high at x clear of everything? */
    // a level part fills its whole box, hollow or not; a turned one only where it really is
    const clear = (x, low, high) => !all.some((o) => { if (!o.solid || mine(o)) return false; if (!o.part.a) return Math.min(x + 0.06, o.x1) - Math.max(x - 0.06, o.x0) > 0.02 && Math.min(high, o.y1) - Math.max(low, o.y0) > 0.04; return [x - 0.06, x, x + 0.06].some((k) => { const s = span(o.g, k); return s && Math.min(high, s[1]) - Math.max(low, s[0]) > 0.04; }); });
    /** The top of the highest thing that can be stood on under x, below height y, or the floor. */
    const groundAt = (x, y) => all.reduce((top, o) => { if (!o.firm || mine(o) || !held.has(o)) return top; const s = span(o.g, x); return s && s[1] <= y + TOUCH && s[1] > top ? s[1] : top; }, 0);
    /** The top of the highest thing of any kind under a stretch, below height y, or the floor. */
    const highestUnder = (a, b, y) => all.reduce((top, o) => (o.solid && !mine(o) && overlap(o, { x0: a, x1: b }) > 0.02 && o.y1 <= y + TOUCH && o.y1 > top ? o.y1 : top), 0);
    const inRoom = (x) => (walls ? clamp(x, -W + 0.1, W - 0.1) : x);

    const nearLeft = x0 + W; const nearRight = W - x1; const near = Math.min(nearLeft, nearRight);
    let mode = want.get(list[0]);
    if (mode === 'auto') mode = walls && near <= 0.9 && y0 > 1.4 ? 'wall' : H - y1 <= 1.8 && y0 > 2.4 ? 'hung' : 'scaffold';
    const name = list.map((u) => u.part.id).sort()[0];
    const seed = seeded(name);
    const style = look.supportStyle && look.supportStyle !== 'mixed' ? look.supportStyle : ['timber', 'iron', 'steel'][Math.floor(seeded(name, 1) * 3) % 3];
    const base = { layer, units: list.map((u) => u.part.id), carried: [...carried].map((u) => u.part.id), x0, x1, y0, y1, load, style, seed };
    const wide = x1 - x0; const inset = Math.min(0.14, wide / 4);
    const posts = (gap) => { if (wide < 0.5) return [inRoom(cx)]; const n = Math.max(1, Math.ceil((wide - 2 * inset) / gap)); return Array.from({ length: n + 1 }, (_, i) => inRoom(x0 + inset + ((wide - 2 * inset) * i) / n)); };
    // does it stand on something already, so that a bracket or a hanger is only there because it was asked for
    const standing = list.every((u) => u.base.y0 <= TOUCH || balanced(u, touching(u).filter((o) => held.has(o) && !own.has(o) && !want.has(o))));

    const scaffold = () => {
      if (y0 <= TOUCH) return null;
      // where each unit is lowest above x: under a tilted ramp the uprights differ in length
      const under = (x) => { let y = Infinity; for (const u of list) { if (u.g.seat) { if (x >= u.base.x0 - 0.2 && x <= u.base.x1 + 0.2) y = Math.min(y, u.base.y0); continue; } const s = span(u.g, x); if (s) y = Math.min(y, s[0]); } return y; };
      const tilted = list.some((u) => { if (u.g.seat) return false; const a = span(u.g, u.x0 + 0.03); const b = span(u.g, u.x1 - 0.03); return a && b && Math.abs(a[0] - b[0]) > 0.06; });
      const legs = []; const rests = [];
      for (const post of posts(1.9)) {
        // nudge an upright aside if something is in its way
        for (const off of [0, 0.14, -0.14, 0.3, -0.3, 0.5, -0.5, 0.75, -0.75]) {
          const x = inRoom(post + off); if (x < x0 - 0.5 || x > x1 + 0.5) continue;
          let top = tilted ? under(x) : y0; if (!Number.isFinite(top)) top = y0;
          const foot = groundAt(x, top);
          if (foot >= top - 0.1) { rests.push(x); break; }
          if (!clear(x, foot, top)) continue;
          if (!legs.some((l) => Math.abs(l.x - x) < 0.22)) legs.push({ x, foot, top });
          break;
        }
      }
      legs.sort((a, b) => a.x - b.x);
      if (!legs.length || !covers([...legs.map((l) => l.x), ...rests], { x0, x1 })) return null;
      const tall = Math.max(...legs.map((l) => l.top - l.foot));
      const bays = [];
      for (let i = 0; i + 1 < legs.length; i++) {
        const a = legs[i]; const b = legs[i + 1]; const low = Math.max(a.foot, b.foot); const h = Math.min(a.top, b.top) - low; if (h < 0.35) continue;
        const n = Math.max(1, Math.round(h / 0.75));
        for (let k = 0; k < n; k++) { const from = low + (h * k) / n; const to = low + (h * (k + 1)) / n; if (!blocked(a.x + 0.08, b.x - 0.08, from + 0.04, to - 0.04)) bays.push({ from: a.x, to: b.x, low: from, high: to, brace: ['x', 'k', 'zig', 'ladder'][Math.floor(seeded(name, i * 31 + k + 2) * 4) % 4] }); }
      }
      const beam = !tilted && !list.some((u) => u.g.seat) ? { x0: Math.min(x0, legs[0].x), x1: Math.max(x1, legs.at(-1).x), y: y0 } : null;
      const packs = beam ? list.filter((u) => u.base.y0 > y0 + 0.01).map((u) => ({ x: (u.base.x0 + u.base.x1) / 2, from: y0, to: u.base.y0 })) : [];
      const left = legs[0].x; const right = legs.at(-1).x; const floor = Math.min(...legs.map((l) => l.foot));
      const platforms = [];
      if (tall > 2.2 && right - left > 0.3) for (let y = y0 - 1.9; y > floor + 0.4; y -= 1.9) { if (blocked(left - 0.05, right + 0.05, y - 0.05, y + 0.04)) continue; platforms.push({ y, x0: left - 0.05, x1: right + 0.05, rail: right - left > 0.7 && !blocked(left - 0.05, right + 0.05, y + 0.05, y + 0.36) }); }
      let ladder = null;
      if (platforms.length) { const x = left + 0.22 + seed * 0.2; const high = platforms[0].y + 0.3; const low = groundAt(x, platforms[0].y); if (x < right - 0.1 && !blocked(x - 0.1, x + 0.1, low + 0.03, high)) ladder = { x, low, high }; }
      // knee braces tuck in under the beam where there is room
      const knees = [];
      if (beam) for (const l of legs) if (l.top - l.foot > 0.5) for (const d of [-1, 1]) { const x = l.x + d * 0.34; if (x >= beam.x0 && x <= beam.x1 && inRoom(x) === x && !blocked(Math.min(l.x, x) + 0.02, Math.max(l.x, x) - 0.02, l.top - 0.36, l.top - 0.03)) knees.push([[l.x, l.top - 0.36], [x, l.top - 0.05]]); }
      return { ...base, mode: 'scaffold', legs, bays, beam, packs, platforms, ladder, knees, thick: clamp(0.06 + 0.012 * load + 0.008 * tall, 0.07, 0.17) };
    };

    const wall = () => {
      const thick = clamp(0.07 + 0.012 * load + 0.006 * wide, 0.08, 0.17);
      // standing already, or no room underneath: stays from the back wall down to its top
      const stays = () => {
        const xs = posts(2.2); const high = Math.min(H - 0.1, y1 + 0.4); if (high - y1 < 0.1) return null;
        return { ...base, mode: 'wall', side: 0, beam: null, tie: null, struts: xs.map((x) => [[x, high], [x, y1 - 0.05]]), anchors: xs.map((x) => ({ x, y: high, h: 0.26 })), thick: thick * 0.7 };
      };
      if (standing) return stays();
      const side = walls && near <= 3.5 ? (nearLeft <= nearRight ? -1 : 1) : 0;
      if (side) {
        const edge = side * W; const end = inRoom(side < 0 ? x1 - inset : x0 + inset); const reach = Math.abs(end - edge);
        const lo = Math.min(edge, end); const hi = Math.max(edge, end);
        const drop = Math.min(clamp(reach * 0.7, 0.5, 2.6), y0 - highestUnder(lo, hi, y0) - 0.05);
        if (reach >= 0.05 && drop >= 0.2 && !blocked(lo, hi, y0 - drop, y0)) {
          const struts = [[[edge, y0 - drop], [edge - side * reach * 0.72, y0]]];
          if (reach > 2.2) struts.push([[edge, y0 - drop * 0.55], [edge - side * reach * 0.38, y0]]);
          const far = edge - side * reach * 0.92; const high = Math.min(H - 0.1, y1 + 0.7);
          const tie = reach > 2.5 && high > y1 + 0.2 && !blocked(Math.min(edge, far), Math.max(edge, far), y1 + 0.02, high) ? [[edge, high], [far, y1]] : null;
          // lattice filling the triangle between the wall, the beam and the long strut
          const lattice = []; const reachTo = edge - side * reach * 0.72; const cells = Math.max(2, Math.round((reach * 0.72) / 0.32));
          for (let i = 1; i < cells; i++) { const x = edge + ((reachTo - edge) * i) / cells; const y = y0 - drop + (drop * i) / cells; const before = edge + ((reachTo - edge) * (i - 1)) / cells; lattice.push([[x, y0], [x, y]], [[before, y0], [x, y]]); }
          return { ...base, mode: 'wall', side, lattice, beam: { from: edge, to: end, y: y0 }, struts, tie, anchors: [{ x: edge, y: y0 - drop / 2, h: drop + 0.3 }, ...(tie ? [{ x: edge, y: high, h: 0.34 }] : [])], thick };
        }
      }
      // the back wall is behind everything, so only the room underneath matters
      const drop = Math.min(0.9, y0 - highestUnder(x0, x1, y0) - 0.05); if (drop < 0.2) return stays();
      const xs = posts(2.2); const struts = []; const anchors = []; const lean = Math.min(0.42, wide / 4);
      for (const x of xs) { anchors.push({ x, y: y0 - drop, h: 0.34 }); if (x - lean >= x0 - 0.01) struts.push([[x, y0 - drop], [x - lean, y0]]); if (x + lean <= x1 + 0.01) struts.push([[x, y0 - drop], [x + lean, y0]]); struts.push([[x, y0 - drop], [x, y0]]); }
      return { ...base, mode: 'wall', side: 0, beam: { from: Math.min(x0, xs[0]), to: Math.max(x1, xs.at(-1)), y: y0 }, struts, tie: null, anchors, thick };
    };

    const hung = () => {
      const thick = clamp(0.035 + 0.006 * load, 0.04, 0.08); const girder = thick * 2.2; const roof = H - girder;
      // with a stack on top, the straps go up the outside of it from the bottom
      const straps = carried.size > 0;
      const xs = straps ? [inRoom(x0 - 0.08), inRoom(x1 + 0.08)] : posts(2.2);
      const hangers = []; let roofed = false;
      for (const at of xs) {
        for (const off of straps ? [0] : [0, 0.14, -0.14, 0.3, -0.3, 0.5, -0.5]) {
          const x = inRoom(at + off);
          let from = straps ? y0 : -Infinity;
          if (!straps) for (const u of list) { if (u.g.seat) { if (x >= u.base.x0 - 0.2 && x <= u.base.x1 + 0.2) from = Math.max(from, u.part.y); } else { const s = span(u.g, x); if (s) from = Math.max(from, s[1]); } }
          if (!Number.isFinite(from)) continue;
          // the lowest thing overhead that can bear it, if any
          let to = roof; let anchor = null;
          for (const o of all) { if (!o.firm || mine(o) || !held.has(o)) continue; const s = span(o.g, x); if (s && s[0] >= from - TOUCH && s[0] < to) { to = s[0]; anchor = o; } }
          if (to - from <= 0.05 || !clear(x, from + 0.04, to - 0.04)) continue;
          if (!hangers.some((h) => Math.abs(h.x - x) < 0.22)) { hangers.push({ x, from, to }); if (!anchor) roofed = true; }
          break;
        }
      }
      if (!hangers.length || !covers(hangers.map((h) => h.x), { x0, x1 })) return null;
      // crossed wires brace neighbouring hangers against swinging
      const ties = [];
      hangers.sort((a, b) => a.x - b.x);
      for (let i = 0; i + 1 < hangers.length; i++) { const a = hangers[i]; const b = hangers[i + 1]; const low = Math.max(a.from, b.from) + 0.08; const high = Math.min(a.to, b.to) - 0.04; if (high - low > 0.5 && b.x - a.x > 0.3 && !blocked(a.x + 0.05, b.x - 0.05, low, high)) ties.push({ a: a.x, b: b.x, low, high }); }
      return { ...base, mode: 'hung', hangers, ties, straps, beam: roofed ? { y: roof, x0: inRoom(Math.min(x0, ...hangers.map((h) => h.x)) - 0.12), x1: inRoom(Math.max(x1, ...hangers.map((h) => h.x)) + 0.12) } : null, kind: seeded(name, 3) < 0.55 ? 'chain' : 'rod', thick };
    };

    // the kind asked for if it can be built clear of everything, otherwise the nearest thing that can
    const tries = mode === 'scaffold' ? [scaffold, wall] : mode === 'hung' ? [hung, wall] : [wall];
    for (const make of tries) { const s = make(); if (s) { out.push(s); break; } }
  }
  return out;
}
