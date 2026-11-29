// Gentle workshop sounds, all made on the spot: nothing is loaded. Quiet by design.
// A browser only lets sound start after a tap, so call wake() from one.

export function createSound() {
  let ac = null; let out = null; let hum = null; let noise = null; let level = 0.6;
  const wake = () => {
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        out = ac.createGain(); out.gain.value = level; out.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); let last = 0;
        for (let i = 0; i < d.length; i++) { last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = last; }
        // the room itself: a very quiet low rustle, up while the machine runs
        const src = ac.createBufferSource(); src.buffer = noise; src.loop = true; const low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 240;
        hum = ac.createGain(); hum.gain.value = 0; src.connect(low).connect(hum).connect(out); src.start();
      }
      ac.resume?.();
    } catch { ac = null; }
    return Boolean(ac);
  };
  const tone = (freq, length, { type = 'sine', vol = 0.1, to = null, at = 0 } = {}) => {
    const t = ac.currentTime + at; const o = ac.createOscillator(); const g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(out); o.start(t); o.stop(t + length + 0.02);
  };
  const puff = (freq, length, vol, q = 1) => {
    const t = ac.currentTime; const s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + length + 0.02);
  };
  const sounds = {
    bell: (pitch = 880) => { tone(pitch, 1.2, { vol: 0.09 }); tone(pitch * 2.76, 0.5, { vol: 0.03 }); },
    whistle: (pitch = 600) => { tone(pitch * 0.96, 0.6, { type: 'triangle', vol: 0.06, to: pitch }); tone(pitch * 1.5, 0.55, { vol: 0.025 }); puff(pitch * 2.5, 0.5, 0.05); },
    chuff: () => puff(420, 0.2, 0.2, 0.8),
    tick: (hi) => { tone(hi ? 1500 : 1100, 0.035, { type: 'triangle', vol: 0.05 }); },
    click: () => tone(320, 0.045, { type: 'square', vol: 0.025 }),
    clink: () => { tone(1240, 0.12, { type: 'triangle', vol: 0.045 }); tone(1870, 0.09, { vol: 0.025, at: 0.01 }); },
    burn: () => puff(180, 0.5, 0.18, 0.6),
    thud: () => tone(150, 0.1, { to: 70, vol: 0.06 }),
    chop: () => { puff(2600, 0.09, 0.14, 1.5); tone(220, 0.08, { to: 90, vol: 0.05 }); },
    purr: () => { for (let i = 0; i < 14; i++) tone(62, 0.07, { type: 'sawtooth', vol: 0.035, at: i * 0.075 }); },
  };
  return {
    wake,
    get ready() { return Boolean(ac); },
    setLevel(v) { level = v; if (out) out.gain.value = v; },
    running(on) { if (hum) hum.gain.setTargetAtTime(on ? 0.16 : 0, ac.currentTime, 0.4); },
    play(name, arg) { if (ac && level > 0) sounds[name]?.(arg); },
  };
}

/** Which sound goes with something that happened, as [name, argument], or null. */
export function soundOf(part, what) {
  if (what === 'ring') return ['bell', part.p.pitch];
  if (what === 'whistle') return ['whistle', part.p.pitch];
  if (what === 'tick') return ['tick', false];
  if (what === 'stamp') return ['clink'];
  if (what === 'burn') return ['burn'];
  if (what === 'purr') return ['purr'];
  if (what === 'chop') return ['chop'];
  if (what === 'click') return ['click'];
  if (what === 'drop') return ['thud'];
  if (what === 'release' || what === 'on') return ['click'];
  return null;
}
