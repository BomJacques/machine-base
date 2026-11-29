// The core: bodies, contacts, turning trains, ropes, rods and springs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bench, run, body, near } from './helpers.mjs';
import { ropeGeometry, massOf, box, circle } from '../src/geom.js';
import { collide } from '../src/collide.js';
import { dominoRow } from '../src/doc.js';

test('mass and turning weight of a box and a disc', () => {
  const b = massOf([box(0, 0, 2, 1)], 3); near(b.m, 6, 1e-9); near(b.I, (6 * 5) / 12, 1e-9);
  const c = massOf([circle(1, 0, 0.5)], 2); near(c.m, Math.PI / 2, 1e-9); near(c.cx, 1, 1e-9); near(c.I, c.m * (0.125 + 1), 1e-9);
});

test('overlaps are found with the normal pointing from the second shape to the first', () => {
  const floor = { v: box(0, -0.5, 10, 1).v };
  const [c] = collide({ x: 0, y: 0.15, r: 0.2 }, floor); near(c.ny, 1, 1e-9); near(c.ay, -0.05, 1e-9); near(c.by, 0, 1e-9);
  const two = collide({ v: box(0, 0.24, 0.5, 0.5).v }, floor); assert.equal(two.length, 2, 'a flat box rests on two points');
  for (const k of two) { near(k.ny, 1, 1e-9); near(k.by - k.ay, 0.01, 1e-9); }
  assert.equal(collide({ x: 0, y: 2, r: 0.2 }, floor).length, 0);
});

test('a rope over a pulley is measured round the rim', () => {
  const g = ropeGeometry([{ x: -1, y: 0, r: 0, s: 0 }, { x: 0, y: 2, r: 1, s: -1 }, { x: 1, y: 0, r: 0, s: 0 }]);
  near(g.length, 2 + 2 + Math.PI, 1e-6, 'two straight sides and half way round');
});

test('a dropped ball lands and rests on the floor, and crates stack without creeping', () => {
  const t = bench(); const ball = t.add('ball', -2, 2, { radius: 0.2 });
  const stack = [0.25, 0.76, 1.27].map((y) => t.add('box', 2, y));
  const sim = run(t.sim(), 6);
  near(body(sim, ball).y, 0.2, 0.004);
  stack.forEach((q, i) => { near(body(sim, q).x, 2, 0.02, 'x'); near(body(sim, q).y, 0.25 + i * 0.5, 0.012, 'y'); near(body(sim, q).a, 0, 0.01, 'tilt'); });
});

test('rubber bounces higher than wood', () => {
  const t = bench(); const rubber = t.add('ball', -2, 3, { material: 'rubber' }); const wood = t.add('ball', 2, 3, { material: 'wood' });
  const sim = t.sim(); const peak = [0, 0]; let landed = false;
  for (let i = 0; i < 150; i++) { sim.step(1 / 60); if (body(sim, wood).y < 0.25) landed = true; if (landed) { peak[0] = Math.max(peak[0], body(sim, rubber).y); peak[1] = Math.max(peak[1], body(sim, wood).y); } }
  assert.ok(peak[0] > 1.4 && peak[0] > peak[1] * 2, `rubber ${peak[0]}, wood ${peak[1]}`);
});

test('meshed cogs turn opposite ways in the ratio of their teeth', () => {
  const t = bench(); const motor = t.add('motor', -3, 3, { teeth: 12, speed: 30 }); const cog = t.add('cog', -3 + 36 * 0.03, 3, { teeth: 24 });
  const sim = t.sim(); assert.equal(sim.meshes.length, 1); run(sim, 4);
  near(body(sim, motor).a, 4 * Math.PI, 0.1); near(body(sim, cog).a, -body(sim, motor).a / 2, 1e-9);
});

