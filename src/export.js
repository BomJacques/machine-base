// Exports. Every frame goes through drawMachine, the same call the stage uses.
import { drawMachine } from './draw.js';
import { viewerFor } from './take.js';
import { ZipWriter } from '../lib/zip.js';
import { detectH264, encodeH264 } from '../lib/video.js';

export const SIZES = [['1920x1080', 'HD 1920 × 1080'], ['1280x720', '1280 × 720'], ['1080x1080', 'Square 1080'], ['2048x1536', 'iPad 2048 × 1536'], ['3840x2160', '4K 3840 × 2160']];
export const EXPORT_DEFAULTS = Object.freeze({ size: '1920x1080', view: 'stage', background: 'solid', every: 1, wires: true });
export const sizeOf = (x) => { const [w, h] = String(x.size).split('x').map(Number); return w > 0 && h > 0 ? { width: w, height: h } : { width: 1920, height: 1080 }; };

export const makeCanvas = (w, h) => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
};
export function toBlob(canvas, type = 'image/png') {
  if (canvas.convertToBlob) return canvas.convertToBlob({ type });
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image.'))), type));
}
export const slug = (s) => String(s || 'machine').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'machine';

/** The frame numbers an export covers. */
export const frameList = (take, x) => { const out = []; for (let i = 0; i < take.frames.length; i += Math.max(1, x.every)) out.push(i); return out; };

export function renderFrame(sim, look, x, view, canvas = null, transparent = x.background === 'transparent') {
  const { width, height } = sizeOf(x);
  const c = canvas || makeCanvas(width, height);
  drawMachine(c.getContext('2d'), sim, { look: { ...look, wires: look.wires && x.wires }, view: x.view === 'stage' ? {} : view, transparent, live: true }, c.width, c.height);
  return c;
}

export function manifest(take, x, frames) {
  const { width, height } = sizeOf(x); const kind = new Map(take.doc.parts.map((q) => [q.id, q.type]));
  return {
    format: 'machine-base-export', version: 1, createdAt: new Date().toISOString(), machine: take.doc.name,
    fps: take.fps / Math.max(1, x.every), recordedFps: take.fps, everyNthFrame: Math.max(1, x.every), frames: frames.length, canvas: { width, height }, background: x.background,
    events: take.events.map((e) => ({ frame: e.frame + 1, seconds: Math.round((e.frame / take.fps) * 1000) / 1000, part: kind.get(e.id) || e.id, id: e.id, event: e.what })),
  };
}

export async function exportPngZip(take, look, x, view, { onProgress, signal } = {}) {
  const sim = viewerFor(take); const list = frameList(take, x); const writer = new ZipWriter();
  const { width, height } = sizeOf(x); const scratch = makeCanvas(width, height); const files = [];
  for (let n = 0; n < list.length; n++) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    sim.apply(take.frames[list[n]]);
    renderFrame(sim, look, x, view, scratch);
    const file = `frames/machine_${String(n + 1).padStart(4, '0')}.png`;
    await writer.add(file, await toBlob(scratch)); files.push({ file, takeFrame: list[n] + 1 });
    onProgress?.({ done: n + 1, total: list.length });
  }
  const man = { ...manifest(take, x, list), files };
  await writer.add('manifest.json', JSON.stringify(man, null, 1));
  return { blob: writer.finish(), name: `${slug(take.doc.name)}_frames.zip`, count: list.length, manifest: man };
}

export function videoSupport(take, x) { const { width, height } = sizeOf(x); return detectH264(width, height, take.fps / Math.max(1, x.every), 12); }

export async function exportMp4(take, look, x, view, { onProgress, signal } = {}) {
  const sim = viewerFor(take); const list = frameList(take, x); const { width, height } = sizeOf(x); const scratch = makeCanvas(width, height);
  const r = await encodeH264({
    width, height, fps: take.fps / Math.max(1, x.every), count: list.length, bitrateMbps: 12, signal,
    getFrame: async (i) => { sim.apply(take.frames[list[i]]); renderFrame(sim, look, x, view, scratch, false); return scratch; },
    onFrame: (n) => onProgress?.({ done: n, total: list.length }),
  });
  return { blob: r.blob, name: `${slug(take.doc.name)}.mp4`, codec: r.codec, frames: r.frames };
}

/** One picture holding up to 48 frames spread evenly across the take, numbered. */
export async function contactSheet(take, look, x, view, { columns = 6, max = 36, cellW = 480 } = {}) {
  const sim = viewerFor(take); const { width, height } = sizeOf(x); const cellH = Math.round((cellW * height) / width);
  const n = Math.min(max, take.frames.length);
  const list = Array.from({ length: n }, (_, i) => Math.round((i * (take.frames.length - 1)) / Math.max(1, n - 1)));
  const rows = Math.ceil(n / columns); const sheet = makeCanvas(columns * cellW, rows * cellH); const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, sheet.width, sheet.height);
  const tile = makeCanvas(cellW, cellH);
  for (let i = 0; i < n; i++) {
    sim.apply(take.frames[list[i]]);
    renderFrame(sim, look, x, view, tile, false);
    const x0 = (i % columns) * cellW; const y0 = Math.floor(i / columns) * cellH;
    ctx.drawImage(tile, x0, y0); ctx.strokeStyle = '#999'; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, y0 + 0.5, cellW - 1, cellH - 1);
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(x0 + 4, y0 + 4, 64, 22); ctx.fillStyle = '#222'; ctx.font = '600 15px system-ui, sans-serif'; ctx.fillText(`${list[i] + 1}`, x0 + 10, y0 + 20);
  }
  return { blob: await toBlob(sheet), name: `${slug(take.doc.name)}_contact_sheet.png`, count: n };
}

/** Download, or share where the browser supports it. */
export async function deliver(blob, fileName) {
  const file = new File([blob], fileName, { type: blob.type });
  const touch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /iPad|iPhone|Macintosh/.test(navigator.userAgent));
  if (touch && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = fileName; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'downloaded';
}
