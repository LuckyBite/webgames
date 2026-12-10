// Выезд на объект: квартира 41. И общий слой игры: прицел, подсказки действия, бумаги, журнал.
// Сотрудник смертен, знание нет: что узнал погибший, лежит в его блокноте рядом с телом и переходит следующему.
// Между выездами сотрудник ходит по офису НИИ (js/hub.js): там кадры, склад и доска объектов.
//
// Правила аномалии (игроку их никто не говорит, они узнаются смертью и записями):
//   пока красный фонарь в ванной горит, она сидит перед телевизором;
//   нельзя светить на неё, бегать в комнате, подходить вплотную, загораживать экран, выключать телевизор;
//   ключ от ванной лежит у неё под рукой; погасишь красный фонарь, и она встанет в прихожей;
//   мимо неё надо пройти без света и не задев.
import * as THREE from 'three';
import { createGranny } from './granny.js';
import { buildCorpse } from './people.js';
import { createMeta, AWARD } from './meta.js';

const SAVE_KEY = 'object14.save.v1';
const DEG = Math.PI / 180;

const NAMES = ['Петров В. А.', 'Сидоров А. П.', 'Кузнецова Л. М.', 'Гришин О. Н.', 'Ахметов Р. Т.',
  'Белова Н. С.', 'Зуев И. К.', 'Орлова Т. В.', 'Маслов Д. Е.', 'Шубин Г. Л.', 'Ершова А. Д.', 'Климов П. Р.'];
const nameOf = (n) => NAMES[(n - 1) % NAMES.length];
const fileNo = (n) => '14-' + String(n).padStart(3, '0');

const CHAIR = { x: 4.75, z: -3.9 };
const BLOCK = { minX: 5.46, maxX: 6.4, minZ: -4.3, maxZ: -3.5 };     // между креслом и экраном
const STAND_AT = { x: 2.28, z: -1.25 };                                // где она встаёт в прихожей
const EXIT_Z = 0.55;
const LEAF = { minX: 1.12, maxX: 1.85, minZ: -1.66, maxZ: -1.58, tag: 'bath-leaf' };   // открытое полотно двери ванной
const KEY_AT = [4.61, 0.524, -3.17];
const MAX_BODIES = 5;

// скорости набора внимания в секунду
const RATE = { beam: 0.42, run: 0.5, close: 0.35, block: 2.2, decay: 0.15, beam2: 1.3, decay2: 0.4 };
const CLOSE_R = 1.0;
const TOUCH_R = 0.48;
const BEAM_ANGLE = 0.3;      // уже видимого конуса: считается только середина луча
const BEAM_RANGE = 7.5;
const FILTER = { watch: 0.25, escape: 0.35, color: 0xd8483a, intensity: 1.0 };   // красный светофильтр
const FLASH_ATT = 0.45;      // сколько внимания стоит вспышка фотоаппарата

// Последняя запись в блокноте погибшего. Обрывается на полуслове.
const DEATH_NOTES = {
  beam: 'Сидит перед телевизором, спиной ко мне. Посветил ей в спину. Голова пошла назад, ко мне, а плечи на месте. Фонарь на неё не напр',
  run: 'В комнате побежал. Она дёрнулась и стала поворачиваться. Здесь ходят тихо, шагом. Не бе',
  close: 'Подошёл к креслу вплотную, хотел заглянуть через плечо. Ближе вытянутой руки к ней не подх',
  block: 'Хотел посмотреть ей в лицо и встал перед экраном. Экран ей загораживать нель',
  tv: 'Выключил телевизор. Она встала сразу. Пока красный свет в ванной горит, телевизор не тро',
  beam2: 'Погасил красный фонарь в ванной. Телевизор в комнате смолк сам. Она стоит в прихожей, между мной и выходом. Посветил на неё. Мимо идти в темноте, фонарь пога',
  touch: 'Фонарь погасил, пошёл мимо неё к выходу и задел плечом. Держаться левой стены, где висит пальто. Её не каса',
  flash: 'Снял её со вспышкой. Вспышку она видит не хуже фонаря. Снимать один раз и сразу уходить из комна',
};

const PAPERS = {
  notice: {
    who: 'Объявление в подъезде',
    title: 'ЖИЛЬЦАМ ПОДЪЕЗДА',
    text: 'Квартира 41 просит по вечерам не шуметь на площадке и не светить фонарями в окна и в дверной глазок. Хозяйка отдыхает и смотрит телевизор.\n\nКто оставляет дверь 41 открытой, прекратите. Домком.',
  },
  kitchen: {
    who: 'Записка на кухне',
    title: 'На полях газеты, карандашом',
    text: 'Зина, ключ от ванной у меня на тумбочке, под рукой. Плёнки без меня не трогай и красный фонарь не гаси, засветишь.\n\nИ не выключай мне телевизор. Я смотрю.',
  },
};

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function inBox(b, x, z) { return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ; }
function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

// отрезок в плане пересекает коробку
function segHits(c, x0, z0, x1, z1) {
  let t0 = 0, t1 = 1;
  const d = [x1 - x0, z1 - z0], o = [x0, z0], lo = [c.minX, c.minZ], hi = [c.maxX, c.maxZ];
  for (let i = 0; i < 2; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < lo[i] || o[i] > hi[i]) return false;
    } else {
      let a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i];
      if (a > b) { const s = a; a = b; b = s; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) return false;
    }
  }
  return true;
}

function loadSave() {
  const fresh = { n: 1, dead: [], notes: [], seen: {} };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fresh;
    const s = JSON.parse(raw);
    if (!s || !Number.isFinite(s.n) || !Array.isArray(s.dead) || !Array.isArray(s.notes)) return fresh;
    s.seen = s.seen || {};
    return s;
  } catch (e) { return fresh; }
}