test('cogs on one shaft turn together; a belt carries the turn, and a crossed belt reverses it', () => {
  const t = bench(); const motor = t.add('motor', -4, 3, { speed: 20 }); const shaft = t.add('cog', -4, 3, { teeth: 30 });
  const open = t.add('pulley', 0, 3, { radius: 0.72 }); const crossed = t.add('pulley', 3, 3, { radius: 0.36 });
  t.join('belt', motor, 'wheel', open, 'wheel'); t.join('belt', motor, 'wheel', crossed, 'wheel', { p: { crossed: true } });
  const sim = run(t.sim(), 2); const a = body(sim, motor).a; assert.ok(a > 3);
  near(body(sim, shaft).a, a, 1e-9); near(body(sim, open).a, a * 0.5, 1e-9); near(body(sim, crossed).a, -a, 1e-9);
});

test('three cogs meshed in a ring jam, and nothing turns', () => {
  const t = bench(); const d = 32 * 0.03;
  const a = t.add('motor', 0, 3, { teeth: 16 }); t.add('cog', d, 3, { teeth: 16 }); t.add('cog', d / 2, 3 + (d * Math.sqrt(3)) / 2, { teeth: 16 });
  const sim = t.sim(); assert.equal(sim.jammed.size, 3); run(sim, 1); near(body(sim, a).a, 0, 1e-9);
});

test('a heavy weight over a pulley hauls up a lighter one, keeping the rope’s length', () => {
  const t = bench(); const pulley = t.add('pulley', 0, 5, { radius: 0.3 });
  const heavy = t.add('weight', -0.3, 3, { mass: 6 }); const light = t.add('weight', 0.3, 2, { mass: 3 });
  const link = t.join('rope', heavy, 'hook', light, 'hook', { via: [pulley.id] });
  const sim = t.sim(); const rope = sim.links.find((l) => l.link.id === link.id); const L = sim.ropePath(rope).length;
  run(sim, 0.5);
  assert.ok(body(sim, heavy).y < 2.7 && body(sim, light).y > 2.3, `${body(sim, heavy).y} ${body(sim, light).y}`);
  near(sim.ropePath(rope).length, L, 0.02); assert.ok(Math.abs(body(sim, pulley).spin) > 0.5, 'the pulley rolls');
});

test('a motor winds a rope in; a weak one stalls under a heavy load', () => {
  const lift = (power, mass) => { const t = bench(); const m = t.add('motor', 0, 4, { teeth: 10, speed: 30, power }); const w = t.add('weight', 0.3, 1, { mass }); t.join('rope', m, 'wheel', w, 'hook'); const sim = run(t.sim(), 1.5); return body(sim, w).y; };
  assert.ok(lift(90, 3) > 2, 'strong enough');
  assert.ok(lift(2, 30) < 1.05, 'too weak');
});

test('a spring holds a weight where its pull matches the weight', () => {
  const t = bench(); const peg = t.add('peg', 0, 6); const w = t.add('weight', 0, 4, { mass: 2 });
  t.join('spring', peg, 'peg', w, 'hook', { p: { stiff: 40 } });
  const sim = t.sim(); const l = sim.links[0]; const L0 = l.L; run(sim, 12);
  const at = sim.portWorld(l.link.b); near(6 - at[1] - L0, (2 * 12) / 40, 0.05, 'stretch');
});

test('a rod from a crank drives a rail block to and fro and keeps its length', () => {
  const t = bench(); const crank = t.add('motor', 0, 3, { teeth: 20, speed: 30, pin: 0.6 }); const ram = t.add('slider', 1.4, 3, { travel: 1.2, start: 0.5 });
  const link = t.join('rod', crank, 'pin', ram, 'head');
  assert.ok(ram.p.travel > 1.2, 'the rail was lengthened to fit');
  const sim = t.sim(); const rod = sim.links.find((q) => q.link.id === link.id); let lo = 9; let hi = -9; let worst = 0;
  for (let i = 0; i < 240; i++) { sim.step(1 / 60); const x = body(sim, ram).x; lo = Math.min(lo, x); hi = Math.max(hi, x); const a = sim.portWorld(link.a); const b = sim.portWorld(link.b); worst = Math.max(worst, Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - rod.L)); }
  near(hi - lo, 0.72, 0.06, 'twice the throw'); assert.ok(worst < 0.03, `rod stretched ${worst}`);
});

