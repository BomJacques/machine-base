// Machine Base through the real page: adding, moving and connecting parts, running and resetting, recording, playback, export, looks, drawing, saving, and touch on a tablet.
// Usage: node machinebase/tests/ui-machine.mjs <chromium|webkit> <folder whose node_modules holds playwright> [shotDir]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { leverKnob } from '../src/items.js';

const [name, pwDir, shots] = process.argv.slice(2);
const pw = createRequire(path.join(pwDir, 'x.js'))('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = pathToFileURL(path.join(root, 'MachineBase.html')).href;
let fails = 0; let count = 0;
const check = (label, ok, detail = '') => { count++; if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}  ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`.slice(0, 300)); };
const browser = await pw[name].launch();
const errors = [];
const watch = (page) => { page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('dialog', (d) => d.accept()); page.setDefaultTimeout(8000); };
const context = await browser.newContext({ viewport: { width: 1280, height: 850 }, hasTouch: true, acceptDownloads: true });
const page = await context.newPage(); watch(page);
await page.goto(url); await page.waitForFunction(() => window.__machineBase);
const ev = (fn, arg) => page.evaluate(fn, arg);
const wait = (ms) => page.waitForTimeout(ms);
const q = (id) => page.locator(`[data-testid="${id}"]`);
const doc = () => ev(() => window.__machineBase.S.doc);
const at = (x, y) => ev(([a, b]) => window.__machineBase.stageToScreen(a, b), [x, y]);
const port = (part, p) => ev(([a, b]) => window.__machineBase.portScreen(a, b), [part, p]);
const pose = (id, key = 'main') => ev(([a, k]) => { const S = window.__machineBase.S; const sim = S.mode === 'take' ? S.viewer : S.sim; const b = sim.parts.get(a).bodies[k]; return { x: b.x, y: b.y, a: b.a, s: b.s }; }, [id, key]);
const drag = async (from, to, steps = 12) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps }); await page.mouse.up(); await wait(150); };
const click = async (p) => { await page.mouse.click(p.x, p.y); await wait(150); };
const shot = async (n) => { if (shots) await page.screenshot({ path: path.join(shots, `mb-${n}-${name}.png`) }); };
const pixels = () => ev(() => { const c = document.querySelector('[data-testid="stage"]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; const seen = new Set(); for (let i = 0; i < d.length; i += 4 * 97) { h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`); } return { h, colours: seen.size }; });

await wait(500);
const start = await ev(() => ({ title: document.title, tabs: [...document.querySelectorAll('.tab')].map((t) => t.textContent), parts: window.__machineBase.S.doc.parts.length, name: window.__machineBase.S.doc.name, chips: document.querySelectorAll('.chipbtn').length }));
check('it opens in the workshop, with Engine, Goldberg, Items and House tabs (and no Cozy tab) and the parts palette', start.title === 'Machine Base' && start.tabs.length === 10 && start.tabs.slice(0, 4).join() === 'Engine,Goldberg,Items,House' && !start.tabs.includes('Cozy') && start.parts > 25 && start.name === 'Tinkerer’s workshop' && start.chips >= 45, start);
check('the stage is drawn', (await pixels()).colours > 12);
await shot('start');

// ---------- the workshop ----------
check('it opens in evening light', (await ev(() => window.__machineBase.S.look.light)) === 'evening');
const shopStill = await pixels(); await q('stage-run').click(); await wait(2500);
const shop = await ev(() => { const sim = window.__machineBase.S.sim; const P = (t) => [...sim.parts.values()].filter((p) => p.part.type === t); return { engine: P('m_engine')[0].bodies.shaft.w, wind: P('windmill')[0].bodies.main.w, water: P('waterwheel')[0].bodies.main.w, lit: P('bulbs').every((p) => p.active), jam: sim.jammed.size }; });
check('Run wakes the workshop: engine, wind and water turn and the lights are on', Math.abs(shop.engine) > 0.5 && Math.abs(shop.wind) > 0.3 && Math.abs(shop.water) > 0.3 && shop.lit && shop.jam === 0 && (await pixels()).h !== shopStill.h, shop);
await shot('workshop'); await q('stage-reset').click(); await q('tab-Look').click(); await wait(200);
const lights = new Set(); for (const l of ['day', 'evening', 'night', 'cycle']) { await q(`light-${l}`).click(); await wait(300); lights.add((await pixels()).h); await shot(`light-${l}`); }
check('the four lights each look different', lights.size === 4, lights.size);
await q('stage-sound').click(); await wait(200); const on = await ev(() => window.__machineBase.S.sound);
await q('stage-run').click(); await wait(1800); await q('stage-run').click(); await q('num-volume').fill('0.3'); await q('num-volume').press('Enter'); await q('stage-sound').click(); await wait(150);
check('sound switches on and off from the stage, with a volume, and runs without trouble', on && !(await ev(() => window.__machineBase.S.sound)) && (await ev(() => window.__machineBase.S.volume)) === 0.3 && errors.length === 0, errors.slice(0, 2));
await q('stage-reset').click(); await q('menu-file').click(); await q('file-new').click(); await wait(200);
await q('tab-Look').click(); await q('add-window').click(); await q('add-cat').click(); await wait(200);
const company = (await doc()).parts;
check('a window is added to the back layer and a cat in front of it', company[0].type === 'window' && company[0].layer === 0 && company[1].type === 'cat' && company[1].layer === 1, company.map((p) => [p.type, p.layer]));
const catAt = company[1]; await q('stage-run').click(); await wait(400); await click(await at(catAt.x, catAt.y)); await wait(300);
check('tapping the cat wakes it', await ev((id) => window.__machineBase.S.sim.parts.get(id).ring > 0, catAt.id));
await q('stage-reset').click(); await q('tab-Engine').click(); await q('example-bench').click(); await wait(300);
const crank = (await doc()).parts.find((p) => p.type === 'handcrank'); await q('stage-run').click(); await wait(300);
const knob = await at(crank.x + 0.45, crank.y); await page.mouse.move(knob.x, knob.y); await page.mouse.down(); for (const [dx, dy] of [[0, 0.45], [-0.45, 0], [0, -0.45], [0.45, 0]]) { const p = await at(crank.x + dx, crank.y + dy); await page.mouse.move(p.x, p.y, { steps: 8 }); await wait(120); } await page.mouse.up(); await wait(100);
check('the hand crank is turned by dragging it while running', Math.abs((await pose(crank.id)).a) > 1, await pose(crank.id));
const sw = (await doc()).parts.find((p) => p.type === 'switch'); const lit = () => ev(() => [...window.__machineBase.S.sim.parts.values()].find((p) => p.part.type === 'bulbs').active);
await wait(1200); const before = await lit(); await click(await at(sw.x, sw.y)); await wait(500);
check('the knife switch puts the lights out', before === true && (await lit()) === false, [before, await lit()]);
await shot('bench'); await q('stage-reset').click(); await wait(200);
await q('example-grand').click(); await q('tab-Look').click(); await q('light-day').click(); await q('tab-Engine').click(); await wait(300);

