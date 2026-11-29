// The shape of connections: routes, bends, pins and how they are kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, run, body, near } from './helpers.mjs';
import { routePoints, beltRuns, snapPin } from '../src/route.js';
import { cleanDoc, copyParts, pasteParts } from '../src/doc.js';

const through = (pts, q, tol = 0.03) => pts.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol);
const level = (pts) => pts.slice(1).every((p, i) => Math.abs(p[0] - pts[i][0]) < 1e-6 || Math.abs(p[1] - pts[i][1]) < 1e-6);

test('a route starts and ends on its ports and goes through every pin', () => {
  const pins = [[1, 2], [3, 2.5]];
  for (const route of ['curve', 'straight', 'square']) {
    const pts = routePoints([0, 0], pins, [4, 0], { route, bend: 0 });
    assert.deepEqual(pts[0], [0, 0]); assert.deepEqual(pts.at(-1), [4, 0]); for (const p of pins) assert.ok(through(pts, p), `${route} through ${p}`);
  }
});

test('bendiness: none is straight, more sags a pipe further and rounds corners', () => {
  const low = (bend) => Math.min(...routePoints([0, 1], [], [4, 1], { bend }).map((p) => p[1]));
  near(low(0), 1, 1e-9); assert.ok(low(0.5) < 0.7 && low(1) < low(0.5));
  assert.ok(level(routePoints([0, 0], [[1, 2]], [3, 1], { route: 'square', bend: 0 })), 'square runs are level or upright');
  const sharp = routePoints([0, 0], [[2, 0]], [2, 2], { route: 'straight', bend: 0 }); const round = routePoints([0, 0], [[2, 0]], [2, 2], { route: 'straight', bend: 1 });
  assert.ok(through(sharp, [2, 0]) && !through(round, [2, 0], 0.1));
});

test('a belt’s pins lead the run on their own side', () => {
  const [one, two] = beltRuns({ x: 0, y: 0, radius: 0.3 }, { x: 4, y: 0, radius: 0.3 }, [[2, 1], [2, -1.5]], false, 0);
  assert.ok(through(one.pts, [2, 1]) && !through(one.pts, [2, -1.5])); assert.ok(through(two.pts, [2, -1.5]));
});

test('a dragged pin lines up with its neighbours, or takes the grid', () => {
  assert.deepEqual(snapPin([1.05, 2.5], [[1, 0], [3, 3]]), [1, 2.5]); assert.deepEqual(snapPin([2.05, 2.95], [[1, 0], [3, 3]]), [2.05, 3]); assert.deepEqual(snapPin([2.13, 1.4], [[0, 0]], 0.25), [2.25, 1.5]);
});

test('pins and looks are saved, copied along with their parts, and only on things that can bend', () => {
  const t = bench(); const a = t.add('tank', -3, 2); const b = t.add('piston', 2, 2); const m = t.add('motor', 0, 4, { pin: 0.5 }); const s = t.add('slider', 2, 4);
  const pipe = t.join('pipe', a, 'b', b, 'a', { pins: [[-1, 3], [0, 3]], p: { thick: 2, bend: 0.2, route: 'square', color: '#2b67e8' } }); const rod = t.join('rod', m, 'pin', s, 'head', { pins: [[1, 5]], p: { thick: 9 } });
  assert.equal(pipe.pins.length, 2); assert.equal(rod.pins.length, 0); assert.equal(rod.p.thick, 3);
  const back = cleanDoc(JSON.parse(JSON.stringify(t.doc))); assert.deepEqual(back.links[0], pipe);
  pasteParts(t.doc, copyParts(t.doc, [a.id, b.id]), 1, 1); assert.deepEqual(t.doc.links.at(-1).pins, [[0, 4], [1, 4]]); assert.equal(t.doc.links.at(-1).p.color, '#2b67e8');
  const bad = cleanDoc({ ...t.doc, links: [{ ...pipe, pins: [['x', 1], [1, 1e9], 7], p: { route: 'wiggle', color: 'red' } }] }); assert.deepEqual(bad.links[0].pins, [[1, 100]]); assert.equal(bad.links[0].p.route, 'curve'); assert.equal(bad.links[0].p.color, null);
});

test('a rope is really led through its pins, pulleys and all', () => {
  const t = bench(); const wheel = t.add('pulley', 1, 5, { radius: 0.3 }); const heavy = t.add('weight', -2, 2, { mass: 6 }); const light = t.add('weight', 1.3, 2, { mass: 2 });
  const link = t.join('rope', heavy, 'hook', light, 'hook', { via: [wheel.id], pins: [[-2, 5.3, 0]] });
  const sim = t.sim(); const rope = sim.links.find((l) => l.link.id === link.id); const g = sim.ropePath(rope); assert.equal(g.segs.length, 3); near(g.segs[0].bx, -2, 1e-6); near(g.segs[0].by, 5.3, 1e-6);
  const L = g.length; run(sim, 0.6); near(sim.ropePath(rope).length, L, 0.03); assert.ok(body(sim, light).y > 2.2, 'the heavy one, hanging from the pin, hauls the light one up'); near(body(sim, heavy).x, -2, 0.15);
});

test('a curve between two level pins stays level', () => {
  const pts = routePoints([0, 0], [[1, 2], [3, 2]], [4, 0], { bend: 1 });
  const middle = pts.filter((p) => p[0] > 1.2 && p[0] < 2.8); assert.ok(middle.length > 3 && middle.every((p) => Math.abs(p[1] - 2) < 1e-6));
  assert.ok(pts.every((p) => p[1] <= 2 + 1e-6), 'never past a pin');
});

test('a pulley turns the way its rope is going', () => {
  const t = bench(); const wheel = t.add('pulley', 0, 5, { radius: 0.3 }); const heavy = t.add('weight', -0.3, 3, { mass: 6 }); const light = t.add('weight', 0.3, 2, { mass: 3 });
  t.join('rope', heavy, 'hook', light, 'hook', { via: [wheel.id] }); const sim = run(t.sim(), 0.5);
  assert.ok(body(sim, heavy).y < 2.8, 'the left one goes down'); assert.ok(body(sim, wheel).spin > 0.5, `so the wheel turns anticlockwise: ${body(sim, wheel).spin}`);
});
