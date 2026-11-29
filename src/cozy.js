// Company and decor, and the light of the day: the things that make the workshop somewhere to be.
// None of the decor has any effect on the machine.
import { circle, box, place, rad, TAU, clamp } from './geom.js';
import { bulbPoints, BULB_COLOURS } from './mechdraw.js';

const num = (k, label, def, min, max, step = 0.1) => ({ k, label, kind: 'num', def, min, max, step, unit: '', help: '' });
const pick = (k, label, def, options) => ({ k, label, kind: 'enum', def, options, help: '' });
const WHEN = pick('when', 'When wired', 'on', [['on', 'Lit while on'], ['off', 'Out while on'], ['toggle', 'Each pulse flips'], ['latch', 'Stays once triggered']]);
const still = (shapes) => [{ key: 'main', dof: 'static', x: 0, y: 0, shapes, solid: false }];
const plain = (label, hint, props, shapes, more = {}) => ({ label, hint, group: 'decor', props, make: (p) => ({ bodies: still(shapes(p)), ports: [], air: [] }), ...more });

export const DECOR = {
  cat: plain('Workshop cat', 'Dozes until a bell or a whistle sounds. Tap for a purr.', [pick('coat', 'Coat', 'ginger', [['ginger', 'Ginger'], ['black', 'Black'], ['grey', 'Grey'], ['white', 'White']])], () => [box(0, 0, 0.9, 0.55)]),
  tinkerer: plain('Tinkerer', 'Potters about with an oil can. Tap for a wave.', [pick('coat', 'Overalls', 'blue', [['blue', 'Blue'], ['green', 'Green'], ['red', 'Red'], ['mustard', 'Mustard']])], () => [box(0, 0, 0.55, 1.1)]),
  plant: plain('Pot plant', 'Leaves that stir a little.', [pick('kind', 'Kind', 'fern', [['fern', 'Fern'], ['cactus', 'Cactus'], ['ivy', 'Trailing ivy']])], () => [box(0, 0, 0.6, 0.8)]),
  window: plain('Window', 'Shows the sky outside, by the light you choose in the Look tab.', [num('w', 'Width', 1.8, 0.8, 5), num('h', 'Height', 1.4, 0.8, 4)], (p) => [box(0, 0, p.w, p.h)], { layer: 0 }),
  kettle: plain('Kettle', 'Always nearly boiling.', [], () => [box(0, 0, 0.6, 0.5)]),
  shelf: plain('Shelf of jars', 'Odds and ends, saved for later.', [num('w', 'Width', 1.6, 0.8, 5)], (p) => [box(0, 0.12, p.w, 0.5)], { layer: 0 }),
  rug: plain('Rug', 'Warm underfoot.', [num('w', 'Width', 2.4, 1, 8)], (p) => [box(0, 0, p.w, 0.14)]),
  lantern: { label: 'Lantern', group: 'decor', hint: 'A warm pool of light, best in the evening. Tap to put it out.', props: [WHEN], make: () => ({ bodies: still([box(0, 0, 0.34, 0.6)]), ports: [{ name: 'in', kind: 'in', x: 0, y: 0.5, body: null, label: 'switch' }], air: [] }) },
};
export const isDecor = (type) => Object.hasOwn(DECOR, type);

// ---------------------------------------------------------------------------------------------------------------
// The light of the day
// ---------------------------------------------------------------------------------------------------------------
export const LIGHTS = [['day', 'Day'], ['evening', 'Evening'], ['night', 'Night'], ['cycle', 'Passing day']];
export const DAY_SECONDS = 150;
/** How dark it is (0 to 1) and how golden (0 to 1), for a light setting at time t. A passing day starts in the morning. */
export function daylight(light, t = 0) {
  if (light === 'evening') return { dark: 0.42, gold: 1 };
  if (light === 'night') return { dark: 1, gold: 0.05 };
  if (light !== 'cycle') return { dark: 0, gold: 0 };
  const sun = Math.cos(((t / DAY_SECONDS) - 0.18) * TAU); // 1 at noon, -1 at midnight
  return { dark: clamp((0.35 - sun) / 1.1, 0, 1), gold: clamp(1 - Math.abs(sun) * 1.8, 0, 1) };
}
const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;

