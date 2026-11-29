// The catalogue of machine parts: what each one is made of, what can be set on it, and the places connections plug in.
// make(p) describes a part in its own frame (origin at the part's position, x along its angle):
//   bodies: [{ key, dof: 'static' | 'free' | 'pin' | 'slide' | 'kin', x, y, shapes, density, solid, ... }]
//   ports:  [{ name, kind: 'wheel' | 'point' | 'air' | 'out' | 'in', body, x, y, label }]  (x, y in that body's frame)
//   air:    [{ name, V }]  pockets of compressed air
//   sensor: { shapes }    a region that notices things touching it
import { APPLIANCES } from './appliances.js';
import { circle, box, poly, convexHull, TAU, rad } from './geom.js';
import { MODULES } from './modules.js';
import { MECHANISMS } from './mechanisms.js';
import { DECOR } from './cozy.js';
import { OBJECTS, CUTTERS } from './items.js';

export const MODULE = 0.03; // pitch radius of a cog is teeth times this

const num = (k, label, def, min, max, step = 0.01, unit = '', help = '') => ({ k, label, kind: 'num', def, min, max, step, unit, help });
const flag = (k, label, def, help = '') => ({ k, label, kind: 'bool', def, help });
const pick = (k, label, def, options, help = '') => ({ k, label, kind: 'enum', def, options, help });
const solid = (def) => flag('solid', 'Solid', def, 'Loose things and levers bump into it. Turn it off to stand it behind the action.');
const WHEN = pick('when', 'When wired', 'on', [['on', 'Runs while on'], ['off', 'Stops while on'], ['toggle', 'Each pulse flips'], ['latch', 'Stays once triggered']], 'How it answers the wire plugged into it.');
const HELD = flag('held', 'Held until triggered', false, 'It hangs where you put it until a wire switches on (or you tap it while running).');

export const GROUPS = [['mpower', 'Engine modules: power'], ['mdrive', 'Engine modules: drive'], ['mair', 'Engine modules: air and steam'], ['mstuff', 'Engine modules: material'], ['mwork', 'Engine modules: workshop'], ['mech', 'Classic mechanisms'], ['nature', 'Natural power'], ['elec', 'Electricity'], ['drive', 'Loose cogs and drive'], ['linkage', 'Loose levers and rails'], ['air', 'Loose pneumatics']];
/** Where things come from and what slices them. */
export const ITEM_GROUPS = [['emit', 'Emitters and controls'], ['cut', 'Cutting machines']];
/** Things that keep you company. */
export const DECOR_GROUPS = [['decor', 'Company and decor']];
/** The chain-reaction toys, kept to one side. */
export const EXTRA_GROUPS = [['track', 'Track and structure'], ['loose', 'Loose things'], ['signal', 'Triggers and signals']];

export const MATERIALS = { steel: { density: 6, rest: 0.35, fric: 0.35 }, wood: { density: 1.6, rest: 0.3, fric: 0.55 }, rubber: { density: 1.2, rest: 0.8, fric: 0.9 }, cork: { density: 0.5, rest: 0.45, fric: 0.7 } };
const MATERIAL = pick('material', 'Made of', 'wood', [['steel', 'Steel'], ['wood', 'Wood'], ['rubber', 'Rubber'], ['cork', 'Cork']]);

const body = (key, dof, shapes, more = {}) => ({ key, dof, x: 0, y: 0, shapes, density: 2, fric: 0.5, rest: 0.2, solid: true, ...more });
const port = (name, kind, x, y, b = 'main', label = name) => ({ name, kind, x, y, body: b, label });

/** A wheel on a fixed axle: cogs, motors, pulleys, crank wheels. */
function wheel(p, r, extra = {}) {
  const pin = p.pin || 0;
  const ports = [port('wheel', 'wheel', 0, 0, 'main', 'axle')];
  if (pin > 0) ports.push(port('pin', 'point', pin * r, 0, 'main', 'crank pin'));
  return { bodies: [body('main', 'pin', [circle(0, 0, r)], { radius: r, solid: p.solid, damping: 0.12, fric: 0.6, ...extra })], ports, air: [] };
}

