// Звук «Объекта 14». По умолчанию ВЫКЛЮЧЕН.
// Пока игрок сам его не включил, не создаётся ни одного аудио-объекта и не грузится vendor/sfx.js:
// страница физически не может издать звук. Проверки идут с выключенным звуком или через
// OfflineAudioContext (рендер в память, на колонки ничего не уходит).
//
// Два слоя:
//   подложка (этот файл): комнатный тон, гул сети, помехи телевизора, холодильник, лампочка, красный фонарь,
//     нарастающий гул её внимания, её дыхание в темноте. Громкость и панорама считаются от места игрока;
//   разовые звуки: общая библиотека проекта shared/sfx.js (копия в vendor/), шаги, щелчки, замок, смерть.
/* global SFX */

const PREF_KEY = 'object14.sound';

// где что звучит (метры, как в js/plan.js)
const SRC = {
  tv:     { x: 5.95, z: -3.9, ref: 2.2, occl: { room: 1, hall: 0.45, kitchen: 0.22, bath: 0.2, landing: 0.12 } },
  fridge: { x: 2.8, z: -7.2, ref: 1.6, occl: { kitchen: 1, hall: 0.4, room: 0.12, bath: 0.1, landing: 0.05 } },
  bulb:   { x: 2.6, z: 1.4, ref: 2.0, occl: { landing: 1, hall: 0.35, room: 0.08, kitchen: 0.05, bath: 0.08 } },
  lamp:   { x: 1.45, z: -2.85, ref: 1.4, occl: { bath: 1, hall: 0.18, room: 0.06, kitchen: 0.06, landing: 0.06 } },
  breath: { x: 2.28, z: -1.25, ref: 1.6, occl: { hall: 1, bath: 0.6, landing: 0.5, room: 0.4, kitchen: 0.3 } },
};
const BASE = { room: 0.05, hum: 0.02, tv: 0.12, fridge: 0.055, bulb: 0.03, lamp: 0.04, droneLo: 0.1, droneHi: 0.014, breath: 0.2 };

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function noiseBuffer(ctx, kind) {
  const n = Math.floor(ctx.sampleRate * 2);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  if (kind === 'brown') {
    let l = 0;
    for (let i = 0; i < n; i++) { l = (l + (Math.random() * 2 - 1) * 0.02) / 1.02; d[i] = l * 3.2; }
  } else {
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  return b;
}

// Собрать подложку на данном контексте (настоящем или офлайновом). Все громкости стартуют с нуля.
function buildBeds(ctx) {
  const master = ctx.createGain();
  master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ctx.destination);

  const white = noiseBuffer(ctx, 'white'), brown = noiseBuffer(ctx, 'brown');
  const started = [];
  const noise = (buf, rate = 1) => {
    const s = ctx.createBufferSource();
    s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
    started.push(s);
    return s;
  };
  const osc = (type, f) => {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = f;
    started.push(o);
    return o;
  };
  const filt = (type, f, q = 0.7) => {
    const b = ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.Q.value = q;
    return b;
  };
  const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const pan = () => (ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1));
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; };

  const g = {}, p = {}, f = {};

  // комнатный тон: низкий шум, который слышно только когда всё остальное смолкло
  g.room = gain();
  chain(noise(brown, 0.9), filt('lowpass', 170), g.room, master);

  // гул сети: 50 и 100 герц
  g.hum = gain();
  const h1 = gain(1), h2 = gain(0.45);
  osc('sine', 50).connect(h1); osc('sine', 100).connect(h2);
  h1.connect(g.hum); h2.connect(g.hum); g.hum.connect(master);

  // телевизор: помехи. Из соседних помещений глуше (фильтр f.tv)
  g.tv = gain(); p.tv = pan(); f.tv = filt('lowpass', 6000);
  chain(noise(white, 1.07), filt('highpass', 1500), filt('bandpass', 3300, 0.6), f.tv, g.tv, p.tv, master);

  // холодильник: компрессор
  g.fridge = gain(); p.fridge = pan();
  const fr = filt('lowpass', 150);
  osc('square', 49).connect(fr); osc('sine', 98.5).connect(fr);
  chain(fr, g.fridge, p.fridge, master);

  // лампочка на площадке: зудит, вместе с провалами света
  g.bulb = gain(); p.bulb = pan();
  chain(osc('sawtooth', 100), filt('bandpass', 2400, 3), g.bulb, p.bulb, master);

  // красный фонарь: трансформатор и тонкий писк
  g.lamp = gain(); p.lamp = pan();
  const lm = gain(1), lw = gain(0.05);
  chain(osc('triangle', 100), filt('lowpass', 500), lm);
  osc('sine', 2930).connect(lw);
  lm.connect(g.lamp); lw.connect(g.lamp);
  chain(g.lamp, p.lamp, master);

  // её внимание: низкий расстроенный гул и высокий диссонанс поверх
  g.droneLo = gain(); g.droneHi = gain();
  const dl = filt('lowpass', 230);
  osc('sawtooth', 55).connect(dl); osc('sawtooth', 58.3).connect(dl); osc('sine', 41).connect(dl);
  chain(dl, g.droneLo, master);
  osc('sine', 1870).connect(g.droneHi); osc('sine', 1987).connect(g.droneHi); osc('sine', 2511).connect(g.droneHi);
  g.droneHi.connect(master);

  // её дыхание в темноте, когда телевизор смолк
  g.breath = gain(); p.breath = pan();
  chain(noise(white, 0.8), filt('lowpass', 1100), filt('bandpass', 620, 1.2), g.breath, p.breath, master);

  for (const s of started) s.start(0);
  return { ctx, master, g, p, f, started };
}