/** Everything that gives off light just now: [{ x, y, r, rgb, power }]. */
export function glows(sim) {
  const out = []; const add = (x, y, r, rgb, power) => out.push({ x, y, r, rgb, power });
  const hue = { amber: '255,187,51', red: '255,85,68', green: '79,220,112', blue: '85,168,255' };
  for (const P of sim.parts.values()) {
    const { part } = P; const { type, p } = part; const a = rad(part.a || 0);
    if (type === 'lamp' && P.active) add(part.x, part.y, 1.6, hue[p.hue], 1);
    else if (type === 'lantern' && P.active) add(part.x, part.y, 1.9, '255,176,80', 1);
    else if (type === 'bulbs' && P.active) bulbPoints(p).forEach(([x, y], i) => { const [wx, wy] = place(part.x, part.y, a, x, y - 0.14); const c = parseInt(BULB_COLOURS[i % BULB_COLOURS.length].slice(1), 16); add(wx, wy, 0.75, `${c >> 16},${(c >> 8) & 255},${c & 255}`, 0.75); });
    else if (type === 'm_furnace') add(part.x + 0.34, part.y - 0.1, 1.2 + Math.min(1, P.clock), '255,120,40', 0.85);
    else if (type === 'm_boiler') add(part.x - 0.12, part.y - 0.45, 0.9, '255,130,50', 0.6);
    else if (type === 'window') add(part.x, part.y, Math.max(p.w, p.h) * 0.9, '150,180,255', 0.22);
  }
  return out;
}

