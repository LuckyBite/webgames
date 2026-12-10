// Вход: сборка сцены, цикл кадра, размеры окна, ошибки на экран, крючки для стенда.
import * as THREE from 'three';

const root = document.documentElement;

// Показ ошибок ставит встроенный скрипт в index.html, чтобы ловить и сбой загрузки модулей.
// Запасной вариант на случай, если страницу заменили.
const showError = window.__showError || ((text) => {
  const box = document.getElementById('err');
  if (box) { box.hidden = false; box.textContent += String(text) + '\n'; }
  if (!root.dataset.error) root.dataset.error = String(text).slice(0, 300);
  console.error(text);
});
if (!window.__showError) {
  window.addEventListener('error', (e) => showError((e.error && e.error.stack) || e.message || 'Ошибка загрузки'), true);
  window.addEventListener('unhandledrejection', (e) => showError((e.reason && e.reason.stack) || e.reason));
  window.addEventListener('ps1-error', (e) => showError(e.detail));
}
const errText = (e) => (e && e.stack ? (String(e.stack).includes(e.message) ? e.stack : e.message + '\n' + e.stack) : String(e));

async function init() {
  // динамический импорт: если модуль не загрузился, в ошибке будет его имя
  const [{ createPS1 }, { makeTextures }, { PLAN, zoneAt }, { buildLevel }, { createRig, parseParams }, { createGame }, { createAudio },
    { OFFICE, officeZoneAt }, { buildOffice }, { createHub }] = await Promise.all([
    import('./ps1.js'), import('./textures.js'), import('./plan.js'), import('./level.js'), import('./rig.js'), import('./game.js'), import('./audio.js'),
    import('./office-plan.js'), import('./office.js'), import('./hub.js'),
  ]);

  const params = parseParams(location.search);
  const frozen = params.t !== undefined ? params.t : null;
  const $ = (id) => document.getElementById(id);
  const canvas = $('view');

  const ui = {
    root: $('ui'),
    modes: { fp: $('btn-fp'), iso: $('btn-iso'), cctv: $('btn-cctv') },
    light: $('btn-light'), film: $('btn-film'),
    hint: $('hint'), readout: $('readout'),
    cctv: $('cctv'), cctvName: $('cctv-name'), cctvZone: $('cctv-zone'), clock: $('cctv-clock'),
    stick: $('stick'), knob: $('stick-knob'),
  };
  if (!params.hud && ui.root) ui.root.hidden = true;
  // lab=1: кнопки камер и показания стенда. Без него на экране только игра
  if (/[?&]lab=1/.test(location.search) && ui.root) ui.root.classList.add('lab');
  if (!params.hud && $('game')) $('game').classList.add('nohud');

  const size = () => [Math.max(1, window.innerWidth), Math.max(1, window.innerHeight)];
  let [sw, sh] = size();

  const ps1 = createPS1(canvas);
  ps1.setSize(sw, sh);
  const tex = makeTextures(ps1);
  const level = buildLevel(ps1, tex);
  const scene = new THREE.Scene();
  scene.add(level.group);
  // офис НИИ стоит в той же сцене, в 40 метрах от квартиры
  const office = buildOffice(ps1, tex);
  scene.add(office.group);
  const fog0 = { near: ps1.fog.near, far: ps1.fog.far };
  const amb0 = ps1.ambient.clone();
  const rig = createRig({ ps1, tex, level, PLAN, zoneAt, scene, canvas, ui, params, report: showError });
  const audio = createAudio();
  // мир под ногами: квартира или офис. У каждого свой план, зоны, туман и темнота
  const world = {
    name: null,
    zoneAt,
    go(name) {
      if (name === world.name) return;
      world.name = name;
      if (name === 'office') {
        world.zoneAt = officeZoneAt;
        rig.setWorld(OFFICE, officeZoneAt, { modes: false });
        rig.setFog(2.5, 17);
        ps1.ambient.setHex(0x0c0e0d);
      } else {
        world.zoneAt = zoneAt;
        rig.setWorld(PLAN, zoneAt, { modes: true });
        rig.setFog(fog0.near, fog0.far);
        ps1.ambient.copy(amb0);
      }
    },
  };
  const game = createGame({ ps1, tex, level, office, rig, PLAN, zoneAt, scene, canvas, params, audio, world });
  const hub = createHub({ rig, office, game, meta: game.meta, audio, world });
  game.attachHub(hub);
  game.boot();

  // размеры: события только ставят флажок, а сверка идёт каждый кадр (на телефонах размеры приходят с опозданием)
  let dirty = false;
  const markDirty = () => { dirty = true; };
  window.addEventListener('resize', markDirty);
  window.addEventListener('orientationchange', markDirty);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', markDirty);
  function fit() {
    const [w, h] = size();
    if (!dirty && w === sw && h === sh) return;
    dirty = false;
    sw = w; sh = h;
    ps1.setSize(w, h);
    rig.resize();
  }

  const round = (v, k) => Math.round(v * k) / k;
  const lab = {
    ready: false,
    setMode: (m) => rig.setMode(m),
    teleport: (x, z, yawDeg, pitchDeg) => rig.teleport(x, z, yawDeg, pitchDeg),
    // углы в градусах, как в адресе и в teleport
    info: () => ({
      mode: rig.mode,
      player: {
        x: round(rig.player.x, 1000), z: round(rig.player.z, 1000),
        yaw: round(rig.player.yaw * 180 / Math.PI, 100), pitch: round(rig.player.pitch * 180 / Math.PI, 100),
      },
      zone: world.zoneAt(rig.player.x, rig.player.z), world: world.name,
      cctvIndex: rig.cctvIndex,
      state: game.state, att: round(game.run.att, 100), phase: game.run.phase,
      ...ps1.info(),
    }),
  };
  lab.game = game;
  lab.hub = hub;
  lab.world = world;
  lab.audio = audio;
  window.__lab = lab;

  // ----- цикл -----
  const t0 = performance.now();
  let last = t0, frames = 0, stopped = false;
  let fpsFrames = 0, fpsFrom = t0, fps = 0;

  function frame(now) {
    if (stopped) return;
    try {
      const dtReal = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const t = frozen !== null ? frozen : (now - t0) / 1000;
      const dt = frozen !== null ? 0 : dtReal;

      fit();
      tex.update(t);
      level.update(dt, t, rig.player);
      office.update(dt, t, rig.player);
      game.update(dt, t);
      rig.update(dt, t);
      rig.render(t);

      frames++;
      if (frames === 3) { lab.ready = true; root.dataset.ready = '1'; }

      // показания раз в полсекунды
      fpsFrames++;
      if (now - fpsFrom >= 500) {
        fps = Math.round(fpsFrames * 1000 / (now - fpsFrom));
        fpsFrames = 0; fpsFrom = now;
        if (ui.readout && ui.root && !ui.root.hidden) {
          const i = ps1.info();
          const tri = i.triangles >= 1000 ? (i.triangles / 1000).toFixed(1) + ' тыс.' : String(i.triangles);
          ui.readout.textContent = `${i.w}x${i.h}  вызовов ${i.calls}  треугольников ${tri}  ${fps} к/с`;
        }
      }
    } catch (e) {
      stopped = true;
      showError(errText(e));
      return;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

init().catch((e) => showError(errText(e)));