// ---------- the engine ----------
const live = () => ev(() => { const S = window.__machineBase.S; const sim = S.sim; const P = (t) => [...sim.parts.values()].find((q) => q.part.type === t); return { t: sim.t, rpm: -P('m_engine').bodies.shaft.w * 9.5493, ore: sim.ore.filter((b) => b.active).length, joints: sim.couplings.length, jam: sim.jammed.size }; });
const idle = await pixels(); await q('stage-run').click(); await wait(5000);
const going = await live(); const moving = await pixels();
check('Run starts the grand engine: the shaft turns, ore moves and the picture changes', going.rpm > 12 && going.ore > 0 && going.jam === 0 && idle.h !== moving.h, going);
await shot('grand-running');
await q('stage-reset').click(); await q('menu-file').click(); await q('file-new').click(); await wait(250);
for (const t of ['m_boiler', 'm_engine', 'm_compressor', 'm_whistle']) { await q(`add-${t}`).click(); await wait(150); }
let mods = (await doc()).parts;
check('modules tapped one after another bolt on in a row', mods.length === 4 && mods.every((m, i) => m.x === -6 + i * 2 && m.y === 0.8) && (await ev(() => window.__machineBase.S.sim.couplings.length)) === 3, mods.map((m) => [m.x, m.y]));
await q('stage-run').click(); await wait(4000);
check('and run as an engine', (await live()).rpm > 20, await live());
await q('stage-reset').click(); await wait(200);
const w0 = mods[3]; const grab = await at(w0.x + 0.3, w0.y + 0.2); await drag(grab, await at(w0.x + 2.3, w0.y + 2.2));
check('dragged away, a module comes uncoupled', (await ev(() => window.__machineBase.S.sim.couplings.length)) === 2);
const moved3 = (await doc()).parts[3]; await drag(await at(moved3.x + 0.3, moved3.y + 0.2), await at(w0.x + 0.4, w0.y + 0.25));
check('and dragged back against its neighbour it clicks on again', (await ev(() => window.__machineBase.S.sim.couplings.length)) === 3 && (await doc()).parts[3].x === 0, (await doc()).parts[3]);
await ev((id) => window.__machineBase.selectIt({ kind: 'part', id }, { tab: true }), mods[1].id); await wait(150);
check('a module’s settings say what it is coupled to, and it has no turn', /Boiler \(left\).*Air compressor \(right\)/.test(await q('coupled').textContent()) && (await q('num-a').count()) === 0, await q('coupled').textContent());
// the drive wheel
await q('tab-Part').click(); const unitAt = (await doc()).parts[1];
const wheelKnob = async (kind) => (await ev((id) => window.__machineBase.handlesOf(id), unitAt.id)).find((h) => h.kind === kind);
let k1 = await wheelKnob('wheel'); await drag(k1, { x: k1.x + 36, y: k1.y - 18 });
let u = (await doc()).parts[1];
check('the round knob moves the drive wheel and leaves the unit where it is', u.p.px > 0.3 && u.p.py > 0.15 && u.x === unitAt.x && u.y === unitAt.y, [u.p.px, u.p.py, u.x]);
const k2 = await wheelKnob('wheelsize'); await drag(k2, { x: k2.x + 18, y: k2.y + 18 });
u = (await doc()).parts[1]; check('the square knob sizes it', u.p.psize > 0.4 && u.p.px > 0.3, u.p.psize);
await q('wheel-left').click(); await wait(150); check('a chip puts it at one side', (await doc()).parts[1].p.px === -0.62 && (await doc()).parts[1].p.py === 0);
await q('wheel-all').click(); await wait(150); check('and the same wheel can be given to every unit', (await doc()).parts.every((x) => x.p.px === -0.62 && x.p.psize === u.p.psize));
await ev(() => { const m = window.__machineBase; m.change(() => { m.addAt; }); m.addAt('pulley', 2, 5); }); await wait(150);
await ev(() => { const m = window.__machineBase; const d = m.S.doc; const unit = d.parts[1]; const wheel = d.parts.at(-1); m.change(() => { d.links.push({ id: 'l900', type: 'belt', a: { part: unit.id, port: 'wheel' }, b: { part: wheel.id, port: 'wheel' }, pins: [], p: { crossed: false, style: 'flat', thick: 1.5, pitch: 1, marks: 'none', color: '#cf4a3c', trim: null, bend: 0.5 } }); }); m.selectIt(null); });
await wait(300); const front = await pixels();
await ev(() => { const m = window.__machineBase; m.change(() => { m.S.doc.parts[1].p.pbehind = true; }); }); await wait(300); const behind = await pixels(); await shot('wheel-behind');
check('a wheel tucked behind its unit is drawn behind it', front.h !== behind.h);
await ev(() => { const m = window.__machineBase; m.change(() => { m.S.doc.links = []; m.S.doc.parts.pop(); }); m.selectIt({ kind: 'part', id: m.S.doc.parts[1].id }, { tab: true }); }); await wait(200);
// casings and stacking
await q('tab-Look').click(); const casings = new Set(); for (const c of ['clear', 'glass', 'solid', 'bare']) { await q(`casing-${c}`).click(); await wait(250); casings.add((await pixels()).h); }
check('four casings each look different', casings.size === 4, casings.size);
await q('casing-clear').click(); await wait(200); const alone = await pixels();
await ev(() => { const m = window.__machineBase; m.change(() => { const base = m.S.doc.parts[0]; m.S.doc.parts.push({ ...structuredClone(base), id: 'p900', type: base.type, layer: 0, x: base.x + 0.5, y: base.y + 0.4 }); }); }); await wait(300);
const stacked = await pixels(); await shot('stacked');
check('a unit behind shows through a see-through one', alone.h !== stacked.h);
await ev(() => { const m = window.__machineBase; m.change(() => { m.S.doc.parts.pop(); }); m.selectIt({ kind: 'part', id: m.S.doc.parts[1].id }, { tab: true }); }); await wait(200);
await q('opt-depth-2').click(); await wait(150);
check('moving it to the front layer uncouples it', (await doc()).parts[1].layer === 2 && (await ev(() => window.__machineBase.S.sim.couplings.length)) === 1);
await ev(() => document.activeElement?.blur()); await page.keyboard.press('['); await wait(150);
check('the [ key sends a part back a layer', (await doc()).parts[1].layer === 1);
await q('tab-Engine').click(); await q('opt-layer-Engine-0').click(); await q('add-cog').click(); await wait(150);
check('new parts go on the chosen layer', (await doc()).parts.at(-1).layer === 0); await q('opt-layer-Engine-1').click();
await q('tab-Goldberg').click(); await wait(200);
check('the Goldberg tab has its chain reactions, toys and connections', await q('example-chain').isVisible() && await q('add-domino').isVisible() && await q('gb-link-rope').isVisible() && (await q('add-m_boiler').count()) === 0);
await q('example-chain').click(); await wait(300);
check('the chain reaction loads from there', (await doc()).name === 'Chain reaction');
await q('tab-Engine').click();

