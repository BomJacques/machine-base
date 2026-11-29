// Who can feed what, and the easy ways of joining them: tap a machine and then a household thing, pick a supplier
// for an inlet, or let a machine join by itself when it is set down underneath. Also what serves what, for the
// colour coding, and how each chain is getting on. Pure, so that it can be tested without a screen.
import { PARTS } from './parts.js';
import { addLink, portsOf, partById } from './doc.js';
import { couplings, isModule } from './modules.js';
import { ITEMS, ITEM_TYPES, FLOWS, RANGE, isAppliance } from './appliances.js';

/** What each machine is a source of, first the thing it is for. Modules with a shaft can always lend a turning wheel. */
const MAKES = { m_boiler: ['heat'], m_furnace: ['heat'], m_engine: ['turn'], m_motor: ['turn'], m_dynamo: ['power', 'turn'], m_compressor: ['cold', 'turn'], m_pump: ['water', 'turn'],
  switch: ['power'], battery: ['power'], compressor: ['cold'], tank: ['cold'], bellows: ['cold'], motor: ['turn'], handcrank: ['turn'], waterwheel: ['turn'], windmill: ['turn'], clockwork: ['turn'] };
export const gives = (type) => MAKES[type] || (isAppliance(type) ? [] : (isModule(type) || ['pulley', 'crank', 'cog', 'paddle'].includes(type) ? ['turn'] : []));

/** The port of a part that hands out one kind of supply, or null. */
export function outletOf(part, need) {
  if (!gives(part.type).includes(need)) return null;
  const ports = portsOf(part);
  const find = (kind, name) => ports.find((q) => q.kind === kind && (!name || q.name === name));
  if (need === 'power') return find('out')?.name ?? null;
  if (need === 'turn') return find('wheel')?.name ?? null;
  if (need === 'water') return find('water')?.name ?? null;
  if (need === 'heat') return find('air', 'steam')?.name ?? null;
  return (find('air', 'air') || ports.find((q) => q.kind === 'air' && q.name !== 'steam' && q.name !== 'steam_r' && q.name !== 'out_'))?.name ?? null;
}

/** Whether a machine, with what is bolted to it, has anything that can drive a shaft: a lent shaft on its own is no drive. */
export const offers = (doc, group, need) => (need === 'turn' ? group.some((m) => gives(m.type)[0] === 'turn') : group.some((m) => outletOf(m, need)));
/** The one dot a machine shows when connecting simply: where the thing it is for comes out. Switches take power in too. */
export function mainPorts(part) {
  const need = gives(part.type)[0]; const out = need ? outletOf(part, need) : null;
  return [out, part.type === 'switch' || part.type === 'battery' ? 'in' : null].filter(Boolean);
}

/** The connections feeding one inlet of a household thing: [{ link, from (the part at the other end) }]. */
export function feeds(doc, item, need) {
  const port = FLOWS[need].port; const out = [];
  for (const link of doc.links) {
    const here = [link.a, link.b].findIndex((e) => e.part === item.id && e.port === port); if (here < 0) continue;
    const from = partById(doc, (here ? link.a : link.b).part); if (from) out.push({ link, from });
  }
  return out;
}

const spread = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Machines that could feed an inlet, the nearest first, leaving out any already joined to it. */
export function suppliers(doc, item, need) {
  const joined = new Set(feeds(doc, item, need).map((f) => f.from.id));
  // a machine that is for this comes before one that only happens to have it
  const rank = (q) => gives(q.type).indexOf(need);
  return doc.parts.filter((q) => !isAppliance(q.type) && !joined.has(q.id) && outletOf(q, need) && offers(doc, cluster(doc, q.id), need)).sort((a, b) => rank(a) - rank(b) || spread(a, item) - spread(b, item));
}

/** Joins one inlet to one machine. Returns { link } or { error }. */
export function joinNeed(doc, item, need, from) {
  const port = outletOf(from, need); if (!port) return { error: `${PARTS[from.type].label} gives no ${FLOWS[need].label.toLowerCase()}.` };
  const over = need === 'heat' || need === 'cold' || need === 'water' ? { p: { route: 'square', bend: 0.4, thick: 0.8 } } : need === 'power' ? { p: { thick: 1.2 } } : { p: { thick: 0.8 } };
  return addLink(doc, FLOWS[need].link, { part: from.id, port }, { part: item.id, port: FLOWS[need].port }, over);
}

/** A machine and everything bolted to it. */
export function cluster(doc, id) {
  const joints = couplings(doc.parts).map((c) => [c.a.id, c.b.id]); const found = new Set([id]); let grew = true;
  while (grew) { grew = false; for (const [a, b] of joints) if (found.has(a) !== found.has(b)) { found.add(a); found.add(b); grew = true; } }
  return [...found].map((q) => partById(doc, q)).filter(Boolean);
}