export const PARTS = {
  // ---- cogs and drive ----
  cog: {
    label: 'Cog', group: 'drive', hint: 'Set two cogs so their teeth touch and they mesh. Set one on another’s centre and they share a shaft.',
    props: [num('teeth', 'Teeth', 16, 8, 48, 1), num('pin', 'Crank pin', 0, 0, 0.9, 0.05, '', 'How far out a pin sits for a rod or rope. 0 is none.'), solid(false)],
    make: (p) => wheel(p, p.teeth * MODULE, { teeth: p.teeth }),
  },
  motor: {
    label: 'Motor', group: 'drive', hint: 'A driven cog. It turns whatever meshes with it or is belted to it.',
    props: [num('speed', 'Speed', 30, -150, 150, 1, 'rpm', 'Below zero turns it clockwise.'), num('power', 'Power', 40, 1, 100, 1, '', 'How hard it can twist. A weak motor stalls.'), num('teeth', 'Teeth', 12, 8, 32, 1), num('pin', 'Crank pin', 0, 0, 0.9, 0.05), WHEN, solid(false)],
    make: (p) => { const m = wheel(p, p.teeth * MODULE, { teeth: p.teeth }); m.ports.push(port('in', 'in', 0, -(p.teeth * MODULE) - 0.14, null, 'switch')); return m; },
  },
  pulley: {
    label: 'Pulley', group: 'drive', hint: 'For belts and ropes.',
    props: [num('radius', 'Radius', 0.35, 0.12, 1.2), num('pin', 'Crank pin', 0, 0, 0.9, 0.05), solid(false)],
    make: (p) => wheel(p, p.radius, { density: 1.2 }),
  },
  crank: {
    label: 'Crank wheel', group: 'drive', hint: 'A wheel with an off-centre pin: join a rod from the pin to a lever, rail block or piston head.',
    props: [num('radius', 'Radius', 0.45, 0.2, 1.2), num('pin', 'Crank pin', 0.7, 0.1, 0.9, 0.05), solid(false)],
    make: (p) => wheel(p, p.radius, { density: 1.6 }),
  },
  cam: {
    label: 'Cam', group: 'drive', hint: 'An egg-shaped wheel that lifts whatever rests on it.',
    props: [num('radius', 'Radius', 0.35, 0.15, 0.9), num('lift', 'Lift', 0.3, 0.05, 0.9), solid(true)],
    make(p) {
      const tip = p.radius * 0.45; const far = p.radius + p.lift - tip; const pts = [];
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; pts.push([Math.cos(a) * p.radius, Math.sin(a) * p.radius], [far + Math.cos(a) * tip, Math.sin(a) * tip]); }
      return { bodies: [body('main', 'pin', [poly(convexHull(pts))], { radius: p.radius * 0.5, solid: p.solid, damping: 0.2, balanced: true })], ports: [port('wheel', 'wheel', 0, 0, 'main', 'axle')], air: [] };
    },
  },
  paddle: {
    label: 'Paddle wheel', group: 'drive', hint: 'Spinning arms that bat things about, or are turned by what lands on them.',
    props: [num('arms', 'Arms', 4, 2, 8, 1), num('length', 'Arm length', 0.8, 0.3, 2), num('width', 'Arm width', 0.1, 0.05, 0.3), solid(true)],
    make(p) {
      const shapes = [circle(0, 0, 0.14)];
      for (let i = 0; i < p.arms; i++) { const a = (i / p.arms) * TAU; shapes.push(box(Math.cos(a) * p.length / 2, Math.sin(a) * p.length / 2, p.length, p.width, a)); }
      return { bodies: [body('main', 'pin', shapes, { radius: 0.2, density: 1, solid: p.solid, damping: 0.25, balanced: true })], ports: [port('wheel', 'wheel', 0, 0, 'main', 'axle')], air: [] };
    },
  },
  // ---- levers and rails ----
  lever: {
    label: 'Lever', group: 'linkage', hint: 'A beam on a pivot: a seesaw, a flap, a tipper.',
    props: [num('length', 'Length', 2.4, 0.5, 6, 0.05), num('pivot', 'Pivot along it', 0.5, 0, 1, 0.01), num('thick', 'Thickness', 0.12, 0.06, 0.4), num('density', 'Weight', 1.2, 0.2, 8, 0.1), num('swing', 'Swing each way', 30, 0, 180, 1, '°', '180 swings freely.'), solid(true)],
    make(p) {
      const l = -p.pivot * p.length; const r = (1 - p.pivot) * p.length;
      const lim = p.swing >= 180 ? null : [-rad(p.swing), rad(p.swing)];
      return { bodies: [body('main', 'pin', [box((l + r) / 2, 0, p.length, p.thick)], { density: p.density, limit: lim, solid: p.solid, damping: 0.4 })], ports: [port('left', 'point', l, 0), port('right', 'point', r, 0), port('middle', 'point', (l + r) / 2, 0)], air: [] };
    },
  },
  hammer: {
    label: 'Swing hammer', group: 'track', hint: 'A weight on an arm. Turn the part to cock it, then let a trigger release it.',
    props: [num('length', 'Arm', 1.4, 0.4, 3.5, 0.05), num('head', 'Head size', 0.4, 0.15, 1), num('density', 'Head weight', 4, 0.5, 12, 0.1), HELD, solid(true)],
    make(p) {
      const m = { bodies: [body('main', 'pin', [box(0, -p.length / 2, 0.07, p.length), box(0, -p.length, p.head, p.head * 0.7)], { density: p.density, solid: p.solid, damping: 0.08 })], ports: [port('head', 'point', 0, -p.length)], air: [] };
      if (p.held) m.ports.push(port('in', 'in', 0, 0.22, null, 'release'));
      return m;
    },
  },
  slider: {
    label: 'Rail block', group: 'linkage', hint: 'A block that slides along a straight rail: a punch, a cam follower, a carriage. Turn it to aim the rail.',
    props: [num('travel', 'Travel', 1.2, 0.2, 5, 0.05), num('start', 'Starts at', 0.5, 0, 1, 0.01, '', 'Where along the rail the block begins. Halfway leaves room for a crank to push both ways.'), num('w', 'Block length', 0.35, 0.1, 2), num('h', 'Block height', 0.5, 0.1, 2), num('spring', 'Return spring', 0, 0, 100, 1, '', 'Pulls it back to the start of the rail.'), solid(true)],
    make: (p) => ({ bodies: [body('main', 'slide', [box(0, 0, p.w, p.h)], { travel: p.travel, s0: p.start * p.travel, spring: p.spring, density: 2, solid: p.solid })], ports: [port('head', 'point', 0, 0)], air: [] }),
  },
  // ---- pneumatics ----
  compressor: {
    label: 'Compressor', group: 'air', hint: 'Pumps air into the pipes joined to it.',
    props: [num('rate', 'Pumping rate', 1.5, 0.1, 6, 0.1), num('max', 'Top pressure', 4, 1.5, 8, 0.1, 'bar'), WHEN, solid(true)],
    make: () => ({ bodies: [body('main', 'static', [box(0, 0, 0.9, 0.6)])], ports: [port('a', 'air', 0.55, 0.05, null, 'air out'), port('in', 'in', 0, 0.44, null, 'switch')], air: [{ name: 'a', V: 0.12 }] }),
  },
  tank: {
    label: 'Air tank', group: 'air', hint: 'Stores pressure so it can be let out all at once.',
    props: [num('size', 'Size', 1, 0.4, 3, 0.05), num('charge', 'Starts at', 1, 1, 6, 0.1, 'bar'), solid(true)],
    make: (p) => { const w = 1.1 * Math.sqrt(p.size); const h = 0.55 * Math.sqrt(p.size); return { bodies: [body('main', 'static', [box(0, 0, w - h, h), circle(-(w - h) / 2, 0, h / 2), circle((w - h) / 2, 0, h / 2)], { w, h })], ports: [port('a', 'air', -w / 2 - 0.08, 0, null, 'air'), port('b', 'air', w / 2 + 0.08, 0, null, 'air')], air: [{ name: 'a', V: p.size, P: p.charge }], alias: { b: 'a' } }; },
  },
  valve: {
    label: 'Valve', group: 'air', hint: 'Open lets air through from IN to OUT. Shut, it vents the OUT side so pistons come back.',
    props: [flag('open', 'Open when unwired', false), WHEN, solid(false)],
    make: () => ({ bodies: [body('main', 'static', [box(0, 0, 0.46, 0.34)])], ports: [port('in_', 'air', -0.35, 0, null, 'air in'), port('out_', 'air', 0.35, 0, null, 'air out'), port('in', 'in', 0, 0.38, null, 'switch')], air: [{ name: 'in_', V: 0.06 }, { name: 'out_', V: 0.06 }] }),
  },
  piston: {
    label: 'Piston', group: 'air', hint: 'Air pushes the head out; a spring brings it home. Turn it to aim.',
    props: [num('travel', 'Stroke', 0.8, 0.2, 2.5, 0.05), num('bore', 'Bore', 0.4, 0.2, 1, 0.02), num('head', 'Head height', 0.5, 0.1, 2, 0.05), num('spring', 'Return spring', 12, 0, 60, 1), solid(true)],
    make(p) {
      const L = p.travel + 0.25;
      return {
        bodies: [body('case', 'static', [box(-L / 2, 0, L, p.bore)], { solid: p.solid }), body('main', 'slide', [box(0, 0, 0.12, p.head)], { x: 0.12, travel: p.travel, s0: 0, spring: 0, density: 4, solid: p.solid, length: L })],
        ports: [port('a', 'air', -L - 0.08, 0, null, 'air'), port('tip', 'point', 0, 0, 'main', 'piston head')], air: [{ name: 'a', V: 0.06 }],
      };
    },
  },
  bellows: {
    label: 'Bellows', group: 'air', hint: 'Press the top plate down, with a weight, a cam or a rod, and it blows air into its pipe.',
    props: [num('width', 'Width', 0.8, 0.4, 2, 0.05), num('height', 'Height', 0.6, 0.3, 1.5, 0.05), num('spring', 'Spring', 14, 2, 60, 1), solid(true)],
    make: (p) => ({
      bodies: [body('base', 'static', [box(0, 0.04, p.width, 0.08)], { solid: p.solid }), body('main', 'slide', [box(0, 0, p.width, 0.1)], { y: p.height, axis: -Math.PI / 2, travel: p.height * 0.75, s0: 0, spring: 0, density: 1.5, solid: p.solid, drop: p.height })],
      ports: [port('a', 'air', p.width / 2 + 0.1, 0.06, null, 'air out'), port('plate', 'point', 0, 0, 'main', 'top plate')], air: [{ name: 'a', V: p.width * p.height * 0.8 }],
    }),
  },
  nozzle: {
    label: 'Air jet', group: 'air', hint: 'Blows a gust along its length when it has pressure.',
    props: [num('force', 'Gust', 6, 1, 30, 0.5), num('reach', 'Reach', 2, 0.5, 6, 0.1), solid(false)],
    make: () => ({ bodies: [body('main', 'static', [poly([[-0.3, -0.16], [0.12, -0.08], [0.12, 0.08], [-0.3, 0.16]])])], ports: [port('a', 'air', -0.42, 0, null, 'air')], air: [{ name: 'a', V: 0.08 }] }),
  },
  whistle: {
    label: 'Whistle', group: 'air', hint: 'Shrieks and steams when pressure reaches it.',
    props: [num('pitch', 'Pitch', 700, 200, 1800, 10, 'Hz'), solid(false)],
    make: () => ({ bodies: [body('main', 'static', [box(0, 0.05, 0.24, 0.5)])], ports: [port('a', 'air', 0, -0.34, null, 'air')], air: [{ name: 'a', V: 0.08 }] }),
  },
  gauge: {
    label: 'Gauge', group: 'air', hint: 'Shows the pressure in the pipe.',
    props: [solid(false)],
    make: () => ({ bodies: [body('main', 'static', [circle(0, 0, 0.28)])], ports: [port('a', 'air', 0, -0.4, null, 'air')], air: [{ name: 'a', V: 0.04 }] }),
  },
  // ---- track and structure ----
  plank: {
    label: 'Ramp', group: 'track', hint: 'A fixed board. Turn it to make a slope.',
    props: [num('length', 'Length', 2.5, 0.3, 14, 0.05), num('thick', 'Thickness', 0.1, 0.05, 0.6), num('grip', 'Grip', 0.5, 0, 1.2, 0.05), num('bounce', 'Bounce', 0.2, 0, 1, 0.05), solid(true)],
    make: (p) => ({ bodies: [body('main', 'static', [box(0, 0, p.length, p.thick)], { fric: p.grip, rest: p.bounce, solid: p.solid })], ports: [port('left', 'point', -p.length / 2, 0), port('right', 'point', p.length / 2, 0)], air: [] }),
  },
  block: {
    label: 'Block', group: 'track', hint: 'A fixed box: a shelf, a stop, a plinth.',
    props: [num('w', 'Width', 0.8, 0.1, 8, 0.05), num('h', 'Height', 0.5, 0.1, 6, 0.05), solid(true)],
    make: (p) => ({ bodies: [body('main', 'static', [box(0, 0, p.w, p.h)], { solid: p.solid })], ports: [port('top', 'point', 0, p.h / 2)], air: [] }),
  },
  funnel: {
    label: 'Funnel', group: 'track', hint: 'Gathers falling things and drops them through the gap.',
    props: [num('top', 'Mouth', 1.4, 0.5, 4, 0.05), num('gap', 'Gap', 0.5, 0.15, 1.5, 0.05), num('height', 'Height', 0.8, 0.2, 2.5, 0.05), solid(true)],
    make(p) {
      const dx = (p.top - p.gap) / 2; const len = Math.hypot(dx, p.height); const a = Math.atan2(p.height, dx);
      return { bodies: [body('main', 'static', [box(-(p.gap + dx) / 2, 0, len, 0.08, -a), box((p.gap + dx) / 2, 0, len, 0.08, a)], { solid: p.solid, fric: 0.3 })], ports: [], air: [] };
    },
  },
  peg: {
    label: 'Peg', group: 'track', hint: 'A fixed pin. Tie ropes and springs to it, or lead a rope round it.',
    props: [num('radius', 'Radius', 0.1, 0.04, 0.6), num('bounce', 'Bounce', 0.3, 0, 1.2, 0.05), solid(true)],
    make: (p) => ({ bodies: [body('main', 'static', [circle(0, 0, p.radius)], { rest: p.bounce, radius: p.radius, solid: p.solid })], ports: [port('peg', 'point', 0, 0)], air: [] }),
  },
  gate: {
    label: 'Sliding gate', group: 'track', hint: 'A board that slides out of the way when its wire switches on.',
    props: [num('length', 'Length', 1, 0.3, 4, 0.05), num('thick', 'Thickness', 0.12, 0.06, 0.4), num('rate', 'Opening speed', 3, 0.3, 10, 0.1), WHEN, solid(true)],
    make: (p) => ({ bodies: [body('main', 'kin', [box(0, 0, p.length, p.thick)], { solid: p.solid, slideBy: p.length * 1.02 })], ports: [port('in', 'in', -p.length / 2 - 0.15, 0.2, null, 'switch')], air: [] }),
  },
  conveyor: {
    label: 'Conveyor', group: 'track', hint: 'Carries things along. It has its own motor, or belt a wheel to its end roller.',
    props: [num('length', 'Length', 3, 0.8, 10, 0.05), flag('motor', 'Own motor', true), num('speed', 'Belt speed', 1, -4, 4, 0.1, '', 'Below zero runs it leftwards.'), WHEN, solid(true)],
    make(p) {
      const R = 0.18; const half = p.length / 2;
      return {
        bodies: [body('main', 'static', [box(0, 0, p.length - 2 * R, 2 * R), circle(-half + R, 0, R), circle(half - R, 0, R)], { fric: 0.9, belt: true, solid: p.solid }), body('roller', 'pin', [circle(0, 0, R)], { x: -half + R, radius: R, solid: false, damping: 0.2 })],
        ports: [port('wheel', 'wheel', 0, 0, 'roller', 'end roller'), port('in', 'in', half - R, -0.35, null, 'switch')], air: [],
      };
    },
  },
  // ---- loose things ----
  ball: {
    label: 'Ball', group: 'loose', props: [num('radius', 'Radius', 0.18, 0.06, 0.8), MATERIAL, HELD],
    make(p) {
      const mt = MATERIALS[p.material];
      const m = { bodies: [body('main', 'free', [circle(0, 0, p.radius)], { ...mt })], ports: [port('centre', 'point', 0, 0)], air: [] };
      if (p.held) m.ports.push(port('in', 'in', 0, p.radius + 0.14, null, 'release'));
      return m;
    },
  },
  box: {
    label: 'Crate', group: 'loose', props: [num('w', 'Width', 0.5, 0.1, 3), num('h', 'Height', 0.5, 0.1, 3), MATERIAL, HELD],
    make(p) {
      const mt = MATERIALS[p.material];
      const m = { bodies: [body('main', 'free', [box(0, 0, p.w, p.h)], { ...mt })], ports: [port('hook', 'point', 0, p.h / 2, 'main', 'top'), port('centre', 'point', 0, 0)], air: [] };
      if (p.held) m.ports.push(port('in', 'in', p.w / 2 + 0.14, 0, null, 'release'));
      return m;
    },
  },
  domino: {
    label: 'Domino', group: 'loose', props: [num('height', 'Height', 0.7, 0.25, 2.5), HELD],
    make(p) {
      const w = p.height * 0.16;
      const m = { bodies: [body('main', 'free', [box(0, 0, w, p.height)], { density: 2.2, fric: 0.6, rest: 0.05 })], ports: [port('top', 'point', 0, p.height / 2)], air: [] };
      if (p.held) m.ports.push(port('in', 'in', 0.25, 0, null, 'release'));
      return m;
    },
  },
  weight: {
    label: 'Weight', group: 'loose', hint: 'Heavy, with a hook for a rope.', props: [num('mass', 'Weight', 4, 0.5, 40, 0.5, 'kg'), HELD],
    make(p) {
      const s = 0.2 + 0.1 * Math.cbrt(p.mass); const shape = poly([[-s, -s * 0.75], [s, -s * 0.75], [s * 0.6, s * 0.75], [-s * 0.6, s * 0.75]]);
      const area = (2 * s + 1.2 * s) / 2 * 1.5 * s;
      const m = { bodies: [body('main', 'free', [shape], { density: p.mass / area, fric: 0.6, rest: 0.1, size: s })], ports: [port('hook', 'point', 0, s * 0.75 + 0.05)], air: [] };
      if (p.held) m.ports.push(port('in', 'in', s + 0.14, 0, null, 'release'));
      return m;
    },
  },
  feeder: {
    label: 'Ball dropper', group: 'loose', hint: 'Drops a ball every so often, or once for each pulse on its wire. The balls stay where they land.',
    props: [num('interval', 'Every', 2, 0.15, 20, 0.05, 's', 'Used when nothing is wired to it.'), num('count', 'Keep up to', 40, 1, 150, 1), pick('full', 'When full', 'stop', [['stop', 'Stop'], ['reuse', 'Reuse the oldest']]), num('radius', 'Ball size', 0.16, 0.06, 0.4), MATERIAL, solid(false)],
    make(p) {
      const mt = MATERIALS[p.material]; const bodies = [body('main', 'static', [box(0, 0.42, 0.7, 0.4)], { solid: p.solid })];
      for (let i = 0; i < p.count; i++) bodies.push(body(`ball${i}`, 'free', [circle(0, 0, p.radius)], { ...mt, spawn: true, item: { type: 'ball', p: { material: p.material, radius: p.radius }, color: null } }));
      return { bodies, ports: [port('in', 'in', -0.5, 0.42, null, 'drop one')], air: [] };
    },
  },
  // ---- triggers and signals ----
  pad: {
    label: 'Pressure pad', group: 'signal', hint: 'Switches on while something rests on it.',
    props: [num('width', 'Width', 0.8, 0.2, 4, 0.05), solid(true)],
    make: (p) => ({ bodies: [body('main', 'static', [box(0, 0, p.width, 0.1)], { solid: p.solid })], ports: [port('out', 'out', p.width / 2 + 0.14, 0, null, 'signal')], air: [], sensor: { shapes: [box(0, 0.1, p.width * 0.94, 0.14)] } }),
  },
  button: {
    label: 'Bump button', group: 'signal', hint: 'Anything that knocks the red cap presses it. Turn it to face where the knock comes from.',
    props: [pick('mode', 'Acts as', 'latch', [['hold', 'On while touched'], ['toggle', 'Flips each knock'], ['latch', 'Stays on']]), solid(false)],
    make: () => ({ bodies: [body('main', 'static', [box(0, -0.05, 0.4, 0.14)])], ports: [port('out', 'out', 0, -0.28, null, 'signal')], air: [], sensor: { shapes: [circle(0, 0.12, 0.14)] } }),
  },
  sensor: {
    label: 'Light beam', group: 'signal', hint: 'Switches on while something breaks the beam.',
    props: [num('length', 'Beam length', 1.2, 0.3, 8, 0.05), solid(false)],
    make: (p) => ({ bodies: [body('main', 'static', [box(-p.length / 2 - 0.08, 0, 0.16, 0.2), box(p.length / 2 + 0.08, 0, 0.16, 0.2)])], ports: [port('out', 'out', -p.length / 2 - 0.08, -0.26, null, 'signal')], air: [], sensor: { shapes: [box(0, 0, p.length, 0.04)] } }),
  },
  timer: {
    label: 'Timer', group: 'signal', hint: 'Pulses on and off for ever.',
    props: [num('period', 'Every', 3, 0.4, 30, 0.1, 's'), num('duty', 'On for', 0.4, 0.05, 0.95, 0.05, '', 'The share of each round that it is on.'), WHEN, solid(false)],
    make: () => ({ bodies: [body('main', 'static', [circle(0, 0, 0.28)])], ports: [port('out', 'out', 0.42, 0, null, 'signal'), port('in', 'in', -0.42, 0, null, 'switch')], air: [] }),
  },
  lamp: {
    label: 'Lamp', group: 'signal', hint: 'Lights when its wire is on.',
    props: [pick('hue', 'Colour', 'amber', [['amber', 'Amber'], ['red', 'Red'], ['green', 'Green'], ['blue', 'Blue']]), WHEN, solid(false)],
    make: () => ({ bodies: [body('main', 'static', [circle(0, 0, 0.24)])], ports: [port('in', 'in', 0, -0.42, null, 'switch')], air: [] }),
  },
  bell: {
    label: 'Bell', group: 'signal', hint: 'Rings when something hits it or its wire switches on.',
    props: [num('pitch', 'Pitch', 880, 220, 2000, 10, 'Hz'), WHEN, solid(true)],
    make: () => ({ bodies: [body('main', 'static', [circle(0, 0, 0.26)], { rest: 0.5 })], ports: [port('in', 'in', 0, 0.44, null, 'switch'), port('out', 'out', 0, -0.4, null, 'signal')], air: [], sensor: { shapes: [circle(0, 0, 0.3)] } }),
  },
  label: {
    label: 'Sign', group: 'signal', hint: 'A painted notice. It does nothing at all.',
    props: [{ k: 'text', label: 'Words', kind: 'text', def: 'DO NOT TOUCH' }, num('size', 'Letter size', 0.28, 0.1, 1.2)],
    make: (p) => ({ bodies: [body('main', 'static', [box(0, 0, Math.max(0.4, String(p.text).length * p.size * 0.66 + 0.2), p.size * 1.7)], { solid: false })], ports: [], air: [] }),
  },
};

