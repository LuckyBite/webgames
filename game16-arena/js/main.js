/* Треш-Арена: экраны, ввод, комната, сетевой цикл. Игровая логика в sim.js, картинка в view.js. */
import { View, PLAYER_COLORS } from './view.js';
import { setMenuHero } from './menuhero.js';

const AR = window.AR, $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const NH = AR.HEROES.length, heroIdx = i => (((i | 0) % NH) + NH) % NH, heroOf = i => AR.HEROES[heroIdx(i)];
const heroDot = i => `<i class="hd" style="background:${heroOf(i).col}"></i>`; // цветная метка скина в списках и таблицах
const MODE_NAMES = { dm: 'Дезматч', pve: 'Против слизней' };
const CHAOS = ['ЛУНА: почти невесомость', 'ДОЖДЬ ИЗ ХЛАМА', 'ГОЛОВАСТИКИ', 'ТУРБО: всё быстрее'];
const BOT_NAMES = ['Гоша', 'Кусь', 'Бублик', 'Нюша', 'Тапок', 'Борщ', 'Пончик', 'Шмель'];
const VERBS = { 0: 'застрелил', 1: 'забодал котом', 2: 'смыл унитазом', 3: 'поджарил лазером', 4: 'закинул в небо', 5: 'обменял на смерть', 6: 'отшлёпал селёдкой', 7: 'угостил арбузом', 8: 'затанцевал', 9: 'залил слизью', '-1': 'квакнул на', '-2': 'приземлился на', '-3': 'улетел в пустоту', '-4': 'раздавил хламом' };
const coarse = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

const G = { role: 'menu', phase: 'menu', me: 1, roster: new Map(), link: null, sim: null, cfg: { mode: 'dm', map: 0, limit: 20, time: 300, bots: 3 }, snaps: [], code: '', name: '', hero: 0, ended: false, lastSnap: null, seq: 0 };
const store = { get: (k, d) => { try { const v = localStorage.getItem('arena.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('arena.' + k, JSON.stringify(v)); } catch (e) {} } };
G.name = store.get('name', ''); G.hero = heroIdx(store.get('hero', 0));
let view = null, sens = store.get('sens', 1);

/* ───────── ввод ───────── */
const inp = { keys: new Set(), yaw: 0, pitch: -0.1, fire: 0, jh: 0, jc: 0, sl: 0, sp: 0, jt: 0, dc: 0, dv: 0, sc: 0, sv: 0, sx: 0, sy: 0, locked: false, score: false };
const K = { fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] };
const down = a => a.some(c => inp.keys.has(c));
function moveVec() {
  let f = (down(K.fwd) ? 1 : 0) - (down(K.back) ? 1 : 0), r = (down(K.right) ? 1 : 0) - (down(K.left) ? 1 : 0);
  f += -inp.sy; r += inp.sx;
  const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; }
  const y = inp.yaw;
  return { mx: -Math.sin(y) * f + Math.cos(y) * r, mz: -Math.cos(y) * f - Math.sin(y) * r };
}
const playing = () => G.phase === 'play' && !paused;
let paused = false;
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Tab') { e.preventDefault(); inp.score = true; }
  if (shopOpen && playing()) { if (e.code === 'KeyB' || e.code === 'Escape') { toggleShop(); } else if (e.code >= 'Digit1' && e.code <= 'Digit8') buyItem(e.code.slice(5)); else if (e.code === 'Digit9') buyItem('hp'); else if (e.code === 'KeyJ') buyItem('jp'); else if (e.code === 'Digit0') buyItem('ar'); return; }
  if (!playing()) { if (e.code === 'Escape' && G.phase === 'play') setPause(false); return; }
  if (e.ctrlKey && !['KeyR', 'F5'].includes(e.code)) e.preventDefault(); // Ctrl занят слайдом: гасим Ctrl+S, Ctrl+D и прочие сочетания браузера
  if (inp.keys.has(e.code)) return; inp.keys.add(e.code);
  if (e.code === 'Space') { inp.jc++; inp.jh = 1; e.preventDefault(); }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') inp.sp = 1;
  if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyC') inp.sl = 1;
  if (e.code === 'KeyQ') inp.jt = 1;
  if (e.code === 'KeyT' || e.code === 'KeyG') { inp.dc++; inp.dv = 1 + (inp.dc % 4); }
  if (e.code === 'KeyB') { toggleShop(); e.preventDefault(); }
  if (e.code >= 'Digit1' && e.code <= 'Digit9') pickWeapon(+e.code.slice(5) - 1);
});
addEventListener('keyup', e => { inp.keys.delete(e.code); if (e.code === 'Space') inp.jh = 0; if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') inp.sp = 0; if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyC') inp.sl = 0; if (e.code === 'KeyQ') inp.jt = 0; if (e.code === 'Tab') inp.score = false; });
addEventListener('blur', () => { inp.keys.clear(); inp.fire = 0; inp.jh = 0; inp.sl = 0; inp.sp = 0; inp.jt = 0; });
const canvas = $('gl');
function lookBy(dx, dy) { inp.yaw -= dx * 0.0022 * sens; inp.pitch = AR.clamp(inp.pitch - dy * 0.0022 * sens, -1.2, 1.2); }
addEventListener('mousemove', e => { if (inp.locked && playing() && !shopOpen) lookBy(e.movementX, e.movementY); });
addEventListener('wheel', e => { if (playing() && !shopOpen) cycleWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });
/* Слайд на Ctrl, а Ctrl+W у браузера закрывает вкладку и страница это отменить не может.
   Защита: в полном экране клавиши захватываются (Keyboard Lock, есть в Chrome и Edge), а на случай окна стоит вопрос «уйти со страницы?». */