// Посчитать громкости и панорамы из состояния игры.
// st: {x, z, yaw, zone, playing, tv (0..1.9), att, phase, lampOn, doorOpen, bulb (0..1), t}
function mix(st) {
  const out = { g: {}, p: {}, tvLP: 6000 };
  const zone = st.zone || 'hall';
  const rightX = Math.cos(st.yaw), rightZ = -Math.sin(st.yaw);
  const place = (name, src, x = src.x, z = src.z) => {
    const dx = x - st.x, dz = z - st.z, d = Math.hypot(dx, dz);
    const k = (src.occl[zone] !== undefined ? src.occl[zone] : 0.1) / (1 + (d / src.ref) * (d / src.ref));
    out.p[name] = d > 0.05 ? clamp((dx * rightX + dz * rightZ) / d, -1, 1) * 0.8 : 0;
    return k;
  };
  const a = clamp(st.att || 0, 0, 1);
  const live = st.playing ? 1 : 0;
  const watch = st.phase !== 'escape';

  // офис: гул ламп дневного света и одна трещащая лампа в коридоре. Ничего из квартиры сюда не доносится
  if (st.world === 'office') {
    for (const k of Object.keys(BASE)) out.g[k] = 0;
    out.g.room = BASE.room * 0.8;
    out.g.hum = BASE.hum * 1.7;
    const tube = { x: st.tx || 0, z: st.tz || 0, ref: 2.6, occl: { corridor: 1, lobby: 0.5, dept: 0.45 } };
    out.g.bulb = live * BASE.bulb * 1.4 * place('bulb', tube) * (0.2 + 0.8 * clamp(st.tube === undefined ? 1 : st.tube, 0, 1.2));
    return out;
  }

  out.g.room = BASE.room * (st.playing ? 1 : 0.6);
  out.g.hum = BASE.hum * (st.lampOn ? 1 : 0.35) * (st.playing ? 1 : 0.5);
  out.g.tv = live * BASE.tv * place('tv', SRC.tv) * Math.min(1.6, st.tv || 0) * (1 + a * 0.8);
  out.tvLP = zone === 'room' ? 6500 : zone === 'hall' ? 1500 : 600;
  out.g.fridge = live * BASE.fridge * place('fridge', SRC.fridge);
  out.g.bulb = live * BASE.bulb * place('bulb', SRC.bulb) * (0.25 + 0.75 * clamp(st.bulb === undefined ? 1 : st.bulb, 0, 1.2));
  let lamp = place('lamp', SRC.lamp);
  if (zone === 'hall' && st.doorOpen) lamp *= 2.6;
  out.g.lamp = live * (st.lampOn ? 1 : 0) * BASE.lamp * lamp;
  out.g.droneLo = live * BASE.droneLo * Math.pow(a, 1.3);
  out.g.droneHi = live * BASE.droneHi * a * a;
  // вдох и выдох: 0.27 вдоха в секунду, между ними пауза
  const ph = ((st.t || 0) * 0.27) % 1;
  const env = ph < 0.42 ? Math.pow(Math.sin(Math.PI * ph / 0.42), 1.4) * 0.7 : ph < 0.5 ? 0 : Math.pow(Math.sin(Math.PI * (ph - 0.5) / 0.5), 1.2);
  out.g.breath = live * (watch ? 0 : 1) * BASE.breath * place('breath', SRC.breath, st.gx, st.gz) * env;
  return out;
}

