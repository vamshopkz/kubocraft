// Звуки Кубокрафта — все придуманы прямо в коде (синтезатор), без чужих записей.
import { G } from './g.js?v=0.4.0';

let ctx = null, master = null, musicGain = null, noiseBuf = null;

function init() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

const MAT = {
  stone: [900, 6, 0.12], wood: [420, 4, 0.12], dirt: [260, 2, 0.1], grass: [1800, 1.5, 0.09], sand: [2600, 1, 0.1],
  snow: [1300, 1.2, 0.1], glass: [3000, 8, 0.07], fluff: [500, 1, 0.08], metal: [2400, 10, 0.1],
};

function noise(freq, q, dur, vol, type = 'bandpass', when = 0) {
  const t = ctx.currentTime + when;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.playbackRate.value = 0.7 + Math.random() * 0.6;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t, Math.random() * 0.5, dur + 0.05);
}

function tone(f0, f1, dur, vol, type = 'sine', when = 0) {
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

export const SFX = {
  init,
  // нотный блок: 16 нот подряд (две октавы)
  note(i) {
    if (!ctx) return;
    const f = 370 * Math.pow(2, i / 12);
    tone(f, f, 0.6, 0.22, 'triangle'); tone(f * 2, f * 2, 0.3, 0.06, 'sine');
  },
  // проигрыватель: короткая весёлая мелодия
  melody() {
    if (!ctx) return;
    const N = [0, 4, 7, 12, 7, 4, 5, 9, 12, 9, 5, 2, 7, 11, 14, 12];
    N.forEach((n, i) => { const f = 330 * Math.pow(2, n / 12); tone(f, f, 0.3, 0.14, 'triangle', i * 0.25); if (i % 4 === 0) tone(f / 2, f / 2, 0.5, 0.1, 'sine', i * 0.25); });
  },
  get ctx() { init(); return ctx; },
  setVolume(v, m) { init(); master.gain.value = v; musicGain.gain.value = m * 0.35; },
  play(name, mat) {
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const [f, q, d] = MAT[mat] || MAT.stone;
    switch (name) {
      case 'break': noise(f, q, d * 1.6, 0.5); noise(f * 0.6, q, d, 0.3, 'bandpass', 0.03); if (mat === 'glass') tone(2400, 1800, 0.25, 0.15, 'triangle'); break;
      case 'place': noise(f * 0.8, q, d, 0.4); break;
      case 'hit': noise(f, q, d * 0.6, 0.18); break;
      case 'step': noise(f, q, d * 0.5, 0.08); break;
      case 'hurt': tone(320, 140, 0.22, 0.25, 'square'); break;
      case 'eat': noise(900, 2, 0.07, 0.25); break;
      case 'burp': tone(160, 90, 0.25, 0.25, 'sawtooth'); break;
      case 'pop': tone(600, 1300, 0.08, 0.15); break;
      case 'xp': tone(1200, 1500, 0.1, 0.08, 'triangle'); tone(1600, 1900, 0.1, 0.06, 'triangle', 0.05); break;
      case 'level': [523, 659, 784, 1046].forEach((n, i) => tone(n, n, 0.25, 0.12, 'triangle', i * 0.08)); break;
      case 'click': tone(900, 700, 0.04, 0.08, 'square'); break;
      case 'explode': noise(120, 0.6, 1.6, 0.9, 'lowpass'); noise(600, 0.5, 0.5, 0.5, 'lowpass'); tone(70, 30, 1.2, 0.4, 'sawtooth'); break;
      case 'fuse': noise(4000, 1, 1.2, 0.18, 'highpass'); break;
      case 'anvil': tone(1250, 1180, 0.5, 0.18, 'triangle'); tone(1870, 1800, 0.35, 0.1, 'triangle'); noise(2000, 2, 0.1, 0.3); break;
      case 'anvil_break': noise(900, 0.6, 0.6, 0.6); tone(600, 200, 0.4, 0.2, 'square'); break;
      case 'bounce': tone(220, 520, 0.15, 0.2, 'sine'); break;
      case 'splash': noise(800, 0.7, 0.4, 0.3, 'lowpass'); break;
      case 'portal': noise(300, 0.5, 2.2, 0.25, 'lowpass'); tone(80, 220, 2, 0.12, 'sawtooth'); break;
      case 'fluff': tone(900, 1400, 0.12, 0.1); tone(1300, 900, 0.1, 0.08, 'sine', 0.12); break;
      case 'cow': tone(170, 120, 0.7, 0.14, 'sawtooth'); break;
      case 'chicken': tone(1400, 1100, 0.06, 0.08, 'square'); tone(1500, 1200, 0.06, 0.07, 'square', 0.1); break;
      case 'shadow': noise(200, 1, 0.5, 0.25, 'lowpass'); tone(90, 60, 0.5, 0.1, 'sawtooth'); break;
      case 'guardian': tone(55, 40, 1.2, 0.3, 'sawtooth'); noise(120, 2, 1, 0.25, 'lowpass'); break;
      case 'fire': noise(1500, 0.8, 0.3, 0.2, 'highpass'); break;
      case 'throw': noise(1200, 1, 0.2, 0.15, 'highpass'); break;
      case 'chat': tone(880, 880, 0.06, 0.06, 'sine'); tone(1320, 1320, 0.06, 0.05, 'sine', 0.06); break;
      // 0.4: голоса существ
      case 'pig': tone(260, 180, 0.25, 0.12, 'sawtooth'); tone(240, 170, 0.2, 0.1, 'sawtooth', 0.22); break;
      case 'horse': tone(700, 300, 0.5, 0.12, 'sawtooth'); break;
      case 'squeak': tone(1800, 2400, 0.07, 0.06, 'sine'); break;
      case 'meow': tone(700, 1100, 0.15, 0.1, 'triangle'); tone(1100, 600, 0.25, 0.1, 'triangle', 0.15); break;
      case 'bark': tone(500, 250, 0.1, 0.18, 'square'); tone(500, 250, 0.1, 0.16, 'square', 0.18); break;
      case 'buzz': tone(220, 240, 0.6, 0.06, 'sawtooth'); break;
      case 'goat': tone(500, 420, 0.5, 0.1, 'sawtooth'); break;
      case 'growl': tone(110, 80, 0.6, 0.2, 'sawtooth'); noise(300, 1, 0.5, 0.15, 'lowpass'); break;
      case 'moan': tone(180, 120, 0.9, 0.12, 'sawtooth'); break;
      case 'bone': noise(2500, 3, 0.08, 0.2, 'bandpass'); noise(2000, 3, 0.08, 0.18, 'bandpass', 0.1); break;
      case 'hiss': noise(5000, 0.7, 0.7, 0.15, 'highpass'); break;
      case 'lanky': tone(90, 40, 1, 0.18, 'sawtooth'); noise(400, 1, 0.8, 0.2, 'lowpass'); break;
      case 'witch': tone(600, 900, 0.15, 0.1, 'square'); tone(900, 500, 0.2, 0.08, 'square', 0.15); break;
      case 'splat': noise(500, 1, 0.15, 0.25, 'lowpass'); break;
      case 'roar': tone(80, 50, 1.5, 0.3, 'sawtooth'); noise(250, 0.6, 1.4, 0.3, 'lowpass'); break;
      case 'wind': noise(900, 0.4, 0.6, 0.3, 'bandpass'); break;
      case 'creak': noise(300, 8, 0.4, 0.2, 'bandpass'); tone(140, 110, 0.4, 0.1, 'square'); break;
      case 'ghast': tone(900, 600, 0.6, 0.12, 'sine'); tone(1200, 800, 0.5, 0.08, 'sine', 0.1); break;
      case 'shulker': tone(300, 450, 0.2, 0.1, 'square'); break;
      case 'golem': tone(70, 60, 0.4, 0.25, 'square'); break;
      case 'boss': tone(60, 40, 2, 0.3, 'sawtooth'); tone(90, 50, 2, 0.2, 'square', 0.3); break;
      case 'villager': tone(330, 260, 0.2, 0.12, 'sawtooth'); tone(300, 350, 0.15, 0.1, 'sawtooth', 0.2); break;
      case 'teleport': tone(200, 1600, 0.3, 0.12, 'sine'); noise(2000, 2, 0.3, 0.1, 'bandpass'); break;
      case 'drink': noise(600, 3, 0.08, 0.2, 'bandpass'); break;
      case 'brew': tone(400, 700, 0.3, 0.08, 'sine'); tone(500, 900, 0.3, 0.06, 'sine', 0.2); break;
      case 'eye': tone(300, 1200, 0.6, 0.12, 'triangle'); break;
      default: break;
    }
  },
  // тихая музыка: случайные мягкие ноты
  musicTick(dt) {
    if (!ctx || !G.settings || G.settings.music <= 0) return;
    this._mt = (this._mt || 8) - dt;
    if (this._mt > 0) return;
    const SCALE = G.dim === 'hell' ? [110, 116.5, 146.8, 164.8, 174.6, 220] : [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3];
    const t0 = ctx.currentTime;
    const n = 6 + (Math.random() * 6 | 0);
    for (let i = 0; i < n; i++) {
      const f = SCALE[Math.random() * SCALE.length | 0] * (Math.random() < 0.3 ? 0.5 : 1);
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      const t = t0 + i * (0.6 + Math.random() * 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + 2.6);
    }
    this._mt = 40 + Math.random() * 60;
  },
};
