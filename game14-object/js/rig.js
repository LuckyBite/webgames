// Игрок, три камеры, аватар, фонарик и ввод.
import * as THREE from 'three';
import { moveCircle } from './collide.js';
import { buildAvatar } from './people.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const MODES = ['fp', 'iso', 'cctv'];

const WALK = 1.5;            // м/с
const RUN = 2.6;             // м/с с Shift
const TURN = 150 * DEG;      // поворот в режиме камер, рад/с
const PITCH_MAX = 80 * DEG;
const MOUSE_SENS = 0.0022;   // рад на пиксель
const TOUCH_SENS = 0.0055;

const FP_FOV = 68;
const MIN_HFOV = 50;         // в портрете горизонтальный угол не уже этого
const BOB_HZ = 1.8;          // шагов в секунду на скорости ходьбы
const BOB_AMP = 0.025;

const ISO_YAW = 45;          // градусы: камера стоит на +X+Z и смотрит в сторону -X-Z
const ISO_ELEV = 45 * DEG;
const ISO_SIZE = 7.5;        // высота кадра в метрах
const ISO_MIN_W = 5;         // минимум по ширине, для портрета
const ISO_DIST = 20;         // отход камеры по оси взгляда
const ISO_FOCUS_Y = 0.9;
const ISO_FOG_NEAR = 1;      // туман в изометрии считается от точки слежения
const ISO_FOG_SPAN = 12;

const CCTV_FPS = 12;
const CCTV_PAN = 7 * DEG;
const BURST_HOLD = 0.25;     // всплеск шума при смене камеры, секунды
const BURST_VHS = 2;

const STICK_R = 56;          // радиус стика, px
const STICK_DEAD = 0.15;

const HAND_H = 1.2;          // высота фонарика в руке аватара
const HAND_TILT = 0.2;       // наклон луча вниз, рад

// Что режим меняет в ps1.look. Всё остальное берётся из значений по умолчанию.
const LOOK_KEYS = ['jitter', 'affine', 'dither', 'bits', 'vhs', 'scan', 'chroma', 'vignette', 'mono'];
const FILM_KEYS = ['vhs', 'scan', 'chroma', 'dither', 'jitter', 'affine'];
const MODE_LOOK = {
  fp: {},
  iso: {},
  cctv: { mono: 0.85, vhs: 1.0, tint: [0.84, 1.0, 0.88] },
};