test('a cam lifts the follower resting on it, once a turn', () => {
  const t = bench(); t.add('cam', 0, 1, { radius: 0.35, lift: 0.3 }); t.add('motor', 0, 1, { teeth: 8, speed: 30 });
  const f = t.add('slider', 0, 1.4, { travel: 1.2, w: 0.2, h: 0.6, start: 0.5 }, 90);
  const sim = t.sim(); let lo = 9; let hi = -9; for (let i = 0; i < 240; i++) { sim.step(1 / 60); if (i > 60) { lo = Math.min(lo, body(sim, f).y); hi = Math.max(hi, body(sim, f).y); } }
  near(lo, 1.45, 0.06, 'on the round'); near(hi, 1.75, 0.08, 'on the nose');
});

test('a row of dominoes goes over one after another', () => {
  const t = bench(); const row = dominoRow(t.doc, -2, 0, 10, 0.7, 0.42);
  const push = t.add('ball', -3, 0.2, { radius: 0.2, material: 'steel' });
  const sim = t.sim(); body(sim, push).vx = 3; run(sim, 5);
  for (const d of row) assert.ok(body(sim, d).a < -0.9, `fell: ${body(sim, d).a}`);
});

test('a conveyor carries a crate along, under its own motor or belted to a wheel', () => {
  const own = bench(); own.add('conveyor', 0, 1, { length: 4, speed: 1 }); const a = own.add('box', -1.5, 1.45, { w: 0.4, h: 0.4 });
  const s1 = run(own.sim(), 1.5); near(body(s1, a).x, -0.1, 0.25);
  const t = bench(); const belt = t.add('conveyor', 0, 1, { length: 4, motor: false }); const m = t.add('motor', -4, 3, { speed: -40 }); const b = t.add('box', -1.5, 1.45, { w: 0.4, h: 0.4 });
  t.join('belt', m, 'wheel', belt, 'wheel'); const s2 = run(t.sim(), 1.5); assert.ok(body(s2, b).x > -0.6, `carried: ${body(s2, b).x}`);
});

test('turning Solid off lets things pass through any part', async () => {
  const { PARTS } = await import('../src/parts.js');
  for (const [type, def] of Object.entries(PARTS)) {
    if (!def.props.some((d) => d.k === 'solid')) continue;
    for (const solid of [true, false]) { const t = bench(); const q = t.add(type, 0, 3, { solid }); const sim = t.sim(); for (const [key, b] of Object.entries(sim.parts.get(q.id).bodies)) if (key !== 'roller' && !key.startsWith('ball') && !key.startsWith('item')) assert.equal(b.solid, solid, `${type} ${key}`); }
  }
});

test('the same machine runs the same way twice', () => {
  const t = bench(); dominoRow(t.doc, -2, 0, 5); t.add('ball', -2.4, 2, { material: 'steel' }); t.add('paddle', 2, 2); t.add('ball', 2.5, 4);
  const a = run(t.sim(), 3).snapshot(); const b = run(t.sim(), 3).snapshot(); assert.deepEqual(a, b);
});

test('every part at once, thrown together, stays finite and inside the world', async () => {
  const { PART_TYPES } = await import('../src/parts.js');
  const t = bench(); PART_TYPES.forEach((type, i) => t.add(type, -4 + (i % 8) * 1.1, 1 + Math.floor(i / 8) * 0.8, {}, (i * 37) % 90));
  const sim = run(t.sim(), 6);
  for (const b of sim.bodies) assert.ok(Number.isFinite(b.x + b.y + b.a), b.id);
  for (const b of sim.bodies) if (b.active && b.dof === 'free') assert.ok(Math.abs(b.x) < 11 && b.y > -3 && b.y < 30, `${b.id} at ${b.x}, ${b.y}`);
});