// ---------- building from nothing ----------
await q('menu-file').click(); await q('file-new').click(); await wait(250);
check('New gives an empty workshop', (await doc()).parts.length === 0);
await q('add-motor').click(); await wait(200);
let d = await doc(); const motor = d.parts[0];
check('tapping a palette chip adds that part', d.parts.length === 1 && motor.type === 'motor', d.parts);
let p = await pose(motor.id);
await drag(await at(p.x, p.y), await at(-3, 3));
d = await doc(); check('a part is dragged into place with the mouse', Math.abs(d.parts[0].x + 3) < 0.1 && Math.abs(d.parts[0].y - 3) < 0.1, d.parts[0]);
await q('undo').click(); await wait(200);
const undone = (await doc()).parts[0]; await q('redo').click(); await wait(200);
check('undo and redo move it back and forth', Math.abs(undone.x + 3) > 0.3 && Math.abs((await doc()).parts[0].x + 3) < 0.1, [undone.x]);
// drag a cog from the palette on to the stage, next to the motor, so that it clicks into mesh
const chipBox = await q('add-cog').boundingBox();
await drag({ x: chipBox.x + chipBox.width / 2, y: chipBox.y + chipBox.height / 2 }, await at(-3 + 0.88, 3), 16);
d = await doc(); const cog = d.parts[1];
const gap = cog ? Math.hypot(cog.x - d.parts[0].x, cog.y - d.parts[0].y) : 0;
check('a cog dragged from the palette snaps into mesh', cog?.type === 'cog' && Math.abs(gap - 28 * 0.03) < 0.002 && (await ev(() => window.__machineBase.S.sim.meshes.length)) === 1, [gap]);

await ev(() => { const m = window.__machineBase; m.addAt('pulley', 1, 4.5); m.addAt('pulley', 3.5, 5.5); m.addAt('weight', 3.9, 2); m.addAt('weight', 5.6, 2); m.addAt('tank', -4, 0.6); m.addAt('piston', 0, 0.5); m.addAt('lamp', 5.5, 5); m.addAt('button', -1.5, 5.5); });
d = await doc(); const by = (t, n = 0) => d.parts.filter((x) => x.type === t)[n];
await q('tool-connect').click(); await wait(250);
check('the connect tool offers the kinds of connection on the stage', await q('bar-link-rope').isVisible());
await click(await port(d.parts[0].id, 'wheel')); await click(await port(by('pulley').id, 'wheel'));
check('two axles tapped in turn make a belt', (await doc()).links.filter((l) => l.type === 'belt').length === 1);
await drag(await port(by('tank').id, 'b'), await port(by('piston').id, 'a'));
check('dragging from one dot to another makes a pipe', (await doc()).links.some((l) => l.type === 'pipe'));
await click(await port(by('button').id, 'out')); await click(await port(by('lamp').id, 'in'));
check('a signal and a switch make a wire', (await doc()).links.some((l) => l.type === 'wire'));
await click(await port(by('weight').id, 'hook')); await click(await at(by('pulley', 1).x, by('pulley', 1).y)); await click(await port(by('weight', 1).id, 'hook'));
const rope = (await doc()).links.find((l) => l.type === 'rope');
check('a rope goes from a hook over a pulley to another hook', rope && rope.via.length === 1 && rope.via[0] === by('pulley', 1).id, rope);
await shot('connected');
await q('tool-select').click(); await wait(150);