export function createAudio() {
  let on = false;
  let beds = null;            // подложка на настоящем контексте
  let sfxReady = false, sfxLoading = null;
  let duck = 1;               // 0 после смерти, 1 в игре
  let heart = 0;
  const listeners = [];

  let saved = false;
  try { saved = localStorage.getItem(PREF_KEY) === '1'; } catch (e) { /* без сохранения выбора */ }

  function loadSfx() {
    if (sfxReady) return Promise.resolve(true);
    if (sfxLoading) return sfxLoading;
    sfxLoading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = './vendor/sfx.js';
      s.onload = () => {
        sfxReady = typeof SFX !== 'undefined';
        if (sfxReady) { SFX.setVolume(0.9); SFX.setMuted(!on); SFX.unlock(); }
        resolve(sfxReady);
      };
      s.onerror = () => resolve(false);
      document.head.append(s);
    });
    return sfxLoading;
  }

  // Включить можно только из обработчика нажатия: контекст создаётся прямо в нём.
  function setOn(v) {
    v = !!v;
    saved = false;            // любое явное решение игрока отменяет отложенное включение
    if (v === on) return;
    on = v;
    try { localStorage.setItem(PREF_KEY, on ? '1' : '0'); } catch (e) { /* ничего */ }
    if (on) {
      if (!beds) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) beds = buildBeds(new AC());
      }
      if (beds && beds.ctx.state === 'suspended') beds.ctx.resume();
      if (beds) beds.master.gain.setTargetAtTime(0.9, beds.ctx.currentTime, 0.4);
      loadSfx();
      if (sfxReady) { SFX.setMuted(false); SFX.unlock(); }
    } else {
      if (beds) {
        beds.master.gain.setTargetAtTime(0, beds.ctx.currentTime, 0.05);
        const c = beds.ctx;
        setTimeout(() => { if (!on && c.state === 'running') c.suspend(); }, 400);
      }
      if (sfxReady) SFX.setMuted(true);
    }
    for (const fn of listeners) fn(on);
  }

  // выбор «звук включён» с прошлого раза: поднимаем по первому же нажатию (раньше браузер не даст)
  if (saved) {
    const arm = () => {
      window.removeEventListener('pointerdown', arm, true);
      window.removeEventListener('keydown', arm, true);
      if (saved) setOn(true);
    };
    window.addEventListener('pointerdown', arm, true);
    window.addEventListener('keydown', arm, true);
  }

  document.addEventListener('visibilitychange', () => {
    if (!beds || !on) return;
    if (document.hidden) beds.ctx.suspend(); else beds.ctx.resume();
  });

  function update(dt, st) {
    if (!on || !beds) return;
    const m = mix(st);
    const now = beds.ctx.currentTime;
    for (const k in m.g) beds.g[k].gain.setTargetAtTime(m.g[k] * duck, now, k === 'breath' ? 0.06 : 0.09);
    for (const k in m.p) if (beds.p[k] && beds.p[k].pan) beds.p[k].pan.setTargetAtTime(m.p[k], now, 0.08);
    beds.f.tv.frequency.setTargetAtTime(m.tvLP, now, 0.15);

    if (sfxReady) scares(dt, st);

    // сердце: чем сильнее она смотрит, тем чаще
    const a = clamp(st.att || 0, 0, 1);
    if (st.playing && a > 0.12 && sfxReady && duck > 0) {
      heart -= dt;
      if (heart <= 0) {
        heart = 1.05 - 0.6 * a;
        SFX.tone({ type: 'sine', f: 62, f2: 40, d: 0.15, v: 0.16 + 0.3 * a, jit: 0 });
        SFX.tone({ type: 'sine', f: 56, f2: 38, d: 0.13, v: 0.1 + 0.2 * a, t: 0.2, jit: 0 });
      }
    } else heart = 0;
  }

  // ----- голоса: крик собирается из пилы и трёх формант, как гласная «а» -----
  const rnd = (a, b) => a + Math.random() * (b - a);
  // o: {f0, f1, d, v, t, rev}. Высота взлетает от f0 к f1 и срывается вместе с громкостью
  function voice(o) {
    const d = o.d, t = o.t || 0, rev = o.rev === undefined ? 0.45 : o.rev;
    for (const [ff, q, g] of [[850, 5, 1], [1500, 7, 0.7], [2900, 8, 0.45]]) {
      SFX.tone({ type: 'sawtooth', f: o.f0, f2: o.f1, pd: d * (o.rise || 0.35), d, v: o.v * g, jit: 0.03,
        filter: 'bandpass', ff, ff2: ff * 1.15, fd: d, q, drive: 5, trem: { f: rnd(27, 41), d: 0.35 }, a: 0.03, hold: d * 0.5, rev, t });
    }
    SFX.noise({ n: 'pink', filter: 'bandpass', ff: 2200, q: 1.2, d, v: o.v * 0.5, a: 0.05, rev, t });      // хрип
  }
  // три её голоса: визг, рык и вой. Какой будет на этот раз, игрок не знает
  const HER = [
    (t) => {
      for (const detune of [0, 23]) SFX.tone({ type: 'sawtooth', f: 950, f2: 1750, pd: 0.5, d: 1.0, v: 0.085, detune, fm: { r: 1.41, i: 600, i2: 900 },
        filter: 'bandpass', ff: 2400, q: 2, drive: 8, trem: { f: 55, d: 0.5 }, a: 0.02, rev: 0.5, t });
      SFX.noise({ n: 'white', filter: 'highpass', ff: 3000, d: 1.0, v: 0.16, a: 0.5, t });
    },
    (t) => {
      for (const detune of [0, -31, 17]) SFX.tone({ type: 'sawtooth', f: 74, f2: 46, pd: 0.9, d: 1.05, v: 0.2, detune, drive: 9,
        filter: 'lowpass', ff: 900, ff2: 320, fd: 1, trem: { f: 31, d: 0.8 }, a: 0.02, rev: 0.4, t });
      SFX.noise({ n: 'brown', filter: 'lowpass', ff: 700, d: 1.0, v: 0.35, a: 0.1, t });
    },
    (t) => {
      voice({ f0: 520, f1: 780, d: 1.05, v: 0.11, rise: 0.8, t });
      voice({ f0: 533, f1: 410, d: 1.05, v: 0.07, rise: 0.9, t: t + 0.04 });
    },
  ];
  // кого из сотрудников слышно женским голосом (номера в списке фамилий)
  const WOMEN = new Set([3, 6, 8, 11]);

  // ----- фоновые страхи: тихие, редкие, с эхом. Случаются сами -----
  const SCARE = {
    knock() { for (const t of [0, 0.3, 0.6]) { SFX.tone({ type: 'sine', f: 112, f2: 70, d: 0.09, v: 0.22, rev: 0.6, t }); SFX.noise({ n: 'brown', filter: 'lowpass', ff: 500, d: 0.06, v: 0.25, rev: 0.6, t }); } },
    creak() { SFX.tone({ type: 'sawtooth', f: rnd(160, 210), f2: rnd(110, 150), slide: 'lin', d: rnd(0.4, 0.8), v: 0.05, filter: 'bandpass', ff: 1100, q: 7, trem: { f: rnd(14, 22), d: 0.8 }, a: 0.08, rev: 0.4 }); },
    pipe() { SFX.tone({ type: 'sine', f: 62, f2: 57, d: 2.0, v: 0.13, trem: { f: 6, d: 0.5 }, a: 0.5, rev: 0.6 }); SFX.tone({ type: 'triangle', f: 187, f2: 171, d: 1.6, v: 0.03, a: 0.6, rev: 0.6 }); },
    whisper() {
      let t = 0;
      for (let i = 0; i < 6; i++) {
        const d = rnd(0.08, 0.17);
        SFX.noise({ n: 'white', filter: 'bandpass', ff: rnd(1900, 3400), q: 2.2, d, v: 0.06, a: d * 0.4, rev: 0.55, t });
        t += d + rnd(0.03, 0.12);
      }
    },
    wail() { voice({ f0: 510, f1: 430, d: 1.7, v: 0.022, rise: 0.9, rev: 0.9 }); },
    // голос из телевизора: три невнятных слога сквозь помехи
    tvVoice() {
      for (let i = 0; i < 3; i++) for (const ff of [620, 1150]) {
        SFX.tone({ type: 'sawtooth', f: rnd(110, 150), d: 0.14, v: 0.04, filter: 'bandpass', ff, q: 9, crush: 4, a: 0.02, rev: 0.2, t: i * 0.19 });
      }
    },
    // шарканье тапок: она переступила
    shuffle() { for (const t of [0, 0.55]) SFX.noise({ n: 'brown', filter: 'lowpass', ff: 950, ff2: 500, d: 0.24, v: 0.3, a: 0.09, rev: 0.3, t }); },
    // офис
    typewriter() {
      let t = 0;
      const n = Math.floor(rnd(4, 10));
      for (let i = 0; i < n; i++) { SFX.tap({ v: 0.32, t }); t += rnd(0.07, 0.17); }
      if (Math.random() < 0.3) SFX.tone({ type: 'sine', f: 2100, d: 0.5, v: 0.03, fm: { r: 2.76, i: 800, i2: 10 }, rev: 0.4, t: t + 0.1 });
    },
    phone() { for (const t of [0, 1.5]) SFX.tone({ type: 'triangle', f: 470, d: 0.95, v: 0.045, trem: { f: 24, d: 0.95 }, a: 0.01, hold: 0.8, rev: 0.5, t }); },
    slam() { SFX.noise({ n: 'brown', filter: 'lowpass', ff: 320, d: 0.32, v: 0.4, a: 0.005, rev: 0.7 }); SFX.tone({ type: 'sine', f: 80, f2: 45, d: 0.2, v: 0.2, rev: 0.6 }); },
  };
  let scareIn = 12;
  function scares(dt, st) {
    if (!st.playing || duck <= 0) return;
    scareIn -= dt;
    if (scareIn > 0) return;
    let pool;
    if (st.world === 'office') { pool = ['typewriter', 'typewriter', 'phone', 'slam', 'creak']; scareIn = rnd(6, 15); }
    else if (st.phase === 'escape') { pool = ['shuffle', 'shuffle', 'creak', 'whisper']; scareIn = rnd(5, 10); }
    else {
      pool = ['knock', 'creak', 'pipe', 'creak'];
      if (st.zone === 'room' || st.zone === 'hall') pool.push('whisper');
      if ((st.zone === 'room' || st.zone === 'hall') && st.tv > 0) pool.push('tvVoice', 'tvVoice');
      if (Math.random() < 0.15) pool = ['wail'];
      scareIn = rnd(11, 26);
    }
    try { SCARE[pool[Math.floor(Math.random() * pool.length)]](); } catch (e) { console.warn('[audio] scare', e); }
  }

  // разовые звуки на общей библиотеке проекта
  const EV = {
    ...SCARE,
    step(o) { SFX.step({ surface: o.surface || 'wood', v: (o.run ? 0.85 : 0.5) * (o.soft ? 0.3 : 1) }); },
    salts() {
      SFX.noise({ n: 'white', filter: 'highpass', ff: 5000, d: 0.04, v: 0.25 });                    // ампула хрустнула
      SFX.noise({ n: 'pink', filter: 'bandpass', ff: 1800, ff2: 3600, fd: 0.4, q: 1.5, d: 0.55, v: 0.2, a: 0.3, t: 0.08 });   // резкий вдох
    },
    shutter() {
      SFX.tap({ v: 1.2 });
      SFX.noise({ n: 'white', filter: 'bandpass', ff: 4200, q: 3, d: 0.03, v: 0.2, t: 0.07 });
      SFX.tone({ type: 'sine', f: 3000, f2: 6400, pd: 0.5, d: 0.6, v: 0.015, t: 0.1 });               // вспышка заряжается снова
    },
    sting() {
      SFX.tone({ type: 'sine', f: 55, d: 2.2, v: 0.28, a: 0.01, rev: 0.6 });
      for (const detune of [0, 19]) SFX.tone({ type: 'sawtooth', f: 110, d: 1.6, v: 0.04, detune, filter: 'lowpass', ff: 900, ff2: 200, fd: 1.4, rev: 0.6 });
    },
    light() { SFX.tap({ v: 0.9 }); },
    key() {
      SFX.tap({ v: 0.7 });
      SFX.tone({ type: 'triangle', f: 2900, f2: 2500, d: 0.09, v: 0.07, fm: { r: 2.76, i: 900, i2: 20 }, rev: 0.2, t: 0.03 });
      SFX.tone({ type: 'sine', f: 4100, d: 0.12, v: 0.035, rev: 0.25, t: 0.08 });
    },
    locked() {
      for (const t of [0, 0.11]) SFX.noise({ n: 'brown', filter: 'lowpass', ff: 520, d: 0.09, v: 0.3, t });
      SFX.tone({ type: 'sine', f: 140, f2: 105, d: 0.07, v: 0.1 });
    },
    unlock() {
      SFX.noise({ n: 'white', filter: 'bandpass', ff: 3200, q: 6, d: 0.05, v: 0.14 });
      SFX.tone({ type: 'sine', f: 180, f2: 90, d: 0.12, v: 0.16, t: 0.03 });
      // петли: скрип с дрожью
      SFX.tone({ type: 'sawtooth', f: 210, f2: 330, slide: 'lin', d: 0.9, v: 0.045, filter: 'bandpass', ff: 900, ff2: 1500, q: 6, trem: { f: 23, d: 0.7 }, rev: 0.3, t: 0.25 });
    },
    paper() {
      SFX.noise({ n: 'white', filter: 'highpass', ff: 3500, d: 0.14, v: 0.07, a: 0.03 });
      SFX.noise({ n: 'white', filter: 'highpass', ff: 4200, d: 0.1, v: 0.05, a: 0.02, t: 0.12 });
    },
    cue1() {
      SFX.noise({ n: 'pink', filter: 'bandpass', ff: 300, ff2: 1800, fd: 0.9, q: 3, d: 1.0, v: 0.25, a: 0.7, rev: 0.4 });
      SFX.tone({ type: 'sine', f: 52, d: 1.1, v: 0.2, a: 0.5 });
    },
    cue2() {
      for (const detune of [0, 14, -19]) SFX.tone({ type: 'sawtooth', f: 440, f2: 470, d: 1.2, v: 0.035, detune, filter: 'bandpass', ff: 1800, q: 4, a: 0.5, rev: 0.5 });
    },
    lampOff() {
      SFX.tap({ v: 1.3 });
      SFX.tone({ type: 'sawtooth', f: 100, f2: 22, pd: 0.7, d: 0.8, v: 0.12, filter: 'lowpass', ff: 600, ff2: 80, t: 0.02 });
      SFX.noise({ n: 'white', filter: 'highpass', ff: 2500, d: 0.06, v: 0.2, t: 0.3 });     // щелчок погасшего кинескопа
      // в тишине слышно, как она встаёт: скрипнуло кресло, зашаркали тапки
      SFX.tone({ type: 'sawtooth', f: 150, f2: 105, slide: 'lin', d: 0.7, v: 0.06, filter: 'bandpass', ff: 800, q: 6, trem: { f: 16, d: 0.8 }, a: 0.1, rev: 0.5, t: 1.3 });
      for (const t of [2.3, 2.95, 3.5]) SFX.noise({ n: 'brown', filter: 'lowpass', ff: 950, ff2: 500, d: 0.24, v: 0.28, a: 0.09, rev: 0.4, t });
    },
    // смерть: её голос (один из трёх), потом крик сотрудника, который обрывается вместе с картинкой
    death(o) {
      SFX.play('curse', { v: 1.6 });
      HER[Math.floor(Math.random() * HER.length)](0.05);
      const woman = WOMEN.has(((o.n || 1) - 1) % 12 + 1);
      voice(woman ? { f0: 340, f1: 690, d: 0.68, v: 0.2, t: 0.36, rev: 0.25 } : { f0: 185, f1: 360, d: 0.68, v: 0.24, t: 0.36, rev: 0.25 });
      // последний звук: короткий мокрый хрип
      SFX.noise({ n: 'brown', filter: 'bandpass', ff: 420, q: 3, d: 0.16, v: 0.5, a: 0.01, t: 0.98 });
    },
    stamp() {
      SFX.tone({ type: 'sine', f: 95, f2: 45, d: 0.18, v: 0.4, jit: 0 });
      SFX.noise({ n: 'brown', filter: 'lowpass', ff: 900, d: 0.08, v: 0.5 });
    },
    start() { SFX.noise({ n: 'brown', filter: 'lowpass', ff: 300, d: 0.25, v: 0.25, a: 0.02, rev: 0.4 }); },
    win() { SFX.bell({ f: 196, v: 1 }); },
  };
  function event(name, o) {
    if (!on || !sfxReady || !EV[name]) return;
    try { EV[name](o || {}); } catch (e) { console.warn('[audio]', name, e); }
  }

  // Проверка без единого звука: та же подложка рендерится в память, возвращается её громкость.
  async function renderOffline(st, seconds = 2) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return { ok: false, why: 'нет OfflineAudioContext' };
    const rate = 22050;
    const ctx = new OAC(2, Math.floor(rate * seconds), rate);
    const b = buildBeds(ctx);
    const m = mix(st);
    b.master.gain.value = 0.9;
    for (const k in m.g) b.g[k].gain.value = m.g[k];
    for (const k in m.p) if (b.p[k] && b.p[k].pan) b.p[k].pan.value = m.p[k];
    b.f.tv.frequency.value = m.tvLP;
    const buf = await ctx.startRendering();
    const res = { ok: true, rms: [], peak: 0, mix: m.g };
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      let sum = 0;
      // первую четверть секунды пропускаем: фильтры разгоняются
      for (let i = Math.floor(rate / 4); i < d.length; i++) { sum += d[i] * d[i]; const v = Math.abs(d[i]); if (v > res.peak) res.peak = v; }
      res.rms.push(Math.sqrt(sum / (d.length - Math.floor(rate / 4))));
    }
    return res;
  }

  return {
    get on() { return on; },
    get hasContext() { return !!beds; },
    get sfxLoaded() { return sfxReady; },
    setOn, toggle() { setOn(!on); },
    onChange(fn) { listeners.push(fn); },
    update, event,
    setDuck(v) { duck = v; },
    renderOffline, mix,
  };
}