Object.assign(PARTS, MODULES, MECHANISMS, DECOR, OBJECTS, CUTTERS, APPLIANCES);

/** What an emitter can be set to make from its list. */
export const EMITTABLE = ['ball', 'box', 'domino', 'weight', ...Object.keys(OBJECTS)];
/** The thing a particular emitter makes: one copied from a part, or else the kind chosen in its list. */
export function templateOf(part, p = part.p) { return part?.tpl && EMITTABLE.includes(part.tpl.type) ? part.tpl : { type: p.emits, p: {}, color: null }; }
const scaled = (shapes, k) => shapes.map((s) => (s.r != null ? { r: s.r * k, x: s.x * k, y: s.y * k } : { v: s.v.map(([x, y]) => [x * k, y * k]) }));
PARTS.emitter = {
  label: 'Emitter', group: 'emit', hint: 'Makes things, one after another, and throws them out of its mouth. Turn it to aim.',
  props: [pick('emits', 'Makes', 'ball', EMITTABLE.map((t) => [t, PARTS[t].label])), num('every', 'Every', 1, 0.15, 10, 0.05, 's', 'Used when no pulse is wired to it. A throttle lever speeds it up or slows it down.'), num('scale', 'Size', 1, 0.3, 2, 0.05, '×'), num('keep', 'Keep up to', 150, 1, 300, 1), pick('full', 'When full', 'stop', [['stop', 'Stop'], ['reuse', 'Reuse the oldest']]), pick('land', 'Landing', 'heap', [['heap', 'Pile up'], ['free', 'Roll and bounce']], 'Pile up: things settle where they land and heap on one another.'), num('speed', 'Throw', 0.8, 0, 10, 0.1), num('spread', 'Scatter', 0.5, 0, 1, 0.05), WHEN, solid(false)],
  make(p, part) {
    const t = templateOf(part, p);
    const source = PARTS[t.type].make({ ...defaultsFor(t.type), ...t.p, held: false }).bodies[0];
    const shapes = scaled(source.shapes, p.scale); const item = { type: t.type, p: { ...defaultsFor(t.type), ...t.p }, color: t.color || null };
    const bodies = [body('main', 'static', [box(0, 0.22, 0.8, 0.5)], { solid: p.solid })];
    // things that are to pile up hardly bounce, and round ones soon stop rolling
    const round = shapes.some((s) => s.r != null || s.v.length >= 6);
    const feel = p.land === 'free' ? { fric: source.fric, rest: source.rest } : { fric: source.fric, rest: source.rest * 0.25, heap: round };
    for (let i = 0; i < p.keep; i++) bodies.push(body(`item${i}`, 'free', shapes, { density: source.density, ...feel, solid: true, spawn: true, item }));
    return { bodies, ports: [port('in', 'in', -0.54, 0.34, null, 'switch')], air: [] };
  },
};