// ---------- shaping connections ----------
const beforeShaping = await doc();
await ev(() => { const m = window.__machineBase; m.newMachine(); m.addAt('tank', -4, 2); m.addAt('piston', 3, 2); m.addAt('tank', -4, 5); m.addAt('piston', 3, 5); }); await wait(150);
let pl = (await doc()).parts;
await q('tool-connect').click(); await wait(150);
await click(await port(pl[0].id, 'b')); await click(await at(-2, 3.5)); await click(await at(1, 3.52)); await click(await port(pl[1].id, 'a'));
let pipe = (await doc()).links[0];
check('while connecting, taps on empty spots pin the way, and the pins line up', pipe?.type === 'pipe' && pipe.pins.length === 2 && pipe.pins[0][1] === pipe.pins[1][1], pipe?.pins);
await q('tool-select').click(); await q('tab-Look').click();
await click(await at(-0.5, pipe.pins[0][1])); await wait(200);
const handles = () => ev(() => window.__machineBase.pinHandles());
check('tapping a pipe picks it, shows its pins and opens its settings', (await ev(() => window.__machineBase.S.sel?.kind)) === 'link' && (await handles()).filter((h) => h.kind === 'pin').length === 2 && await q('rng-link-thick').isVisible() && await q('pin-add').isVisible());
const ring = (await handles()).filter((h) => h.kind === 'ring')[1]; await drag(ring, await at(-0.5, 4.2));
pipe = (await doc()).links[0];
check('dragging a ring on the line makes a new pin there', pipe.pins.length === 3 && Math.abs(pipe.pins[1][1] - 4.2) < 0.1, pipe.pins);
const pinB = (await handles()).filter((h) => h.kind === 'pin')[1]; await drag(pinB, await at(pipe.pins[0][0] + 0.06, 4.6));
pipe = (await doc()).links[0];
check('a dragged pin snaps upright above its neighbour', pipe.pins[1][0] === pipe.pins[0][0] && Math.abs(pipe.pins[1][1] - 4.6) < 0.1, pipe.pins);
const last = (await handles()).filter((h) => h.kind === 'pin')[1]; await page.mouse.dblclick(last.x, last.y); await wait(200);
check('a double click takes a pin out', (await doc()).links[0].pins.length === 2);
await q('undo').click(); await wait(150); check('and undo brings it back', (await doc()).links[0].pins.length === 3);
const thin = await pixels(); await q('num-link-thick').fill('2.5'); await q('num-link-thick').press('Enter'); await wait(250);
check('a thicker pipe is drawn thicker', (await doc()).links[0].p.thick === 2.5 && (await pixels()).h !== thin.h);
await q('opt-link-route-square').click(); await q('rng-link-bend').fill('0.8'); await q('link-colour-2b67e8').or(q('link-colour-4a73c9')).first().click(); await wait(200);
pipe = (await doc()).links[0];
check('route, bendiness and colour are set', pipe.p.route === 'square' && pipe.p.bend === 0.8 && /^#/.test(pipe.p.color), pipe.p);
const pipes = await doc();
await ev(() => { const m = window.__machineBase; m.newMachine(); m.addAt('motor', -3, 3); m.addAt('pulley', 2, 4); m.addAt('pulley', 4, 1.5); }); await wait(150);
let bw = (await doc()).parts;
await ev((p) => { const m = window.__machineBase; m.setTool('connect'); }, bw); await wait(100);
await click(await port(bw[0].id, 'wheel')); await click(await port(bw[1].id, 'wheel')); await q('tool-select').click();
await ev(() => { const m = window.__machineBase; m.selectIt({ kind: 'link', id: m.S.doc.links[0].id }, { tab: true }); }); await wait(200);
const styles = new Set();
for (const id of ['leather', 'rubber', 'timing', 'roller', 'heavy', 'hemp', 'hazard']) { await q(`belt-${id}`).click(); await wait(200); styles.add((await pixels()).h); await shot(`belt-${id}`); }
check('seven ready-made belts each look different', styles.size === 7 && (await doc()).links[0].p.marks === 'stripes', styles.size);
await q('opt-link-style-chain').click(); await q('opt-link-marks-arrows').click(); await q('num-link-thick').fill('2'); await q('num-link-thick').press('Enter'); await q('num-link-pitch').fill('1.6'); await q('num-link-pitch').press('Enter'); await q('link-trim-cf4a3c').click(); await wait(250);
const bp = (await doc()).links[0].p;
check('style, marks, width, spacing and mark colour are set one by one', bp.style === 'chain' && bp.marks === 'arrows' && bp.thick === 2 && bp.pitch === 1.6 && bp.trim === '#cf4a3c', bp);
await q('stage-run').click(); await wait(250); const r1 = (await pixels()).h; await wait(250); const r2 = (await pixels()).h; await q('stage-reset').click(); await wait(150);
check('the belt moves while the machine runs', r1 !== r2);
await q('link-look-default').click(); await wait(150); await ev((p) => { const m = window.__machineBase; m.setTool('connect'); }, bw); await wait(100);
await click(await port(bw[1].id, 'wheel')); await click(await port(bw[2].id, 'wheel')); await q('tool-select').click();
check('a new belt takes the look chosen for new ones', (await doc()).links[1].p.style === 'chain' && (await doc()).links[1].p.thick === 2);
await ev((d) => { const m = window.__machineBase; m.change(() => { m.S.doc = d; m.S.sel = null; }); }, pipes); await wait(150);
await ev(() => { const m = window.__machineBase; m.setTool('connect'); }); await wait(100);
await click(await port(pl[2].id, 'b')); await click(await port(pl[3].id, 'a')); await q('tool-select').click();
await ev(() => { const m = window.__machineBase; m.selectIt({ kind: 'link', id: m.S.doc.links[0].id }, { tab: true }); }); await wait(150);
await q('link-look-all').click(); await wait(150);
check('one pipe’s look can be given to every pipe', (await doc()).links[1].p.thick === 2.5 && (await doc()).links[1].p.route === 'square');
await q('pin-tidy').click(); await wait(150); await q('pin-clear').click(); await wait(150);
check('Tidy and Clear work on the pins', (await doc()).links[0].pins.length === 0);
await q('pin-add').click(); await wait(150); check('Add a pin puts one on the line', (await doc()).links[0].pins.length === 1);
await shot('pins');

// ---------- auto connect ----------
await ev(() => { const m = window.__machineBase; m.newMachine(); m.addAt('m_boiler', -6, 0.8); m.addAt('m_engine', -4, 0.8); m.addAt('m_compressor', 1, 3); m.addAt('m_pistons', 5, 0.8); m.S.tab = 'Engine'; m.renderPanel(); }); await wait(150);
const autos = () => ev(() => { const d = window.__machineBase.S.doc; return { n: d.links.filter((l) => l.auto).length, kinds: [...new Set(d.links.map((l) => l.type))].sort().join(), on: d.auto.on }; });
await q('eng-auto-now').click(); await wait(200);
const joined = await autos();
check('Connect now joins separate machines with belts and pipes', joined.n >= 5 && joined.kinds === 'belt,pipe' && /Auto connect: /.test(await q('msg').textContent()), joined);
await q('stage-run').click(); await wait(6000);
const spun = await ev(() => { const sim = window.__machineBase.S.sim; const far = [...sim.parts.values()].find((p) => p.part.type === 'm_pistons'); return { w: far.bodies.shaft.w, air: far.air.air.n / far.air.air.V }; });
check('and the far machine then turns and gets air', Math.abs(spun.w) > 1 && spun.air > 1.1, spun);
await q('stage-reset').click(); await wait(200); await q('eng-auto-view').click(); await wait(300); const net = await pixels(); await shot('network'); await q('eng-auto-view').click(); await wait(300);
check('the network view draws differently', net.h !== (await pixels()).h);
await q('chk-eng-auto-on').check(); await wait(200);
await ev(() => window.__machineBase.addAt('pulley', 2, 5.5)); await wait(200);
const more = await autos();
check('with Keep connected on, a new wheel is wired in as it lands', more.on && more.n === joined.n + 1, [joined.n, more.n]);
const gone = await ev(() => { const m = window.__machineBase; const l = m.S.doc.links.find((x) => x.auto && x.type === 'belt'); m.selectIt({ kind: 'link', id: l.id }); return l; });
await ev(() => document.activeElement?.blur()); await page.keyboard.press('Delete'); await wait(200);
check('an automatic connection you remove stays removed', await ev((g) => { const d = window.__machineBase.S.doc; return d.blocked.length === 1 && !d.links.some((l) => l.a.part === g.a.part && l.b.part === g.b.part && l.type === g.type); }, gone));
await q('tab-Links').click(); await q('auto-remove').click(); await wait(200);
check('Remove auto takes them all out and switches it off', (await autos()).n === 0 && !(await autos()).on);

// ---------- settings ----------
await ev((d) => { const m = window.__machineBase; m.change(() => { m.S.doc = d; }); }, beforeShaping);
await ev((id) => { const m = window.__machineBase; m.selectIt({ kind: 'part', id }, { tab: true }); }, cog.id); await wait(200);
await q('num-teeth').fill('30'); await q('num-teeth').press('Enter'); await wait(200);
check('a typed number changes the part', (await doc()).parts[1].p.teeth === 30);
await q('rng-teeth').fill('20'); await wait(200);
check('its slider does too', (await doc()).parts[1].p.teeth === 20);
await ev(() => { const m = window.__machineBase; m.addAt('plank', -4, 6.3); }); await wait(200);
const plank = (await doc()).parts.at(-1);
let hs = await ev((id) => window.__machineBase.handlesOf(id), plank.id);
const turnH = hs.find((h) => h.kind === 'turn'); const centre = await at(plank.x, plank.y);
await drag(turnH, { x: centre.x - 60, y: centre.y - 60 });
const turned = (await doc()).parts.at(-1).a;
check('the round handle turns a part', turned > 30 && turned < 60, turned);
hs = await ev((id) => window.__machineBase.handlesOf(id), plank.id); const sizeH = hs.find((h) => h.kind === 'size');
await drag(sizeH, { x: centre.x + (sizeH.x - centre.x) * 1.5, y: centre.y + (sizeH.y - centre.y) * 1.5 });
check('the square handle sizes it', (await doc()).parts.at(-1).p.length > 3.2, (await doc()).parts.at(-1).p.length);
await ev((id) => window.__machineBase.selectIt({ kind: 'part', id }), plank.id); await q('stage').focus().catch(() => {}); await ev(() => document.activeElement?.blur());
const n0 = (await doc()).parts.length; await page.keyboard.press('Control+d'); await wait(200); await page.keyboard.press('Delete'); await wait(200);
check('Ctrl+D copies a part and Delete removes it', (await doc()).parts.length === n0);

// ---------- running ----------
const design = await doc();
await q('stage-run').click(); await wait(1500);
const mid = { motor: await pose(design.parts[0].id), w: await pose(by('weight', 1).id) };
check('Run turns the motor and what is meshed with it', Math.abs(mid.motor.a) > 1.5, mid.motor);
await click(await at(by('button').x, by('button').y + 0.12)); await wait(600);
check('tapping the button while running lights the lamp', await ev((id) => window.__machineBase.S.sim.parts.get(id).active, by('lamp').id), await ev((p) => { const m = window.__machineBase; const s = m.stageToScreen(p.x, p.y + 0.12); return { msg: m.S.message, mode: m.S.mode, wires: m.S.doc.links.filter((l) => l.type === 'wire'), el: document.elementFromPoint(s.x, s.y)?.className, at: [p.x, p.y] }; }, by('button')));
const mp = await pose(design.parts[0].id); await click(await at(mp.x, mp.y)); await wait(400); const stopped = await pose(design.parts[0].id); await wait(500);
check('tapping the motor switches it off', Math.abs((await pose(design.parts[0].id)).a - stopped.a) < 0.05);
await ev(() => { const m = window.__machineBase; m.reset(); m.addAt('ball', -5, 4); }); const ball = (await doc()).parts.at(-1);
await q('stage-run').click(); await wait(1200);
const b0 = await pose(ball.id);
await page.mouse.move((await at(b0.x, b0.y)).x, (await at(b0.x, b0.y)).y); await page.mouse.down(); const lift = await at(-5.5, 5); await page.mouse.move(lift.x, lift.y, { steps: 10 }); await wait(700);
const held = await pose(ball.id); await page.mouse.up();
check('a loose ball falls, and can be picked up while running', b0.y < 0.5 && held.y > 4, [b0.y, held.y]);
await q('stage-reset').click(); await wait(300);
const after = await pose(ball.id);
check('Reset puts everything back where it was drawn', Math.abs(after.y - 4) < 1e-6 && Math.abs((await pose(design.parts[0].id)).a) < 1e-9 && (await ev(() => window.__machineBase.S.mode)) === 'edit', after);

// ---------- a part can always be moved ----------
const stuck = [];
const kinds = [];
for (const tab of ['Engine', 'Goldberg', 'Items', 'Look']) { await q(`tab-${tab}`).click(); await wait(150); kinds.push(...await ev(() => [...document.querySelectorAll('.chipbtn')].map((b) => b.dataset.testid.slice(4)))); }
for (const type of kinds) {
  await ev((t) => { const m = window.__machineBase; m.newMachine(); m.addAt(t, -1, 3); }, type); await wait(60);
  for (let n = 0; n < 2; n++) {
    const before = (await doc()).parts[0];
    // by the middle of one of its own shapes
    const spot = await ev((i) => { const S = window.__machineBase.S; const P = S.sim.parts.get(S.doc.parts[0].id); const list = Object.values(P.bodies).filter((b) => b.active).flatMap((b) => b.shapes.map((s) => { const x = s.r != null ? s.x : s.v.reduce((t, p) => t + p[0], 0) / s.v.length; const y = s.r != null ? s.y : s.v.reduce((t, p) => t + p[1], 0) / s.v.length; return [b.x + x * Math.cos(b.a) - y * Math.sin(b.a), b.y + x * Math.sin(b.a) + y * Math.cos(b.a)]; })); return list[i ? list.length - 1 : 0]; }, n);
    const from = await at(...spot); await drag(from, { x: from.x + (n ? -70 : 90), y: from.y - 30 }, 5);
    const after = (await doc()).parts[0];
    if (Math.hypot(after.x - before.x, after.y - before.y) < 0.3 || JSON.stringify(after.p) !== JSON.stringify(before.p)) stuck.push(`${type} ${n}`);
  }
}
check('every kind of part, once added, can be dragged again and again without being resized', stuck.length === 0, stuck);
const plankMoves = async (label, prepare) => {
  await ev(() => { const m = window.__machineBase; m.newMachine(); m.addAt('plank', 0, 3); }); await wait(80); await prepare(); await wait(150);
  const from = await at(0, 3); await drag(from, { x: from.x + 90, y: from.y - 40 }, 6);
  const r = await ev(() => ({ x: window.__machineBase.S.doc.parts[0].x, mode: window.__machineBase.S.mode }));
  check(label, r.x > 0.5 && r.mode === 'edit', r);
};
await plankMoves('a part still drags while the machine runs', async () => { await q('stage-run').click(); await wait(300); });
await plankMoves('and when it is paused', async () => { await q('stage-run').click(); await wait(300); await q('stage-run').click(); });
await plankMoves('and from a take on the timeline', async () => { await ev(() => { window.__machineBase.S.length = 1; window.__machineBase.instantTake(); }); await wait(500); });
await ev(() => { const m = window.__machineBase; m.newMachine(); m.addAt('ball', 0, 3); m.addAt('block', 0.1, 3); }); await wait(100);
const pile = (await doc()).parts; const over = await at(0.05, 3); await drag(over, { x: over.x + 90, y: over.y - 40 }, 6);
const pile2 = (await doc()).parts;
check('the part just placed is the one that moves, with another under it', pile2[1].x > pile[1].x + 0.5 && pile2[0].x === pile[0].x, [pile.map((x) => x.x), pile2.map((x) => x.x)]);

await ev(() => { window.__machineBase.S.length = 20; });

// ---------- the examples, recording and the timeline ----------
await q('tab-Engine').click(); await q('example-cogs').click(); await wait(300);
check('an example loads from the panel', (await doc()).name === 'Cog works' && (await ev(() => window.__machineBase.S.take)) === null);
await q('rec').click(); await q('play').click(); await wait(2200); await q('play').click(); await wait(200);
const mid2 = await ev(() => ({ mode: window.__machineBase.S.mode, n: window.__machineBase.S.take?.frames.length, cells: document.querySelectorAll('#strip .cell').length, rec: window.__machineBase.S.recording }));
check('armed record writes the run to the timeline', mid2.n > 30 && mid2.cells === mid2.n, mid2);
await q('rec').click(); await wait(200);
await page.locator('#strip .cell[data-f="10"]').click(); await wait(200);
const f10 = await ev(() => ({ mode: window.__machineBase.S.mode, f: window.__machineBase.S.frame })); const px10 = await pixels();
await page.locator('#strip .cell[data-f="28"]').click(); await wait(200);
check('tapping a frame shows it', f10.mode === 'take' && f10.f === 10 && (await pixels()).h !== px10.h, f10);
await page.locator('#strip .cell[data-f="10"]').click(); await wait(200);
check('and going back shows the same picture again', (await pixels()).h === px10.h);
await q('next').click(); const f11 = await ev(() => window.__machineBase.S.frame); await q('play').click(); await wait(700); await q('play').click();
check('step and play move through the take', f11 === 11 && (await ev(() => window.__machineBase.S.frame)) > 15);
await q('tl-reset').click(); await wait(200);
check('Reset leaves the take on the timeline', (await ev(() => window.__machineBase.S.mode === 'edit' && Boolean(window.__machineBase.S.take))));
for (const [id, secs] of [['chain', 12], ['air', 8], ['pulleys', 8], ['grand', 14]]) {
  const t = await ev(([i, s]) => new Promise((res) => { const m = window.__machineBase; m.loadExample(i); m.S.length = s; m.instantTake(); const tick = () => (m.S.take?.frames.length === s * 30 ? res({ n: m.S.take.frames.length, events: m.S.take.events.length, rang: m.S.take.events.some((e) => e.what === 'ring') }) : setTimeout(tick, 100)); tick(); }), [id, secs]);
  check(`${id}: a take made at once has its frames and events`, t.n === secs * 30 && t.events > 3 && (id !== 'chain' || t.rang), t);
  await ev((f) => window.__machineBase.setFrame(f), id === 'chain' ? 260 : 100); await wait(250); await shot(`ex-${id}`);
}

// ---------- heaps, emitters, the throttle and cutting ----------
const loose = () => ev(() => { const S = window.__machineBase.S; const live = S.sim.bodies.filter((b) => b.dof === 'free' && b.active); const chops = S.sim.events.filter((e) => e.what === 'chop').length; return { n: live.length, asleep: live.filter((b) => b.asleep).length, pieces: live.filter((b) => b.dynamic).length, chops, t: S.sim.t }; });
const warm = (secs) => ev((n) => { const m = window.__machineBase; for (let i = 0; i < n * 30; i++) m.S.sim.step(1 / 30); m.render(); }, secs);
await ev(() => window.__machineBase.reset()); await q('tab-Items').click(); await q('example-yard').click(); await wait(300);
await q('stage-run').click(); await wait(1500); await q('stage-run').click(); await warm(30); await wait(200);
const heap = await loose();
check('the chopping yard pours, slices and heaps up, and the heap settles', heap.n > 40 && heap.pieces > 5 && heap.chops > 5 && heap.asleep > 10, heap);
await shot('yard');
await q('sweep').click(); await wait(300);
check('Sweep up clears the loose things away', (await loose()).n < 8, await loose());
await q('stage-reset').click(); await q('menu-file').click(); await q('file-new').click(); await wait(200);
await q('tab-Items').click(); await q('add-emitter').click(); await wait(200);
const em = (await doc()).parts[0];
await ev((id) => { const m = window.__machineBase; m.change(() => { Object.assign(m.S.doc.parts[0], { x: 0, y: 5 }); }); m.selectIt({ kind: 'part', id }, { tab: true }); }, em.id); await wait(200);
await q('emits-axe').click(); await wait(150);
check('an emitter is told to make axes', (await doc()).parts[0].p.emits === 'axe');
await q('add-throttle').click(); await wait(200);
let dd = await doc(); const lever = dd.parts.find((x) => x.type === 'throttle');
check('one tap adds a throttle wired to it', Boolean(lever) && dd.links.some((l) => l.type === 'wire' && l.a.part === lever.id && l.b.part === em.id), dd.links);
await ev((id) => { const m = window.__machineBase; m.change(() => { Object.assign(m.S.doc.parts.find((x) => x.id === id), { x: 3, y: 3 }); }); m.selectIt(null); }, lever.id); await wait(200);
const knobAt = async (level) => { const [kx, ky] = leverKnob(level); return at(3 + kx, 3 + ky); };
await drag(await knobAt(lever.p.level), await knobAt(0.9));
const set = (await doc()).parts.find((x) => x.id === lever.id);
check('dragging the lever knob sets the speed and leaves the lever in place', set.p.level > 0.8 && set.x === 3 && set.y === 3, [set.p.level, set.x, set.y]);
await q('stage-run').click(); await wait(300); await warm(6); const fast = (await loose()).n;
await drag(await knobAt(set.p.level), await knobAt(0)); await wait(200); const held3 = (await loose()).n; await warm(5); const off = (await loose()).n;
check('while running, the lever slows the emitter and shuts it off at nothing', fast > 6 && off - held3 <= 1, [fast, held3, off]);
await q('stage-reset').click(); await wait(200);
await ev(() => { const m = window.__machineBase; m.newMachine(); m.addAt('barrel', -4, 0.6); m.selectIt({ kind: 'part', id: m.S.doc.parts[0].id }, { tab: true }); }); await wait(200);
await q('emit-copies').click(); await wait(200);
dd = await doc(); const copier = dd.parts.find((x) => x.type === 'emitter');
check('any thing can be turned into an emitter of copies', copier?.tpl?.type === 'barrel', copier);
await ev(() => { const m = window.__machineBase; m.newMachine(); m.addAt('emitter', 0, 5); m.addAt('wire', 0, 3); }); await wait(150);
await q('stage-run').click(); await wait(300); await warm(8); await shot('wire');
check('things falling through the slicing wire come apart', (await loose()).chops > 0 && (await loose()).pieces > 1, await loose());
await q('stage-reset').click(); await wait(200);

// ---------- scaffolding, brackets and hangers ----------
await q('tab-Engine').click(); await q('example-gantry').click(); await q('tab-Look').click(); await wait(300);
const held4 = new Set(); for (const m of ['off', 'auto', 'scaffold', 'wall', 'hung']) { await q(`support-${m}`).click(); await wait(250); held4.add((await pixels()).h); await shot(`support-${m}`); }
check('each way of holding the machines up looks different', held4.size === 5, held4.size);
await q('support-auto').click(); const mats = new Set(); for (const m of ['timber', 'iron', 'steel']) { await q(`support-style-${m}`).click(); await wait(250); mats.add((await pixels()).h); }
check('three materials each look different', mats.size === 3, mats.size);
await q('support-style-mixed').click(); await q('chk-look-supportLoose').check().catch(() => {}); await wait(150);
const tall = (await doc()).parts.find((x) => x.type === 'm_gearbox');
await ev((id) => { window.__machineBase.selectIt({ kind: 'part', id }, { tab: true }); }, tall.id); await wait(200);
const wasHeld = await pixels(); await q('opt-support-off').click(); await wait(250);
check('one unit can be set apart from the rest', (await doc()).parts.find((x) => x.id === tall.id).support === 'off' && (await pixels()).h !== wasHeld.h);
await q('stage-run').click(); await wait(1500);
check('and the gantry runs', await ev(() => Math.abs([...window.__machineBase.S.sim.parts.values()].find((p) => p.part.type === 'm_cogs').bodies.shaft.w) > 0.5));
await q('stage-reset').click(); await wait(200);
await ev(() => { window.__machineBase.loadExample('chain'); });

// ---------- export ----------
await ev(() => { const m = window.__machineBase; m.loadExample('chain'); m.S.length = 2; m.instantTake(); }); await wait(900);
await q('tab-Export').click(); await wait(500);
await q('opt-export-every-4').click(); await q('export-size').selectOption('1280x720'); await wait(300);
const [zip] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), q('export-zip').click()]);
const zipBytes = fs.readFileSync(await zip.path());
const names = [...zipBytes.toString('latin1').matchAll(/PK\x01\x02[\s\S]{42}((?:frames\/machine_\d{4}\.png)|manifest\.json)/g)].map((m) => m[1]);
check('PNG frames export as a ZIP with one picture per chosen frame and a manifest', zip.suggestedFilename() === 'chain-reaction_frames.zip' && names.length === 16 && names.includes('manifest.json') && zipBytes.length > 100000, [zip.suggestedFilename(), names.length, zipBytes.length]);
const png = await ev(async () => { const m = window.__machineBase; const r = await m.exporters.exportPngZip(m.S.take, m.S.look, { ...m.S.x, background: 'transparent', every: 30 }, m.S.view); return { n: r.count, frames: r.manifest.frames, fps: r.manifest.fps, w: r.manifest.canvas.width }; });
check('the manifest records size, rate and frame count', png.n === 2 && png.frames === 2 && png.fps === 1 && png.w === 1280, png);
const [sheet] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), q('export-sheet').click()]);
check('a contact sheet exports', sheet.suggestedFilename().endsWith('.png') && fs.statSync(await sheet.path()).size > 20000);
await wait(400);
const [still] = await Promise.all([page.waitForEvent('download'), q('export-still').click()]);
check('the picture on screen exports', fs.statSync(await still.path()).size > 10000);
const video = await ev(async () => { const m = window.__machineBase; const r = await m.exporters.videoSupport(m.S.take, m.S.x); if (!r.supported) return { supported: false, reason: r.reason }; const out = await m.exporters.exportMp4(m.S.take, m.S.look, { ...m.S.x, every: 4 }, m.S.view); return { supported: true, size: out.blob.size, frames: out.frames }; });
if (video.supported) check('MP4 exports where the browser can encode it', video.size > 5000 && video.frames === 15, video);
else { await wait(300); check('with no video encoder the button is off and says why', await q('export-mp4').isDisabled() && (await q('video-note').textContent()).length > 10, video); }

