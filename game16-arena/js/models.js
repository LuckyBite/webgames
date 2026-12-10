/* Треш-Арена: готовые модели (CC0, см. models/LICENSE.txt). Грузим один раз, красим мультяшной заливкой,
   добавляем чёрную обводку (вывернутая оболочка по сглаженным нормалям) и раздаём копии. */
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { clone as skClone } from '../vendor/addons/utils/SkeletonUtils.js';

const AR = window.AR;
export const INK = 0x16101f;
export const grad = new THREE.DataTexture(new Uint8Array([105, 105, 255, 255]), 4, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;

export const M = { ready: false, chars: [], guns: [], crates: [], food: {}, city: {}, furn: {}, p: null };
const GUNS = ['a', 'b', 'h', 'f', 'l', 'i', 'o', 'r', 'm'];
const FOOD = ['pizza-box', 'pizza', 'burger', 'soda-can', 'soda-can-crushed', 'soda-bottle', 'fish-bones', 'donut-sprinkles', 'watermelon', 'barrel', 'bag', 'can-open', 'fries', 'hot-dog', 'banana', 'carton', 'styrofoam', 'plate-broken', 'bottle-ketchup', 'cake-birthday'];
const CITY = ['shipping-container-a', 'shipping-container-b', 'shipping-container-c', 'detail-tank', 'detail-tank-large', 'water-tower', 'chimney-large', 'chimney-medium', 'building-a', 'building-c', 'building-e', 'building-h', 'building-k', 'building-n', 'building-q', 'building-t'];
const LOCO = ['idle', 'walk', 'sprint', 'jump', 'fall', 'crouch', 'sit'], FULL = ['die', 'emote-yes', 'emote-no', 'attack-kick-right', 'pick-up', 'interact-right'];

/* сглаженные нормали: у низкополигональных моделей жёсткие рёбра, без этого обводка рвётся на углах */
function smooth(geo) {
  if (geo.attributes.sn) return;
  const p = geo.attributes.position, n = geo.attributes.normal, map = new Map(), key = i => Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500);
  for (let i = 0; i < p.count; i++) { const k = key(i); let a = map.get(k); if (!a) map.set(k, a = [0, 0, 0]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); }
  const sn = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const a = map.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; sn[i * 3] = a[0] / l; sn[i * 3 + 1] = a[1] / l; sn[i * 3 + 2] = a[2] / l; }
  geo.setAttribute('sn', new THREE.BufferAttribute(sn, 3));
}
const inkCache = new Map();
export function inkMat(w) {
  const k = Math.round(w * 1e4); let m = inkCache.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 sn;').replace('#include <begin_vertex>', `vec3 transformed = position + normalize(sn) * ${w.toFixed(5)};`); };
    m.customProgramCacheKey = () => 'ink' + k; inkCache.set(k, m);
  }
  return m;
}
const toonCache = new Map();
function toonOf(src, kit) {
  const k = (src.map ? kit || src.map.uuid : '') + '|' + (src.map ? '' : src.color.getHexString()) + (src.vertexColors ? 'v' : ''); let m = toonCache.get(k);
  if (!m) { m = new THREE.MeshToonMaterial({ map: src.map || null, color: src.map ? 0xffffff : src.color, gradientMap: grad, vertexColors: !!src.vertexColors }); toonCache.set(k, m); }
  return m;
}
/* красим модель и вешаем обводку толщиной w (в единицах модели) */
export function comic(root, w, shadow, kit) {
  const list = []; root.traverse(o => { if (o.isMesh && !o.userData.ink) list.push(o); });
  for (const o of list) {
    o.material = Array.isArray(o.material) ? toonOf(o.material[0], kit) : toonOf(o.material, kit); o.castShadow = shadow !== false; o.frustumCulled = !o.isSkinnedMesh;
    if (w > 0) {
      smooth(o.geometry);
      const ol = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, inkMat(w)) : new THREE.Mesh(o.geometry, inkMat(w));
      if (o.isSkinnedMesh) { ol.bind(o.skeleton, o.bindMatrix); ol.frustumCulled = false; }
      ol.position.copy(o.position); ol.quaternion.copy(o.quaternion); ol.scale.copy(o.scale); ol.userData.ink = true; ol.name = (o.name || 'm') + '_ink'; o.parent.add(ol);
    }
  }
  return root;
}
const boxOf = o => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };

