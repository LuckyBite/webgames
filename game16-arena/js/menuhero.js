/* Боец в главном меню: модель выбранного скина на канвасе #menuHero.
   Модели Kenney Mini Characters из models/chars/, материал мультяшный, обводку-стикер даёт CSS (filter у канваса).
   Рендер идёт только пока меню на экране: в бою и в лобби кадры не тратятся. */
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';

const SAY = { alien: 'ПИУ!', robot: 'БИП!', zombie: 'ГРР!', knight: 'ХА!', pirate: 'ЙО-ХО!', soldier: 'ПЛИ!', red: 'ХЕЙ!', cop: 'СТОЙ!' };
const HEIGHT = 2.2, TURN = -0.42;
let api = null, want = 0;

/* Показать скин с номером i из AR.HEROES. Можно звать до загрузки модели и когда меню скрыто. */
export function setMenuHero(i) {
  const list = (window.AR && window.AR.HEROES) || [];
  want = list.length ? ((i | 0) % list.length + list.length) % list.length : 0;
  const say = document.getElementById('heroSay'), h = list[want];
  if (say && h) say.textContent = SAY[h.id] || 'ПИУ!';
  if (api) api.show(want);
}

try { api = start(); } catch (e) { window.__heroErr = String(e && e.message || e); }

function start() {
  const cv = document.getElementById('menuHero'), menu = document.getElementById('menu');
  if (!cv || !menu) return null;
  const coarse = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  const R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true });
  R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  cam.position.set(0, 1.22, 8.2); cam.lookAt(0, 1.18, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b0d8, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.9); key.position.set(2, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.1); rim.position.set(-5, 2.5, -3); scene.add(rim);
  const grad = new THREE.DataTexture(new Uint8Array([120, 120, 225, 255]), 4, 1, THREE.RedFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;

  const loader = new GLTFLoader(), cache = new Map();
  let cur = null, shown = -1, raf = 0, sw = 0, sh = 0, pop = 0, idleT = 0, skip = false, last = 0, time = 0;

  function build(g) {
    const m = g.scene, box = new THREE.Box3().setFromObject(m), k = HEIGHT / Math.max(0.01, box.max.y - box.min.y);
    m.scale.setScalar(k); m.position.y = -box.min.y * k;
    const mats = new Map();
    m.traverse(o => {
      if (!o.isMesh) return;
      const src = o.material; let t = mats.get(src);
      if (!t) { t = new THREE.MeshToonMaterial({ map: src.map || null, color: src.map ? 0xffffff : src.color, gradientMap: grad, side: THREE.DoubleSide }); mats.set(src, t); }
      o.material = t; o.frustumCulled = false;
    });
    const root = new THREE.Group(); root.add(m);
    const mixer = new THREE.AnimationMixer(m), act = {};
    for (const c of g.animations) if (c.name === 'idle' || c.name === 'emote-yes') act[c.name] = mixer.clipAction(c);
    const h = { root, mixer, act };
    mixer.addEventListener('finished', () => { const e = act['emote-yes'], idle = act.idle; if (idle) { idle.reset().play(); if (e) idle.crossFadeFrom(e, 0.25, false); } });
    if (act.idle) act.idle.play();
    return h;
  }
  function emote(h) {
    const e = h.act['emote-yes'], idle = h.act.idle; if (!e) return;
    e.reset().setLoop(THREE.LoopRepeat, 2); e.clampWhenFinished = true; e.play();
    if (idle) e.crossFadeFrom(idle, 0.15, false);
  }
  function put(i, h) {
    if (i !== want) return;
    if (cur) scene.remove(cur.root);
    cur = h; shown = i; scene.add(h.root); pop = 1; idleT = 0; emote(h); kick();
  }
  function show(i) {
    if (i === shown) return;
    const hero = window.AR.HEROES[i]; if (!hero) return;
    const c = cache.get(i);
    if (c && c !== 1) { put(i, c); return; }
    if (c === 1) return;
    cache.set(i, 1);
    loader.load('models/chars/' + hero.model + '.glb', g => { const h = build(g); cache.set(i, h); put(i, h); }, undefined, e => { cache.delete(i); window.__heroErr = String(e && e.message || e); });
  }

  const visible = () => !menu.classList.contains('hid') && !document.hidden;
  function size() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (w === sw && h === sh)) return w > 0 && h > 0;
    sw = w; sh = h; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); return true;
  }
  function loop(now) {
    raf = 0; if (!visible()) return;
    raf = requestAnimationFrame(loop);
    if (coarse && (skip = !skip)) return; // на телефоне хватит половины кадров
    const step = Math.min(0.1, Math.max(0, (now - (last || now)) / 1000)); last = now; time += step;
    if (!cur || !size()) return;
    const t = time;
    cur.mixer.update(step);
    pop = Math.max(0, pop - step * 2.6);
    const p = pop * pop;
    cur.root.rotation.y = TURN + Math.sin(t * 0.8) * 0.14 - p * 2.4;
    cur.root.scale.setScalar(1 + Math.sin((1 - pop) * Math.PI) * 0.1 * (pop > 0 ? 1 : 0));
    idleT += step; if (idleT > 6.5) { idleT = 0; emote(cur); }
    R.render(scene, cam); window.__heroReady = true; window.__heroFrames = (window.__heroFrames | 0) + 1;
  }
  function kick() { if (!raf && visible()) { last = 0; raf = requestAnimationFrame(loop); } }
  new MutationObserver(kick).observe(menu, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', kick);
  cv.addEventListener('webglcontextlost', e => e.preventDefault());

  show(want); kick();
  return { show };
}