// ---------- looks, drawing, search ----------
await ev(() => { window.__machineBase.reset(); }); await q('tab-Look').click(); await wait(200);
const looks = new Set();
for (const s of ['workshop', 'blueprint', 'ink', 'night', 'silhouette']) { await q(`style-${s}`).click(); await wait(250); looks.add((await pixels()).h); await shot(`look-${s}`); }
check('each of the five styles draws differently', looks.size === 5, looks.size);
await q('style-workshop').click(); await wait(150);
await q('tool-draw').click(); await wait(200);
const weight = (await doc()).parts.find((x) => x.type === 'weight');
await drag(await at(-2, 6), await at(0, 6.2));
await drag(await at(weight.x - 0.1, weight.y), await at(weight.x + 0.1, weight.y - 0.05));
let ink = (await doc()).ink;
check('lines draw on the backdrop and on a part', ink.length === 2 && ink[0].part === null && ink[1].part === weight.id && ink[0].pts.length > 3, ink.map((s) => [s.part, s.pts.length]));
await q('bar-erase').click(); await drag(await at(-1, 6.5), await at(-1, 5.8));
ink = (await doc()).ink; check('the eraser removes the line it crosses', ink.length === 1 && ink[0].part === weight.id, ink.length);
await q('tool-select').click(); await q('tab-Run').click(); await q('panel-search').fill('gravity'); await wait(250);
check('the search box finds a control', await q('num-world-gravity').isVisible() && !(await q('rec-instant').isVisible()));
await q('panel-search').fill(''); await wait(200);
await q('world-moon').click(); check('a world preset changes gravity', (await doc()).world.gravity === 2);
await q('undo').click(); await wait(200);

