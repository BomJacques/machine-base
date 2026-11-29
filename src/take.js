// A take: a run of the machine written down frame by frame, with the machine as it was when it ran, so it plays back exactly.
import { createSim, runTake } from './sim.js';
import { cleanDoc } from './doc.js';

export const MAX_SECONDS = 60;
/** Raised whenever the pieces a snapshot lists change, so that older takes are left alone rather than played back wrongly. */
const VERSION = 3;
export const FPS_CHOICES = [12, 24, 30, 60];

export function newTake(doc, fps, sim) {
  return { v: VERSION, doc: structuredClone(doc), fps, frames: [sim.snapshot()], events: [], born: sim.born.slice(), seen: sim.logged };
}

/** Writes down the state of the sim after a step, and what happened during it. */
export function recordFrame(take, sim) {
  take.frames.push(sim.snapshot());
  for (let i = take.born.length; i < sim.born.length; i++) take.born.push(sim.born[i]);
  const fresh = sim.logged - take.seen; take.seen = sim.logged;
  if (fresh > 0) for (const e of sim.events.slice(-fresh)) take.events.push({ frame: take.frames.length - 1, id: e.id, what: e.what });
}

/** Runs the machine at once, without showing it, and hands back the take. */
export function makeTake(doc, seconds, fps) {
  const r = runTake(structuredClone(doc), seconds, fps);
  return { v: VERSION, doc: structuredClone(doc), fps, frames: r.frames, born: r.sim.born, events: r.events.map((e) => ({ frame: e.frame, id: e.id, what: e.what })) };
}

/** A sim to show a take with. It is never stepped: frames are laid onto it. */
export const viewerFor = (take) => { const sim = createSim(take.doc); for (const rec of take.born || []) sim.addPiece(rec); return sim; };

export function cleanTake(raw) {
  if (!raw || raw.v !== VERSION || !Array.isArray(raw.frames) || !raw.frames.length) return null;
  const doc = cleanDoc(raw.doc); if (!doc) return null;
  const nums = (a) => Array.isArray(a) && a.every(Number.isFinite);
  const frames = raw.frames.slice(0, MAX_SECONDS * 60);
  if (!frames.every((f) => f && Number.isFinite(f.t) && nums(f.m) && f.m.length % 8 === 0 && nums(f.air) && nums(f.parts) && nums(f.w) && (f.h == null || (Array.isArray(f.h) && f.h.every(nums))))) return null;
  const events = (Array.isArray(raw.events) ? raw.events : []).filter((e) => e && Number.isInteger(e.frame) && typeof e.id === 'string' && typeof e.what === 'string').slice(0, 20000);
  const shape = (s) => s && (Number.isFinite(s.r) ? Number.isFinite(s.x) && Number.isFinite(s.y) : Array.isArray(s.v) && s.v.length > 2 && s.v.every((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])));
  const born = Array.isArray(raw.born) ? raw.born : [];
  if (born.length > 20000 || !born.every((r) => r && typeof r.part === 'string' && Array.isArray(r.shapes) && r.shapes.length && r.shapes.every(shape) && [r.x, r.y, r.a, r.density].every(Number.isFinite))) return null;
  return { born, v: VERSION, doc, fps: FPS_CHOICES.includes(raw.fps) ? raw.fps : 30, frames, events };
}

/** The take as it is saved: without the counters used while recording. */
export const plainTake = (take) => (take ? { v: take.v, born: take.born, doc: take.doc, fps: take.fps, frames: take.frames, events: take.events } : null);