export const PART_TYPES = Object.keys(PARTS);
/** Parts that answer a wire. */
export const RECEIVERS = new Set(['motor', 'compressor', 'conveyor', 'valve', 'gate', 'feeder', 'lamp', 'bell', 'timer', 'hammer', 'ball', 'box', 'domino', 'weight', 'm_motor', 'm_engine', 'm_whistle', 'm_hopper', 'clutch', 'waterwheel', 'bulbs', 'lantern', 'emitter', 'saw', 'chopper', 'guillotine', 'wire']);
/** Wheels that belts, shafts and cogs join. */
export const TOOTHED = new Set(['cog', 'motor']);

export function defaultsFor(type) { return Object.fromEntries(PARTS[type].props.map((d) => [d.k, d.def])); }

export function cleanProps(type, raw = {}) {
  const out = {};
  for (const d of PARTS[type].props) {
    let v = raw[d.k];
    if (d.kind === 'num') v = Number.isFinite(v) ? Math.max(d.min, Math.min(d.max, d.step >= 1 ? Math.round(v) : v)) : d.def;
    else if (d.kind === 'bool') v = typeof v === 'boolean' ? v : d.def;
    else if (d.kind === 'enum') v = d.options.some(([k]) => k === v) ? v : d.def;
    else v = typeof v === 'string' ? v.slice(0, 60) : d.def;
    out[d.k] = v;
  }
  return out;
}

/** The make() description of a placed part. Its Solid switch covers every piece of it but a hidden roller and the balls it drops. */
export function describe(part) {
  const m = PARTS[part.type].make(part.p, part);
  if (part.p.solid != null) for (const b of m.bodies) if (b.key !== 'roller' && !b.spawn) b.solid = part.p.solid;
  return m;
}