// ---------- saving ----------
await ev(() => window.__machineBase.change(() => { window.__machineBase.S.doc.name = 'Kept machine'; }));
const sorted = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? v.map(sorted) : Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])]))) : v);
const kept = await doc(); await wait(900);
await page.reload(); await page.waitForFunction(() => window.__machineBase); await wait(400);
const reopened = await doc(); const takeLength = await ev(() => window.__machineBase.S.take?.frames.length);
check('a reload reopens the same machine, drawing and take', JSON.stringify(sorted(reopened)) === JSON.stringify(sorted(kept)) && takeLength === 60, [takeLength, reopened.name, reopened.parts.length, reopened.ink.length]);
const [saved] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
const file = await saved.path();
await q('menu-file').click(); await q('file-new').click(); await wait(200);
await q('file-input').setInputFiles({ name: 'kept.json', mimeType: 'application/json', buffer: fs.readFileSync(file) }); await wait(400);
check('a saved file opens again', (await doc()).name === 'Kept machine' && (await doc()).parts.length === kept.parts.length);
await q('file-input').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') }); await wait(300);
check('a wrong file is refused and nothing changes', /could not be opened/.test(await q('msg').textContent()) && (await doc()).name === 'Kept machine');
await q('help').click(); check('help opens', await q('help-overlay').isVisible()); await q('help-close').click();

