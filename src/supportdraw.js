// How the scaffolding, wall brackets and hangers look: timber, iron lattice or steel beams, bolted together.
const COLOUR = { timber: ['#a4763f', '#8a5f31'], iron: ['#585f6b', '#454b55'], steel: ['#9aa7b3', '#7f8d9a'] };

export function bolt(p, x, y, r = 0.022) { p.disc(x, y, r * 1.5, p.pal.flat ? p.pal.paper : '#d9c9a0', p.pal.line, p.lw * 0.4); p.disc(x, y, r * 0.5, p.pal.line, null); }

/** One member between two points, in a style: a squared timber with grain, a pierced iron angle, or a steel I-beam. */
export function member(p, style, [ax, ay], [bx, by], width, shadeAt = 0) {
  const [light, dark] = COLOUR[style]; const dx = bx - ax; const dy = by - ay; const len = Math.hypot(dx, dy); if (len < 0.03) return;
  const c = p.ctx; c.save(); c.translate(ax, ay); c.rotate(Math.atan2(dy, dx));
  const fill = p.fill(shadeAt ? dark : light);
  p.rect(len / 2, 0, len, width, fill, width * 0.12);
  if (style === 'timber') { for (let x = 0.12; x < len - 0.08; x += 0.34) p.line(x, width * ((Math.floor(x * 7) % 3) - 1) * 0.18, Math.min(len - 0.05, x + 0.2), width * ((Math.floor(x * 11) % 3) - 1) * 0.18, p.pal.line, p.lw * 0.35); } else if (style === 'iron') { const step = Math.max(0.14, width * 1.8); for (let x = step / 2; x < len - step / 3; x += step) p.disc(x, 0, width * 0.22, p.pal.paper, p.pal.line, p.lw * 0.35); } else { p.line(0, width * 0.26, len, width * 0.26, p.pal.line, p.lw * 0.45); p.line(0, -width * 0.26, len, -width * 0.26, p.pal.line, p.lw * 0.45); }
  c.restore();
}

/** A thin tension wire with its turnbuckle. */
export function wire(p, [ax, ay], [bx, by], buckle = true) {
  p.line(ax, ay, bx, by, p.pal.line, p.lw * 0.8);
  if (!buckle) return;
  const c = p.ctx; c.save(); c.translate(ax + (bx - ax) * 0.36, ay + (by - ay) * 0.36); c.rotate(Math.atan2(by - ay, bx - ax)); p.rect(0, 0, 0.13, 0.045, p.fill('#d3a03c'), 0.015, p.pal.line, p.lw * 0.6); c.restore();
}
/** A row of rivets along a level member. */
export const rivets = (p, x0, x1, y, gap = 0.22) => { for (let x = x0 + gap / 2; x < x1 - gap / 3; x += gap) p.disc(x, y, 0.012, p.pal.line, null); };
/** Odds and ends hung up inside a bay: a lantern, a coil of rope, a bucket or a spare pulley. */
export function oddment(p, kind, x, top) {
  const y = top - 0.26; p.line(x, top, x, y + 0.08, p.pal.line, p.lw);
  if (kind === 0) { p.rect(x, y, 0.13, 0.17, p.pal.flat ? p.pal.paper : '#ffe3a1', 0.035); p.line(x, y - 0.08, x, y + 0.08, p.pal.line, p.lw * 0.6); p.rect(x, y - 0.1, 0.17, 0.035, p.fill('#5d6572'), 0.008); } else if (kind === 1) { for (const r of [0.11, 0.08, 0.05]) p.disc(x, y - 0.02, r, null, p.fill('#a58455'), 0.028); } else if (kind === 2) { p.shape([[x - 0.1, y + 0.07], [x + 0.1, y + 0.07], [x + 0.07, y - 0.11], [x - 0.07, y - 0.11]], p.fill('#8f9bab')); p.line(x - 0.085, y - 0.01, x + 0.085, y - 0.01, p.pal.line, p.lw * 0.6); } else { p.disc(x, y, 0.09, p.fill('#d3a03c')); p.disc(x, y, 0.028, p.pal.line, null); p.line(x - 0.09, y, x - 0.09, y - 0.22, p.fill('#a58455'), 0.022); }
}

