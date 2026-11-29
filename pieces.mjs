// Renders every separate piece of art (art/pieces-list.js) into a sheet in art/.
// Usage: node pieces.mjs <folder whose node_modules holds esbuild and playwright>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const need = createRequire(path.join(process.argv[2] ?? here, 'x.js'));
const esbuild = need('esbuild'); const { chromium } = need('playwright');

const entry = `
import { pen, palette, gearPath, LOOK_DEFAULTS } from '../src/draw.js';
import { pieces } from './pieces-list.js';

const SCALE = 256; const SHEET = 4096; const PAD = 28; const ROOM = 3.2; const LINE = 6;
const look = { ...LOOK_DEFAULTS, effects: false };

/** One piece, trimmed. Small ones are drawn bigger so that they can be seen, and ones as big as the house smaller. */
function piece([name, draw, opt = {}]) {
  const at = (zoom) => {
    const k = SCALE * zoom; const W = Math.ceil((opt.room || ROOM) * k); const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = W;
    const ctx = canvas.getContext('2d'); ctx.translate(W / 2, W / 2); ctx.scale(k, -k); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const p = pen(ctx, palette(look), look, LINE / SCALE / look.line); p.look = look; draw(p);
    const data = ctx.getImageData(0, 0, W, W).data; let x0 = W; let y0 = W; let x1 = -1; let y1 = -1;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) throw new Error(name + ' drew nothing');
    if (x0 === 0 || y0 === 0 || x1 === W - 1 || y1 === W - 1) throw new Error(name + ' does not fit');
    return { name, canvas, zoom, sx: x0, sy: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, pivot: [Math.round(W / 2 - x0), Math.round(W / 2 - y0)] };
  };
  const real = at(1); const size = [+((real.w) / SCALE).toFixed(2), +((real.h) / SCALE).toFixed(2)];
  const big = Math.max(real.w, real.h); const zoom = opt.show || (big < 60 ? 3 : big < 130 ? 2 : 1);
  return { ...(zoom === 1 ? real : at(zoom)), size };
}

window.render = () => {
  const groups = pieces(gearPath).map(([title, list]) => [title, list.map(piece)]);
  const CELL = 250; const HEAD = 84; const LABEL = 76;
  let y = PAD; const heads = []; const all = [];
  for (const [title, list] of groups) {
    heads.push([title, y + 52, list.length]); y += HEAD;
    let x = PAD; let row = [];
    const shelve = () => { const tall = Math.max(...row.map((q) => q.h)); for (const q of row) { q.y = y + tall - q.h; q.foot = y + tall; } y += tall + LABEL; x = PAD; row = []; };
    for (const s of list) {
      const cell = Math.max(s.w, CELL);
      if (row.length && x + cell + PAD > SHEET) shelve();
      s.group = title; s.x = x + Math.floor((cell - s.w) / 2); s.cx = x + cell / 2; s.cell = cell; x += cell + PAD; row.push(s); all.push(s);
    }
    shelve();
  }
  const height = y + PAD;
  const c = document.createElement('canvas'); c.width = SHEET; c.height = height; const g = c.getContext('2d');
  g.fillStyle = '#f1e9d8'; g.fillRect(0, 0, SHEET, height); g.textAlign = 'left';
  for (const [title, top, n] of heads) { g.fillStyle = '#3a342a'; g.fillRect(PAD, top + 14, SHEET - 2 * PAD, 3); g.font = '700 44px system-ui, sans-serif'; g.fillText(title + '  (' + n + ')', PAD, top); }
  g.textAlign = 'center';
  for (const s of all) {
    g.drawImage(s.canvas, s.sx, s.sy, s.w, s.h, s.x, s.y, s.w, s.h);
    g.fillStyle = '#3a342a'; g.font = '600 24px system-ui, sans-serif'; g.fillText(s.name, s.cx, s.foot + 32, s.cell + PAD - 6);
    g.fillStyle = '#7c7364'; g.font = '400 20px system-ui, sans-serif'; g.fillText(s.size[0] + ' x ' + s.size[1] + ' m' + (s.zoom !== 1 ? ', shown x' + s.zoom : ''), s.cx, s.foot + 58);
  }
  return { png: c.toDataURL('image/png'), count: all.length, size: [SHEET, height], groups: groups.map(([title, list]) => ({ title, pieces: list.map((s) => ({ name: s.name, metres: s.size, x: s.x, y: s.y, w: s.w, h: s.h, shown: s.zoom, pivot: s.pivot })) })) };
};
`;

const js = (await esbuild.build({ stdin: { contents: entry, resolveDir: path.join(here, 'art'), loader: 'js' }, bundle: true, format: 'iife', write: false, logLevel: 'warning' })).outputFiles[0].text;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><meta charset="utf-8"><body></body>'); await page.addScriptTag({ content: js });
  const out = await page.evaluate(() => window.render());
  const dir = path.join(here, 'art');
  fs.writeFileSync(path.join(dir, 'machinebase-pieces.png'), Buffer.from(out.png.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(dir, 'machinebase-pieces.json'), `${JSON.stringify({ image: 'machinebase-pieces.png', pixelsPerMetre: 256, size: out.size, groups: out.groups }, null, 1)}\n`);
  console.log(`${out.count} pieces, ${out.size.join(' x ')} px`);
  for (const g of out.groups) console.log(`  ${g.pieces.length}  ${g.title}`);
} finally { await browser.close(); }