export function loadModels() {
  if (M.p) return M.p;
  const L = new GLTFLoader(), ld = u => new Promise(res => L.load(u, res, undefined, () => res(null)));
  const heroes = AR.HEROES;
  const jobs = [
    Promise.all(heroes.map(h => ld('models/chars/' + h.model + '.glb'))).then(r => {
      M.chars = r.map(g => {
        if (!g) return null;
        comic(g.scene, 0.011, true, 'chars'); const b = boxOf(g.scene), clips = {};
        for (const c of g.animations) {
          if (LOCO.includes(c.name)) clips[c.name] = new THREE.AnimationClip(c.name, c.duration, c.tracks.filter(t => !t.name.startsWith('arm-right.')));
          else if (FULL.includes(c.name)) clips[c.name] = c;
          else if (c.name === 'holding-right') clips.hold = new THREE.AnimationClip('hold', c.duration, c.tracks.filter(t => t.name.startsWith('arm-right.')));
        }
        return { scene: g.scene, clips, h: b.max.y - b.min.y };
      });
    }),
    Promise.all(GUNS.map(f => ld('models/blaster/blaster-' + f + '.glb'))).then(r => { M.guns = r.map(g => g && comic(g.scene, 0.008, false, 'blaster')); }),
    Promise.all(['crate-medium', 'crate-small', 'crate-wide'].map(f => ld('models/blaster/' + f + '.glb'))).then(r => { M.crates = r.map(g => g && comic(g.scene, 0.012, true, 'blaster')); }),
    Promise.all(FOOD.map(f => ld('models/food/' + f + '.glb'))).then(r => { r.forEach((g, i) => { if (g) M.food[FOOD[i]] = comic(g.scene, 0.012, true, 'food'); }); }),
    Promise.all(CITY.map(f => ld('models/city/' + f + '.glb'))).then(r => { r.forEach((g, i) => { if (g) M.city[CITY[i]] = comic(g.scene, CITY[i].startsWith('building') ? 0 : 0.016, true, 'city'); }); }),
    fetch('models/furn.json').then(r => r.json()).then(j => {
      for (const n in j) {
        const d = j[n], geo = new THREE.BufferGeometry(), col = new Float32Array(d.p.length), c = new THREE.Color();
        for (let t = 0; t < d.c.length; t++) { c.setHex(d.pal[d.c[t]]); for (let k = 0; k < 3; k++) { col[t * 9 + k * 3] = c.r; col[t * 9 + k * 3 + 1] = c.g; col[t * 9 + k * 3 + 2] = c.b; } }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
        const g = new THREE.Group(), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true })); g.add(m); M.furn[n] = comic(g, 0.012);
      }
    }).catch(() => {}),
  ];
  M.p = Promise.all(jobs).then(() => { M.ready = M.chars.length > 0 && M.chars.every(Boolean); return M; }).catch(() => M);
  return M.p;
}

/* Копия предмета: kind 'food' | 'city' | 'furn'. Ставится низом на y=0, size задаёт нужный размер по самой длинной стороне (м). */
export function prop(kind, name, size) {
  const src = (M[kind] || {})[name]; if (!src) return null;
  const o = src.clone(true), b = boxOf(src), s = new THREE.Vector3(); b.getSize(s); const k = size ? size / Math.max(s.x, s.y, s.z) : 1;
  o.scale.multiplyScalar(k); o.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k);
  const g = new THREE.Group(); g.add(o); g.userData.size = s.multiplyScalar(k); return g;
}
/* Модель, растянутая точно под коробку столкновений w×h×d. Поворот выбирается сам по длинной стороне, если не задан. */
export function propFit(kind, name, w, h, d, ry) {
  const g = prop(kind, name); if (!g) return null; const s = g.userData.size;
  const rot = ry == null ? ((w > d * 1.15) !== (s.x > s.z * 1.15) && Math.abs(w - d) > 0.3 ? Math.PI / 2 : 0) : ry, q = Math.abs(Math.sin(rot)) > 0.5;
  g.scale.set((q ? d : w) / s.x, h / s.y, (q ? w : d) / s.z); g.rotation.y = rot; return g;
}
const inkVar = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
inkVar.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 sn;').replace('#include <begin_vertex>', 'vec3 transformed = position + sn;'); };
inkVar.customProgramCacheKey = () => 'inkVar';
/* Склейка неподвижных предметов: по одному мешу на материал плюс общая обводка. list: [{ o: Object3D, ink: толщина обводки в метрах }] */
export function mergeStatic(list) {
  const groups = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), out = new THREE.Group();
  for (const it of list) {
    it.o.updateMatrixWorld(true);
    it.o.traverse(c => {
      if (!c.isMesh || c.userData.ink) return;
      let G = groups.get(c.material); if (!G) groups.set(c.material, G = { P: [], N: [], U: [], C: [], S: [], I: [] });
      const g = c.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, col = g.attributes.color, sn = g.attributes.sn, base = G.P.length / 3; nm.getNormalMatrix(c.matrixWorld);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(c.matrixWorld); G.P.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); G.N.push(v.x, v.y, v.z);
        if (sn && it.ink > 0) { v.fromBufferAttribute(sn, i).applyMatrix3(nm).normalize().multiplyScalar(it.ink); G.S.push(v.x, v.y, v.z); } else G.S.push(0, 0, 0);
        if (u) G.U.push(u.getX(i), u.getY(i)); else G.U.push(0, 0);
        if (col) G.C.push(col.getX(i), col.getY(i), col.getZ(i)); else G.C.push(1, 1, 1);
      }
      const flip = c.matrixWorld.determinant() < 0, n3 = g.index ? g.index.count : p.count, ix = i => base + (g.index ? g.index.getX(i) : i); // зеркальные детали: меняем обход, иначе видна одна обводка
      for (let i = 0; i + 2 < n3; i += 3) { if (flip) G.I.push(ix(i), ix(i + 2), ix(i + 1)); else G.I.push(ix(i), ix(i + 1), ix(i + 2)); }
    });
  }
  for (const [mat, G] of groups) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(G.U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(G.C, 3)); g.setAttribute('sn', new THREE.Float32BufferAttribute(G.S, 3)); g.setIndex(G.I);
    const a = new THREE.Mesh(g, mat); a.castShadow = true; a.receiveShadow = true; a.frustumCulled = false; out.add(a);
    const b = new THREE.Mesh(g, inkVar); b.frustumCulled = false; out.add(b);
  }
  return out;
}
export function gun(w) { const src = M.guns[w]; return src ? src.clone(true) : null; }
export function crate(i) { const src = M.crates[i]; return src ? src.clone(true) : null; }
export function char(i) {
  const src = M.chars[i % M.chars.length]; if (!src) return null;
  const model = skClone(src.scene), mixer = new THREE.AnimationMixer(model), act = {};
  for (const n in src.clips) { const a = mixer.clipAction(src.clips[n]); if (['jump', 'fall', 'die', 'crouch', 'sit'].includes(n)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } act[n] = a; }
  return { model, mixer, act, h: src.h, arm: model.getObjectByName('arm-right'), head: model.getObjectByName('head'), torso: model.getObjectByName('torso') };
}