function scaffold(p, s) {
  const t = s.thick; const thin = t * 0.58;
  for (const b of s.bays) {
    const a = [b.from, b.low]; const c = [b.to, b.low]; const d = [b.from, b.high]; const e = [b.to, b.high]; const mid = [(b.from + b.to) / 2, b.high];
    if (b.brace === 'x') { member(p, s.style, a, e, thin, 1); member(p, s.style, c, d, thin, 1); } else if (b.brace === 'k') { member(p, s.style, a, mid, thin, 1); member(p, s.style, c, mid, thin, 1); } else if (b.brace === 'zig') member(p, s.style, (Math.round(b.low * 2) % 2 ? a : c), (Math.round(b.low * 2) % 2 ? e : d), thin, 1);
    else { for (let x = b.from + 0.3; x < b.to - 0.2; x += (b.to - b.from) / 3) member(p, s.style, [x, b.low], [x, b.high], thin * 0.75, 1); member(p, s.style, a, e, thin * 0.7, 1); }
    member(p, s.style, d, e, thin);
    // fine bracing, gusset plates in the corners and a bolted boss where the braces cross
    const w = b.to - b.from; const h = b.high - b.low; const k = Math.min(0.13, w / 5, h / 4);
    if (b.brace === 'zig' || b.brace === 'ladder') wire(p, [b.from, b.high], [b.to, b.low]); else if (h > 0.5) { p.line((b.from + b.to) / 2, b.low, (b.from + b.to) / 2, b.high, p.pal.line, p.lw * 0.7); }
    for (const [x, y, dx, dy] of [[b.from, b.low, 1, 1], [b.to, b.low, -1, 1], [b.from, b.high, 1, -1], [b.to, b.high, -1, -1]]) { p.shape([[x, y], [x + dx * k, y], [x, y + dy * k]], p.fill('#5d6572'), p.pal.line, p.lw * 0.5); p.disc(x + dx * k * 0.3, y + dy * k * 0.3, 0.011, p.fill('#d9c9a0'), null); }
    if (b.brace === 'x') { const x = (b.from + b.to) / 2; const y = (b.low + b.high) / 2; p.disc(x, y, Math.min(0.06, h / 8), p.fill('#5d6572')); for (const [dx, dy] of [[-0.025, 0], [0.025, 0], [0, -0.025], [0, 0.025]]) p.disc(x + dx, y + dy, 0.008, p.fill('#d9c9a0'), null); }
    rivets(p, b.from + 0.1, b.to - 0.1, b.high);
  }
  // something hung up in a bay here and there
  s.bays.filter((b) => b.high - b.low > 0.5 && b.to - b.from > 0.6).forEach((b, i) => { if ((i + Math.floor(s.seed * 7)) % 3 === 0) oddment(p, (i + Math.floor(s.seed * 11)) % 4, b.from + (b.to - b.from) * (i % 2 ? 0.3 : 0.7), b.high - thin / 2); });
  for (const leg of s.legs) {
    // a heavy load stands on doubled uprights
    if (s.load >= 3) member(p, s.style, [leg.x + t * 0.85, leg.foot], [leg.x + t * 0.85, leg.top - t], t * 0.55, 1);
    member(p, s.style, [leg.x, leg.foot], [leg.x, leg.top], t);
    if (s.style === 'timber') p.shape([[leg.x - t * 1.5, leg.foot], [leg.x + t * 1.5, leg.foot], [leg.x + t, leg.foot + 0.1], [leg.x - t, leg.foot + 0.1]], p.fill('#9a968c'));
    else { p.rect(leg.x, leg.foot + 0.035, t * 2.4, 0.07, p.fill('#5d6572'), 0.015); for (const k of [-0.75, 0.75]) bolt(p, leg.x + k * t, leg.foot + 0.035, 0.014); }
    // splices up a long upright
    for (let y = leg.foot + 1.9; y < leg.top - 0.5; y += 1.9) { p.rect(leg.x, y + 0.5, t * 1.35, 0.2, p.fill('#5d6572'), 0.01); for (const k of [-0.05, 0.05]) bolt(p, leg.x, y + 0.5 + k, 0.012); }
  }
  for (const q of s.platforms) {
    p.rect((q.x0 + q.x1) / 2, q.y, q.x1 - q.x0, 0.07, p.fill('#b98a55'), 0.012);
    if (s.seed > 0.6) for (let x = q.x0 + 0.08; x < q.x1 - 0.1; x += 0.2) p.shape([[x, q.y - 0.03], [x + 0.07, q.y - 0.03], [x + 0.11, q.y + 0.03], [x + 0.04, q.y + 0.03]], p.fill('#e7a91f'), null);
    if (q.rail) { for (let x = q.x0; x <= q.x1 + 0.01; x += (q.x1 - q.x0) / Math.max(2, Math.round((q.x1 - q.x0) / 0.5))) p.line(x, q.y + 0.03, x, q.y + 0.34, p.pal.line, p.lw); p.line(q.x0, q.y + 0.34, q.x1, q.y + 0.34, p.pal.line, p.lw * 1.4); }
  }
  // a ladder up one side of a tall one
  if (s.ladder) { const { x, low, high } = s.ladder; for (const k of [-0.09, 0.09]) p.line(x + k, low, x + k, high, p.pal.line, p.lw * 1.2); for (let y = low + 0.18; y < high; y += 0.18) p.line(x - 0.09, y, x + 0.09, y, p.pal.line, p.lw); }
  for (const q of s.packs) p.rect(q.x, (q.from + q.to) / 2, 0.36, q.to - q.from, p.fill('#8a5f31'), 0.008);
  for (const [a, b] of s.knees || []) { member(p, s.style, a, b, thin * 0.8, 1); bolt(p, ...a, 0.014); }
  if (s.beam) { member(p, s.style, [s.beam.x0, s.beam.y - t / 2], [s.beam.x1, s.beam.y - t / 2], t); rivets(p, s.beam.x0, s.beam.x1, s.beam.y - t * 0.2, 0.16); for (const x of [s.beam.x0, s.beam.x1]) p.rect(x, s.beam.y - t / 2, 0.05, t * 1.25, p.fill('#5d6572'), 0.008); }
  // gussets where the uprights meet what they carry
  for (const leg of s.legs) { if (s.beam) { for (const d of [-1, 1]) { const x = leg.x + d * t / 2; if (x + d * 0.14 > s.beam.x0 && x + d * 0.14 < s.beam.x1) p.shape([[x, leg.top - t], [x + d * 0.14, leg.top - t], [x, leg.top - t - 0.14]], p.fill('#5d6572')); } bolt(p, leg.x, leg.top - t / 2); } else { p.rect(leg.x, leg.top - 0.03, t * 2, 0.07, p.fill('#5d6572'), 0.015); bolt(p, leg.x, leg.top - 0.03, 0.016); } }
}

