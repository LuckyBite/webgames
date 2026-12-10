/* Треш-Арена: неоновые эффекты. Искры-штрихи, шейдеры снарядов, лучей, порталов и колонн, постобработка (свечение).
   Все шейдеры пишут линейный цвет и в конце переводят его в цвет экрана, поэтому одинаково выглядят с постобработкой и без. */
import * as THREE from 'three';

export const fxTime = { value: 0 };
const tmpC = new THREE.Color();
const CS = '\n#include <colorspace_fragment>\n';
const VUV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const addMat = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial(Object.assign({
  uniforms, vertexShader: VUV, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
}, extra || {}));
const col = hex => ({ value: new THREE.Color(hex) });

/* ───────── Искры-штрихи: вытянутые по скорости светящиеся полоски, всегда повёрнуты к камере ───────── */
export class Streaks {
  constructor(n) {
    this.n = n; this.i = 0;
    this.head = new Float32Array(n * 3); this.off = new Float32Array(n * 3); this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n); this.max = new Float32Array(n); this.grav = new Float32Array(n); this.drag = new Float32Array(n);
    this.len = new Float32Array(n); this.w = new Float32Array(n); this.c = new Float32Array(n * 3); this.dyn = new Uint8Array(n);
    this.aPos = new Float32Array(n * 12); this.aTail = new Float32Array(n * 12); this.aCol = new Float32Array(n * 16); this.aW = new Float32Array(n * 4);
    const corner = new Float32Array(n * 8), idx = new Uint32Array(n * 6);
    for (let k = 0; k < n; k++) {
      corner.set([-1, 0, 1, 0, 1, 1, -1, 1], k * 8);
      idx.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
    }
    const g = this.g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.aPos, 3)); g.setAttribute('aTail', new THREE.BufferAttribute(this.aTail, 3));
    g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(this.aCol, 4)); g.setAttribute('aW', new THREE.BufferAttribute(this.aW, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: `attribute vec3 aTail; attribute vec2 aCorner; attribute vec4 aCol; attribute float aW; varying vec4 vC; varying vec2 vU;
        void main(){ vec3 p = mix(position, aTail, aCorner.y); vec3 dir = position - aTail; vec3 side = cross(dir, cameraPosition - p); float sl = length(side);
          side = sl > 1e-6 ? side / sl : vec3(0.0, 1.0, 0.0); p += side * aCorner.x * aW; vC = aCol; vU = aCorner; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying vec4 vC; varying vec2 vU;
        void main(){ float a = 1.0 - abs(vU.x); float body = smoothstep(0.0, 0.7, a); float along = 1.0 - vU.y; along *= along;
          vec3 c = vC.rgb * 1.7 + vec3(1.0) * pow(a, 4.0) * 0.9; float al = body * along * vC.a; gl_FragColor = vec4(c * al, 1.0);${CS}}`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  _slot(x, y, z, w, life, hex, a) {
    const k = this.i = (this.i + 1) % this.n, p = k * 3;
    this.head[p] = x; this.head[p + 1] = y; this.head[p + 2] = z; this.w[k] = w; this.life[k] = this.max[k] = life;
    tmpC.set(hex); this.c[p] = tmpC.r; this.c[p + 1] = tmpC.g; this.c[p + 2] = tmpC.b;
    for (let q = 0; q < 4; q++) this.aCol[k * 16 + q * 4 + 3] = a == null ? 1 : a;
    return k;
  }
  /* летящая искра: хвост тянется против скорости на len секунд пути */
  spark(x, y, z, vx, vy, vz, w, life, hex, grav, drag, len) {
    const k = this._slot(x, y, z, w, life, hex), p = k * 3;
    this.vel[p] = vx; this.vel[p + 1] = vy; this.vel[p + 2] = vz; this.grav[k] = grav || 0; this.drag[k] = drag || 0; this.len[k] = len || 0.05; this.dyn[k] = 1;
  }
  /* неподвижный след от точки до точки, гаснет */
  trail(x, y, z, ox, oy, oz, w, life, hex, a) {
    const k = this._slot(x, y, z, w, life, hex, a), p = k * 3;
    this.off[p] = ox; this.off[p + 1] = oy; this.off[p + 2] = oz; this.vel[p] = this.vel[p + 1] = this.vel[p + 2] = 0; this.grav[k] = 0; this.drag[k] = 0; this.dyn[k] = 0;
  }
  burst(x, y, z, n, cols, sp, w, life, grav, up, len) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, b = Math.random() * 2 - 1, s = sp * (0.35 + Math.random() * 0.65), q = Math.sqrt(1 - b * b);
      this.spark(x, y, z, Math.cos(a) * q * s, b * s + (up || 0), Math.sin(a) * q * s, w * (0.6 + Math.random() * 0.8), life * (0.5 + Math.random() * 0.7), cols[(Math.random() * cols.length) | 0], grav == null ? 10 : grav, 1.2, len);
    }
  }
  /* сноп искр в полусферу вокруг направления (для попаданий) */
  cone(x, y, z, dx, dy, dz, n, cols, sp, w, life, spread) {
    for (let i = 0; i < n; i++) {
      const s = sp * (0.3 + Math.random() * 0.7), k = spread == null ? 0.8 : spread;
      this.spark(x, y, z, (dx + (Math.random() - 0.5) * 2 * k) * s, (dy + (Math.random() - 0.5) * 2 * k) * s, (dz + (Math.random() - 0.5) * 2 * k) * s, w * (0.6 + Math.random() * 0.8), life * (0.5 + Math.random() * 0.7), cols[(Math.random() * cols.length) | 0], 9, 1.5, 0.05);
    }
  }
  update(dt) {
    const H = this.head, V = this.vel, O = this.off, P = this.aPos, T = this.aTail, C = this.aCol, W = this.aW;
    for (let k = 0; k < this.n; k++) {
      if (this.life[k] <= 0) continue;
      this.life[k] -= dt; const p = k * 3, b = k * 12;
      if (this.life[k] <= 0) { for (let q = 0; q < 4; q++) W[k * 4 + q] = 0; continue; }
      if (this.dyn[k]) {
        const d = Math.max(0, 1 - this.drag[k] * dt);
        V[p] *= d; V[p + 1] = V[p + 1] * d - this.grav[k] * dt; V[p + 2] *= d;
        H[p] += V[p] * dt; H[p + 1] += V[p + 1] * dt; H[p + 2] += V[p + 2] * dt;
        const L = this.len[k]; O[p] = -V[p] * L; O[p + 1] = -V[p + 1] * L; O[p + 2] = -V[p + 2] * L;
      }
      const f = this.life[k] / this.max[k], br = this.dyn[k] ? Math.min(1, f * 2.5) : f;
      for (let q = 0; q < 4; q++) {
        P[b + q * 3] = H[p]; P[b + q * 3 + 1] = H[p + 1]; P[b + q * 3 + 2] = H[p + 2];
        T[b + q * 3] = H[p] + O[p]; T[b + q * 3 + 1] = H[p + 1] + O[p + 1]; T[b + q * 3 + 2] = H[p + 2] + O[p + 2];
        C[k * 16 + q * 4] = this.c[p] * br; C[k * 16 + q * 4 + 1] = this.c[p + 1] * br; C[k * 16 + q * 4 + 2] = this.c[p + 2] * br;
        W[k * 4 + q] = this.w[k];
      }
    }
    const A = this.g.attributes; A.position.needsUpdate = A.aTail.needsUpdate = A.aCol.needsUpdate = A.aW.needsUpdate = true;
  }
}