// ---------- a tablet held upright, by finger ----------
const tablet = await (await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true })).newPage(); watch(tablet);
await tablet.goto(url); await tablet.waitForFunction(() => window.__machineBase); await tablet.waitForTimeout(500);
const layout = await tablet.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { stage: r('.stage-wrap').bottom, panel: r('.panel').top, wide: r('.stage-wrap').width, over: document.body.scrollWidth - window.innerWidth, run: r('[data-testid="stage-run"]').height, tool: r('[data-testid="tool-connect"]').height, play: r('[data-testid="play"]').height }; });
check('upright, the stage sits above the panel and the buttons are finger sized', layout.panel >= layout.stage - 1 && layout.wide > 800 && layout.over <= 0 && layout.run >= 44 && layout.tool >= 44 && layout.play >= 44, layout);
await tablet.locator('[data-testid="tab-Goldberg"]').tap(); await tablet.locator('[data-testid="add-ball"]').tap(); await tablet.waitForTimeout(300);
const added = await tablet.evaluate(() => window.__machineBase.S.doc.parts.at(-1));
check('a finger tap on a chip adds the part', added.type === 'ball', added);
const touch = (type, id, pt) => tablet.evaluate(([t, i, p]) => document.querySelector('[data-testid="stage"]').dispatchEvent(new PointerEvent(t, { pointerId: i, pointerType: 'touch', clientX: p.x, clientY: p.y, bubbles: true, cancelable: true, button: 0, isPrimary: i === 11 })), [type, id, pt]);
const tAt = (x, y) => tablet.evaluate(([a, b]) => window.__machineBase.stageToScreen(a, b), [x, y]);
const from = await tAt(added.x, added.y); const to = await tAt(added.x + 1, added.y + 0.5);
await touch('pointerdown', 11, from); for (let i = 1; i <= 8; i++) await touch('pointermove', 11, { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 }); await touch('pointerup', 11, to); await tablet.waitForTimeout(200);
const moved = await tablet.evaluate(() => window.__machineBase.S.doc.parts.at(-1));
check('a finger drags it', Math.abs(moved.x - added.x - 1) < 0.15 && Math.abs(moved.y - added.y - 0.5) < 0.15, [added.x, added.y, moved.x, moved.y]);
const z0 = await tablet.evaluate(() => window.__machineBase.S.view.zoom); const a1 = await tAt(-1, 3); const a2 = await tAt(1, 3);
await touch('pointerdown', 11, a1); await touch('pointerdown', 12, a2);
for (let i = 1; i <= 6; i++) { await touch('pointermove', 11, { x: a1.x - i * 12, y: a1.y }); await touch('pointermove', 12, { x: a2.x + i * 12, y: a2.y }); }
await touch('pointerup', 11, a1); await touch('pointerup', 12, a2); await tablet.waitForTimeout(200);
check('two fingers zoom', (await tablet.evaluate(() => window.__machineBase.S.view.zoom)) > z0 * 1.2);
await tablet.locator('[data-testid="fit"]').tap(); await tablet.waitForTimeout(200);
const hold = await tAt(moved.x, moved.y); await touch('pointerdown', 11, hold); await tablet.waitForTimeout(800);
check('holding a finger on a part opens its menu', await tablet.locator('[data-testid="ctx-delete"]').isVisible());
await touch('pointerup', 11, hold); await tablet.waitForTimeout(100);
await tablet.keyboard.press('Escape'); await tablet.waitForTimeout(100);
await touch('pointerdown', 11, hold); await tablet.waitForTimeout(800); const held1 = await tablet.evaluate((id) => window.__machineBase.S.doc.parts.find((x) => x.id === id), moved.id);
for (let i = 1; i <= 6; i++) await touch('pointermove', 11, { x: hold.x + i * 12, y: hold.y }); await touch('pointerup', 11, { x: hold.x + 72, y: hold.y }); await tablet.waitForTimeout(200);
const held2 = await tablet.evaluate((id) => window.__machineBase.S.doc.parts.find((x) => x.id === id), moved.id);
check('a finger that rests first and then drags still moves the part', held2.x > held1.x + 0.5 && !(await tablet.locator('[data-testid="ctx-delete"]').isVisible()), [held1.x, held2.x]);
const hold2 = await tAt(held2.x, held2.y); await touch('pointerdown', 11, hold2); await tablet.waitForTimeout(800); await touch('pointerup', 11, hold2);
await tablet.locator('[data-testid="ctx-delete"]').tap(); await tablet.waitForTimeout(200);
check('and Delete there removes it', await tablet.evaluate((id) => !window.__machineBase.S.doc.parts.some((x) => x.id === id), moved.id));
await tablet.locator('[data-testid="stage-run"]').tap(); await tablet.waitForTimeout(1500);
check('it runs on the tablet layout', (await tablet.evaluate(() => window.__machineBase.S.sim.t)) > 0.8);
if (shots) await tablet.screenshot({ path: path.join(shots, `mb-tablet-${name}.png`) });

// how quickly it runs
const speed = await ev(() => { const m = window.__machineBase; const out = {}; for (const id of ['cozy', 'bench', 'gantry', 'yard', 'grand', 'boiler', 'chain', 'cogs', 'air', 'pulleys']) { m.loadExample(id); m.step(1); if (id === 'yard') for (let i = 0; i < 1200; i++) m.S.sim.step(1 / 30); const t = performance.now(); for (let i = 0; i < 60; i++) m.step(1); out[id] = Math.round(((performance.now() - t) / 60) * 10) / 10; } return out; });
check('a frame of every example is worked out and drawn well inside its time', Object.values(speed).every((v) => v < 25), speed);

check('no errors in the page', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`${name}: ${count - fails} of ${count} checks passed`);
await browser.close();
process.exit(fails ? 1 : 0);