function goFull() {
  if (coarse || Q.get('nolock') || !store.get('full', true) || document.fullscreenElement) return;
  const el = document.documentElement; if (!el.requestFullscreen) return;
  el.requestFullscreen().then(() => { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyT', 'KeyN', 'KeyC', 'KeyB', 'KeyG', 'KeyJ', 'Tab', 'Space']).catch(() => {}); }).catch(() => {});
}
addEventListener('beforeunload', e => { if (G.phase === 'play' && !Q.get('nolock')) { e.preventDefault(); e.returnValue = ''; } });
canvas.addEventListener('mousedown', e => {
  AR.Audio.init();
  if (!playing() || coarse) return;
  if (!inp.locked) { goFull(); canvas.requestPointerLock && canvas.requestPointerLock(); }
  if (e.button === 0) inp.fire = 1; 
});
addEventListener('mouseup', e => { if (e.button === 0) inp.fire = 0; });
addEventListener('contextmenu', e => { if (G.phase === 'play') e.preventDefault(); });
document.addEventListener('pointerlockchange', () => { inp.locked = document.pointerLockElement === canvas; if (!inp.locked && G.shopExit) { G.shopExit = false; return; } if (!inp.locked && G.phase === 'play' && !coarse) setPause(true); });
function setPause(on) { paused = on; $('pause').classList.toggle('hid', !on || G.phase !== 'play'); if (on) { inp.fire = 0; inp.keys.clear(); } }
$('bResume').onclick = () => { setPause(false); goFull(); canvas.requestPointerLock && canvas.requestPointerLock(); };
$('bLeave').onclick = () => leaveToMenu();

/* сенсорное управление */
(function touchUI() {
  const stick = $('stick'), knob = $('knob'); let sId = null, sx0 = 0, sy0 = 0, lId = null, lx = 0, ly = 0;
  const R = 55;
  addEventListener('touchstart', e => {
    if (G.phase !== 'play') return; AR.Audio.init();
    for (const t of e.changedTouches) {
      const el = document.elementFromPoint(t.clientX, t.clientY);
      if (el && el.dataset && el.dataset.btn) continue;
      if (t.clientX < innerWidth * 0.45 && sId === null) { sId = t.identifier; sx0 = t.clientX; sy0 = t.clientY; stick.style.cssText = `display:block;left:${sx0 - 60}px;top:${sy0 - 60}px`; knob.style.transform = 'translate(0,0)'; }
      else if (lId === null && t.clientX >= innerWidth * 0.45) { lId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: true });
  addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === sId) { let dx = t.clientX - sx0, dy = t.clientY - sy0; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } inp.sx = dx / R; inp.sy = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`; }
      else if (t.identifier === lId) { lookBy((t.clientX - lx) * 1.6, (t.clientY - ly) * 1.6); lx = t.clientX; ly = t.clientY; }
    }
    if (G.phase === 'play') e.preventDefault();
  }, { passive: false });
  const end = e => { for (const t of e.changedTouches) { if (t.identifier === sId) { sId = null; inp.sx = inp.sy = 0; stick.style.display = 'none'; } if (t.identifier === lId) lId = null; } };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
  const bind = (id, on, off) => { const b = $(id); b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); on(); }, { passive: false }); const f = e => { e.preventDefault(); b.classList.remove('on'); off && off(); }; b.addEventListener('touchend', f); b.addEventListener('touchcancel', f); };
  bind('tFire', () => { inp.fire = 1; }, () => { inp.fire = 0; });
  bind('tJump', () => { inp.jc++; inp.jh = 1; }, () => { inp.jh = 0; });
  bind('tA0', () => { inp.sl = 1; }, () => { inp.sl = 0; }); bind('tA2', () => { inp.jt = 1; }, () => { inp.jt = 0; });
  bind('tSwap', () => cycleWeapon(1)); bind('tBuy', () => toggleShop());
  bind('tDance', () => { inp.dc++; inp.dv = 1 + (inp.dc % 4); });
  bind('tScore', () => { inp.score = true; }, () => { inp.score = false; });
})();

/* ───────── экраны ───────── */
const show = id => { for (const s of ['menu', 'lobby']) $(s).classList.toggle('hid', s !== id); };
function setScreen(name) { G.phase = name; show(name === 'menu' || name === 'lobby' ? name : ''); $('hud').classList.toggle('hid', name !== 'play'); $('touch').classList.toggle('hid', !(name === 'play' && coarse)); if (name !== 'play') { $('end').classList.add('hid'); setPause(false); if (document.pointerLockElement) document.exitPointerLock(); } }
function err(t) { $('err').textContent = t || ''; }

function buildHeroPick(el, onPick) {
  el.innerHTML = '';
  AR.HEROES.forEach((h, i) => {
    const b = document.createElement('button'); b.className = 'hero' + (G.hero === i ? ' sel' : ''); b.type = 'button';
    b.style.setProperty('--c', h.col); b.textContent = h.name;
    b.onclick = () => { G.hero = i; store.set('hero', i); document.querySelectorAll('.heroes').forEach(x => x.querySelectorAll('.hero').forEach((c, k) => c.classList.toggle('sel', k === i))); onPick && onPick(i); AR.Audio.init(); AR.Audio.play('click'); showHeroInfo(); setMenuHero(i); };
    el.appendChild(b);
  });
}
function showHeroInfo() { const h = AR.HEROES[G.hero]; const t = `Скин: ${h.name}. На силу не влияет.`; $('heroInfo').textContent = t; $('heroInfo2').textContent = t; }
function _oldHeroInfo() { const h = AR.HEROES[G.hero]; const t = `${h.name}: ${h.ab}. ${h.info}. Здоровье ${h.hp}.`; $('heroInfo').textContent = t; $('heroInfo2').textContent = t; }
buildHeroPick($('heroes'));
buildHeroPick($('heroes2'), i => { if (G.role === 'host') { const r = G.roster.get(G.me); r.hero = i; broadcastRoster(); renderLobby(); } else if (G.link) G.link.send({ t: 'hero', hero: i }); });
showHeroInfo(); setMenuHero(G.hero);
$('name').value = G.name || '';
const nm = () => { G.name = ($('name').value.trim() || 'Игрок' + ((Math.random() * 90 + 10) | 0)).slice(0, 12); store.set('name', G.name); return G.name; };

/* ───────── комната ───────── */
function rosterArr() { return [...G.roster].map(([id, r]) => ({ id, name: r.name, hero: r.hero, col: r.col, bot: !!r.bot })); }
function nextCol() { const used = new Set([...G.roster.values()].map(r => r.col)); for (let i = 0; i < 10; i++) if (!used.has(i)) return i; return 0; }
function broadcastRoster() { if (G.link) G.link.toAll({ t: 'lobby', roster: rosterArr(), cfg: G.cfg, code: G.code, phase: G.sim ? 'play' : 'lobby' }); }

async function hostRoom(solo) {
  err(''); nm(); AR.Audio.init();
  $('bHost').disabled = $('bSolo').disabled = true; err(solo ? '' : 'Создаём комнату...');
  try { G.link = solo ? AR.nullLink() : await AR.peerHost(); } catch (e) { err(e.message === 'lib' ? 'Не загрузилась сетевая библиотека' : 'Не получилось создать комнату. Можно играть одному.'); $('bHost').disabled = $('bSolo').disabled = false; return; }
  $('bHost').disabled = $('bSolo').disabled = false; err('');
  G.role = 'host'; G.code = G.link.code; G.me = 1; G.roster = new Map([[1, { name: G.name, hero: G.hero, col: 0, host: true }]]); G.solo = !!solo;
  G.link.onjoin = id => { };
  G.link.onmsg = (id, m) => hostMsg(id, m);
  G.link.onleave = id => { const pid = id + 1; G.roster.delete(pid); if (G.sim) G.sim.removePlayer(pid); broadcastRoster(); renderLobby(); };
  G.link.onclose = () => {};
  setScreen('lobby'); renderLobby();
}
function hostMsg(id, m) {
  const pid = id + 1;
  if (m.t === 'hello') {
    if (G.roster.size >= 10) { G.link.toOne(id, { t: 'full' }); return; }
    G.roster.set(pid, { name: String(m.name || 'Игрок').slice(0, 12), hero: heroIdx(m.hero), col: nextCol() });
    G.link.toOne(id, { t: 'welcome', pid });
    broadcastRoster(); renderLobby();
    if (G.sim) { const r = G.roster.get(pid); G.sim.addPlayer(pid, r.name, r.hero, false); sendStart(id, pid); }
  } else if (m.t === 'hero') { const r = G.roster.get(pid); if (r) { r.hero = heroIdx(m.hero); broadcastRoster(); renderLobby(); } }
  else if (m.t === 'in' && G.sim) G.sim.pushInput(pid, m);
  else if (m.t === 'buy' && G.sim) G.sim.buy(pid, String(m.k));
}
function sendStart(id, pid) { G.link.toOne(id, { t: 'start', map: G.cfg.map, cfg: G.cfg, roster: rosterArr(), pid }); }

async function joinRoom(code) {
  err(''); nm(); AR.Audio.init(); code = String(code || '').trim().toUpperCase();
  if (code.length !== 4) { err('Код комнаты из четырёх букв'); return; }
  $('bJoin').disabled = true; err('Подключаемся...');
  let L; try { L = await AR.peerJoin(code); } catch (e) { $('bJoin').disabled = false; err(e.message === 'noroom' ? 'Такой комнаты нет' : e.message === 'timeout' ? 'Комната не отвечает' : 'Не получилось подключиться'); return; }
  $('bJoin').disabled = false; err('');
  G.role = 'guest'; G.link = L; G.code = code; G.roster = new Map(); G.sim = null;
  L.onmsg = guestMsg; L.onclose = () => { if (G.role === 'guest') { leaveToMenu(); err('Связь с комнатой потеряна'); } };
  L.send({ t: 'hello', name: G.name, hero: G.hero });
  setScreen('lobby'); renderLobby();
}
function guestMsg(m) {
  if (m.t === 'welcome') G.me = m.pid;
  else if (m.t === 'full') { leaveToMenu(); err('В комнате нет места'); }
  else if (m.t === 'lobby') { G.roster = new Map(m.roster.map(r => [r.id, r])); G.cfg = m.cfg; G.code = m.code; if (m.phase === 'lobby' && G.phase === 'play') { endMatchUI(); setScreen('lobby'); } renderLobby(); }
  else if (m.t === 'start') { G.roster = new Map(m.roster.map(r => [r.id, r])); G.cfg = m.cfg; G.me = m.pid; beginPlay(m.map, m.cfg); }
  else if (m.t === 's') onSnap(m);
}
function leaveToMenu() {
  if (G.link) try { G.link.close(); } catch (e) {} G.link = null; G.sim = null; G.role = 'menu'; G.snaps = []; endMatchUI(); setScreen('menu'); err('');
}
$('bHost').onclick = () => hostRoom(false);
$('bSolo').onclick = () => hostRoom(true);
$('bJoin').onclick = () => joinRoom($('code').value);
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom($('code').value); });
$('bBack').onclick = () => leaveToMenu();
$('bCopy').onclick = () => { const u = location.origin + location.pathname + '?room=' + G.code; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => { $('bCopy').textContent = 'Ссылка скопирована'; setTimeout(() => $('bCopy').textContent = 'Скопировать ссылку', 1800); }).catch(() => { prompt('Ссылка для друзей', u); }); };
if (Q.get('room')) { $('code').value = Q.get('room').toUpperCase().slice(0, 4); }

function renderLobby() {
  const host = G.role === 'host';
  $('lcode').textContent = G.solo ? '-' : (G.code || '....'); $('codeBox').classList.toggle('hid', !!G.solo);
  const ul = $('plist'); ul.innerHTML = '';
  for (const [id, r] of G.roster) {
    const li = document.createElement('li');
    const h = heroOf(r.hero); if (id === G.me) li.className = 'me';
    li.innerHTML = `<i style="background:#${PLAYER_COLORS[r.col % 10].toString(16).padStart(6, '0')}"></i><span>${esc(r.name)}</span>${id === G.me ? '<em>ты</em>' : ''}${r.host ? '<em>ведущий</em>' : ''}${r.bot ? '<em>бот</em>' : ''}<u style="--c:${h.col}">${h.name}</u>`; ul.appendChild(li);
  }
  $('hostCtl').classList.toggle('hid', !host); $('guestCtl').classList.toggle('hid', host);
  const c = G.cfg;
  $('mMode').querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.v === c.mode));
  $('mMap').querySelectorAll('button').forEach(b => b.classList.toggle('sel', +b.dataset.v === c.map));
  $('mLimit').querySelectorAll('button').forEach(b => b.classList.toggle('sel', +b.dataset.v === c.limit));
  $('mTime').querySelectorAll('button').forEach(b => b.classList.toggle('sel', +b.dataset.v === c.time));
  $('mBots').querySelectorAll('button').forEach(b => b.classList.toggle('sel', +b.dataset.v === c.bots));
  $('rowLimit').classList.toggle('hid', c.mode !== 'dm'); $('rowTime').classList.toggle('hid', c.mode !== 'dm');
  $('cfgInfo').textContent = `${MODE_NAMES[c.mode]}, ${AR.MAP_NAMES[c.map]}` + (c.mode === 'dm' ? `, до ${c.limit} убийств` : '') + (c.bots ? `, ботов ${c.bots}` : '');
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function seg(el, key, num) { el.querySelectorAll('button').forEach(b => b.onclick = () => { if (G.role !== 'host') return; G.cfg[key] = num ? +b.dataset.v : b.dataset.v; AR.Audio.play('click'); renderLobby(); broadcastRoster(); }); }
seg($('mMode'), 'mode'); seg($('mMap'), 'map', 1); seg($('mLimit'), 'limit', 1); seg($('mTime'), 'time', 1); seg($('mBots'), 'bots', 1);
$('bStart').onclick = () => startMatch();

function startMatch() {
  if (G.role !== 'host') return;
  const c = G.cfg;
  G.sim = new AR.Sim(c.map, { mode: c.mode, limit: c.limit, time: c.time });
  for (const [id, r] of [...G.roster]) if (r.bot) G.roster.delete(id);
  for (const [id, r] of G.roster) G.sim.addPlayer(id, r.name, r.hero, false);
  for (let i = 0; i < c.bots; i++) { const id = 100 + i; G.roster.set(id, { name: BOT_NAMES[i % BOT_NAMES.length], hero: (Math.random() * NH) | 0, col: nextCol(), bot: true }); G.sim.addPlayer(id, BOT_NAMES[i % BOT_NAMES.length], G.roster.get(id).hero, true); }
  for (const [id] of G.roster) if (id !== 1 && id < 100) sendStart(id - 1, id);
  beginPlay(c.map, c);
}

/* ───────── матч ───────── */
const evQueue = [];
function beginPlay(mapId, cfg) {
  if (!view) { view = new View(canvas, { lite: coarse || Q.get('lite') === '1', nofx: Q.get('fx') === '0', msaa: Q.get('msaa'), noshadow: Q.get('shadow') === '0', noadapt: Q.get('ares') === '0' }); window.__view = view; }
  view.setMap(AR.makeMap(mapId)); view.prewarm();
  MY.on = false; MY.ox = MY.oy = MY.oz = 0; G.pred = G.role === 'guest' ? mkGhost(mapId, cfg) : null; G.predStat = { n: 0, maxE: 0, sumE: 0, hard: 0 };
  G.snaps = []; G.coins = null; G.own = null; G.cur = 0; shopOpen = false; $('shop').classList.add('hid'); G.ended = false; G.lastSnap = null; G.smooth = null; G.streakShown = 0; G.mode = cfg.mode;
  inp.yaw = 0; inp.pitch = -0.1; inp.fire = 0; inp.keys.clear();
  $('feed').innerHTML = ''; $('banner').className = 'banner'; $('end').classList.add('hid');
  setScreen('play'); $('mode').textContent = MODE_NAMES[cfg.mode];
  $('pauseNote').textContent = coarse ? '' : 'Нажми на экран, чтобы вернуться в игру';
  if (!coarse && !Q.get('nolock')) setTimeout(() => { if (G.phase === 'play' && !document.pointerLockElement) setPause(true); }, 0);
  AR.Audio.play('wave');
}
function endMatchUI() { $('end').classList.add('hid'); if (AR.Audio.stopLoops) AR.Audio.stopLoops(); }

function onSnap(s) {
  G.snaps.push({ rt: performance.now(), s }); if (G.snaps.length > 12) G.snaps.shift(); G.lastSnap = s;
  const guest = G.role === 'guest';
  if (guest) reconcile(s);
  if (s.ev) { for (const e of s.ev) { if (guest && e.i === G.me && LOCAL_EV.has(e.e)) continue; evQueue.push(e); } }
  if (s.ph === 'end' && !G.ended) { G.ended = true; showEnd(s); }
}
function showEnd(s) {
  const b = s.board || [], me = G.me, mode = s.md;
  let title, sub = '';
  if (mode === 'pve') { title = s.res === 'lose' ? 'Слизни победили' : 'Конец игры'; sub = `Продержались до волны ${s.wv}`; AR.Audio.play('lose'); }
  else { const w = b[0]; title = w ? `Победил ${esc(w.name)}` : 'Конец матча'; sub = w && w.id === me ? 'Это ты! Танцуй!' : ''; AR.Audio.play(w && w.id === me ? 'win' : 'lose'); }
  $('endTitle').innerHTML = title; $('endSub').textContent = sub;
  $('endTable').innerHTML = '<tr><th></th><th>Игрок</th><th>' + (mode === 'pve' ? 'Очки' : 'Убийств') + '</th><th>Смертей</th><th>Урон</th></tr>' + b.map((r, i) => `<tr class="${r.id === me ? 'me' : ''}"><td>${i + 1}</td><td>${heroDot(r.hero)}${esc(r.name)}</td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.dmg}</td></tr>`).join('');
  $('end').classList.remove('hid'); $('bToLobby').classList.toggle('hid', G.role !== 'host'); $('endWait').classList.toggle('hid', G.role === 'host');
  if (document.pointerLockElement) document.exitPointerLock();
}
$('bToLobby').onclick = () => toLobby();
function toLobby() {
  if (G.role !== 'host') return; G.sim = null; for (const [id, r] of [...G.roster]) if (r.bot) G.roster.delete(id);
  endMatchUI(); setScreen('lobby'); broadcastRoster(); renderLobby();
}

/* ───────── шаг мира ─────────
   Мир считается 60 раз в секунду. Свой игрок рисуется между двумя последними шагами, поэтому движение гладкое при любой частоте экрана.
   У гостя свой игрок считается сразу на месте тем же кодом (G.pred), а снимки ведущего только поправляют его. */
const TICK = 1 / 60;
const MY = { on: false, px: 0, py: 0, pz: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: false, sl: false, wr: false, spr: false, ox: 0, oy: 0, oz: 0, alpha: 0 };
const LOCAL_EV = new Set(['jump', 'land', 'wjump', 'mantle', 'ab', 'pad', 'tp', 'shot', 'beam', 'empty']);
function sampleInput(seq) { const mv = moveVec(); return { t: 'in', q: seq, mx: mv.mx, mz: mv.mz, yaw: inp.yaw, pitch: inp.pitch, fire: playing() ? inp.fire : 0, jh: inp.jh, jc: inp.jc, sl: inp.sl, sp: inp.sp || (coarse && Math.hypot(inp.sx, inp.sy) > 0.85) ? 1 : 0, jt: inp.jt, dc: inp.dc, dv: inp.dv, sc: inp.sc, sv: inp.sv }; }
function myFrom(p) {
  MY.px = MY.x; MY.py = MY.y; MY.pz = MY.z; MY.x = p.x; MY.y = p.y; MY.z = p.z; MY.vx = p.vx; MY.vy = p.vy; MY.vz = p.vz; MY.g = p.ground; MY.sl = p.slide; MY.wr = p.wrun; MY.spr = p.sprint;
  if (!MY.on || Math.hypot(MY.x - MY.px, MY.y - MY.py, MY.z - MY.pz) > 3) { MY.px = MY.x; MY.py = MY.y; MY.pz = MY.z; }
  MY.on = true;
}
let lastAdv = performance.now(), acc = 0, sendN = 0, pend = [];
function advance(now) {
  if (G.role !== 'host' || !G.sim) { lastAdv = now; return; }
  const dtr = Math.min(0.25, (now - lastAdv) / 1000); lastAdv = now; acc += dtr;
  const sim = G.sim;
  let n = 0;
  while (acc >= TICK && n < 8) {
    acc -= TICK; n++;
    sim.setInput(G.me, sampleInput(0)); sim.step(TICK);
    const mp = sim.players.get(G.me); if (mp) myFrom(mp);
    const evs = sim.drain(); const sn = sim.snap(); sn.ev = evs; pend.push(...evs);
    if (sim.phase === 'end') { sn.board = sim.board; sn.wv = sim.wave; sn.res = sim.result; }
    onSnap(sn);
    if (++sendN % 3 === 0 && G.link) { G.link.toAll(Object.assign({}, sn, { ev: pend })); pend = []; } // гостям 20 снимков в секунду, события копятся между ними
    if (sim.phase === 'end' && sim.endT <= 0) { toLobby(); break; }
  }
  if (n >= 8) acc = 0;
  MY.alpha = acc / TICK;
}
setInterval(() => { if (document.hidden) advance(performance.now()); }, 33);

/* ── гость: предсказание своего движения ── */
function mkGhost(mapId, cfg) {
  const S = new AR.Sim(mapId, { mode: cfg.mode }); S.ghost = true;
  const r = G.roster.get(G.me) || {}; const P = S.addPlayer(G.me, G.name, r.hero | 0, false); P.alive = false;
  return S;
}
let pacc = 0, lastP = performance.now(), seq = 0; const hist = new Array(256);
function predAdvance(now) {
  if (G.role !== 'guest' || G.phase !== 'play' || !G.pred) { lastP = now; return; }
  const dtr = Math.min(0.25, (now - lastP) / 1000); lastP = now; pacc += dtr;
  const S = G.pred, P = S.players.get(G.me); let n = 0;
  while (pacc >= TICK && n < 8) {
    pacc -= TICK; n++; seq = (seq + 1) & 0xffff;
    const I = sampleInput(seq); if (G.link) G.link.send(I);
    if (P.alive) {
      S.setInput(G.me, I); S.stepPlayer(P, TICK); S.proj.length = 0;
      for (const e of S.drain()) if (LOCAL_EV.has(e.e)) evQueue.push(e);
      myFrom(P);
    }
    hist[seq & 255] = { q: seq, x: P.x, y: P.y, z: P.z, vx: P.vx, vy: P.vy, vz: P.vz };
  }
  if (n >= 8) pacc = 0;
  MY.alpha = pacc / TICK;
}
function reconcile(s) {
  const S = G.pred; if (!S) return; const P = S.players.get(G.me), L = s.p.find(p => p.i === G.me); if (!L || !P) return;
  S.chaos = s.ch ? { id: s.ch[0] } : null;
  if (L.d) { P.alive = false; MY.on = false; return; }
  const snapTo = () => { P.x = L.x; P.y = L.y; P.z = L.z; P.vx = L.vx; P.vy = L.vy; P.vz = L.vz; MY.on = false; myFrom(P); MY.ox = MY.oy = MY.oz = 0; hist.fill(undefined); G.predStat.hard++; };
  if (!P.alive) { P.alive = true; P.slide = false; P.fuel = 0; P.mantle = 0; P.dance = 0; P.wrT = 1.4; P.cd = 0.3; snapTo(); }
  // состояния, которые меняют движение, берём у ведущего
  P.anti = L.s & 1 ? Math.max(P.anti, 0.25) : 0; P.speedT = L.s & 2 ? Math.max(P.speedT, 0.25) : 0; P.bootsT = L.s & 4 ? Math.max(P.bootsT, 0.25) : 0; P.moonT = L.s & 8 ? Math.max(P.moonT, 0.25) : 0;
  if (L.s & 256) { P.dance = Math.max(P.dance, 0.25); P.forced = true; } else if (P.forced) { P.forced = false; P.dance = 0; }
  P.cur = L.w; const bag = { 0: 1 }; for (const [w, a] of (L.iv || [])) bag[w] = a; P.bag = bag;
  const sf = 100 * (1 - L.ca[2] / 10); if (Math.abs(sf - P.fuel) > 12) P.fuel = sf;
  const h = hist[L.q & 255]; if (!h || h.q !== L.q) return;
  const ex = L.x - h.x, ey = L.y - h.y, ez = L.z - h.z, e = Math.hypot(ex, ey, ez);
  const st = G.predStat; st.n++; st.sumE += e; if (e > st.maxE) st.maxE = e;
  if (e > 4) { snapTo(); return; }
  if (e < 0.02) return;
  // физику поправляем сразу, а картинку ведём плавно: добавляем обратный сдвиг, он быстро гаснет
  let dvx = L.vx - h.vx, dvy = L.vy - h.vy, dvz = L.vz - h.vz; if (Math.hypot(dvx, dvy, dvz) < 0.4) dvx = dvy = dvz = 0;
  P.x += ex; P.y += ey; P.z += ez; P.vx += dvx; P.vy += dvy; P.vz += dvz;
  for (const k of hist) if (k) { k.x += ex; k.y += ey; k.z += ez; k.vx += dvx; k.vy += dvy; k.vz += dvz; }
  MY.x += ex; MY.y += ey; MY.z += ez; MY.px += ex; MY.py += ey; MY.pz += ez; MY.ox -= ex; MY.oy -= ey; MY.oz -= ez;
}

/* ───────── кадр ───────── */
const lerp = (a, b, f) => a + (b - a) * f;
const lerpA = (a, b, f) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * f; };
function buildRender(now, dt) {
  const sn = G.snaps; if (!sn.length) return null;
  const last = sn[sn.length - 1], delay = G.role === 'host' ? 35 : 110, rt = now - delay;
  let A = last, B = last, f = 0;
  for (let i = sn.length - 2; i >= 0; i--) if (sn[i].rt <= rt) { A = sn[i]; B = sn[i + 1]; f = Math.min(1, Math.max(0, (rt - A.rt) / Math.max(1, B.rt - A.rt))); break; }
  if (sn.length === 1 || sn[0].rt > rt) { A = sn[0]; B = sn[0]; f = 0; }
  const a = A.s, b = B.s, ap = new Map(a.p.map(p => [p.i, p]));
  const players = b.p.map(pb => {
    const pa = ap.get(pb.i) || pb;
    const r = G.roster.get(pb.i) || { hero: 0, col: 0 };
    const o = { i: pb.i, hero: heroIdx(r.hero), col: r.col, x: lerp(pa.x, pb.x, f), y: lerp(pa.y, pb.y, f), z: lerp(pa.z, pb.z, f), a: lerpA(pa.a, pb.a, f), b: lerp(pa.b, pb.b, f), d: pb.d, w: pb.w, e: pb.e, s: pb.s, g: pb.g, vx: pb.vx, vz: pb.vz, vy: pb.vy };
    if (pb.i === G.me) { // свой игрок: между двумя последними шагами мира, без задержки
      const L = last.s.p.find(p => p.i === G.me) || pb;
      o.x = L.x; o.y = L.y; o.z = L.z; o.a = inp.yaw; o.b = inp.pitch; o.d = L.d; o.w = L.w; o.e = L.e; o.s = L.s; o.g = L.g; o.vx = L.vx; o.vz = L.vz; o.vy = L.vy;
      if (MY.on && !L.d) { const al = MY.alpha; o.x = lerp(MY.px, MY.x, al) + MY.ox; o.y = lerp(MY.py, MY.y, al) + MY.oy; o.z = lerp(MY.pz, MY.z, al) + MY.oz; o.vx = MY.vx; o.vy = MY.vy; o.vz = MY.vz; o.g = MY.g; o.s = (L.s & ~3584) | (MY.sl ? 512 : 0) | (MY.wr ? 1024 : 0) | (MY.spr ? 2048 : 0); }
    }
    return o;
  });
  const lerpList = (la, lb, idx) => { const m = new Map(la.map(x => [x[0], x])); return lb.map(x => { const y = m.get(x[0]); if (!y) return x; const o = x.slice(); for (const i of idx) o[i] = i === 6 && lb === b.m ? lerpA(y[i], x[i], f) : lerp(y[i], x[i], f); return o; }); };
  return { me: G.me, players, mobs: lerpList(a.m, b.m, [2, 3, 4, 6]), props: lerpList(a.pr, b.pr, [2, 3, 4]), proj: lerpList(a.j, b.j, [2, 3, 4]), last: last.s };
}

let hudT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (frame.t || now)) / 1000); frame.t = now;
  advance(now); predAdvance(now);
  { const k = Math.exp(-dt * 12); MY.ox *= k; MY.oy *= k; MY.oz *= k; }
  if (G.phase !== 'play' || !view) return;
  const rs = buildRender(now, dt); if (!rs) return;
  const me = rs.players.find(p => p.i === G.me);
  view.setDrops(rs.last.pk); view.chaosId = rs.last.ch ? rs.last.ch[0] : -1;
  // события этого кадра
  while (evQueue.length) handleEvent(evQueue.shift());
  const mpl = rs.last.p.find(p => p.i === G.me);
  rs.fp = me && !me.d && !me.e && !Q.get('tp') ? { w: me.w, g: me.g, sp: Math.hypot(me.vx || 0, me.vz || 0), yaw: inp.yaw, pitch: inp.pitch, hero: me.hero, spr: (me.s & 2048) && me.g && !inp.fire, sl: me.s & 512 } : null;
  if (me) { if (rs.fp) view.setCameraFP({ x: me.x, y: me.y, z: me.z, vx: me.vx, vz: me.vz, vy: me.vy, g: me.g, sl: me.s & 512, wr: me.s & 1024, wn: 0 }, inp.yaw, inp.pitch, dt); else view.setCamera({ x: me.x, y: me.y, z: me.z, vx: me.vx, vz: me.vz }, inp.yaw, inp.pitch, dt); }
  if (window.__photo) { view.cam.position.set(...window.__photo.pos); view.cam.lookAt(...window.__photo.look); view.cam.updateMatrixWorld(); }
  view.render(rs, dt);
  { const A = AR.Audio, alive = me && !me.d && playing(), sp = alive ? Math.hypot(me.vx || 0, me.vz || 0) : 0, sl = alive && (me.s & 512) && me.g;
    A.loop('wind', alive ? AR.clamp((Math.hypot(sp, me.vy || 0) - 9) / 16, 0, 1) * 0.35 : 0, AR.clamp(sp / 22, 0, 1)); A.loop('slide', sl ? 0.3 : 0); A.loop('jet', alive && (me.s & 128) ? 0.45 : 0);
    if (alive && me.g && !sl && sp > 3) { G.stepAcc = (G.stepAcc || 0) + sp * dt; if (G.stepAcc > 2.7) { G.stepAcc = 0; A.play('step', 0.5); } } }
  updateTags(rs, now);
  updateHud(rs, me, dt);
}
requestAnimationFrame(frame);

/* ───────── события, звуки, подсказки ───────── */
const nameOf = id => (G.roster.get(id) || {}).name || (id === 0 ? 'Слизень' : '???');
function vol(x, y, z) { const c = view.cur; return Math.max(0.12, 1 - Math.hypot(x - c.x, y - c.y, z - c.z) / 55); }
function handleEvent(e) {
  view.fx(e, G.me); const A = AR.Audio, me = G.me;
  switch (e.e) {
    case 'shot': { const v = vol(e.x, e.y, e.z) * (e.i === me ? 1 : 0.7); A.play('w' + e.w, v); if (e.w === 1) A.play('meow', v * 0.5); break; }
    case 'beam': A.play('w3', vol(e.x, e.y, e.z) * 0.5); break;
    case 'boom': A.play(e.fx === 'quack' ? 'quack' : 'boom', vol(e.x, e.y, e.z)); break;
    case 'hit': dmgNumber(e); break;
    case 'kill': onKill(e); break;
    case 'jump': A.play(e.d ? 'jump2' : 'jump', vol(e.x, e.y, e.z) * 0.6); break;
    case 'pad': A.play('pad', vol(e.x, e.y, e.z)); break;
    case 'tp': A.play('tp', vol(e.x, e.y, e.z)); break;
    case 'pick': if (e.i === me) { A.play('pick'); toast(e.k >= 100 ? AR.ITEMS[e.k - 100] : AR.W[e.k].name, 1.2); } break;
    case 'drop': A.play('drop', 0.8 * vol(e.x, e.y, e.z)); if (e.k === 105) banner('КВАД УПАЛ НА КАРТУ!', 'chaos'); break;
    case 'buy': if (e.i === me) { A.play('buy'); renderShop(); } break;
    case 'ab': A.play('slide', vol(e.x, e.y, e.z)); break;
    case 'puff': A.play('puff', vol(e.x, e.y, e.z) * 0.6); break;
    case 'land': A.play('land', vol(e.x, e.y, e.z) * (e.i === me ? 0.7 : 0.4)); break;
    case 'wjump': case 'mantle': A.play('jump2', vol(e.x, e.y, e.z)); break;
    case 'mobdie': A.play('mobdie', vol(e.x, e.y, e.z) * 0.7); break;
    case 'mobhop': if (Math.random() < 0.25) A.play('slime', vol(e.x, e.y, e.z) * 0.4); break;
    case 'wave': banner(e.boss ? `ВОЛНА ${e.n}: КОРОЛЬ СЛИЗИ!` : `ВОЛНА ${e.n}`, e.boss ? 'boss' : ''); A.play('wave'); break;
    case 'clear': banner(`Волна ${e.n} пройдена!`, 'good'); A.play('win', 0.6); break;
    case 'chaos': banner(CHAOS[e.id], 'chaos'); A.play('chaos'); G.chaosName = CHAOS[e.id]; break;
    case 'chaosend': G.chaosName = ''; break;
    case 'empty': if (e.i === me) toast('Патроны кончились', 1); break;
  }
}
function dmgNumber(e) {
  const p = view.project(e.x, e.y, e.z); if (!p.on) { } else {
    const d = document.createElement('div'); d.className = 'dmg' + (e.by === G.me ? ' mine' : '') + (e.i === G.me ? ' hurt' : '') + (e.by === G.me && e.i !== G.me && e.d >= 25 ? ' bam' : ''); // сильный удар: наклейка-взрыв d.textContent = e.d;
    d.style.left = p.x + (Math.random() * 30 - 15) + 'px'; d.style.top = p.y + 'px'; $('fx').appendChild(d); setTimeout(() => d.remove(), 900);
  }
  if (e.by === G.me && e.i !== G.me) { $('cross').classList.add('hit'); setTimeout(() => $('cross').classList.remove('hit'), 110); AR.Audio.play('hit', 0.7); }
  if (e.i === G.me) { view.hurt = Math.min(1, view.hurt + 0.35 + e.d / 60); $('vig').classList.add('on'); setTimeout(() => $('vig').classList.remove('on'), 180); AR.Audio.play('hitme', 0.8); }
}
function onKill(e) {
  const verb = VERBS[e.w] || 'победил', v = nameOf(e.v), k = e.k ? nameOf(e.k) : '';
  const li = document.createElement('div'); li.className = 'fl' + (e.k === G.me ? ' mine' : '') + (e.v === G.me ? ' died' : '');
  li.innerHTML = e.k && e.k !== e.v ? `<b>${esc(k)}</b> ${verb} <b>${esc(v)}</b>` : `<b>${esc(v)}</b> ${e.w === -3 || !e.k ? 'улетел в пустоту' : verb}`;
  if (e.k && e.w === -3) li.innerHTML = `<b>${esc(k)}</b> столкнул в бездну <b>${esc(v)}</b>`;
  $('feed').prepend(li); setTimeout(() => li.remove(), 5000); while ($('feed').children.length > 5) $('feed').lastChild.remove();
  if (e.k === G.me && e.k !== e.v) { AR.Audio.play('kill'); const m = { 2: 'Двойное!', 3: 'ТРОЙНОЕ УБИЙСТВО', 5: 'ДОМИНИРУЕШЬ!', 8: 'ТЫ БОГ ТРЕША!' }[e.st]; if (m) banner(m, 'good'); }
  if (e.v === G.me) { G.diedAt = performance.now(); }
}
let toastT = 0;
function toast(t, s) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), (s || 1.5) * 1000); }
let bannerT = 0;
function banner(t, cls) { const el = $('banner'); el.textContent = t; el.className = 'banner on ' + (cls || ''); clearTimeout(bannerT); bannerT = setTimeout(() => el.classList.remove('on'), 2600); }

/* метки над игроками */
const tags = new Map();
function updateTags(rs, now) {
  const seen = new Set();
  for (const p of rs.players) {
    if (p.i === G.me || p.d) continue;
    const dist = Math.hypot(p.x - view.cur.x, p.y - view.cur.y, p.z - view.cur.z); if (dist > 50) continue;
    const s = view.project(p.x, p.y + 2.5, p.z); if (!s.on) continue;
    let t = tags.get(p.i); const r = G.roster.get(p.i) || {};
    if (!t) { t = document.createElement('div'); t.className = 'tag'; t.innerHTML = '<span></span><u><s></s></u>'; $('fx').appendChild(t); tags.set(p.i, t); t.firstChild.textContent = r.name || '';
      t.firstChild.style.color = '#' + PLAYER_COLORS[(r.col || 0) % 10].toString(16).padStart(6, '0'); }
    const full = (G.lastSnap.p.find(q => q.i === p.i) || {});
    t.style.left = s.x + 'px'; t.style.top = s.y + 'px'; t.style.opacity = Math.max(0.3, 1 - dist / 55); t.lastChild.firstChild.style.width = Math.max(0, (full.h || 0) / (full.H || 100) * 100) + '%'; t.style.display = '';
    seen.add(p.i);
  }
  for (const [id, t] of tags) if (!seen.has(id)) { t.style.display = 'none'; if (!G.roster.has(id)) { t.remove(); tags.delete(id); } }
}

/* HUD */
function updateHud(rs, me, dt) {
  const s = rs.last, mp = s.p.find(p => p.i === G.me); if (!mp) return;
  $('hpFill').style.width = Math.max(0, mp.h / mp.H * 100) + '%'; $('hpNum').textContent = Math.max(0, mp.h);
  $('hpFill').style.background = mp.h / mp.H < 0.3 ? '#ff3d8b' : '';
  $('shield').style.width = Math.min(100, (mp.sh || 0) * 2) + '%';
  const w = AR.W[mp.w]; $('wname').textContent = w.name; $('wammo').textContent = mp.w ? mp.m : '∞';
  for (let i = 0; i < 3; i++) { const el = $('ab' + i), cd = mp.ca[i], ready = cd <= 0, frac = ready ? 1 : 1 - cd / AR.AB[i].cd; el.style.setProperty('--p', (frac * 360) + 'deg'); el.classList.toggle('ready', ready); if (i === 2) el.style.opacity = cd < 9.9 ? 1 : 0.3; const t = $('tA' + i) || { style: { setProperty() {} }, classList: { toggle() {} } }; t.style.setProperty('--p', (frac * 360) + 'deg'); t.classList.toggle('ready', ready); }
  if (mp.co !== G.coins) { if (G.coins != null && mp.co > G.coins) coinPop(mp.co - G.coins); G.coins = mp.co; $('coinN').textContent = mp.co; if (shopOpen) renderShop(); }
  const own = new Map(mp.iv || []); own.set(0, 1);
  const sl = $('slots').children; for (let i = 0; i < 9; i++) { const has = own.has(i), a = own.get(i); sl[i].classList.toggle('has', has); sl[i].classList.toggle('cur', mp.w === i); sl[i].lastChild.textContent = has ? (i ? a : '∞') : ''; }
  G.own = own; G.cur = mp.w;
  // верх
  if (s.md === 'dm') {
    const m = Math.floor(Math.max(0, s.tl) / 60), sec = (Math.max(0, s.tl) % 60) + ''; $('timer').textContent = m + ':' + sec.padStart(2, '0');
    const best = s.p.reduce((a, b) => b.k > a.k ? b : a, s.p[0]);
    $('score').textContent = `Ты ${mp.k} | Лидер ${nameOf(best.i)} ${best.k} | до ${G.cfg.limit}`;
  } else if (s.w) {
    $('timer').textContent = s.w[0] ? `Волна ${s.w[0]}` : 'Готовьтесь';
    $('score').textContent = s.w[2] ? `Передышка ${s.w[2]}...` : coarse ? `Слизней ${s.w[1]} | Жизни ${s.w[3]} | Очки ${mp.k}` : `Слизней осталось ${s.w[1]} | Жизни команды ${s.w[3]} | Очки ${mp.k}`;
  }
  $('chaos').textContent = G.chaosName && s.ch ? G.chaosName + ' ' + s.ch[1] : '';
  // смерть
  const dead = !!mp.d; $('dead').classList.toggle('hid', !dead);
  if (dead) $('deadT').textContent = s.md === 'pve' && s.w && s.w[3] <= 0 ? 'Жизни кончились. Ждём, пока команда пройдёт волну' : 'Тебя вынесло. Возвращаешься...';
  // статусы
  const st = []; if (mp.s & 2) st.push('Скорость'); if (mp.s & 4) st.push('Прыжки'); if (mp.s & 8) st.push('Луна'); if (mp.s & 1) st.push('Антиграв'); if (mp.s & 64) st.push('Квад x2'); if (mp.s & 128) st.push('Джетпак');
  const stKey = st.join('|'); if (stKey !== G.stKey) { G.stKey = stKey; $('status').innerHTML = st.map(t => '<span>' + t + '</span>').join(''); }
  // таблица
  $('score2').classList.toggle('hid', !inp.score);
  if (inp.score) $('sbody').innerHTML = [...s.p].sort((a, b) => b.k - a.k).map(p => { const r = G.roster.get(p.i) || { name: '?', hero: 0 }; return `<tr class="${p.i === G.me ? 'me' : ''}"><td>${heroDot(r.hero)}${esc(r.name)}</td><td>${p.k}</td><td>${p.D}</td></tr>`; }).join('');
  // ориентация: на мобиле подсказка
}

/* ───────── оружие, магазин, монеты ───────── */
const GUN_EMOJI = ['🔫', '🐱', '🚽', '⚡', '🛸', '🔮', '🐟', '🍉', '🪩'];
(function buildSlots() { const el = $('slots'); for (let i = 0; i < 9; i++) { const d = document.createElement('div'); d.className = 'slot'; d.innerHTML = '<u>' + (i + 1) + '</u><i>' + GUN_EMOJI[i] + '</i><b></b>'; d.onclick = () => pickWeapon(i); el.appendChild(d); } })();
function pickWeapon(i) { if (!G.own || !G.own.has(i) || G.cur === i) return; inp.sv = i; inp.sc++; AR.Audio.play('swap', 0.6); }
function cycleWeapon(dir) { if (!G.own) return; const ids = [...G.own.keys()].sort((a, b) => a - b); if (ids.length < 2) return; const k = ids.indexOf(G.cur); pickWeapon(ids[(k + dir + ids.length) % ids.length]); }
let shopOpen = false;
function toggleShop() {
  if (G.phase !== 'play') return; shopOpen = !shopOpen; $('shop').classList.toggle('hid', !shopOpen); inp.fire = 0;
  if (shopOpen) { renderShop(); if (document.pointerLockElement) { G.shopExit = true; document.exitPointerLock(); } }
  else if (!coarse && !paused) canvas.requestPointerLock && canvas.requestPointerLock();
}
function renderShop() {
  const co = G.coins || 0, el = $('shopList'); $('shopCoins').textContent = co;
  const rows = [];
  for (let w = 1; w <= 8; w++) rows.push([String(w), AR.W[w].name, 'патронов +' + AR.W[w].ammo, AR.PRICE[w], w, GUN_EMOJI[w]]);
  rows.push(['9', 'Аптечка', '+50 здоровья', AR.PRICE.hp, 'hp', '🍕'], ['0', 'Броня', '+50 брони', AR.PRICE.ar, 'ar', '🛡'], ['J', 'Джетпак', 'полный бак, лететь на Q', AR.PRICE.jp, 'jp', '🚀']);
  el.innerHTML = rows.map(r => '<button class="shopRow" data-k="' + r[4] + '"' + (co < r[3] ? ' disabled' : '') + '><u>' + r[0] + '</u><i>' + r[5] + '</i><span>' + r[1] + '<small>' + r[2] + '</small></span><b>' + r[3] + '</b></button>').join('');
  el.querySelectorAll('button').forEach(b => b.onclick = () => buyItem(b.dataset.k));
}
function buyItem(k) {
  if (G.role === 'host' && G.sim) { if (!G.sim.buy(G.me, String(k))) AR.Audio.play('err', 0.6); } else if (G.link) G.link.send({ t: 'buy', k: String(k) });
}
$('bShopClose').onclick = () => toggleShop();
function coinPop(n) { const d = document.createElement('div'); d.className = 'coinpop'; d.textContent = '+' + n; $('coinBox').appendChild(d); setTimeout(() => d.remove(), 1000); }

/* ───────── отладка и старт ───────── */
window.__ar = { G, inp, MY, get sim() { return G.sim; }, get view() { return view; }, hostRoom, startMatch, joinRoom, toLobby, leaveToMenu, beginPlay, setPause, handleEvent, onSnap, banner };
$('sens').value = sens; $('sens').oninput = e => { sens = +e.target.value; store.set('sens', sens); };
$('vol').value = store.get('vol', 0.5); AR.Audio.setVol(+$('vol').value); $('vol').oninput = e => { AR.Audio.setVol(+e.target.value); store.set('vol', +e.target.value); };
if (coarse) document.body.classList.add('touch');
if (Q.get('autostart')) { // для проверок: ?autostart=solo&mode=pve&map=1&bots=3
  hostRoom(true).then(() => { G.cfg.mode = Q.get('mode') || 'dm'; G.cfg.map = +(Q.get('map') || 0); G.cfg.bots = +(Q.get('bots') || 3); startMatch(); });
}

{ const f = $('full'); if (f) { f.checked = store.get('full', true); f.onchange = () => { store.set('full', f.checked); if (!f.checked && document.fullscreenElement) document.exitFullscreen(); }; } }
