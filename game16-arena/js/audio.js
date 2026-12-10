/* Треш-Арена: звук. Основные звуки из файлов snd/*.ogg (наборы Kenney, CC0), остальное и запасной вариант из генератора WebAudio.
   Музыки нет. ?nosound=1 отключает всё и ничего не грузит. */
(function (G) {
  'use strict';
  const AR = G.AR = G.AR || {};
  const A = AR.Audio = { ctx: null, on: true, vol: 0.5, off: /[?&]nosound=1/.test(location.search) };
  let master, nb;
  A.init = function () {
    if (A.off || A.ctx) return;
    try {
      const C = G.AudioContext || G.webkitAudioContext; A.ctx = new C(); master = A.ctx.createGain(); master.gain.value = A.vol; master.connect(A.ctx.destination);
      nb = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { A.off = true; return; }
    loadAll();
  };
  A.setVol = v => { A.vol = v; if (master) master.gain.value = v; };
  function tone(type, f0, f1, dur, vol, delay, vib) {
    const c = A.ctx, t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = f0 * 0.08; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, f0, f1, delay) {
    const c = A.ctx, t = c.currentTime + (delay || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = nb; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
  }
  const S = {
    w0: v => tone('square', 900, 300, 0.1, 0.12 * v), w1: v => { tone('sine', 500, 800, 0.18, 0.25 * v, 0, 7); tone('triangle', 800, 450, 0.2, 0.2 * v, 0.12); },
    w2: v => { noise(0.4, 0.35 * v, 3000, 200); tone('sine', 160, 60, 0.3, 0.3 * v); }, w3: v => tone('sawtooth', 1400, 1100, 0.07, 0.07 * v),
    w4: v => { tone('sine', 300, 1200, 0.3, 0.2 * v); tone('sine', 450, 1800, 0.3, 0.1 * v, 0.05); }, w5: v => { tone('triangle', 1200, 200, 0.25, 0.2 * v); tone('sine', 200, 1000, 0.25, 0.15 * v, 0.1); },
    w6: v => { noise(0.18, 0.3 * v, 5000, 800); tone('square', 220, 110, 0.12, 0.12 * v); }, w7: v => { noise(0.3, 0.3 * v, 2500, 300); tone('sine', 200, 90, 0.25, 0.25 * v); },
    w8: v => { tone('square', 600, 600, 0.06, 0.12 * v); tone('square', 800, 800, 0.06, 0.12 * v, 0.07); tone('square', 1000, 1000, 0.1, 0.12 * v, 0.14); },
    boom: v => { noise(0.55, 0.6 * v, 2500, 120); tone('sine', 120, 35, 0.5, 0.5 * v); }, hit: v => { tone('square', 300, 120, 0.07, 0.15 * v); },
    hitme: v => { noise(0.15, 0.3 * v, 800, 150); tone('sawtooth', 200, 80, 0.15, 0.2 * v); },
    kill: v => { tone('triangle', 500, 1000, 0.1, 0.25 * v); tone('triangle', 750, 1500, 0.15, 0.25 * v, 0.08); },
    jump: v => tone('sine', 250, 600, 0.12, 0.15 * v), jump2: v => tone('sine', 400, 900, 0.14, 0.15 * v),
    pad: v => { tone('sine', 200, 900, 0.3, 0.3 * v, 0, 14); }, tp: v => { tone('sine', 1200, 300, 0.2, 0.2 * v); tone('sine', 300, 1400, 0.25, 0.2 * v, 0.1); },
    pick: v => { tone('triangle', 700, 1400, 0.1, 0.2 * v); tone('triangle', 1000, 1800, 0.12, 0.2 * v, 0.07); },
    quack: v => { tone('sawtooth', 350, 220, 0.18, 0.3 * v, 0, 30); tone('sawtooth', 420, 260, 0.16, 0.25 * v, 0.2, 30); }, meow: v => { tone('sine', 500, 900, 0.15, 0.25 * v); tone('sine', 900, 450, 0.3, 0.25 * v, 0.14, 8); },
    roar: v => { noise(0.6, 0.4 * v, 900, 100); tone('sawtooth', 110, 60, 0.6, 0.3 * v, 0, 20); }, blink: v => { tone('sine', 1500, 200, 0.15, 0.25 * v); },
    wave: v => { tone('square', 220, 220, 0.15, 0.2 * v); tone('square', 330, 330, 0.15, 0.2 * v, 0.16); tone('square', 440, 440, 0.3, 0.2 * v, 0.32); },
    slime: v => tone('sine', 150, 300, 0.12, 0.2 * v, 0, 20), mobdie: v => { tone('sine', 400, 80, 0.25, 0.25 * v); noise(0.2, 0.2 * v, 1500, 200); },
    chaos: v => { tone('sawtooth', 100, 800, 0.5, 0.25 * v); tone('square', 800, 100, 0.5, 0.2 * v, 0.5); }, click: v => tone('square', 700, 500, 0.05, 0.1 * v),
    win: v => { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.2, 0.25 * v, i * 0.12)); }, lose: v => { [400, 330, 262, 196].forEach((f, i) => tone('sawtooth', f, f * 0.9, 0.25, 0.2 * v, i * 0.15)); },
  };
  /* ── файлы ── имя звука: [варианты], громкость, высота, разброс высоты */
  const F = {
    w0: [['laserSmall_000', 'laserSmall_001', 'laserSmall_002', 'laserSmall_003'], 0.5, 1, 0.07], w2: [['laserLarge_003'], 0.6, 0.7, 0.05], w3: [['laserRetro_000', 'laserRetro_001', 'laserRetro_002'], 0.3, 1.2, 0.08],
    w4: [['forceField_001'], 0.6, 1.1, 0.05], w5: [['laserLarge_002'], 0.6, 1.1, 0.05], w6: [['laserSmall_003'], 0.5, 0.6, 0.1], w7: [['laserLarge_000', 'laserLarge_001'], 0.65, 0.8, 0.06],
    boom: [['explosionCrunch_000', 'explosionCrunch_001', 'explosionCrunch_002', 'explosionCrunch_003'], 0.9, 1, 0.1], boomlow: [['lowFrequency_explosion_000'], 0.8, 1, 0.05],
    hitme: [['impactMetal_000', 'impactMetal_001'], 0.7, 1, 0.1], puff: [['impactMetal_003', 'impactMetal_004'], 0.35, 1.4, 0.2], drop: [['impactMetal_002'], 0.7, 0.8, 0.05],
    tp: [['forceField_003'], 0.6, 1.3, 0.05], pad: [['forceField_000'], 0.6, 1.5, 0.05], mobdie: [['slime_000', 'slime_001'], 0.7, 1, 0.15],
    click: [['click_001'], 0.6, 1, 0], pick: [['confirmation_002'], 0.7, 1, 0.03], kill: [['confirmation_001'], 0.9, 1, 0], hit: [['tick_002'], 0.8, 1.2, 0.1], buy: [['select_003'], 0.8, 1, 0],
    err: [['error_004'], 0.6, 1, 0], land: [['drop_002'], 0.5, 0.8, 0.1], swap: [['switch_002'], 0.5, 1, 0.05], slide: [['maximize_003'], 0.4, 0.7, 0.05], jetloop: [['thrusterFire_000'], 1, 1, 0],
  };
  const buf = {};
  function loadAll() {
    const names = new Set(); for (const k in F) F[k][0].forEach(n => names.add(n));
    names.forEach(n => { fetch('snd/' + n + '.ogg').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(a => A.ctx.decodeAudioData(a)).then(b => { buf[n] = b; }).catch(() => {}); });
  }
  function sample(name, v, rate) {
    const f = F[name]; if (!f) return false; const b = buf[f[0][(Math.random() * f[0].length) | 0]]; if (!b) return false;
    const c = A.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = f[2] * (rate || 1) * (1 + (Math.random() * 2 - 1) * f[3]); g.gain.value = f[1] * v; s.connect(g); g.connect(master); s.start(); return true;
  }
  S.step = v => { noise(0.05, 0.22 * v, 700 + Math.random() * 300, 150); tone('sine', 95, 55, 0.06, 0.16 * v); };
  /* ── длинные звуки: ветер от скорости, шорох слайда, джетпак ── */
  const L = {};
  A.loop = function (name, level, rate) {
    if (A.off || !A.ctx || !A.on) return; let l = L[name];
    if (!l) {
      if (level <= 0.001) return;
      const c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); g.gain.value = 0;
      const jb = name === 'jet' && buf.thrusterFire_000; s.buffer = jb || nb; s.loop = true;
      f.type = name === 'slide' ? 'bandpass' : 'lowpass'; f.frequency.value = name === 'slide' ? 1400 : name === 'jet' ? (jb ? 8000 : 900) : 500; f.Q.value = name === 'slide' ? 0.8 : 0.3;
      s.connect(f); f.connect(g); g.connect(master); s.start(); l = L[name] = { s, f, g };
    }
    const t = A.ctx.currentTime; l.g.gain.setTargetAtTime(Math.max(0, level), t, 0.06);
    if (rate) { if (name === 'wind') l.f.frequency.setTargetAtTime(300 + rate * 900, t, 0.1); else l.s.playbackRate.setTargetAtTime(rate, t, 0.1); }
  };
  A.stopLoops = function () { for (const k in L) { try { L[k].s.stop(); } catch (e) {} delete L[k]; } };
  A.play = function (name, vol, rate) {
    if (A.off || !A.ctx || !A.on) return; if (A.ctx.state === 'suspended') A.ctx.resume();
    const v0 = vol == null ? 1 : Math.max(0, Math.min(1, vol));
    try { if (name === 'boom') sample('boomlow', v0); if (sample(name, v0, rate)) return; } catch (e) {}
    return A.playSynth(name, vol);
  };
  A.playSynth = function (name, vol) { if (A.off || !A.ctx || !A.on) return; if (A.ctx.state === 'suspended') A.ctx.resume(); const f = S[name]; if (f) try { f(vol == null ? 1 : Math.max(0, Math.min(1, vol))); } catch (e) {} };
})(window);
