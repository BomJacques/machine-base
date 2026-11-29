// Belt styles, sizes and the way their marks travel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, near } from './helpers.mjs';
import { BELT_PRESETS, beltLoop, alongLoop, beltTravel } from '../src/belt.js';
import { beltRuns } from '../src/route.js';
import { cleanDoc, LINKS } from '../src/doc.js';

const wheels = (rb = 0.5) => ({ A: { x: 0, y: 0, radius: 0.5 }, B: { x: 4, y: 0, radius: rb } });
const loopOf = (A, B, crossed = false) => beltLoop({ A, B, runs: beltRuns(A, B, [], crossed, 0) }, crossed);

test('the loop goes once round both wheels and closes', () => {
  const { A, B } = wheels(); const loop = loopOf(A, B);
  near(loop.length, 8 + Math.PI, 0.02); assert.deepEqual(loop.pts[0], loop.pts.at(-1));
  assert.ok(Math.min(...loop.pts.map((p) => p[0])) < -0.49 && Math.max(...loop.pts.map((p) => p[0])) > 4.49, 'round the far side of each');
  for (const crossed of [false, true]) { const l = loopOf(A, { ...B, radius: 0.25 }, crossed); for (let i = 1; i < l.pts.length; i++) { const [x, y] = l.pts[i]; const d = Math.min(Math.abs(Math.hypot(x, y) - 0.5), Math.abs(Math.hypot(x - 4, y) - 0.25)); if (x < -0.05 || x > 4.05) assert.ok(d < 0.02, `on a rim at ${x},${y}`); } assert.ok(Math.max(...l.pts.map((p) => p[0])) > 4.2); }
  near(loopOf(A, B, true).length, 2 * Math.sqrt(15) + 2 * 0.5 * (2 * Math.PI - 2 * Math.acos(0.25)), 0.03);
});

test('marks travel with the rim of the wheel, and keep their numbers', () => {
  const { A, B } = wheels(); const loop = loopOf(A, B);
  const at = (angle) => alongLoop(loop, 0.5, beltTravel(angle, A.radius), 3);
  const before = at(0); const top = before.find((q) => q.y > 0.4 && q.x > 1 && q.x < 3); const bottom = before.find((q) => q.y < -0.4 && q.x > 1 && q.x < 3);
  const after = at(0.1); const same = (m) => after.find((q) => q.n === m.n);
  near(same(top).x - top.x, -0.05, 1e-6, 'anticlockwise: the top runs left'); near(same(bottom).x - bottom.x, 0.05, 1e-6, 'and the bottom right');
  assert.equal(before.length % 3, 0, 'every third mark comes round evenly'); assert.equal(new Set(after.map((q) => q.n)).size, after.length);
  const far = at(40); assert.equal(far.length, before.length); for (const q of far) assert.ok(Number.isFinite(q.x + q.y + q.ux));
});

test('every ready-made belt is a valid look, and the look is saved', () => {
  const t = bench(); const a = t.add('pulley', -2, 3); const b = t.add('pulley', 2, 3);
  for (const [id, , look] of BELT_PRESETS) { for (const [k, v] of Object.entries(look)) assert.ok(LINKS.belt.props.some((d) => d.k === k), `${id}.${k}`); t.doc.links = []; const l = t.join('belt', a, 'wheel', b, 'wheel', { p: look }); for (const [k, v] of Object.entries(look)) assert.equal(l.p[k], v, `${id}.${k}`); assert.deepEqual(cleanDoc(JSON.parse(JSON.stringify(t.doc))).links[0].p, l.p); }
});

test('an old chain belt is still a chain, and new belts can take a chosen look', () => {
  const t = bench(); const a = t.add('pulley', -2, 3); const b = t.add('pulley', 2, 3); const c = t.add('pulley', 4, 3);
  t.join('belt', a, 'wheel', b, 'wheel');
  const old = cleanDoc({ ...t.doc, styles: undefined, links: [{ ...t.doc.links[0], p: { chain: true } }] }); assert.equal(old.links[0].p.style, 'chain');
  t.doc.styles.belt = { style: 'vee', thick: 2, color: '#2b67e8' }; const next = t.join('belt', b, 'wheel', c, 'wheel', { p: { thick: 0.8 } });
  assert.deepEqual([next.p.style, next.p.thick, next.p.color, next.p.crossed], ['vee', 2, '#2b67e8', false]);
  assert.deepEqual(cleanDoc(JSON.parse(JSON.stringify(t.doc))).styles.belt, t.doc.styles.belt);
});