function wall(p, s) {
  const t = s.thick;
  for (const a of s.anchors) {
    const x = s.side ? a.x - s.side * 0.07 : a.x; const w = s.side ? 0.14 : 0.34;
    p.rect(x, a.y, w, a.h, p.fill('#5d6572'), 0.025);
    for (const dy of [-a.h / 2 + 0.065, a.h / 2 - 0.065]) { if (s.side) bolt(p, x, a.y + dy); else for (const dx of [-0.1, 0.1]) bolt(p, x + dx, a.y + dy); }
  }
  for (const [a, b] of s.lattice || []) { member(p, s.style, a, b, t * 0.34, 1); bolt(p, ...b, 0.012); }
  for (const [from, to] of s.struts) member(p, s.style, from, to, t * 0.75, 1);
  if (s.beam) rivets(p, Math.min(s.beam.from, s.beam.to), Math.max(s.beam.from, s.beam.to), s.beam.y - t * 0.2, 0.16);
  if (s.tie) { p.line(...s.tie[0], ...s.tie[1], p.pal.line, p.lw * 2); wire(p, s.tie[0], s.tie[1]); bolt(p, ...s.tie[1], 0.03); }
  if (s.beam) member(p, s.style, [s.beam.from, s.beam.y - t / 2], [s.beam.to, s.beam.y - t / 2], t);
  for (const [from, to] of s.struts) { bolt(p, ...from, 0.018); bolt(p, to[0], s.beam ? to[1] - t / 2 : to[1], 0.018); }
}

