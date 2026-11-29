import assert from 'node:assert/strict';
import { createSim } from '../src/sim.js';
import { newDoc, addPart, addLink } from '../src/doc.js';

export const run = (sim, seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) sim.step(1 / 60); return sim; };
export const body = (sim, part, key = 'main') => sim.parts.get(part.id).bodies[key];
export const near = (got, want, tol, label = '') => assert.ok(Math.abs(got - want) <= tol, `${label} expected ${want} ± ${tol}, got ${got}`);
export function bench() {
  const doc = newDoc('test');
  const add = (type, x, y, p = {}, a = 0) => addPart(doc, type, x, y, { p, a });
  const join = (type, a, aPort, b, bPort, over) => { const r = addLink(doc, type, { part: a.id, port: aPort }, { part: b.id, port: bPort }, over); assert.equal(r.error, undefined, r.error); return r.link; };
  return { doc, add, join, sim: () => createSim(doc) };
}
