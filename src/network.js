// Auto connect: treats the machine as a network of nodes and joins the ones that are not yet joined,
// by the shortest connections within reach. Belts carry drive, pipes carry steam and air, wires carry signals.
// Connections it makes are marked auto. It never makes a loop of belts, so it cannot jam anything by itself.
import { isAppliance } from './appliances.js';
import { createSim } from './sim.js';
import { portsOf, partById, addLink } from './doc.js';
import { isModule } from './modules.js';

export const AUTO_DEFAULTS = Object.freeze({ on: false, drive: true, steam: true, air: true, signals: false, reach: 8 });

/** A name for the pair of ports a connection joins, the same either way round. */
export const pairKey = (link) => [`${link.a.part}.${link.a.port}`, `${link.b.part}.${link.b.port}`].sort().join('|');

function groups() {
  const up = new Map();
  const find = (k) => { if (!up.has(k)) up.set(k, k); while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
  return { find, join: (a, b) => up.set(find(a), find(b)) };
}

/** Every port of the given kind, with where it is. */
function portsWhere(doc, sim, wanted) {
  const out = [];
  for (const part of doc.parts) for (const def of portsOf(part)) { if (isAppliance(part.type) || !wanted(part, def)) continue; const at = sim.portWorld({ part: part.id, port: def.name }); if (at) out.push({ part, def, end: { part: part.id, port: def.name }, at }); }
  return out;
}
const span = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
/** Shortest first; the same length falls to the order the parts were added in, so the result does not wander. */
const nearestFirst = (pairs) => pairs.sort((p, q) => p.d - q.d || p.a.part.id.localeCompare(q.a.part.id) || p.b.part.id.localeCompare(q.b.part.id));

function driveLinks(doc, sim, o, make) {
  const ports = portsWhere(doc, sim, (_, d) => d.kind === 'wheel');
  const trainOf = (p) => sim.portAt(p.end)?.body?.train;
  const g = groups(); const powered = new Set();
  for (const t of sim.trains) if (t.motors.some((m) => ['motor', 'm_motor', 'm_engine', 'waterwheel', 'windmill', 'clockwork', 'escapement'].includes(m.part.type) || (m.part.type === 'conveyor' && m.part.p.motor))) powered.add(t);
  // grow outwards from what has power: each step takes the shortest belt that brings power to something without it
  const live = new Set(powered);
  for (;;) {
    let best = null;
    for (const a of ports) {
      const ta = trainOf(a); if (!ta || !live.has(g.find(ta)) && !live.has(ta)) continue;
      for (const b of ports) {
        const tb = trainOf(b); if (!tb || tb.jam || a.part === b.part || live.has(tb) || live.has(g.find(tb))) continue;
        const d = span(a, b); if (d > o.reach || d < 0.1) continue;
        if (best && d >= best.d) continue;
        if (make.blocked(a, b)) continue;
        best = { a, b, d };
      }
    }
    if (!best) return;
    live.add(trainOf(best.b)); make('belt', best.a, best.b);
  }
}

function gasLinks(doc, sim, o, make) {
  const g = groups();
  for (const q of sim.pipes) g.join(q.a.id, q.b.id);
  const nodeOf = (p) => { const at = sim.portAt(p.end); return at?.P.air[at.name]; };
  const airSource = doc.parts.some((q) => q.type === 'compressor' || q.type === 'm_compressor' || q.type === 'bellows' || (q.type === 'tank' && q.p.charge > 1));
  const boiler = doc.parts.some((q) => q.type === 'm_boiler');
  // loose air parts take the air main, or the steam main when there is no air to be had
  const loose = !airSource && boiler ? 'steam' : 'air';
  for (const gas of ['steam', 'air']) {
    if (!o[gas]) continue;
    const ports = portsWhere(doc, sim, (part, d) => d.kind === 'air' && (isModule(part.type) ? d.name === gas || d.name === `${gas}_r` : gas === loose && d.name !== 'out_'));
    const pairs = [];
    for (let i = 0; i < ports.length; i++) for (let j = i + 1; j < ports.length; j++) { const d = span(ports[i], ports[j]); if (ports[i].part !== ports[j].part && d <= o.reach) pairs.push({ a: ports[i], b: ports[j], d }); }
    for (const { a, b } of nearestFirst(pairs)) {
      const na = nodeOf(a); const nb = nodeOf(b); if (!na || !nb || g.find(na.id) === g.find(nb.id) || make.blocked(a, b)) continue;
      g.join(na.id, nb.id); make('pipe', a, b);
    }
  }
}

function signalLinks(doc, sim, o, make) {
  const outs = portsWhere(doc, sim, (_, d) => d.kind === 'out');
  for (const to of portsWhere(doc, sim, (_, d) => d.kind === 'in')) {
    if (doc.links.some((l) => l.type === 'wire' && !l.auto && l.b.part === to.part.id)) continue;
    const near = nearestFirst(outs.filter((a) => a.part !== to.part && span(a, to) <= o.reach && !make.blocked(a, to)).map((a) => ({ a, b: to, d: span(a, to) })))[0];
    if (near) make('wire', near.a, near.b);
  }
}

/**
 * Works out the automatic connections afresh. Ones that are still right are left exactly as they were (same look),
 * ones that are no longer wanted go, and new ones are added. Returns how many there are and how many are new.
 */
export function autoConnect(doc) {
  const o = { ...AUTO_DEFAULTS, ...doc.auto };
  const old = new Map(doc.links.filter((l) => l.auto).map((l) => [pairKey(l), l]));
  doc.links = doc.links.filter((l) => !l.auto);
  const blocked = new Set(doc.blocked || []);
  const sim = createSim(doc);
  let added = 0; let total = 0;
  const make = (type, a, b) => {
    const key = pairKey({ a: a.end, b: b.end });
    const kept = old.get(key);
    if (kept && kept.type === type) { doc.links.push(kept); total++; return; }
    const r = addLink(doc, type, a.end, b.end, { p: type === 'belt' ? { thick: 0.8 } : { route: 'square', bend: 0.4, thick: type === 'pipe' ? 0.7 : 1 } });
    if (r.link) { r.link.auto = true; total++; added++; }
  };
  make.blocked = (a, b) => blocked.has(pairKey({ a: a.end, b: b.end }));
  if (o.drive) driveLinks(doc, sim, o, make);
  if (o.steam || o.air) gasLinks(doc, sim, o, make);
  if (o.signals) signalLinks(doc, sim, o, make);
  return { total, added };
}

/** Takes the automatic connections out again. */
export function removeAuto(doc) { const n = doc.links.length; doc.links = doc.links.filter((l) => !l.auto); return n - doc.links.length; }
export { partById };