function hung(p, s) {
  for (const q of s.ties || []) { wire(p, [q.a, q.low], [q.b, q.high]); wire(p, [q.b, q.low], [q.a, q.high], false); p.disc((q.a + q.b) / 2, (q.low + q.high) / 2, 0.035, p.fill('#5d6572')); }
  for (const h of s.hangers) {
    // a shackle at the foot of each
    p.disc(h.x, h.from + 0.13, 0.04, null, p.pal.line, p.lw * 1.8); bolt(p, h.x, h.from + 0.17, 0.012);
    const len = h.to - h.from;
    if (s.kind === 'chain') {
      const n = Math.max(2, Math.round(len / 0.14)); const step = len / n;
      for (let i = 0; i < n; i++) { const y = h.from + (i + 0.5) * step; const c = p.ctx; c.save(); c.translate(h.x, y); c.beginPath(); c.ellipse(0, 0, i % 2 ? s.thick * 0.35 : s.thick * 0.85, step * 0.66, 0, 0, Math.PI * 2); p.finish(null, p.pal.line, p.lw * 2); c.beginPath(); c.ellipse(0, 0, i % 2 ? s.thick * 0.35 : s.thick * 0.85, step * 0.66, 0, 0, Math.PI * 2); p.finish(null, p.fill('#8f9bab'), p.lw * 0.9); c.restore(); }
    } else {
      p.line(h.x, h.from, h.x, h.to, p.pal.line, s.thick * 0.6 + p.lw); p.line(h.x, h.from, h.x, h.to, p.fill('#8f9bab'), s.thick * 0.6);
      if (len > 0.5) { const y = h.from + len * (0.35 + s.seed * 0.3); p.rect(h.x, y, s.thick * 2.2, 0.2, p.fill('#d3a03c'), 0.03); p.line(h.x - s.thick, y, h.x + s.thick, y, p.pal.line, p.lw * 0.6); }
    }
    // an eye bolt where it takes hold
    p.disc(h.x, h.from + 0.05, 0.05, null, p.pal.line, p.lw * 2.2); p.rect(h.x, h.from + 0.005, 0.16, 0.05, p.fill('#5d6572'), 0.01);
    p.rect(h.x, h.to - 0.02, 0.18, 0.06, p.fill('#5d6572'), 0.01);
  }
  // straps catch hold under the bottom of a stack
  if (s.straps) member(p, s.style, [s.hangers[0].x - 0.06, s.y0 - s.thick], [s.hangers.at(-1).x + 0.06, s.y0 - s.thick], s.thick * 2);
  if (s.beam) { const t = s.thick * 2.2; member(p, s.style, [s.beam.x0, s.beam.y + t / 2], [s.beam.x1, s.beam.y + t / 2], t); rivets(p, s.beam.x0, s.beam.x1, s.beam.y + t * 0.18, 0.14); for (const x of [s.beam.x0, s.beam.x1]) p.rect(x, s.beam.y + t / 2, 0.06, t * 1.3, p.fill('#5d6572'), 0.008); for (const h of s.hangers) if (h.to >= s.beam.y - 0.01) bolt(p, h.x, s.beam.y + t / 2); }
}

export function drawSupports(p, plan, layer) {
  for (const s of plan) if (s.layer === layer) ({ scaffold, wall, hung })[s.mode](p, s);
}