const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function wrapAngle(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
function angDiff(from, to) { return wrapAngle(to - from); }
// PLAN.spawn.yaw: в договоре единицы не названы. Больше полного оборота считаем градусами.
function toRad(v) { return Math.abs(v) > TAU + 1e-6 ? v * DEG : v; }

// Вертикальный угол обзора: базовый, но в узком кадре раскрываем, чтобы по горизонтали было не меньше MIN_HFOV
function vfov(baseDeg, aspect) {
  const h = 2 * Math.atan(Math.tan(baseDeg * DEG / 2) * aspect) / DEG;
  if (h >= MIN_HFOV) return baseDeg;
  return Math.min(96, 2 * Math.atan(Math.tan(MIN_HFOV * DEG / 2) / aspect) / DEG);
}

// Разбор параметров адреса. Углы остаются в градусах.
export function parseParams(search) {
  const q = new URLSearchParams(search || '');
  const num = (k) => {
    if (!q.has(k)) return undefined;
    const v = parseFloat(q.get(k));
    return Number.isFinite(v) ? v : undefined;
  };
  const cam = q.get('cam');
  return {
    cam: MODES.includes(cam) ? cam : undefined,
    x: num('x'), z: num('z'), yaw: num('yaw'), pitch: num('pitch'),
    view: q.get('view') || undefined,
    cctv: num('cctv'),
    hud: q.get('hud') !== '0',
    t: num('t'),
    light: q.has('light') ? q.get('light') !== '0' : undefined,
    isoyaw: num('isoyaw'),
  };
}

// ---------- сборка ----------
export function createRig(deps) {
  const { ps1, tex, level, PLAN, zoneAt, scene, canvas } = deps;
  const ui = deps.ui || {};
  const params = deps.params || parseParams(typeof location !== 'undefined' ? location.search : '');
  const report = deps.report || ((text) => console.warn(text));
  const frozen = params.t !== undefined;       // время заморожено: кадр обязан быть повторяемым

  // мир, по которому ходит игрок: план с коллайдерами и функция зон. Меняется через setWorld (квартира, офис)
  let W = PLAN, zAt = zoneAt, modesOn = true;
  const radius = PLAN.playerRadius || 0.28;
  const eye = PLAN.eyeHeight || 1.6;
  const zones = PLAN.zones || [];
  const zoneName = (id) => { const z = (W.zones || zones).find((q) => q.id === id); return z ? z.name : ''; };

  // ----- стартовая поза: spawn, поверх неё view, поверх него явные параметры -----
  const sp = PLAN.spawn || { x: 0, z: 0, yaw: 0 };
  const player = { x: sp.x, z: sp.z, yaw: toRad(sp.yaw || 0), pitch: 0 };
  let startMode = 'fp';
  if (params.view) {
    const v = (PLAN.views || []).find((q) => q.id === params.view);
    if (v) {
      if (MODES.includes(v.cam)) startMode = v.cam;
      if (Number.isFinite(v.x)) player.x = v.x;
      if (Number.isFinite(v.z)) player.z = v.z;
      if (Number.isFinite(v.yaw)) player.yaw = v.yaw * DEG;
      if (Number.isFinite(v.pitch)) player.pitch = v.pitch * DEG;
    } else {
      report(`В PLAN.views нет вида «${params.view}»`);
    }
  }
  if (params.cam) startMode = params.cam;
  if (params.x !== undefined) player.x = params.x;
  if (params.z !== undefined) player.z = params.z;
  if (params.yaw !== undefined) player.yaw = params.yaw * DEG;
  if (params.pitch !== undefined) player.pitch = params.pitch * DEG;
  player.yaw = wrapAngle(player.yaw);
  player.pitch = clamp(player.pitch, -PITCH_MAX, PITCH_MAX);

  // ----- камеры -----
  let aspect = 1;
  const fpCam = new THREE.PerspectiveCamera(FP_FOV, 1, 0.05, 40);
  fpCam.rotation.order = 'YXZ';
  const cctvCam = new THREE.PerspectiveCamera(70, 1, 0.05, 40);
  cctvCam.rotation.order = 'YXZ';
  const isoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  isoCam.rotation.order = 'YXZ';

  // изометрия: оси камеры посчитаны один раз
  const isoYaw = (params.isoyaw !== undefined ? params.isoyaw : ISO_YAW) * DEG;
  const isoF = new THREE.Vector3(-Math.sin(isoYaw) * Math.cos(ISO_ELEV), -Math.sin(ISO_ELEV), -Math.cos(isoYaw) * Math.cos(ISO_ELEV));
  const isoR = new THREE.Vector3(Math.cos(isoYaw), 0, -Math.sin(isoYaw));
  const isoU = new THREE.Vector3().crossVectors(isoR, isoF);
  isoCam.rotation.set(-ISO_ELEV, isoYaw, 0);
  const isoFocus = new THREE.Vector3(player.x, ISO_FOCUS_Y, player.z);
  let isoHalfW = 1, isoHalfH = 1;

  // камеры наблюдения: базовое направление из pos и target
  const srcCams = PLAN.cctv && PLAN.cctv.length ? PLAN.cctv
    : [{ zone: null, name: 'КАМ 01', pos: [sp.x, 2.4, sp.z + 1], target: [sp.x, 1, sp.z - 2], fov: 70 }];
  const cams = srcCams.map((c, i) => {
    const dx = c.target[0] - c.pos[0], dy = c.target[1] - c.pos[1], dz = c.target[2] - c.pos[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    return {
      zone: c.zone, name: c.name || `КАМ 0${i + 1}`, pos: c.pos, fov: c.fov || 70,
      yaw: Math.atan2(-dx, -dz), pitch: Math.asin(clamp(dy / len, -1, 1)),
    };
  });
  const camByZone = (id) => cams.findIndex((c) => c.zone === id);

  // ----- состояние -----
  let mode = null;
  let lastZone = zAt(player.x, player.z) || (zones[0] ? zones[0].id : null);
  let cutZone;                  // зона, для которой сейчас включён разрез
  let cctvIndex = 0;
  let forced = null;            // камера, выбранная вручную
  let forcedZone = null;        // в какой зоне стоял игрок, когда её выбрали
  let burst = 0, burstHold = 0;
  let lastScene = -1e9;         // время последнего настоящего кадра в режиме камер
  let forceFull = true;
  let snap = true;              // следующий кадр без сглаживаний
  let walkAmt = 0, walkPhase = 0;
  let lightOn = params.light !== false;
  let film = true;
  let clockText = '';
  // игра поверх стенда: замок ввода, добавки к картинке, действие по щелчку
  let locked = false;
  let running = false;
  let onUse = null;
  const fx = { vhs: 0, chroma: 0, vignette: 0, scan: 0 };

  if (params.cctv !== undefined) {
    forced = clamp(Math.round(params.cctv), 0, cams.length - 1);
    forcedZone = lastZone;
  }

  // значения по умолчанию: всё, что режимы и «Плёнка» меняют, возвращается к ним
  const lookBase = {};
  for (const k of LOOK_KEYS) lookBase[k] = ps1.look[k];
  const tintBase = ps1.look.tint && ps1.look.tint.isColor ? ps1.look.tint.clone() : new THREE.Color(1, 1, 1);
  const fogBase = { near: ps1.fog.near, far: ps1.fog.far };

  // ----- аватар и свет от фонарика на самого сотрудника -----
  const avatar = buildAvatar(ps1, tex);
  avatar.group.visible = false;
  scene.add(avatar.group);
  const spill = ps1.addLight({ position: new THREE.Vector3(), color: 0xffffff, intensity: 0.45, range: 1.9 });
  spill.enabled = false;
  const flDir = new THREE.Vector3(0, 0, -1);
  const tmpF = new THREE.Vector3(), tmpR = new THREE.Vector3(), tmpU = new THREE.Vector3();

  // ----- ввод -----
  const keys = new Set();
  const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const look = { id: null, x: 0, y: 0 };
  const cursor = { x: 0, y: 0, valid: false };
  let inputType = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ? 'touch' : 'keyboard';
  let lastDown = 'mouse';

  function setInputType(type) {
    if (type === inputType) return;
    inputType = type;
    refreshUI();
  }

  function readInput() {
    let x = 0, y = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (stick.id !== null) {
      const m = Math.hypot(stick.x, stick.y);
      if (m > STICK_DEAD) {
        const s = (Math.min(1, m) - STICK_DEAD) / (1 - STICK_DEAD) / m;
        x += stick.x * s;
        y -= stick.y * s;
      }
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, run: keys.has('ShiftLeft') || keys.has('ShiftRight') };
  }

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    setInputType('keyboard');
    const c = e.code;
    if (MOVE_CODES.has(c)) {
      keys.add(c);
      if (c.startsWith('Arrow')) e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (c === 'Digit1' || c === 'Numpad1') setMode('fp');
    else if (c === 'Digit2' || c === 'Numpad2') setMode('iso');
    else if (c === 'Digit3' || c === 'Numpad3') setMode('cctv');
    else if (c === 'KeyF') setLight(!lightOn);
    else if (c === 'KeyV') setFilm(!film);
    else if (c === 'KeyC') { if (mode === 'cctv') setCctv((cctvIndex + 1) % cams.length); }
    else if (c === 'KeyH') { if (ui.root) ui.root.hidden = !ui.root.hidden; }
  }
  function onKeyUp(e) { keys.delete(e.code); }

  function stickDraw() {
    if (!ui.stick) return;
    ui.stick.hidden = stick.id === null;
    if (stick.id === null) return;
    ui.stick.style.transform = `translate(${Math.round(stick.ox - STICK_R)}px, ${Math.round(stick.oy - STICK_R)}px)`;
    if (ui.knob) ui.knob.style.transform = `translate(${Math.round(stick.x * STICK_R)}px, ${Math.round(stick.y * STICK_R)}px)`;
  }
  function stickEnd() {
    stick.id = null; stick.x = 0; stick.y = 0;
    stickDraw();
  }

  function onPointerDown(e) {
    lastDown = e.pointerType;
    if (e.pointerType === 'mouse') {
      cursor.x = e.clientX; cursor.y = e.clientY;
      return;
    }
    // палец или перо: левая половина ходит, правая смотрит
    e.preventDefault();
    if (locked) return;
    setInputType('touch');
    cursor.valid = false;
    if (e.clientX < window.innerWidth / 2) {
      if (stick.id !== null) return;
      stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = 0; stick.y = 0;
      stickDraw();
    } else {
      if (mode !== 'fp' || look.id !== null) return;
      look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* не страшно */ }
  }
  function onPointerMove(e) {
    if (e.pointerId === stick.id) {
      let dx = (e.clientX - stick.ox) / STICK_R, dy = (e.clientY - stick.oy) / STICK_R;
      const m = Math.hypot(dx, dy);
      if (m > 1) { dx /= m; dy /= m; }
      stick.x = dx; stick.y = dy;
      stickDraw();
    } else if (e.pointerId === look.id) {
      if (mode === 'fp') turnView((e.clientX - look.x) * TOUCH_SENS, (e.clientY - look.y) * TOUCH_SENS);
      look.x = e.clientX; look.y = e.clientY;
    }
  }
  function onPointerUp(e) {
    if (e.pointerId === stick.id) stickEnd();
    if (e.pointerId === look.id) look.id = null;
  }
  function onClick() {
    // захват мыши только для вида от первого лица и только мышью
    if (mode !== 'fp' || lastDown !== 'mouse') return;
    // мышь уже захвачена: щелчок значит действие (или закрыть записку)
    if (document.pointerLockElement === canvas) { if (onUse) onUse(); return; }
    if (locked) return;
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch (err) { /* браузер отказал, остаёмся без захвата */ }
  }
  function onMouseMove(e) {
    // взгляд мышью, только пока она захвачена
    if (document.pointerLockElement !== canvas || mode !== 'fp') return;
    const mx = e.movementX || 0, my = e.movementY || 0;
    if (Math.abs(mx) > 400 || Math.abs(my) > 400) return;   // редкие выбросы браузера
    turnView(mx * MOUSE_SENS, my * MOUSE_SENS);
  }
  function onCursorMove(e) {
    // курсор для изометрии. Только настоящая мышь: касания сюда не попадают
    if (e.pointerType !== 'mouse' || document.pointerLockElement === canvas) return;
    cursor.x = e.clientX; cursor.y = e.clientY; cursor.valid = true;
    setInputType('keyboard');
  }
  function turnView(dx, dy) {
    if (locked) return;
    player.yaw = wrapAngle(player.yaw - dx);
    player.pitch = clamp(player.pitch - dy, -PITCH_MAX, PITCH_MAX);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { keys.clear(); stickEnd(); look.id = null; });
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('lostpointercapture', onPointerUp);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('pointermove', onCursorMove);
  document.addEventListener('pointerlockchange', () => { cursor.valid = false; });
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  // кнопки
  const onTap = (el, fn) => { if (el) el.addEventListener('click', (e) => { fn(); if (e.currentTarget.blur) e.currentTarget.blur(); }); };
  for (const m of MODES) onTap(ui.modes && ui.modes[m], () => setMode(m));
  onTap(ui.light, () => setLight(!lightOn));
  onTap(ui.film, () => setFilm(!film));

  // ----- интерфейс -----
  function hintText() {
    const touch = inputType === 'touch';
    if (mode === 'fp') return touch ? 'Левый палец ходить, правый смотреть' : 'WASD ходить, Shift бежать, мышь смотреть, E действие, F фонарик, Tab журнал, M звук';
    if (mode === 'iso') return touch ? 'Левый палец ходить' : 'WASD ходить, мышь поворачивает, F фонарик, 1 2 3 камера';
    return touch ? 'Левый палец: вперёд и назад идти, в стороны поворот' : 'W S идти, A D поворот, C другая камера, F фонарик, 1 2 3 режим';
  }
  function pressed(el, on) { if (el) el.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  function refreshUI() {
    for (const m of MODES) pressed(ui.modes && ui.modes[m], m === mode);
    pressed(ui.light, lightOn);
    pressed(ui.film, film);
    if (ui.hint) ui.hint.textContent = hintText();
    if (ui.cctv) ui.cctv.hidden = mode !== 'cctv';
    if (mode === 'cctv') {
      const c = cams[cctvIndex];
      if (ui.cctvName) ui.cctvName.textContent = c.name;
      if (ui.cctvZone) ui.cctvZone.textContent = zoneName(c.zone);
    }
  }
  function two(n) { return n < 10 ? '0' + n : '' + n; }
  function updateClock(t) {
    if (!ui.clock) return;
    let s;
    if (frozen) {
      const sec = Math.max(0, Math.floor(t));
      s = `${two(Math.floor(sec / 3600) % 24)}:${two(Math.floor(sec / 60) % 60)}:${two(sec % 60)}`;
    } else {
      const d = new Date();
      s = `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
    }
    if (s !== clockText) { clockText = s; ui.clock.textContent = s; }
  }

  // ----- переключатели -----
  function setLight(on) {
    lightOn = !!on;
    ps1.flashlight.enabled = lightOn;
    avatar.lens.uniforms.uEmissive.value.setHex(lightOn ? 0xd6cdb4 : 0x000000);
    refreshUI();
  }
  function setFilm(on) {
    film = !!on;
    forceFull = true;       // jitter и affine живут в проходе сцены
    refreshUI();
  }
  function startCut(i) {
    cctvIndex = i;
    forceFull = true;
    if (!frozen) { burst = 1; burstHold = BURST_HOLD; }
    refreshUI();
  }
  function setCctv(i) {
    if (!Number.isFinite(i)) return;
    forced = clamp(Math.round(i), 0, cams.length - 1);
    forcedZone = lastZone;
    if (mode === 'cctv' && forced !== cctvIndex) startCut(forced);
  }
  function wantedCctv() {
    // ручной выбор держится, пока игрок не перешёл в другую зону
    if (forced !== null && lastZone !== forcedZone) forced = null;
    if (forced !== null) return forced;
    const i = camByZone(lastZone);
    return i >= 0 ? i : cctvIndex;
  }

  function setMode(m) {
    if (!MODES.includes(m) || m === mode) return;
    if (!modesOn && m !== 'fp') return;       // в офисе только первое лицо
    if (mode === 'iso') { level.setCutaway(false); cutZone = undefined; }
    if (mode === 'fp' && document.pointerLockElement === canvas) document.exitPointerLock();
    mode = m;
    snap = true;
    forceFull = true;
    look.id = null;
    burst = 0;
    avatar.group.visible = m !== 'fp';
    if (m === 'iso') { cutZone = lastZone; level.setCutaway(true, cutZone); }
    if (m === 'cctv') startCut(wantedCctv());
    refreshUI();
  }

  function teleport(x, z, yawDeg, pitchDeg) {
    if (Number.isFinite(x)) player.x = x;
    if (Number.isFinite(z)) player.z = z;
    if (Number.isFinite(yawDeg)) player.yaw = wrapAngle(yawDeg * DEG);
    if (Number.isFinite(pitchDeg)) player.pitch = clamp(pitchDeg * DEG, -PITCH_MAX, PITCH_MAX);
    const zn = zAt(player.x, player.z);
    if (zn) lastZone = zn;
    forced = null;
    snap = true;
    forceFull = true;
  }

  // ----- движение -----
  function cursorOnFloor() {
    const nx = (cursor.x / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = 1 - (cursor.y / Math.max(1, window.innerHeight)) * 2;
    const ox = isoCam.position.x + isoR.x * nx * isoHalfW + isoU.x * ny * isoHalfH;
    const oy = isoCam.position.y + isoR.y * nx * isoHalfW + isoU.y * ny * isoHalfH;
    const oz = isoCam.position.z + isoR.z * nx * isoHalfW + isoU.z * ny * isoHalfH;
    const s = -oy / isoF.y;
    return { x: ox + isoF.x * s, z: oz + isoF.z * s };
  }

  function step(inp, dt) {
    const speed = inp.run ? RUN : WALK;
    let vx = 0, vz = 0;
    if (mode === 'cctv') {
      // танковое управление: поворот на месте, ход вдоль взгляда
      player.yaw = wrapAngle(player.yaw - inp.x * TURN * dt);
      const s = inp.y * (inp.y < 0 ? 0.6 : 1) * speed;
      vx = -Math.sin(player.yaw) * s;
      vz = -Math.cos(player.yaw) * s;
    } else {
      // ход относительно взгляда, в изометрии относительно экрана
      const yaw = mode === 'iso' ? isoYaw : player.yaw;
      const sn = Math.sin(yaw), cs = Math.cos(yaw);
      vx = (-sn * inp.y + cs * inp.x) * speed;
      vz = (-cs * inp.y - sn * inp.x) * speed;
      if (mode === 'iso') {
        let target = null;
        if (cursor.valid && inputType !== 'touch') {
          const h = cursorOnFloor();
          const dx = h.x - player.x, dz = h.z - player.z;
          if (dx * dx + dz * dz > 0.04) target = Math.atan2(-dx, -dz);
        } else if (vx || vz) {
          target = Math.atan2(-vx, -vz);
        }
        if (target !== null) player.yaw = wrapAngle(player.yaw + angDiff(player.yaw, target) * (1 - Math.exp(-14 * dt)));
      }
    }
    if (vx || vz) {
      const p = moveCircle(player.x, player.z, vx * dt, vz * dt, radius, W.colliders || [], W.bounds);
      player.x = p.x;
      player.z = p.z;
    }
  }

  // ----- камеры по режимам -----
  function updateFp(t) {
    const bob = Math.sin(walkPhase) * BOB_AMP * walkAmt;
    const breath = Math.sin(t * 1.1) * 0.004;
    fpCam.position.set(player.x, eye + bob + breath, player.z);
    fpCam.rotation.set(
      player.pitch + Math.sin(t * 0.7) * 0.0025,
      player.yaw + Math.sin(t * 0.45) * 0.002,
      Math.sin(walkPhase * 0.5) * 0.004 * walkAmt,
    );
  }

  function updateIso(dt) {
    const k = (snap || frozen) ? 1 : 1 - Math.exp(-6 * dt);
    isoFocus.x += (player.x - isoFocus.x) * k;
    isoFocus.z += (player.z - isoFocus.z) * k;
    isoCam.position.set(isoFocus.x - isoF.x * ISO_DIST, ISO_FOCUS_Y - isoF.y * ISO_DIST, isoFocus.z - isoF.z * ISO_DIST);
    if (lastZone !== cutZone) { cutZone = lastZone; level.setCutaway(true, cutZone); }
  }

  function updateCctv(t) {
    const want = wantedCctv();
    if (want !== cctvIndex) startCut(want);
    const c = cams[cctvIndex];
    // медленный механический поворот, целиком от времени
    const pan = Math.sin(t * 0.45 + cctvIndex * 1.7) * CCTV_PAN;
    cctvCam.position.set(c.pos[0], c.pos[1], c.pos[2]);
    cctvCam.rotation.set(c.pitch, c.yaw + pan, 0);
    const fov = vfov(c.fov, aspect);
    if (cctvCam.fov !== fov || cctvCam.aspect !== aspect) {
      cctvCam.fov = fov;
      cctvCam.aspect = aspect;
      cctvCam.updateProjectionMatrix();
    }
    updateClock(t);
  }

  // ----- фонарик -----
  function updateFlashlight(dt) {
    const fl = ps1.flashlight;
    fl.enabled = lightOn;
    if (mode === 'fp') {
      const cp = Math.cos(player.pitch), sn = Math.sin(player.yaw), cs = Math.cos(player.yaw);
      tmpF.set(-sn * cp, Math.sin(player.pitch), -cs * cp);
      tmpR.set(cs, 0, -sn);
      tmpU.crossVectors(tmpR, tmpF);
      fl.position.copy(fpCam.position).addScaledVector(tmpR, 0.18).addScaledVector(tmpU, -0.12);
      // луч чуть отстаёт от взгляда; при замороженном времени отставания нет
      if (snap || frozen) flDir.copy(tmpF);
      else flDir.lerp(tmpF, 1 - Math.exp(-12 * dt)).normalize();
      spill.enabled = false;
    } else {
      const sn = Math.sin(player.yaw), cs = Math.cos(player.yaw);
      const ct = Math.cos(HAND_TILT);
      flDir.set(-sn * ct, -Math.sin(HAND_TILT), -cs * ct);
      // рука: вправо 0.18, вперёд 0.2, в пределах радиуса игрока, чтобы свет не уходил в стену
      fl.position.set(player.x + cs * 0.18 - sn * 0.2, HAND_H, player.z - sn * 0.18 - cs * 0.2);
      // слабый отсвет фонарика на самом сотруднике, иначе в темноте его не видно
      spill.enabled = lightOn;
      spill.color.copy(fl.color);
      spill.position.set(player.x - sn * 0.42, 1.05, player.z - cs * 0.42);
    }
    fl.direction.copy(flDir);
  }

  // ----- аватар -----
  function poseAvatar(t) {
    if (mode === 'fp') return;
    const a = avatar;
    a.group.position.set(player.x, 0, player.z);
    a.group.rotation.y = player.yaw;
    const sw = Math.sin(walkPhase * 0.5) * walkAmt;    // цикл из двух шагов
    a.legL.rotation.x = sw * 0.6;
    a.legR.rotation.x = -sw * 0.6;
    a.armL.rotation.x = -sw * 0.5;
    a.armR.rotation.x = a.shoulder + sw * 0.08;
    a.body.position.y = Math.sin(t * 1.4) * 0.006 + Math.abs(Math.sin(walkPhase * 0.5)) * 0.015 * walkAmt;
    a.body.rotation.z = Math.sin(walkPhase * 0.5) * 0.02 * walkAmt;
  }

  // ----- картинка: значения по умолчанию, поверх них режим, всплеск и «Плёнка» -----
  function applyLook(dt) {
    const L = ps1.look;
    const preset = MODE_LOOK[mode] || {};
    for (const k of LOOK_KEYS) L[k] = preset[k] !== undefined ? preset[k] : lookBase[k];
    if (L.tint && L.tint.isColor) {
      if (preset.tint) L.tint.setRGB(preset.tint[0], preset.tint[1], preset.tint[2]);
      else L.tint.copy(tintBase);
    }
    if (burst > 0) {
      L.vhs += (Math.max(BURST_VHS, L.vhs) - L.vhs) * burst;
      if (burstHold > 0) burstHold -= dt;
      else { burst *= Math.exp(-9 * dt); if (burst < 0.01) burst = 0; }
    }
    // добавки от игры (внимание аномалии, смерть)
    L.vhs += fx.vhs; L.chroma += fx.chroma; L.vignette += fx.vignette; L.scan += fx.scan;
    if (!film) for (const k of FILM_KEYS) L[k] = 0;

    // туман: у ортокамеры глубина идёт от самой камеры, поэтому сдвигаем его к точке слежения
    if (mode === 'iso') {
      ps1.fog.near = ISO_DIST + ISO_FOG_NEAR;
      ps1.fog.far = ISO_DIST + ISO_FOG_NEAR + ISO_FOG_SPAN;
      ps1.lightFocus = isoFocus;     // подсказка для ps1, если он умеет выбирать свет не от камеры
    } else {
      ps1.fog.near = fogBase.near;
      ps1.fog.far = fogBase.far;
      ps1.lightFocus = null;
    }
  }

  // ----- кадр -----
  function update(dt, t) {
    if (frozen || !(dt > 0)) dt = 0;
    const ox = player.x, oz = player.z;
    const inp = locked ? { x: 0, y: 0, run: false } : readInput();
    if (dt > 0 && !locked) step(inp, dt);
    const moved = Math.hypot(player.x - ox, player.z - oz);
    running = inp.run && dt > 0 && moved / dt > WALK * 1.15;
    if (dt > 0) {
      walkAmt += (Math.min(1, moved / dt / WALK) - walkAmt) * (1 - Math.exp(-10 * dt));
      walkPhase += moved * (TAU * BOB_HZ / WALK);
    }
    const zn = zAt(player.x, player.z);
    if (zn) lastZone = zn;

    if (mode === 'fp') updateFp(t);
    else if (mode === 'iso') updateIso(dt);
    else updateCctv(t);

    updateFlashlight(dt);
    poseAvatar(t);
    applyLook(dt);
    snap = false;
  }

  function render(t) {
    const cam = mode === 'fp' ? fpCam : mode === 'iso' ? isoCam : cctvCam;
    let reuse = false;
    if (mode === 'cctv' && !frozen) {
      // сцена обновляется 12 раз в секунду, между ними повтор кадра с живым шумом
      const stepT = 1 / CCTV_FPS;
      const due = t - lastScene;
      if (!forceFull && due >= 0 && due < stepT - 1e-3) reuse = true;
      else lastScene = (forceFull || due < 0 || due > 2 * stepT) ? t : lastScene + stepT;   // ровный такт без дрейфа
    }
    forceFull = false;
    ps1.render(scene, cam, t, { reuse });
  }

  function resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    aspect = w / h;
    fpCam.aspect = aspect;
    fpCam.fov = vfov(FP_FOV, aspect);
    fpCam.updateProjectionMatrix();
    // изометрия: 7.5 м по высоте, но не меньше 5 м по ширине
    isoHalfH = Math.max(ISO_SIZE, ISO_MIN_W / aspect) / 2;
    isoHalfW = isoHalfH * aspect;
    isoCam.left = -isoHalfW; isoCam.right = isoHalfW;
    isoCam.top = isoHalfH; isoCam.bottom = -isoHalfH;
    isoCam.updateProjectionMatrix();
    forceFull = true;
  }

  // ----- запуск -----
  resize();
  setLight(lightOn);
  setMode(startMode);

  return {
    player,
    get mode() { return mode; },
    get cctvIndex() { return cctvIndex; },
    get camera() { return mode === 'fp' ? fpCam : mode === 'iso' ? isoCam : cctvCam; },
    get lightOn() { return lightOn; },
    get film() { return film; },
    lookDefaults: lookBase,
    setMode, teleport, update, render, resize,
    setCctv, setLight, setFilm,
    // для игры
    fx,
    get locked() { return locked; },
    get running() { return running; },
    get inputType() { return inputType; },
    set onUse(fn) { onUse = fn; },
    // другой мир: свой план и свои зоны. modes: false оставляет только первое лицо
    setWorld(plan, zoneFn, opts = {}) {
      W = plan; zAt = zoneFn;
      modesOn = opts.modes !== false;
      if (!modesOn && mode !== 'fp') setMode('fp');
      const zn = zAt(player.x, player.z);
      if (zn) lastZone = zn;
      snap = true; forceFull = true;
    },
    // туман мира (режимы возвращаются к этим значениям каждый кадр)
    setFog(near, far) { fogBase.near = near; fogBase.far = far; },
    // keepPointer: мышь остаётся захваченной (записка, журнал), иначе отпускается (экраны с кнопками)
    setLocked(v, keepPointer) {
      locked = !!v;
      if (locked) {
        keys.clear(); stickEnd(); look.id = null;
        if (!keepPointer && document.pointerLockElement === canvas) document.exitPointerLock();
      }
    },
    refreshUI,
  };
}