/**
 * Joins a machine to a household thing: every inlet still empty that the machine, or whatever is bolted to it, can feed.
 * Returns { made: [{ need, from }], lacking: [needs it could not] }.
 */
export function connectPair(doc, machine, item) {
  const group = [machine, ...cluster(doc, machine.id).filter((q) => q !== machine)];
  const made = []; const lacking = [];
  for (const need of ITEMS[item.type].needs) {
    if (feeds(doc, item, need).length) continue;
    // whatever is for this, the machine tapped first
    const from = group.find((q) => gives(q.type)[0] === need) || (offers(doc, group, need) ? group.find((q) => outletOf(q, need)) : null);
    if (from && joinNeed(doc, item, need, from).link) made.push({ need, from }); else lacking.push(need);
  }
  return { made, lacking };
}

/** How far to either side a machine still counts as under a household thing. */
export const UNDER = 1.5;
/** A machine just set down joins whatever it stands under. Returns what was made, as [{ need, from, item }]. */
export function autoJoin(doc, id) {
  const machine = partById(doc, id); if (!machine || isAppliance(machine.type)) return [];
  const made = [];
  const near = doc.parts.filter((q) => isAppliance(q.type) && Math.abs(q.x - machine.x) <= UNDER).sort((a, b) => Math.abs(a.x - machine.x) - Math.abs(b.x - machine.x));
  for (const item of near) made.push(...connectPair(doc, machine, item).made.map((m) => ({ ...m, item })));
  return made;
}

/** Takes every connection off one inlet. */
export function unjoin(doc, item, need) { const gone = new Set(feeds(doc, item, need).map((f) => f.link)); doc.links = doc.links.filter((l) => !gone.has(l)); return gone.size; }

/**
 * Which household things each machine works for: those fed by it, by what is bolted to it, or by anything that
 * in turn feeds those. Returns Map of part id to item types, in kitchen order.
 */
export function serving(doc) {
  const out = new Map();
  const joints = couplings(doc.parts);
  for (const type of ITEM_TYPES) {
    const item = doc.parts.find((q) => q.type === type); if (!item) continue;
    const found = new Set(ITEMS[type].needs.flatMap((need) => feeds(doc, item, need).map((f) => f.from.id)));
    let grew = found.size > 0;
    while (grew) {
      grew = false;
      const take = (id) => { const q = partById(doc, id); if (q && !isAppliance(q.type) && !found.has(id)) { found.add(id); grew = true; } };
      for (const c of joints) { if (found.has(c.a.id)) take(c.b.id); if (found.has(c.b.id)) take(c.a.id); }
      for (const l of doc.links) {
        // wires and one-way things lead back upstream; belts and pipes work either way round
        if (found.has(l.b.part)) take(l.a.part);
        if (l.type !== 'wire' && found.has(l.a.part)) take(l.b.part);
      }
    }
    for (const id of found) { if (!out.has(id)) out.set(id, []); out.get(id).push(type); }
  }
  return out;
}

/** Whether a machine is doing its job in a running machine: 'on', 'wait', or null for things with nothing to do. */
export function status(P) {
  const type = P.part.type;
  if (type === 'm_boiler') return 'on';
  if (type === 'm_dynamo' || type === 'switch' || type === 'battery') return P.out ? 'on' : 'wait';
  if (type === 'compressor') return P.active ? 'on' : 'wait';
  const turning = P.bodies.shaft || (['pulley', 'crank', 'cog', 'motor', 'waterwheel', 'windmill', 'handcrank', 'clockwork'].includes(type) ? P.bodies.main : null);
  return turning ? (Math.abs(turning.w) > 0.5 ? 'on' : 'wait') : null;
}

/**
 * How each household thing is getting on: [{ type, item, needs: [{ need, from: [parts], state }], ready }].
 * state: 'none' (nothing joined), 'joined' (not running), 'wait' (joined but not enough arriving), 'good', 'much'.
 */
export function chains(doc, sim = null) {
  const running = Boolean(sim && sim.t > 0.05);
  return ITEM_TYPES.flatMap((type) => {
    const item = doc.parts.find((q) => q.type === type); if (!item) return [];
    const P = sim?.parts.get(item.id);
    const needs = ITEMS[type].needs.map((need) => {
      const from = feeds(doc, item, need).map((f) => f.from); const value = P?.h[need] || 0;
      const state = !from.length ? 'none' : !running ? 'joined' : value < RANGE[need].min ? 'wait' : value > RANGE[need].max ? 'much' : 'good';
      return { need, from, state, value };
    });
    return [{ type, item, needs, ready: needs.every((n) => n.state !== 'none') }];
  });
}