/* ───────── Материалы ───────── */
/* столб с бегущими вверх шевронами: батуты, антиграв, маркеры ящиков */
const alphaMat = (uniforms, fs) => { const m = addMat(uniforms, fs); m.blending = THREE.NormalBlending; m.transparent = true; return m; };
export function columnMat(hex, speed, bands, op) {
  return alphaMat({ uTime: fxTime, uColor: col(hex), uSpeed: { value: speed || 1.4 }, uBands: { value: bands || 4 }, uOp: { value: op == null ? 1 : op } }, `
    uniform float uTime, uSpeed, uBands, uOp; uniform vec3 uColor; varying vec2 vUv;
    void main(){ float y = vUv.y; float chev = abs(fract(vUv.x * 6.0) - 0.5) * 0.9;
      float t = fract(y * uBands - uTime * uSpeed + chev);
      float line = smoothstep(0.0, 0.05, t) * smoothstep(0.30, 0.09, t);
      float rays = pow(max(0.0, sin(vUv.x * 6.2831 * 9.0 + sin(uTime * 0.7) * 2.0)), 14.0);
      float flow = 0.5 + 0.5 * sin(y * 24.0 - uTime * uSpeed * 9.0);
      float fade = pow(1.0 - y, 1.25) * smoothstep(0.0, 0.02, y);
      vec3 c = mix(uColor, vec3(1.0), line * 0.55);
      gl_FragColor = vec4(c, clamp(line * 0.8 + rays * flow * 0.35 + 0.07, 0.0, 1.0) * fade * min(1.0, uOp * 1.3));${CS}}`);
}
/* диск на полу: кольца сбегаются к центру, по кругу идут стрелки */
export function padDiscMat(hex) {
  return alphaMat({ uTime: fxTime, uColor: col(hex) }, `
    uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
    void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
      float rings = fract(r * 3.0 + uTime * 1.6); float ring = smoothstep(0.0, 0.08, rings) * smoothstep(0.4, 0.12, rings);
      float rim = smoothstep(0.82, 0.93, r) * smoothstep(1.0, 0.95, r);
      float spokes = pow(max(0.0, sin(a * 8.0 + uTime * 2.0)), 8.0) * smoothstep(0.3, 0.9, r);
      float disk = smoothstep(1.0, 0.96, r);
      float ink = smoothstep(0.9, 0.93, r);
      vec3 c = mix(mix(uColor, vec3(1.0), clamp(ring * 0.7 + spokes * 0.5, 0.0, 1.0)), vec3(0.086, 0.063, 0.12), ink);
      gl_FragColor = vec4(c, disk);${CS}}`);
}
/* портал: закрученная воронка с ярким ободом */
export function portalMat(hex) {
  return alphaMat({ uTime: fxTime, uColor: col(hex) }, `
    uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
    void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
      float sw = sin(a * 3.0 + r * 9.0 - uTime * 5.0) * 0.5 + 0.5; float sw2 = sin(a * 5.0 - r * 14.0 + uTime * 3.0) * 0.5 + 0.5;
      float disk = smoothstep(1.0, 0.93, r); float rim = smoothstep(0.70, 0.92, r) * disk; float core = pow(max(0.0, 1.0 - r), 3.0);
      float arms = pow(sw, 3.0);
      float ink = smoothstep(0.86, 0.89, r);
      vec3 c = mix(uColor * (0.55 + 0.45 * sw2), vec3(1.0), clamp(step(0.5, arms) * (1.1 - r) + core * 1.5, 0.0, 1.0));
      c = mix(c, vec3(0.086, 0.063, 0.12), ink);
      gl_FragColor = vec4(c, disk);${CS}}`);
}
/* ударная волна: видна только кромка шара */
export function shockMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: col(0xffffff), uOp: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uColor; uniform float uOp; varying vec3 vN; varying vec3 vV;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float e = pow(f, 2.2);
        gl_FragColor = vec4((uColor * 1.8 + vec3(1.0) * pow(f, 6.0)) * e * uOp, 1.0);${CS}}`,
  });
}
/* два скрещённых листа вдоль оси z: голова в z=0, хвост в z=-1 */
const crossGeo = (() => {
  const g = new THREE.BufferGeometry();
  const P = [-0.5, 0, -1, 0.5, 0, -1, 0.5, 0, 0, -0.5, 0, 0, 0, -0.5, -1, 0, 0.5, -1, 0, 0.5, 0, 0, -0.5, 0];
  const U = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); return g;
})();
/* энергетический заряд: белое ядро, цветной ореол, хвост */
export function boltMesh(hex, len, width) {
  const m = new THREE.Mesh(crossGeo, addMat({ uColor: col(hex), uTime: fxTime }, `
    uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
    void main(){ float a = 1.0 - abs(vUv.x * 2.0 - 1.0); float along = pow(vUv.y, 1.6);
      float wob = 0.85 + 0.15 * sin(vUv.y * 30.0 - uTime * 60.0);
      float body = smoothstep(0.0, 0.55, a) * along; float core = pow(a, 5.0) * smoothstep(0.25, 1.0, vUv.y);
      float tip = smoothstep(1.0, 0.86, vUv.y);
      gl_FragColor = vec4((uColor * body * 2.2 * wob + vec3(1.0) * core * 2.0) * tip, 1.0);${CS}}`));
  m.scale.set(width, width, len); m.frustumCulled = false; return m;
}
/* луч лазера: по нему бегут импульсы */
export function beamMesh() {
  const m = new THREE.Mesh(crossGeo, addMat({ uColor: col(0x9ffff0), uTime: fxTime, uOp: { value: 1 }, uLen: { value: 1 } }, `
    uniform vec3 uColor; uniform float uTime, uOp, uLen; varying vec2 vUv;
    void main(){ float a = 1.0 - abs(vUv.x * 2.0 - 1.0); float z = vUv.y * uLen;
      float pulse = 0.7 + 0.3 * sin(z * 5.0 - uTime * 70.0); float rip = 0.8 + 0.2 * sin(z * 23.0 + uTime * 31.0);
      float body = smoothstep(0.0, 0.6, a) * pulse; float core = pow(a, 6.0) * rip;
      float nearFade = smoothstep(0.0, 1.6, z) * smoothstep(0.0, 0.4, uLen - z + 0.4);
      gl_FragColor = vec4((uColor * body * 1.9 + vec3(1.0) * core * 2.4) * uOp * nearFade, 1.0);${CS}}`));
  m.frustumCulled = false; m.visible = false; return m;
}
/* вспышка-звезда (всегда лицом к камере, поворачивает тот, кто её держит) */
const flashGeo = new THREE.PlaneGeometry(1, 1);
export function flashMesh() {
  const m = new THREE.Mesh(flashGeo, addMat({ uColor: col(0xffd27a), uOp: { value: 1 } }, `
    uniform vec3 uColor; uniform float uOp; varying vec2 vUv;
    void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); float d = pow(max(0.0, 1.0 - r), 2.5);
      float star = smoothstep(0.035, 0.0, abs(p.x) * abs(p.y)) * max(0.0, 1.0 - r);
      vec2 q = vec2(p.x + p.y, p.x - p.y) * 0.7071; float star2 = smoothstep(0.02, 0.0, abs(q.x) * abs(q.y)) * max(0.0, 1.0 - r * 1.5);
      gl_FragColor = vec4((uColor * (d * 1.6 + star * 1.6 + star2) + vec3(1.0) * pow(d, 2.0) * 2.0) * uOp, 1.0);${CS}}`));
  m.frustumCulled = false; m.visible = false; return m;
}

/* ───────── Постобработка: свечение ярких мест, хроматика на скорости, виньетка, красная кромка при уроне ───────── */
export class PostFX {
  constructor(r, msaa) {
    this.r = r;
    const hdr = r.capabilities.isWebGL2 && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'));
    this.hdr = hdr;
    const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const mk = (samples, depth) => new THREE.WebGLRenderTarget(4, 4, { type, samples: samples || 0, depthBuffer: !!depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.scene = mk(msaa | 0, true);
    this.h = mk(); this.q1 = mk(); this.q2 = mk(); this.e1 = mk(); this.e2 = mk();
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const M = (uniforms, fs) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader: fs, depthTest: false, depthWrite: false });
    this.mBright = M({ t: { value: null }, px: { value: new THREE.Vector2() }, thr: { value: hdr ? 1.08 : 0.97 } }, `
      uniform sampler2D t; uniform vec2 px; uniform float thr; varying vec2 vUv;
      void main(){ vec3 s = (texture2D(t, vUv + px * vec2(-0.5, -0.5)).rgb + texture2D(t, vUv + px * vec2(0.5, -0.5)).rgb + texture2D(t, vUv + px * vec2(-0.5, 0.5)).rgb + texture2D(t, vUv + px * vec2(0.5, 0.5)).rgb) * 0.25;
        s = min(s, vec3(6.0)); float l = max(s.r, max(s.g, s.b)); gl_FragColor = vec4(s * smoothstep(thr, thr + 0.45, l), 1.0); }`);
    this.mDown = M({ t: { value: null }, px: { value: new THREE.Vector2() } }, `
      uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
      void main(){ gl_FragColor = vec4((texture2D(t, vUv + px * vec2(-0.5, -0.5)).rgb + texture2D(t, vUv + px * vec2(0.5, -0.5)).rgb + texture2D(t, vUv + px * vec2(-0.5, 0.5)).rgb + texture2D(t, vUv + px * vec2(0.5, 0.5)).rgb) * 0.25, 1.0); }`);
    this.mBlur = M({ t: { value: null }, d: { value: new THREE.Vector2() } }, `
      uniform sampler2D t; uniform vec2 d; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227027;
        c += (texture2D(t, vUv + d * 1.384615).rgb + texture2D(t, vUv - d * 1.384615).rgb) * 0.316216;
        c += (texture2D(t, vUv + d * 3.230769).rgb + texture2D(t, vUv - d * 3.230769).rgb) * 0.070270;
        gl_FragColor = vec4(c, 1.0); }`);
    this.mOut = M({ tS: { value: null }, tA: { value: null }, tB: { value: null }, uBloom: { value: 1 }, uSpeed: { value: 0 }, uHurt: { value: 0 }, uTime: fxTime, uFlash: { value: 0 } }, `
      uniform sampler2D tS, tA, tB; uniform float uBloom, uSpeed, uHurt, uTime, uFlash; varying vec2 vUv;
      void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d);
        float ca = (0.004 * uSpeed + 0.008 * uHurt) * r2 * 4.0;
        vec3 c = vec3(texture2D(tS, vUv + d * ca).r, texture2D(tS, vUv).g, texture2D(tS, vUv - d * ca).b);
        c += (texture2D(tA, vUv).rgb * 0.3 + texture2D(tB, vUv).rgb * 0.35) * uBloom;
        float ang = atan(d.y, d.x); float cell = floor(ang * 28.0);
        float ln = fract(sin(cell * 91.7 + floor(uTime * 20.0) * 13.3) * 43758.5453);
        float streak = step(0.80, ln) * smoothstep(0.30, 0.72, length(d)) * uSpeed * (0.5 + 0.5 * sin(fract(ang * 28.0) * 3.1416));
        c = mix(c, vec3(1.0), streak * 0.75);
        c *= 1.0 - r2 * 0.28;
        { vec2 hp = gl_FragCoord.xy / 13.0; hp = vec2(hp.x + hp.y, hp.x - hp.y) * 0.707; float hr = clamp(uHurt * (r2 * 4.2 - 0.25), 0.0, 1.0) * 0.72;
          c = mix(c, vec3(1.0, 0.12, 0.32), (1.0 - smoothstep(hr - 0.06, hr, length(fract(hp) - 0.5))) * step(0.02, hr)); }
        c += vec3(1.0) * uFlash * 0.25;
        c = mix(c, 0.8 + 0.2 * (1.0 - exp(-(c - 0.8) / 0.2)), step(0.8, c));
        gl_FragColor = vec4(c, 1.0);${CS}}`);
    this.qs = new THREE.Scene(); this.quad = new THREE.Mesh(tri, this.mDown); this.quad.frustumCulled = false; this.qs.add(this.quad);
    this.qc = new THREE.Camera();
    this.w = this.hh = 4;
  }
  setSize(w, h) {
    w = Math.max(8, w | 0); h = Math.max(8, h | 0); this.w = w; this.hh = h;
    this.scene.setSize(w, h); this.h.setSize(w >> 1, h >> 1);
    this.q1.setSize(w >> 2, h >> 2); this.q2.setSize(w >> 2, h >> 2); this.e1.setSize(w >> 3, h >> 3); this.e2.setSize(w >> 3, h >> 3);
  }
  begin() { this.r.setRenderTarget(this.scene); }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  end(speed, hurt, flash) {
    const w = this.w, h = this.hh;
    this.mBright.uniforms.t.value = this.scene.texture; this.mBright.uniforms.px.value.set(1 / w, 1 / h); this.pass(this.mBright, this.h);
    this.mDown.uniforms.t.value = this.h.texture; this.mDown.uniforms.px.value.set(2 / w, 2 / h); this.pass(this.mDown, this.q1);
    this.mBlur.uniforms.t.value = this.q1.texture; this.mBlur.uniforms.d.value.set(4 / w, 0); this.pass(this.mBlur, this.q2);
    this.mBlur.uniforms.t.value = this.q2.texture; this.mBlur.uniforms.d.value.set(0, 4 / h); this.pass(this.mBlur, this.q1);
    this.mDown.uniforms.t.value = this.q1.texture; this.mDown.uniforms.px.value.set(4 / w, 4 / h); this.pass(this.mDown, this.e1);
    this.mBlur.uniforms.t.value = this.e1.texture; this.mBlur.uniforms.d.value.set(8 / w, 0); this.pass(this.mBlur, this.e2);
    this.mBlur.uniforms.t.value = this.e2.texture; this.mBlur.uniforms.d.value.set(0, 8 / h); this.pass(this.mBlur, this.e1);
    const U = this.mOut.uniforms; U.tS.value = this.scene.texture; U.tA.value = this.q1.texture; U.tB.value = this.e1.texture; U.uSpeed.value = speed; U.uHurt.value = hurt; U.uFlash.value = flash;
    this.pass(this.mOut, null);
  }
}
