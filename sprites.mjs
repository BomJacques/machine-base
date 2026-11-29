// Renders every part, as the game draws it, into sprite sheets in art/.
// Usage: node sprites.mjs <folder whose node_modules holds esbuild and playwright>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const need = createRequire(path.join(process.argv[2] ?? here, 'x.js'));
const esbuild = need('esbuild'); const { chromium } = need('playwright');

const entry = `
import { PARTS } from './parts.js';
import { isModule } from './modules.js';
import { newDoc, addPart } from './doc.js';
import { createSim, WORLD_DEFAULTS } from './sim.js';
import { drawMachine } from './draw.js';
import { houseDoc, HOUSE_WORLD } from './house.js';
import { isAppliance } from './appliances.js';

const SCALE = 256; const SHEET = 4096; const ROOM = 7; const PAD = 16;
const look = { style: 'workshop', grid: false, shadow: false, effects: false, haze: false, network: false, labels: false, light: 'day', casing: 'clear', support: 'off', supportLoose: false, line: 1.6 };

/** One part on its own, trimmed to what is drawn. */
function sprite(type) {
  // a household thing reaches from its socket under the floor to the room above, so it stands where the house puts it,
  // in a world with a ground line, and the picture is aimed part way up it
  const home = isAppliance(type) ? houseDoc().parts.find((q) => q.type === type) : null; const lift = home ? 2 : 0;
  const doc = newDoc(); doc.world = home ? { ...WORLD_DEFAULTS, ...HOUSE_WORLD } : { ...WORLD_DEFAULTS, width: 24, height: 24 };
  addPart(doc, type, home ? home.x : 0, home ? home.y : 10, type === 'label' ? { p: { text: 'SIGN' } } : type === 'feeder' ? { p: { count: 1 } } : {});
  const sim = createSim(doc); const W = ROOM * SCALE; const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = W;
  const part = doc.parts[0]; const fit = Math.min(W / (sim.world.width + 0.5), W / (sim.world.height + 0.7)); const zoom = SCALE / fit;
  // line weights follow the zoom in the game, so they are set back to what they are at this size
  const cam = drawMachine(canvas.getContext('2d'), sim, { look: { ...look, line: 1.6 * (SCALE / 64) / Math.sqrt(zoom) / Math.max(0.6, W / 900) }, view: { x: part.x, y: part.y + lift, zoom }, transparent: true }, W, W);
  const data = canvas.getContext('2d').getImageData(0, 0, W, W).data;
  let x0 = W; let y0 = W; let x1 = -1; let y1 = -1;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error(type + ' drew nothing');
  if (x0 === 0 || y0 === 0 || x1 === W - 1 || y1 === W - 1) throw new Error(type + ' does not fit');
  const [ox, oy] = cam.toScreen(part.x, part.y);
  return { type, name: PARTS[type].label, group: PARTS[type].group, canvas, sx: x0, sy: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, pivot: [Math.round(ox - x0), Math.round(oy - y0)] };
}

window.render = () => {
  const order = ['mpower', 'mdrive', 'mair', 'mstuff', 'mwork', 'elec', 'mech', 'nature', 'emit', 'cut', 'loose', 'drive', 'linkage', 'air', 'track', 'signal', 'decor', 'house'];
  const rank = (g) => { const i = order.indexOf(g); return i < 0 ? order.length : i; };
  const list = Object.keys(PARTS).map(sprite).sort((a, b) => isModule(b.type) - isModule(a.type) || rank(a.group) - rank(b.group));
  // shelves, left to right
  const LABEL = 40; let x = PAD; let y = PAD; let row = []; let last = null;
  // everything on a shelf stands on its floor, with its name just underneath
  const shelve = () => { const tall = Math.max(...row.map((q) => q.h)); for (const q of row) { q.y = y + tall - q.h; q.foot = y + tall; } y += tall + LABEL + PAD; x = PAD; row = []; };
  for (const s of list) {
    const cell = Math.max(s.w, 220);
    // modules start the sheet, and the tall household things have a shelf of their own at the end
    if (row.length && (x + cell + PAD > SHEET || isModule(last) !== isModule(s.type) || isAppliance(last) !== isAppliance(s.type))) shelve();
    last = s.type;s.x = x + Math.floor((cell - s.w) / 2); s.cx = x + cell / 2; x += cell + PAD; row.push(s);
  }
  shelve();
  const height = y;
  const sheet = (labelled) => {
    const c = document.createElement('canvas'); c.width = SHEET; c.height = height; const g = c.getContext('2d');
    if (labelled) { g.fillStyle = '#f1e9d8'; g.fillRect(0, 0, SHEET, height); }
    for (const s of list) {
      g.drawImage(s.canvas, s.sx, s.sy, s.w, s.h, s.x, s.y, s.w, s.h);
      if (!labelled) continue;
      g.fillStyle = '#3a342a'; g.font = '600 26px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(s.name, s.cx, s.foot + 30);
    }
    return c.toDataURL('image/png');
  };
  return { clear: sheet(false), labelled: sheet(true), atlas: { image: 'machinebase-sprites.png', pixelsPerMetre: SCALE, size: [SHEET, height], sprites: Object.fromEntries(list.map((s) => [s.type, { name: s.name, group: s.group, x: s.x, y: s.y, w: s.w, h: s.h, pivot: s.pivot }])) } };
};
`;

const js = (await esbuild.build({ stdin: { contents: entry, resolveDir: path.join(here, 'src'), loader: 'js' }, bundle: true, format: 'iife', write: false, logLevel: 'warning' })).outputFiles[0].text;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><meta charset="utf-8"><body></body>'); await page.addScriptTag({ content: js });
  const out = await page.evaluate(() => window.render());
  const dir = path.join(here, 'art'); fs.mkdirSync(dir, { recursive: true });
  for (const [key, name] of [['clear', 'machinebase-sprites.png'], ['labelled', 'machinebase-sprites-labelled.png']]) fs.writeFileSync(path.join(dir, name), Buffer.from(out[key].split(',')[1], 'base64'));
  fs.writeFileSync(path.join(dir, 'machinebase-sprites.json'), `${JSON.stringify(out.atlas, null, 1)}\n`);
  console.log(`${Object.keys(out.atlas.sprites).length} sprites, ${out.atlas.size.join(' x ')} px`);
} finally { await browser.close(); }