/** Lays the hour over a finished picture: a wash of colour, then the pools of light. Drawn in world units. */
export function paintLight(ctx, sim, light, area) {
  const { dark, gold } = daylight(light, sim.t); if (dark <= 0.001 && gold <= 0.001) return;
  const [x0, y0, w, h] = area;
  if (gold > 0) { ctx.fillStyle = `rgba(255,140,50,${0.17 * gold})`; ctx.fillRect(x0, y0, w, h); }
  if (dark > 0) { ctx.fillStyle = `rgba(22,24,66,${0.56 * dark})`; ctx.fillRect(x0, y0, w, h); }
  const strength = clamp(dark * 0.85 + gold * 0.35, 0, 1);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const g of glows(sim)) {
    const grad = ctx.createRadialGradient(g.x, g.y, 0.02, g.x, g.y, g.r);
    grad.addColorStop(0, `rgba(${g.rgb},${0.5 * g.power * strength})`); grad.addColorStop(0.4, `rgba(${g.rgb},${0.17 * g.power * strength})`); grad.addColorStop(1, `rgba(${g.rgb},0)`);
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------
// How the decor looks
// ---------------------------------------------------------------------------------------------------------------
const COATS = { ginger: '#d9883d', black: '#34323a', grey: '#8d8f99', white: '#e8e4da' };
const OVERALLS = { blue: '#3f6fb0', green: '#4c8a62', red: '#b9503f', mustard: '#c99a2e' };

export function decorArt() {
  return {
    cat(p, s, { home, sim, color }) {
      const coat = s.part.color || COATS[s.part.p.coat]; const up = s.ring > 0 || sim.t - (sim.loud ?? -99) < 2.5; const breathe = Math.sin(sim.t * 1.6) * 0.012;
      home(() => {
        const wag = Math.sin(sim.t * (up ? 5 : 1.1)) * (up ? 0.16 : 0.07);
        p.ctx.beginPath(); p.ctx.moveTo(0.3, -0.18); p.ctx.quadraticCurveTo(0.62, -0.2 + wag, 0.5, 0.08 + wag); p.finish(null, p.pal.line, 0.11 + p.lw); p.ctx.beginPath(); p.ctx.moveTo(0.3, -0.18); p.ctx.quadraticCurveTo(0.62, -0.2 + wag, 0.5, 0.08 + wag); p.finish(null, p.fill(coat), 0.11);
        p.ctx.beginPath(); p.ctx.ellipse(0.06, -0.08 + breathe / 2, 0.36, 0.19 + breathe, 0, 0, TAU); p.finish(p.fill(coat));
        const hy = up ? 0.17 : -0.05; const hx = -0.24;
        p.shape([[hx - 0.17, hy + 0.06], [hx - 0.13, hy + 0.27], [hx - 0.03, hy + 0.13]], p.fill(coat)); p.shape([[hx + 0.17, hy + 0.06], [hx + 0.13, hy + 0.27], [hx + 0.03, hy + 0.13]], p.fill(coat));
        p.disc(hx, hy, 0.17, p.fill(coat));
        for (const dx of [-0.065, 0.065]) { if (up) { p.disc(hx + dx, hy + 0.025, 0.036, '#e9d24a'); p.disc(hx + dx, hy + 0.025, 0.012, '#111111', null); } else p.line(hx + dx - 0.035, hy + 0.02, hx + dx + 0.035, hy + 0.02, p.pal.line, p.lw); }
        p.disc(hx, hy - 0.045, 0.018, '#c96b6b', null); for (const d of [-1, 1]) for (const k of [-0.02, 0.025]) p.line(hx + d * 0.07, hy - 0.05, hx + d * 0.23, hy - 0.05 + k, p.pal.line, p.lw * 0.4);
        p.disc(-0.1, -0.25, 0.06, p.fill(coat)); p.disc(0.1, -0.25, 0.06, p.fill(coat));
        if (!up && p.look.effects) for (let i = 0; i < 3; i++) { const u = (sim.t * 0.3 + i / 3) % 1; p.ctx.globalAlpha = Math.sin(u * Math.PI) * 0.7; p.text('z', -0.44 - u * 0.2, 0.18 + u * 0.55, 0.12 + u * 0.1, p.pal.line, 700); p.ctx.globalAlpha = 1; }
      });
      void color;
    },
    tinkerer(p, s, { home, sim }) {
      const coat = s.part.color || OVERALLS[s.part.p.coat]; const bob = Math.abs(Math.sin(sim.t * 1.4)) * 0.025; const wave = s.ring > 0;
      home(() => {
        for (const x of [-0.11, 0.11]) { p.rect(x, -0.4, 0.14, 0.28, p.fill(coat), 0.04); p.rect(x + 0.02, -0.53, 0.18, 0.08, p.fill('#4a3526'), 0.03); }
        p.rect(0, -0.08 + bob, 0.44, 0.44, p.fill(coat), 0.14); p.line(-0.12, 0.12 + bob, -0.08, -0.02 + bob, p.pal.line, p.lw); p.line(0.12, 0.12 + bob, 0.08, -0.02 + bob, p.pal.line, p.lw);
        const lift = wave ? 0.34 + Math.sin(sim.t * 12) * 0.07 : -0.04 + Math.sin(sim.t * 2.1) * 0.05;
        p.line(-0.18, 0.08 + bob, -0.36, lift + bob, p.fill('#e5b48d'), 0.08); p.line(0.18, 0.08 + bob, 0.36, -0.04 + bob, p.fill('#e5b48d'), 0.08);
        p.shape([[0.32, -0.12 + bob], [0.46, -0.12 + bob], [0.46, 0.03 + bob], [0.36, 0.03 + bob]], p.fill('#8f9bab')); p.line(0.45, 0.02 + bob, 0.57, 0.1 + bob, p.pal.line, p.lw * 1.4);
        p.disc(0, 0.31 + bob, 0.17, p.fill('#e5b48d')); p.ctx.beginPath(); p.ctx.arc(0, 0.34 + bob, 0.175, 0, Math.PI); p.ctx.closePath(); p.finish(p.fill('#7a5a36')); p.rect(0.12, 0.35 + bob, 0.18, 0.05, p.fill('#7a5a36'), 0.02);
        for (const x of [-0.06, 0.06]) { p.disc(x, 0.29 + bob, 0.05, null, p.pal.line, p.lw * 0.7); p.disc(x, 0.29 + bob, 0.014, p.pal.line, null); }
        p.ctx.beginPath(); p.ctx.arc(0, 0.24 + bob, 0.055, Math.PI * 1.15, Math.PI * 1.85); p.finish(null, p.pal.line, p.lw);
      });
    },
    plant(p, s, { home, sim }) {
      const sway = Math.sin(sim.t * 0.9 + s.part.x) * 0.025;
      home(() => {
        const leaf = (x, y, a, len, c) => { p.ctx.save(); p.ctx.translate(x, y); p.ctx.rotate(a + sway); p.ctx.beginPath(); p.ctx.ellipse(len / 2, 0, len / 2, len * 0.17, 0, 0, TAU); p.finish(p.fill(c)); p.ctx.restore(); };
        if (s.part.p.kind === 'cactus') { p.rect(0, 0.07, 0.2, 0.56, p.fill('#5f8f55'), 0.1); p.rect(-0.16, 0.1, 0.12, 0.2, p.fill('#5f8f55'), 0.06); p.rect(0.16, 0.18, 0.12, 0.24, p.fill('#5f8f55'), 0.06); p.disc(0, 0.37, 0.05, p.fill('#e46f8a')); } else if (s.part.p.kind === 'ivy') { for (let i = 0; i < 9; i++) { const side = i % 2 ? 1 : -1; leaf(side * (0.12 + (i % 3) * 0.08), -0.04 - Math.floor(i / 2) * 0.1, side > 0 ? -0.5 : Math.PI + 0.5, 0.18, i % 3 ? '#4f8a5b' : '#6aa56a'); } leaf(0, -0.02, 1.3, 0.28, '#6aa56a'); } else for (let i = 0; i < 9; i++) leaf(0, -0.08, 0.25 + (i / 8) * 2.64, 0.36 + (i % 3) * 0.08, i % 2 ? '#4f8a5b' : '#6aa56a');
        p.shape([[-0.2, -0.4], [0.2, -0.4], [0.26, -0.1], [-0.26, -0.1]], p.fill('#b9603f')); p.rect(0, -0.09, 0.58, 0.07, p.fill('#c9714d'), 0.02);
      });
    },
    window(p, s, { home, sim }) {
      const { w, h } = s.part.p; const { dark, gold } = daylight(p.look.light, sim.t);
      home(() => {
        const c = p.ctx; const top = mix(mix2([150, 205, 240], [250, 170, 110], gold), [18, 24, 60], dark); const low = mix(mix2([215, 238, 250], [255, 205, 140], gold), [44, 50, 98], dark);
        c.save(); c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip();
        const g = c.createLinearGradient(0, h / 2, 0, -h / 2); g.addColorStop(0, p.pal.flat ? p.pal.paper : top); g.addColorStop(1, p.pal.flat ? p.pal.paper : low); c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
        if (dark > 0.5) { for (let i = 0; i < 14; i++) { const x = -w / 2 + ((i * 0.618) % 1) * w; const y = ((i * 0.377) % 1 - 0.35) * h; c.globalAlpha = (0.5 + 0.5 * Math.sin(sim.t * 2 + i * 3)) * (dark - 0.5) * 2; p.disc(x, y, 0.018, '#fff6d0', null); } c.globalAlpha = 1; p.disc(w * 0.24, h * 0.2, Math.min(w, h) * 0.12, '#f4efd8', null); p.disc(w * 0.29, h * 0.23, Math.min(w, h) * 0.1, top, null); } else { p.disc(w * 0.24, h * (0.22 - gold * 0.3), Math.min(w, h) * 0.12, gold > 0.4 ? '#ffb35c' : '#ffe58a', null); for (let i = 0; i < 2; i++) { const x = -w / 2 - 0.4 + (((sim.t * 0.05 * (i + 1) + i * 0.55) % 1) * (w + 0.8)); const y = h * (0.12 + i * 0.16); c.globalAlpha = 0.85; for (const [dx, r] of [[0, 0.13], [0.15, 0.1], [-0.15, 0.09]]) p.disc(x + dx, y, r, '#ffffff', null); c.globalAlpha = 1; } }
        p.shape([[-w / 2, -h / 2], [-w / 2, -h * 0.22], [-w * 0.2, -h * 0.34], [w * 0.08, -h * 0.16], [w * 0.34, -h * 0.32], [w / 2, -h * 0.24], [w / 2, -h / 2]], p.pal.flat ? p.pal.fill() : mix(mix2([108, 160, 100], [150, 110, 80], gold), [14, 20, 36], dark), null);
        c.restore();
        p.rect(0, 0, w, h, null, 0.04, p.fill('#7a5a36'), 0.12); p.rect(0, 0, w, h, null, 0.04); p.line(0, -h / 2, 0, h / 2, p.fill('#7a5a36'), 0.06); p.line(-w / 2, 0, w / 2, 0, p.fill('#7a5a36'), 0.06); p.rect(0, -h / 2 - 0.08, w + 0.3, 0.12, p.fill('#8c6a44'), 0.03);
      });
    },
    kettle(p, s, { home, sim, color }) {
      home(() => {
        p.ctx.beginPath(); p.ctx.arc(0, 0.04, 0.24, 0.35, Math.PI - 0.35); p.finish(null, p.pal.line, p.lw * 3);
        p.shape([[-0.2, -0.04], [-0.4, 0.14], [-0.36, 0.18], [-0.14, 0.06]], p.fill(color));
        p.shape([[-0.26, -0.22], [0.26, -0.22], [0.2, 0.08], [0, 0.14], [-0.2, 0.08]], p.fill(color)); p.disc(0, 0.17, 0.04, p.fill('#4a3526'));
        if (p.look.effects) for (let i = 0; i < 4; i++) { const u = (sim.t * 0.5 + i / 4) % 1; p.ctx.globalAlpha = (1 - u) * 0.55; p.disc(-0.4 - u * 0.12 + Math.sin(u * 6 + i) * 0.05, 0.22 + u * 0.5, 0.03 + u * 0.09, '#ffffff', p.pal.line, p.lw * 0.4); p.ctx.globalAlpha = 1; }
      });
    },
    shelf(p, s, { home }) {
      const { w } = s.part.p;
      home(() => {
        p.rect(0, -0.06, w, 0.09, p.fill('#8c6a44'), 0.02); for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) p.shape([[x, -0.1], [x - 0.07, -0.1], [x, -0.26]], p.fill('#5d6572'));
        const n = Math.max(2, Math.floor(w / 0.34));
        for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * (w / n); const tall = 0.2 + ((i * 37) % 5) * 0.04; if (i % 3 === 2) { cogOn(p, x, 0.13, 0.12); continue; } p.rect(x, -0.015 + tall / 2, 0.2, tall, p.fill(['#8fc0b6', '#d9b26a', '#c98a8a', '#a9b8d8'][i % 4]), 0.05); p.rect(x, -0.005 + tall, 0.15, 0.05, p.fill('#7a5a36'), 0.01); }
      });
    },
    rug(p, s, { home, color }) { const { w } = s.part.p; home(() => { p.rect(0, 0, w, 0.13, p.fill(color), 0.05); for (let x = -w / 2 + 0.16; x < w / 2 - 0.1; x += 0.26) p.shape([[x - 0.07, 0], [x, 0.045], [x + 0.07, 0], [x, -0.045]], p.fill('#e7c27a'), null); for (const d of [-1, 1]) for (let k = -0.04; k <= 0.05; k += 0.04) p.line(d * w / 2, k, d * (w / 2 + 0.1), k, p.pal.line, p.lw * 0.6); }); },
    lantern(p, s, { home, sim }) {
      home(() => {
        p.ctx.beginPath(); p.ctx.arc(0, 0.27, 0.12, 0, Math.PI); p.finish(null, p.pal.line, p.lw * 1.4);
        p.shape([[-0.14, 0.18], [0.14, 0.18], [0.1, 0.27], [-0.1, 0.27]], p.fill('#5d6572'));
        p.rect(0, 0, 0.28, 0.36, s.active ? (p.pal.flat ? p.pal.paper : '#ffe3a1') : p.fill('#9aa4ad'), 0.07);
        if (s.active) { const f = 0.075 + Math.sin(sim.t * 11 + s.part.x) * 0.012; p.shape([[-0.045, -0.07], [0, -0.07 + f * 1.8], [0.045, -0.07], [0, -0.11]], '#ff9a2e', null); }
        for (const x of [-0.07, 0.07]) p.line(x, -0.18, x, 0.18, p.pal.line, p.lw * 0.7); p.rect(0, -0.22, 0.34, 0.08, p.fill('#5d6572'), 0.02);
      });
    },
  };
}
const mix2 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
function cogOn(p, x, y, r) { p.disc(x, y, r, p.fill('#d3a03c')); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; p.disc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.2, p.fill('#d3a03c')); } p.disc(x, y, r * 0.35, p.pal.paper); }
export { circle };