// снимок из ванной: прихожая и человек в халате в дверях
function photoTexture(ps1) {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 24;
  const g = c.getContext('2d');
  g.fillStyle = '#c9c4b6'; g.fillRect(0, 0, 32, 24);            // белое поле снимка
  g.fillStyle = '#4a4841'; g.fillRect(2, 2, 28, 20);            // стена
  g.fillStyle = '#35332e'; g.fillRect(2, 17, 28, 5);            // пол
  g.fillStyle = '#0c0c0b'; g.fillRect(12, 4, 9, 15);            // тёмный проём
  g.fillStyle = '#a9a69c'; g.fillRect(15, 9, 4, 8);             // халат
  g.fillStyle = '#8f8a7f'; g.fillRect(16, 7, 2, 2);             // голова
  g.fillStyle = '#23221f'; g.fillRect(15, 17, 1, 2); g.fillRect(18, 17, 1, 2);
  return ps1.texture(c, { repeat: false });
}

export function createGame(deps) {
  const { ps1, tex, level, rig, PLAN, zoneAt, scene, world, office } = deps;
  // звук может отсутствовать (старые стенды): тогда все вызовы уходят в пустоту
  const audio = deps.audio || { on: false, event() {}, update() {}, setDuck() {}, toggle() {}, onChange() {} };
  const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  const $ = (id) => document.getElementById(id);
  const el = {
    game: $('game'), prompt: $('prompt'), sub: $('sub'), fade: $('fade'), flash: $('flash'),
    card: $('card'), read: $('read'), journal: $('journal'), cross: $('cross'),
    gauge: $('gauge'), needle: $('gauge-needle'),
    btnJournal: $('btn-journal'), btnSound: $('btn-sound'), hint: $('hint'),
  };

  const save = loadSave();
  let noSave = false;          // подложенные параметром погибшие не должны затирать настоящее сохранение
  const persist = () => { if (noSave) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* без сохранения тоже играется */ } };
  const meta = createMeta(save, persist);
  let hub = null;              // офис, подключается после создания (js/hub.js)

  // ----- сцена: фигура, ключ, снимки, тела -----
  const granny = createGranny(ps1, tex);
  scene.add(granny.group);

  const keyMesh = new THREE.Group();
  {
    const m = ps1.material({ color: 0x8c7c4c, emissive: 0x2a2416 });      // тусклая латунь, чуть светится, чтобы находилась
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.01, 0.014), m);
    const ring = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.01, 0.036), m);
    ring.position.x = -0.05;
    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.026), m);
    bit.position.set(0.03, 0, 0.012);
    keyMesh.add(shaft, ring, bit);
    keyMesh.position.set(KEY_AT[0], KEY_AT[1], KEY_AT[2]);
    keyMesh.rotation.y = 0.5;
  }
  scene.add(keyMesh);

  const photoMat = ps1.material({ map: photoTexture(ps1), color: 0xffffff, side: THREE.DoubleSide });
  const photos = [];
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.11).rotateY(Math.PI / 2), photoMat);
    p.position.set(0.762, 1.73 - (i % 2) * 0.012, -2.72 + i * 0.2);
    p.rotation.x = ((i * 37) % 11 - 5) * 0.012;
    p.visible = false;
    photos.push(p);
    scene.add(p);
  }

  const bodies = new THREE.Group();
  scene.add(bodies);
  let bodyList = [];           // [{rec, book, pos}]

  // свет на её лицо в момент смерти
  const faceLight = ps1.addLight({ position: new THREE.Vector3(), color: 0xc4ccd0, intensity: 1.0, range: 1.5 });
  faceLight.enabled = false;

  // ----- состояние -----
  const baseColliders = PLAN.colliders.slice();
  const bathDoorDef = PLAN.doors.find((d) => d.id === 'bath');

  let state = 'boot';          // pass | hub | play | dying | dead | won
  let overlay = null;          // read | journal
  let target = null;
  let pulse = 0;               // короткий всплеск помех
  let flashK = 0;              // белая вспышка (фотоаппарат, нашатырь)
  let subUntil = 0, now = 0;
  let dying = null;            // {t, cause, rec}
  let hintLeft = 0;
  let tvNow = 1;               // текущая яркость телевизора, её же слышно
  const setTv = (k) => { tvNow = k; level.setTv(k); };
  let stepAcc = 0, lastX = 0, lastZ = 0, lightWas = null;
  const run = { phase: 'watch', key: false, doorOpen: false, doorK: 0, lampOff: false, att: 0, blame: {}, cue: 0, wonT: 0, gear: {}, hard: 1, salts: false, photo: false };

  const tmp = new THREE.Vector3();
  const flBase = ps1.flashlight.color.clone();
  const FL_INT = 1.3;          // вблизи 1.6 выжигает кафель добела
  ps1.flashlight.intensity = FL_INT;

  const walking = () => state === 'play' || state === 'hub';

  // ----- помощники -----
  function wallBoxes() {
    const list = state === 'hub' && hub ? hub.plan.colliders : PLAN.colliders;
    return list.filter((c) => c.tag === 'wall' || c.tag === 'door-bath');
  }
  function los(x0, z0, x1, z1) {
    for (const c of wallBoxes()) if (segHits(c, x0, z0, x1, z1)) return false;
    return true;
  }
  function beamOn(pt) {
    if (!rig.lightOn) return false;
    const fl = ps1.flashlight;
    tmp.copy(pt).sub(fl.position);
    const d = tmp.length();
    if (d > BEAM_RANGE || d < 1e-3) return false;
    if (tmp.dot(fl.direction) / d < Math.cos(BEAM_ANGLE)) return false;
    return los(fl.position.x, fl.position.z, pt.x, pt.z);
  }
  function say(text, sec = 3.4) {
    if (!el.sub) return;
    el.sub.textContent = text;
    el.sub.hidden = false;
    subUntil = now + sec;
  }
  // Возвращает true, если запись новая
  function addNote(who, text) {
    if (save.notes.some((n) => n.who === who && n.text === text)) return false;
    save.notes.push({ who, text });
    persist();
    return true;
  }
  function flash(k = 1) {
    flashK = k;
    if (el.flash) el.flash.style.opacity = String(k);
  }

  // ----- тела предшественников и снимки -----
  function bodySpot(rec) {
    let x = rec.x, z = rec.z;
    // из-под кресла и от экрана тело оттаскиваем на свободный пол, иначе блокнот не взять
    if (x > 3.9 && z < -3.0 && z > -5.0) { z = -2.72; x = clamp(x, 3.95, 6.6); }
    return { x, z };
  }
  function rebuildBodies() {
    bodies.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    bodies.clear();
    bodyList = [];
    const recs = save.dead.slice(-MAX_BODIES);
    for (const rec of recs) {
      const s = bodySpot(rec);
      const { group: g, book } = buildCorpse(ps1, tex, rec.n);
      g.position.set(s.x, 0, s.z);
      g.rotation.y = (rec.yaw || 0) + 0.6 + (rec.n % 5) * 0.5;
      book.visible = !rec.taken;
      bodies.add(g);
      g.updateMatrixWorld(true);
      const bp = new THREE.Vector3();
      book.getWorldPosition(bp);
      bodyList.push({ rec, book, pos: [bp.x, 0.05, bp.z] });
    }
  }
  function rebuildPhotos() {
    const n = Math.min(photos.length, save.dead.length + 1);
    photos.forEach((p, i) => { p.visible = i < n; });
  }

  // ----- экраны -----
  function soundLabel() { return audio.on ? 'Звук: включён (M)' : 'Звук: выключен (M)'; }
  function node(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function row(label, value) {
    const r = node('div', 'row');
    r.append(node('span', 'k', label), node('span', 'v', value));
    return r;
  }
  function button(text, fn, cls) {
    const b = node('button', cls || 'go', text);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function showCard(build) {
    el.card.textContent = '';
    const sheet = node('div', 'sheet');
    build(sheet);
    el.card.append(sheet);
    el.card.hidden = false;
    el.card.scrollTop = 0;
    document.body.classList.add('paper');
    const first = sheet.querySelector('button.go') || sheet.querySelector('button:not(:disabled)');
    if (first && rig.inputType !== 'touch') first.focus({ preventScroll: true });
  }
  function hideCard() { el.card.hidden = true; el.card.textContent = ''; document.body.classList.remove('paper'); }

  // пропуск на входе: кто пришёл, как управлять, звук
  function showPass() {
    state = 'pass';
    rig.setLocked(true);
    if (hub) { const sp = hub.plan.spawn; rig.teleport(sp.x, sp.z, 0, 0); rig.setLight(false); }
    showCard((s) => {
      s.append(node('div', 'org', 'НИИ «КОНТУР». ОТДЕЛ ВЫЕЗДНЫХ ОБСЛЕДОВАНИЙ'));
      s.append(node('h1', '', 'ПРОПУСК № ' + fileNo(save.n)));
      s.append(row('Сотрудник', nameOf(save.n)));
      s.append(row('Должность', meta.cat().title));
      s.append(row('Отдел', '№ 14, категория ' + meta.cat().name));
      if (save.dead.length) {
        s.append(node('h2', '', 'РАНЕЕ НА ЭТОЙ ДОЛЖНОСТИ'));
        const list = node('div', 'prev');
        for (const d of save.dead.slice(-5)) {
          const r = node('div', 'row');
          r.append(node('span', 'k', '№ ' + d.n + '  ' + d.name), node('span', 'gone', 'ВЫБЫЛ'));
          list.append(r);
        }
        s.append(list);
      }
      s.append(node('p', '', 'Задание получите в отделе № 14 на доске объектов. Снаряжение на складе. Выезд в конце коридора.'));
      const touch = rig.inputType === 'touch';
      s.append(node('p', 'small', touch
        ? 'Левый палец ходить, правый смотреть. Кнопки: фонарик, журнал, звук, действие.'
        : 'WASD ходить, Shift бежать, мышь смотреть. E действие, F фонарик, Tab журнал, M звук.'));
      s.append(node('p', 'small', 'Звук выключен, пока вы сами его не включите. Со звуком страшнее: слышно, где телевизор и как близко она.'));
      const bar = node('div', 'bar');
      bar.append(button('Войти в институт', () => enterHub('boot')));
      bar.append(button(soundLabel(), () => { audio.toggle(); }, 'quiet snd'));
      s.append(bar);
    });
  }

  function showDead(rec, gained) {
    state = 'dead';
    audio.event('stamp');
    showCard((s) => {
      s.append(node('div', 'org', 'НИИ «КОНТУР». ОТДЕЛ ВЫЕЗДНЫХ ОБСЛЕДОВАНИЙ'));
      s.append(node('h1', '', 'ЛИЧНОЕ ДЕЛО № ' + fileNo(rec.n)));
      s.append(row('Сотрудник', rec.name));
      s.append(row('Объект', '14, квартира 41'));
      s.append(row('Связь', 'потеряна'));
      s.append(row('Обстоятельства', 'не установлены'));
      s.append(row('Опыт отдела', '+' + (gained || 0) + ', всего ' + meta.exp));
      s.append(node('div', 'stamp', 'ВЫБЫЛ'));
      s.append(node('p', 'small', rec.taken
        ? 'Тело с объекта не вывезено. Запись с диктофона получена и подшита в журнал.'
        : 'Тело с объекта не вывезено. Блокнот остался при нём.'));
      const bar = node('div', 'bar');
      bar.append(button('Направить следующего', () => enterHub('dead')));
      s.append(bar);
    });
  }

  function showWin() {
    audio.event('stamp');
    showCard((s) => {
      s.append(node('div', 'org', 'НИИ «КОНТУР». ОТДЕЛ ВЫЕЗДНЫХ ОБСЛЕДОВАНИЙ'));
      s.append(node('h1', '', 'АКТ № 14/41'));
      s.append(row('Объект', '14, квартира 41'));
      s.append(row('Источник', 'обесточен'));
      s.append(row('Вернулся', '№ ' + save.n + '  ' + nameOf(save.n)));
      s.append(row('Выбыло при обследовании', String(save.dead.length)));
      s.append(row('Опыт отдела', '+' + AWARD.close + ', всего ' + meta.exp));
      s.append(row('Объектов закрыто', String(meta.closed)));
      s.append(node('div', 'stamp ok', 'ЗАКРЫТ'));
      s.append(node('p', 'small', 'Квартира опечатана. Хозяйку в квартире не нашли. Кресло перед телевизором тёплое.'));
      const bar = node('div', 'bar');
      bar.append(button('Вернуться в институт', () => enterHub('won')));
      s.append(bar);
    });
  }

  function showRead(title, text, sign) {
    audio.event('paper');
    overlay = 'read';
    rig.setLocked(true, true);       // мышь остаётся захваченной: закрыть можно щелчком
    el.read.textContent = '';
    const s = node('div', 'note');
    if (title) s.append(node('div', 'ttl', title));
    for (const part of String(text).split('\n\n')) s.append(node('p', '', part));
    if (sign) s.append(node('div', 'sign', sign));
    s.append(node('div', 'close', rig.inputType === 'touch' ? 'Коснитесь, чтобы закрыть' : 'E или Esc: закрыть'));
    el.read.append(s);
    el.read.hidden = false;
  }
  function showJournal() {
    audio.event('paper');
    overlay = 'journal';
    rig.setLocked(true, true);
    el.journal.textContent = '';
    const s = node('div', 'note book');
    s.append(node('div', 'ttl', 'ЖУРНАЛ НАБЛЮДЕНИЙ'));
    s.append(node('div', 'who', 'Сотрудник № ' + save.n + ', ' + nameOf(save.n)));
    s.append(node('p', '', 'Квартира 41. Красный свет из ванной, телевизор, хозяйка. Найти источник, обесточить, вернуться.'));
    if (state === 'play' && run.key && !run.doorOpen) s.append(node('p', '', 'Ключ от ванной у меня.'));
    for (const n of save.notes) {
      s.append(node('div', 'who', n.who));
      s.append(node('p', n.who.startsWith('Сотрудник') ? 'hand' : '', n.text));
    }
    if (!save.notes.length) s.append(node('p', 'small', 'Чужих записей пока нет.'));
    s.append(node('div', 'close', rig.inputType === 'touch' ? 'Коснитесь, чтобы закрыть' : 'Tab или Esc: закрыть'));
    el.journal.append(s);
    el.journal.hidden = false;
  }
  function closeOverlay() {
    if (!overlay) return;
    overlay = null;
    el.read.hidden = true;
    el.journal.hidden = true;
    if (walking() && !(hub && hub.cardOpen)) rig.setLocked(false);
  }

  // ----- офис -----
  function enterHub(kind) {
    hideCard();
    closeOverlay();
    dying = null;
    faceLight.enabled = false;
    rig.fx.vhs = rig.fx.chroma = rig.fx.vignette = rig.fx.scan = 0;
    if (el.fade) el.fade.style.opacity = '0';
    state = 'hub';
    audio.setDuck(1);
    hub.enter(kind);
    const p = rig.player;
    stepAcc = 0; lastX = p.x; lastZ = p.z; lightWas = rig.lightOn;
    hintLeft = kind === 'boot' ? 22 : 0;
  }

  // ----- ход выезда -----
  function applyDoor() {
    const open = run.doorOpen;
    PLAN.colliders = open
      ? baseColliders.filter((c) => c.tag !== 'door-bath').concat([LEAF])
      : baseColliders.slice();
    if (bathDoorDef) bathDoorDef.open = open;
  }
  function applyGear() {
    const fl = ps1.flashlight;
    if (run.gear.filter) { fl.color.setHex(FILTER.color); fl.intensity = FILTER.intensity; } else { fl.color.copy(flBase); fl.intensity = FL_INT; }
  }

  function startRun() {
    if (hub) hub.closeCard();
    hideCard();
    closeOverlay();
    if (world) world.go('flat');
    Object.assign(run, { phase: 'watch', key: false, doorOpen: false, doorK: 0, lampOff: false, att: 0, blame: {}, cue: 0, wonT: 0, salts: false, photo: false });
    run.gear = Object.fromEntries(['recorder', 'boots', 'filter', 'gauge', 'salts', 'camera'].map((id) => [id, meta.has(id)]));
    run.hard = meta.hard();
    dying = null;
    pulse = 0;
    applyDoor();
    applyGear();
    level.setBathDoor(0);
    level.setRed(true);
    setTv(1);
    granny.setPose('sit');
    granny.setScream(false);
    keyMesh.visible = true;
    faceLight.enabled = false;
    rebuildBodies();
    rebuildPhotos();
    const sp = PLAN.spawn;
    rig.teleport(sp.x, sp.z, 0, 0);
    rig.setLight(true);
    rig.setLocked(false);
    if (el.fade) el.fade.style.opacity = '0';
    state = 'play';
    audio.setDuck(1);
    audio.event('start');
    stepAcc = 0; lastX = sp.x; lastZ = sp.z; lightWas = rig.lightOn;
    hintLeft = save.dead.length ? 0 : 14;
    say(save.dead.length ? 'Квартира 41. Дверь открыта, как и в прошлый раз.' : 'Квартира 41. Дверь открыта.', 4);
  }

  function resetAll() {
    save.n = 1; save.dead = []; save.notes = [];
    meta.reset();
    persist();
    if (hub) hub.closeCard();
    if (world) world.go('office');
    showPass();
  }

  function die(cause) {
    if (state !== 'play') return;
    closeOverlay();
    state = 'dying';
    rig.setLocked(true);
    const p = rig.player;
    audio.event('death', { n: save.n });
    dying = { t: 0, cause, rec: { n: save.n, name: nameOf(save.n), cause, x: p.x, z: p.z, yaw: p.yaw, taken: false } };
    target = null;
  }

  function dieStep(dt) {
    const d = dying;
    d.t += dt;
    const p = rig.player;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    // она возникает перед лицом и идёт на сотрудника
    const dist = 1.25 - 0.62 * smooth((d.t - 0.12) / 0.7);
    granny.setPose('stand');
    granny.setScream(d.t > 0.35);
    granny.placeStand(p.x + fx * dist, p.z + fz * dist, p.x, p.z);
    granny.lookAt(p.x, p.z, 0, now);
    // взгляд сотрудника сам опускается на её лицо
    const fp = granny.facePoint();
    const want = Math.atan2(fp.y - (PLAN.eyeHeight || 1.6), Math.max(0.15, Math.hypot(fp.x - p.x, fp.z - p.z)));
    const k = dt > 0 ? 1 - Math.exp(-10 * dt) : 1;
    p.pitch += (want - p.pitch) * k;
    faceLight.enabled = true;
    faceLight.position.set(p.x, 1.55, p.z);
    rig.fx.vhs = 0.5 + d.t * 2.8;
    rig.fx.chroma = 1 + d.t * 2.2;
    rig.fx.vignette = 0.3 + d.t * 0.5;
    rig.fx.scan = d.t * 0.5;
    setTv(run.lampOff ? 0 : 1.6);
    if (d.t > 1.05) { if (el.fade) el.fade.style.opacity = '1'; audio.setDuck(0); }
    if (d.t > 1.7) {
      const rec = d.rec;
      let gained = AWARD.death;
      // диктофон: запись уходит в институт сама
      if (run.gear.recorder) {
        rec.taken = true;
        if (addNote('Сотрудник № ' + rec.n + ', ' + rec.name, DEATH_NOTES[rec.cause] || DEATH_NOTES.beam)) gained += AWARD.book;
      }
      save.dead.push(rec);
      save.n += 1;
      meta.add(gained);
      persist();
      faceLight.enabled = false;
      rig.fx.vhs = rig.fx.chroma = rig.fx.vignette = rig.fx.scan = 0;
      dying = null;
      showDead(rec, gained);
    }
  }

  function win() {
    state = 'won';
    rig.setLocked(true);
    run.wonT = 0;
    meta.add(AWARD.close);
    meta.close();
    audio.event('win');
  }

  // ----- что она замечает -----
  function gain(src, rate, dt) {
    run.att += rate * dt;
    run.blame[src] = (run.blame[src] || 0) + rate * dt;
  }
  function worst() {
    let best = 'beam', v = -1;
    for (const k in run.blame) if (run.blame[k] > v) { v = run.blame[k]; best = k; }
    return best;
  }
  function perceive(dt) {
    const p = rig.player;
    const zone = zoneAt(p.x, p.z);
    const before = run.att;
    const H = run.hard;
    if (run.phase === 'watch') {
      const d = Math.hypot(p.x - CHAIR.x, p.z - CHAIR.z);
      if (beamOn(granny.chestPoint())) gain('beam', RATE.beam * H * (run.gear.filter ? FILTER.watch : 1), dt);
      if (zone === 'room' && rig.running && !run.gear.boots) gain('run', RATE.run * H, dt);
      if (zone === 'room' && d < CLOSE_R) gain('close', RATE.close * H, dt);
      if (inBox(BLOCK, p.x, p.z)) gain('block', RATE.block * H, dt);
      if (run.att === before) run.att = Math.max(0, run.att - RATE.decay * dt);
    } else {
      const d = Math.hypot(p.x - STAND_AT.x, p.z - STAND_AT.z);
      if (d < TOUCH_R) { die('touch'); return; }
      if (beamOn(granny.chestPoint())) gain('beam2', RATE.beam2 * H * (run.gear.filter ? FILTER.escape : 1), dt);
      else run.att = Math.max(0, run.att - RATE.decay2 * dt);
      if (zone === 'landing' && p.z > EXIT_Z) { win(); return; }
    }
    if (run.att <= 0) { run.blame = {}; run.cue = 0; }
    // подсказки словами: звук у игрока может быть выключен
    if (run.phase === 'watch') {
      if (run.cue < 1 && run.att > 0.3) { run.cue = 1; say('Она поворачивает голову.'); audio.event('cue1'); }
      if (run.cue < 2 && run.att > 0.66) { run.cue = 2; say('Она смотрит на вас.'); audio.event('cue2'); }
    } else if (run.cue < 1 && run.att > 0.3) { run.cue = 1; say('Она вас видит.'); audio.event('cue2'); }
    if (run.att >= 1) {
      // нашатырь: один раз за выезд
      if (run.gear.salts && !run.salts) {
        run.salts = true;
        run.att = 0.45; run.blame = {}; run.cue = 1;
        pulse = 1; flash(0.8);
        audio.event('salts');
        say('Нашатырь. В глазах прояснилось, она отвернулась. Второй ампулы нет.', 5);
        return;
      }
      const cause = worst();
      die(cause === 'flash' ? (run.phase === 'watch' ? 'flash' : 'beam2') : cause);
    }
  }

  // ----- предметы, с которыми можно что-то сделать -----
  function things() {
    const list = [];
    const add = (id, p, label, act, reach) => list.push({ id, p, label, act, reach: reach || 1.5 });
    add('notice', [5.17, 1.54, 0.93], 'Прочитать объявление', () => readPaper('notice'));
    add('paper', [1.68, 0.76, -7.19], 'Прочитать записку', () => readPaper('kitchen'));
    add('board', [4.72, 1.45, 2.7], 'Осмотреть щиток', () => say('Пробки на месте. Автомат квартиры 41 заклинило во включённом положении.', 4.5));
    if (!run.key) add('key', KEY_AT, 'Взять ключ', takeKey, 1.35);
    if (!run.doorOpen) add('door', [2.03, 1.45, -2.0], run.key ? 'Отпереть ванную' : 'Дверь ванной', useDoor, 1.3);
    if (run.doorOpen) {
      if (!run.lampOff) add('lamp', [1.45, 1.78, -2.82], 'Погасить красный фонарь', lampOff, 1.4);
      add('photos', [0.77, 1.7, -2.2], 'Посмотреть снимки', lookPhotos, 1.5);
    }
    if (run.phase === 'watch') add('tv', [6.44, 0.78, -3.96], 'Выключить телевизор', () => die('tv'), 1.3);
    for (const b of bodyList) if (!b.rec.taken) add('book' + b.rec.n, b.pos, 'Взять блокнот', () => takeBook(b), 1.6);
    if (run.gear.camera && !run.photo) {
      const f = granny.facePoint();
      add('shot', [f.x, f.y, f.z], 'Сфотографировать', takePhoto, 4.5);
    }
    return list;
  }
  function pick() {
    const p = rig.player;
    const eye = PLAN.eyeHeight || 1.6;
    const cp = Math.cos(p.pitch);
    const fx = -Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * cp;
    let best = null, bestDot = 0.86;
    const list = state === 'hub' ? hub.things() : things();
    for (const th of list) {
      const dx = th.p[0] - p.x, dy = th.p[1] - eye, dz = th.p[2] - p.z;
      if (Math.hypot(dx, dz) > (th.reach || 1.5)) continue;
      const len = Math.hypot(dx, dy, dz) || 1;
      const dot = (dx * fx + dy * fy + dz * fz) / len;
      if (dot < bestDot) continue;
      if (!los(p.x, p.z, th.p[0], th.p[2])) continue;
      best = th; bestDot = dot;
    }
    return best;
  }

  // первое прочтение бумаги даёт отделу опыт
  function firstSeen(id) {
    if (save.seen[id]) return false;
    save.seen[id] = 1;
    meta.add(AWARD.paper);
    return true;
  }
  function readPaper(id) {
    const pp = PAPERS[id];
    addNote(pp.who, pp.text.replace(/\n\n/g, ' '));
    const fresh = firstSeen(id);
    showRead(pp.title, pp.text, fresh ? 'Опыт отдела +' + AWARD.paper : undefined);
  }
  function takeKey() {
    run.key = true;
    keyMesh.visible = false;
    audio.event('key');
    say('Ключ от ванной. Тёплый.');
  }
  function useDoor() {
    if (!run.key) { audio.event('locked'); say('Заперто. Из-под двери тянет красным.'); return; }
    run.doorOpen = true;
    applyDoor();
    audio.event('unlock');
    say('Замок открылся.');
  }
  function lampOff() {
    run.lampOff = true;
    run.phase = 'escape';
    run.att = 0; run.blame = {}; run.cue = 0;
    level.setRed(false);
    setTv(0);
    granny.setPose('stand');
    granny.placeStand(STAND_AT.x, STAND_AT.z, STAND_AT.x, STAND_AT.z - 1);
    pulse = 1;
    audio.event('lampOff');
    say('Красный фонарь погас. В комнате смолк телевизор.', 5);
  }
  function lookPhotos() {
    const n = save.dead.length;
    const text = n === 0
      ? 'На верёвке сохнет один снимок. Прихожая этой квартиры, в дверях человек в сером халате с фонарём.\n\nСнимок ещё мокрый. На нём вы.'
      : 'Снимков на верёвке: ' + (n + 1) + '. На каждом прихожая этой квартиры и человек в сером халате с фонарём. Люди разные.\n\nПоследний снимок ещё мокрый. На нём вы.';
    const fresh = firstSeen('photos');
    audio.event('sting');
    showRead('Снимки над ванной', text, fresh ? 'Опыт отдела +' + AWARD.paper : undefined);
  }
  function takeBook(b) {
    b.rec.taken = true;
    b.book.visible = false;
    const who = 'Сотрудник № ' + b.rec.n + ', ' + b.rec.name;
    const text = DEATH_NOTES[b.rec.cause] || DEATH_NOTES.beam;
    const fresh = addNote(who, text);
    if (fresh) meta.add(AWARD.book);
    persist();
    showRead('Блокнот. Последняя запись', text, who + (fresh ? '. Опыт отдела +' + AWARD.book : ''));
  }
  function takePhoto() {
    run.photo = true;
    meta.add(AWARD.photo);
    run.att += FLASH_ATT;
    run.blame.flash = (run.blame.flash || 0) + FLASH_ATT;
    flash(1);
    pulse = 0.6;
    audio.event('shutter');
    say('Снимок есть. Вспышку она заметила. Опыт отдела +' + AWARD.photo + '.', 4.5);
  }

  function use() {
    if (overlay) { closeOverlay(); return; }
    if (!walking() || !target) return;
    target.act();
  }
  rig.onUse = use;

  // ----- ввод -----
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const c = e.code;
    if (c === 'Tab' || c === 'KeyJ') {
      e.preventDefault();
      if (e.repeat || !walking() || (hub && hub.cardOpen)) return;
      if (overlay === 'journal') closeOverlay();
      else if (!overlay) showJournal();
    } else if (c === 'KeyE' || c === 'Enter') {
      if (e.repeat) return;
      if (walking() && !(hub && hub.cardOpen)) use();
    } else if (c === 'Escape' || c === 'Space') {
      if (overlay) closeOverlay();
      else if (c === 'Escape' && hub && hub.cardOpen) hub.closeCard();
    } else if (c === 'KeyM') {
      if (!e.repeat) audio.toggle();
    }
  });
  function soundUI() {
    if (el.btnSound) el.btnSound.setAttribute('aria-pressed', audio.on ? 'true' : 'false');
    for (const b of document.querySelectorAll('button.snd')) b.textContent = soundLabel();
  }
  audio.onChange(soundUI);
  if (el.btnSound) el.btnSound.addEventListener('click', (e) => { audio.toggle(); if (e.currentTarget.blur) e.currentTarget.blur(); });
  if (el.prompt) el.prompt.addEventListener('click', () => use());
  if (el.read) el.read.addEventListener('click', closeOverlay);
  if (el.journal) el.journal.addEventListener('click', closeOverlay);
  if (el.btnJournal) el.btnJournal.addEventListener('click', (e) => {
    if (walking() && !(hub && hub.cardOpen)) { if (overlay === 'journal') closeOverlay(); else if (!overlay) showJournal(); }
    if (e.currentTarget.blur) e.currentTarget.blur();
  });

  // ----- кадр -----
  function update(dt, t) {
    now = t;
    const p = rig.player;
    const inHub = state === 'hub' || state === 'pass';

    if (state === 'play') {
      if (!overlay && dt > 0) perceive(dt);
      // дверь ванной распахивается
      const wantK = run.doorOpen ? 1 : 0;
      if (run.doorK !== wantK) {
        run.doorK = dt > 0 ? clamp(run.doorK + Math.sign(wantK - run.doorK) * dt / 0.7, 0, 1) : wantK;
        level.setBathDoor(smooth(run.doorK));
      }
    }
    if (walking() && hintLeft > 0) hintLeft -= dt;
    if (state === 'dying') dieStep(dt);
    if (state === 'won') {
      run.wonT += dt;
      if (el.fade) el.fade.style.opacity = String(clamp(run.wonT / 1.2, 0, 1));
      if (run.wonT > 1.5 && el.card.hidden) showWin();
    }

    // фигура
    granny.idle(t);
    if (state !== 'dying') {
      if (run.phase === 'watch') {
        granny.setPose('sit');
        granny.lookAt(p.x, p.z, inHub ? 0 : Math.pow(clamp(run.att, 0, 1), 0.8), t);
      } else {
        granny.setPose('stand');
        granny.lookAt(p.x, p.z, inHub ? 0 : 1, t);
      }
      // картинка и телевизор выдают её внимание
      const a = inHub ? 0 : clamp(run.att, 0, 1);
      if (pulse > 0) pulse = dt > 0 ? pulse * Math.exp(-2.2 * dt) : pulse;
      if (pulse < 0.01) pulse = 0;
      rig.fx.vhs = a * 1.7 + pulse * 2.4;
      rig.fx.chroma = a * 1.1 + pulse;
      rig.fx.vignette = a * 0.45;
      rig.fx.scan = 0;
      if (!run.lampOff) setTv(1 + a * 0.9 * Math.abs(Math.sin(t * 23)));
    }

    // звук: шаги по пройденному пути, щелчок фонарика, подложка от места игрока
    const zn = world ? world.zoneAt(p.x, p.z) : zoneAt(p.x, p.z);
    if (walking()) {
      const moved = Math.hypot(p.x - lastX, p.z - lastZ);
      if (moved < 0.5) stepAcc += moved;          // телепорт шагом не считается
      if (stepAcc >= (rig.running ? 0.95 : 0.72)) {
        stepAcc = 0;
        const hard = zn === 'landing' || zn === 'bath' || zn === 'lobby';
        audio.event('step', { surface: hard ? 'stone' : 'wood', run: rig.running, soft: state === 'play' && run.gear.boots });
      }
      if (lightWas !== null && lightWas !== rig.lightOn) audio.event('light');
    }
    lastX = p.x; lastZ = p.z; lightWas = rig.lightOn;
    audio.update(dt, {
      world: inHub ? 'office' : 'flat',
      x: p.x, z: p.z, yaw: p.yaw, zone: zn, t,
      playing: walking() || state === 'dying',
      tv: tvNow, att: state === 'dying' ? 1 : (inHub ? 0 : run.att), phase: run.phase,
      lampOn: !run.lampOff, doorOpen: run.doorOpen,
      bulb: level.lights.bulb.intensity / (level.lightBase.bulb || 1),
      tube: office ? office.lights.corr1.intensity / 1.4 : 1,
      tx: office ? office.tubeAt.x : 0, tz: office ? office.tubeAt.z : 0,
      gx: granny.stand.position.x, gz: granny.stand.position.z,
    });

    // подсказка действия и подписи
    const free = walking() && !overlay && !(hub && hub.cardOpen) && rig.mode === 'fp';
    target = free ? pick() : null;
    if (el.prompt) {
      const show = !!target;
      if (el.prompt.hidden === show) el.prompt.hidden = !show;
      if (show) {
        const text = (rig.inputType === 'touch' ? '' : 'E   ') + target.label;
        if (el.prompt.textContent !== text) el.prompt.textContent = text;
      }
    }
    if (el.cross) el.cross.hidden = !free;
    if (el.sub && !el.sub.hidden && (t > subUntil || !walking())) el.sub.hidden = true;
    if (el.hint) el.hint.hidden = !(walking() && hintLeft > 0);
    if (el.btnJournal) el.btnJournal.hidden = !walking();
    // индикатор ИВ-2
    if (el.gauge) {
      const on = state === 'play' && !!run.gear.gauge;
      if (el.gauge.hidden === on) el.gauge.hidden = !on;
      if (on && el.needle) el.needle.style.transform = 'rotate(' + (-62 + 124 * clamp(run.att, 0, 1) + Math.sin(t * 31) * 2.5 * run.att).toFixed(1) + 'deg)';
    }
    if (flashK > 0) {
      flashK = dt > 0 ? flashK * Math.exp(-4 * dt) : flashK;
      if (flashK < 0.02) flashK = 0;
      if (el.flash) el.flash.style.opacity = String(flashK);
    }
  }

  // ----- запуск и отладочные параметры адреса -----
  // skip=1 сразу на объект; phase=escape финал; bath=1 ванная открыта; att=0.7 её внимание; die=0.5 кадр смерти;
  // card=pass|dead|win|journal|hr|store|board экран; dead=N подложить N погибших; office=1 сразу в офис, oview=<поза офиса>;
  // exp=N опыт, closed=N закрытых объектов, gear=filter,gauge снаряжение (подложенное не сохраняется)
  function boot() {
    const lab = deps.params && (deps.params.t !== undefined || deps.params.view || deps.params.cam);
    if (q.has('dead') || q.has('exp') || q.has('closed') || q.has('gear')) noSave = true;
    if (q.has('dead')) {
      const n = clamp(parseInt(q.get('dead'), 10) || 0, 0, 9);
      save.n = n + 1; save.dead = []; save.notes = [];
      const spots = [[4.3, -2.6, 'beam'], [2.6, -2.9, 'beam2'], [5.6, -2.7, 'block'], [2.7, -4.2, 'run'], [1.5, -2.1, 'tv']];
      for (let i = 0; i < n; i++) {
        const s = spots[i % spots.length];
        save.dead.push({ n: i + 1, name: nameOf(i + 1), cause: s[2], x: s[0], z: s[1], yaw: i * 1.3, taken: i % 2 === 1 });
        if (i % 2 === 1) save.notes.push({ who: 'Сотрудник № ' + (i + 1) + ', ' + nameOf(i + 1), text: DEATH_NOTES[s[2]] });
      }
    }
    if (q.has('exp')) save.exp = parseInt(q.get('exp'), 10) || 0;
    if (q.has('closed')) save.closed = clamp(parseInt(q.get('closed'), 10) || 0, 0, 20);
    if (q.has('gear')) { save.owned = q.get('gear').split(',').filter((id) => meta.item(id)); save.equipped = save.owned.slice(0, meta.slots()); }

    const card = q.get('card');
    if (q.has('office')) {
      enterHub('boot');
      hintLeft = 0;
      if (el.sub) el.sub.hidden = true;
      const v = hub.plan.views.find((o) => o.id === q.get('oview'));
      if (v) rig.teleport(v.x, v.z, v.yaw, v.pitch);
      if (card === 'hr' || card === 'store' || card === 'board') hub.open(card);
      if (card === 'journal') showJournal();
      return;
    }
    if (!(lab || q.has('skip') || q.has('phase') || q.has('bath') || q.has('att') || q.has('die')) || card === 'pass') {
      if (world) world.go('office');
      showPass();
      return;
    }

    const keep = { x: rig.player.x, z: rig.player.z, yaw: rig.player.yaw, pitch: rig.player.pitch };
    const lightWas0 = rig.lightOn;
    startRun();
    hintLeft = 0;
    if (el.sub) el.sub.hidden = true;
    if (lab) {
      rig.teleport(keep.x, keep.z, keep.yaw / DEG, keep.pitch / DEG);
      rig.setLight(lightWas0);
    }
    if (q.has('bath') || q.get('phase') === 'escape') {
      run.key = true; keyMesh.visible = false;
      run.doorOpen = true; run.doorK = 1;
      applyDoor();
      level.setBathDoor(1);
    }
    if (q.get('phase') === 'escape') { lampOff(); pulse = 0; el.sub.hidden = true; }
    if (q.has('att')) run.att = clamp(parseFloat(q.get('att')) || 0, 0, 0.99);
    if (q.has('die')) { die('beam'); dying.t = Math.max(0, parseFloat(q.get('die')) || 0); dieStep(0); }
    if (card === 'dead') showDead({ n: save.n, name: nameOf(save.n) }, AWARD.death);
    if (card === 'win') { state = 'won'; run.wonT = 9; }
    if (card === 'journal') showJournal();
  }

  return {
    update, boot,
    attachHub(h) { hub = h; },
    get state() { return state; },
    get run() { return run; },
    save, meta, granny, audio,
    die, startRun, resetAll, enterHub,
    nameOf, fileNo,
    ui: { node, row, button, showCard, hideCard, showRead, say },
  };
}
