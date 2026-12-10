// Звук игры: музыка (готовый трек) и короткие эффекты (готовые файлы). Источники и лицензии: audio/CREDITS.txt.
// С ?nosound=1 модуль не создаёт аудио и не грузит ни одного файла: так запускаются автопроверки.
import { TUNE as K } from './tune.js';

const OFF = typeof location === 'undefined' || /[?&]nosound=1/.test(location.search);
const FILES = {
  jump: 'drop_002', eat: 'select_003', heal: 'confirmation_001', zone: 'confirmation_002',
  hit: 'impactMetal_004', boom: 'explosionCrunch_000', caught: 'lowFrequency_explosion_000', chomp: 'slime_000',
  click: 'click_001', pause: 'switch_002', tick: 'tick_002',
};
const BASE = new URL('./audio/', import.meta.url);

let ctx = null, out = null, music = null;
let muted = false, wantMusic = false, held = false, duck = 1;
const buffers = {};
try { muted = localStorage.getItem('fishrun.mute') === '1'; } catch (e) {}

function syncMusic() {
  if (!music) return;
  music.volume = Math.max(0, Math.min(1, muted ? 0 : K['snd.music'] * duck));
  const should = wantMusic && !held && !muted && !document.hidden;
  if (should && music.paused) music.play().catch(() => {});
  if (!should && !music.paused) music.pause();
}

// Браузер разрешает звук только после первого действия игрока.
function unlock() {
  if (OFF || ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC(); out = ctx.createGain(); out.connect(ctx.destination);
  for (const [name, file] of Object.entries(FILES)) {
    fetch(new URL(file + '.ogg', BASE)).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((buf) => { buffers[name] = buf; }).catch(() => {});
  }
  music = new Audio(new URL('run-amok.mp3', BASE).href); music.loop = true; music.preload = 'auto';
  syncMusic();
}
if (!OFF) {
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', syncMusic);
  setInterval(syncMusic, 400);   // громкость из «Лаборатории» подхватывается на ходу
}

export const Sound = {
  get muted() { return muted; },
  setMuted(on) { muted = !!on; try { localStorage.setItem('fishrun.mute', muted ? '1' : '0'); } catch (e) {} syncMusic(); },
  // name из FILES; rate меняет высоту, lp (Гц) глушит верх, как под водой
  play(name, { vol = 1, rate = 1, lp = 0 } = {}) {
    if (OFF || muted || !ctx || !buffers[name] || document.hidden) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const src = ctx.createBufferSource(); src.buffer = buffers[name]; src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = vol * K['snd.sfx'];
    let node = src;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node.connect(f); node = f; }
    node.connect(g); g.connect(out); src.start();
  },
  music(on) { wantMusic = !!on; syncMusic(); },
  hold(on) { held = !!on; syncMusic(); },          // пауза игры: музыка ждёт
  duck(k) { duck = k; syncMusic(); },              // приглушить музыку (вступление, финал)
  debug() { return { off: OFF, ctx: !!ctx, loaded: Object.keys(buffers).length, total: Object.keys(FILES).length, musicPlaying: music ? !music.paused : null, musicReady: music ? music.readyState : null, vol: music ? music.volume : null }; },
  restart() { if (music) { try { music.currentTime = 0; } catch (e) {} } },
};
