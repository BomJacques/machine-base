// Parts drawn from Blender renders instead of line art. A trial: only the boiler so far, and only when a
// boiler is set to it. Until the pictures are ready, and without a screen, the line art is used.
import { RENDERS } from './renderart.js';
import { TAU } from './geom.js';

const images = new Map(); const waiting = new Set();
function picture(name) {
  if (typeof Image === 'undefined') return null;
  let im = images.get(name);
  if (!im) { im = new Image(); images.set(name, im); im.onload = () => waiting.forEach((fn) => fn()); im.src = RENDERS[name]; }
  return im.complete && im.naturalWidth ? im : null;
}
/** Calls fn whenever a picture arrives, and starts them all loading so that exports have them. */
export function loadRenders(fn) { waiting.add(fn); for (const name of Object.keys(RENDERS)) picture(name); }

/** A picture, w by h metres, centred on (x, y) and turned; the stage counts y upwards, pictures down. */
function stamp(c, im, x, y, w, h, turn = 0) { c.save(); c.translate(x, y); c.rotate(turn); c.scale(1, -1); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore(); }

// the places the pieces were rendered at (art/blender/boiler.py)
const MOUTH = { x: -0.12, y: -0.54 }; const DIAL = { x: -0.12, y: 0.1 }; const FRAMES = 6; const CELL = 0.28; const WIDE = 0.8125;

/** The inside of the boiler module from the renders. Returns false if they are not ready. heat and steam run 0 to 1. */
export function renderedBoiler(c, t, heat, steam) {
  const body = picture('boiler-body'); const flames = picture('boiler-flames'); const grate = picture('boiler-grate'); const needle = picture('boiler-needle');
  if (!body || !flames || !grate || !needle) return false;
  c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  stamp(c, body, 0, 0, 2, 1.6015625);
  // six frames of fire, one above another in the picture; a bigger fire stands taller
  const frame = Math.floor(t * 10) % FRAMES; const cell = flames.naturalHeight / FRAMES; const tall = CELL * (0.85 + 0.25 * heat);
  c.save(); c.translate(MOUTH.x, MOUTH.y); c.scale(1, -1); c.drawImage(flames, 0, frame * cell, flames.naturalWidth, cell, -WIDE / 2, -tall, WIDE, tall); c.restore();
  stamp(c, grate, MOUTH.x, MOUTH.y + 0.05, WIDE, 0.125);
  stamp(c, needle, DIAL.x, DIAL.y, 0.375, 0.375, TAU * 0.625 - Math.max(0, Math.min(1, steam)) * TAU * 0.75);
  c.restore();
  return true;
}
