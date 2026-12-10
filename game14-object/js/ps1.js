// PS1-конвейер: сцена в низкое разрешение, затем пост-проход «казённая видеокамера».
// Все цвета в экранном пространстве, как на PS1: hex используется как есть.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;

const MAX_LIGHTS = 8;
const MAX_LONG = 480; // предел длинной стороны внутреннего кадра

// ---------- шейдеры сцены (одна пара на все материалы) ----------
const SCENE_VERT = /* glsl */ `
uniform vec2 uRes;
uniform float uJitter;
varying vec2 vUv;
varying vec3 vUvW;      // xy = uv * w, z = w (для аффинной развёртки)
varying vec3 vWorldPos;
varying vec3 vNormal;
void main() {
  #ifdef USE_INSTANCING
    mat4 m = modelMatrix * instanceMatrix;
  #else
    mat4 m = modelMatrix;
  #endif
  vec4 wp = m * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = mat3(m) * normal;
  vec4 clip = projectionMatrix * viewMatrix * wp;
  // привязка вершин к сетке внутренних пикселей
  if (uJitter > 0.001 && abs(clip.w) > 0.00001) {
    vec2 grid = uRes * 0.5 / uJitter;
    clip.xy = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w;
  }
  vUv = uv;
  vUvW = vec3(uv * clip.w, clip.w);
  gl_Position = clip;
}`;

const SCENE_FRAG = /* glsl */ `
#define PS1_MAX_LIGHTS ${MAX_LIGHTS}
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform float uOpacity;
uniform float uAlphaTest;
uniform float uHasMap;
uniform sampler2D uMap;
uniform float uAffine;
uniform vec3 uAmbient;
uniform vec3 uLightPos[PS1_MAX_LIGHTS];
uniform vec3 uLightColor[PS1_MAX_LIGHTS];
uniform float uLightRange[PS1_MAX_LIGHTS];
uniform int uLightCount;
uniform vec3 uFlashPos;
uniform vec3 uFlashDir;
uniform vec3 uFlashColor;
uniform vec4 uFlashParams;   // дальность, cos внешнего угла, cos внутреннего, включён
uniform vec3 uFogColor;
uniform vec2 uFogRange;      // near, far
varying vec2 vUv;
varying vec3 vUvW;
varying vec3 vWorldPos;
varying vec3 vNormal;

void main() {
  // аффинная развёртка: смесь правильных uv и линейных по экрану
  vec2 uvA = mix(vUv, vUvW.xy / vUvW.z, uAffine);
  vec4 tex = mix(vec4(1.0), texture2D(uMap, uvA), uHasMap);
  float alpha = tex.a * uOpacity;
  if (alpha < uAlphaTest) discard;
  vec3 base = uColor * tex.rgb;

  #ifdef PS1_UNLIT
    vec3 lit = base;
  #else
    vec3 n = normalize(vNormal);
    #ifdef DOUBLE_SIDED
      if (!gl_FrontFacing) n = -n;
    #endif
    #ifdef FLIP_SIDED
      n = -n;
    #endif
    vec3 sum = uAmbient;
    for (int i = 0; i < PS1_MAX_LIGHTS; i++) {
      if (i >= uLightCount) break;
      vec3 l = uLightPos[i] - vWorldPos;
      float d = max(length(l), 0.0001);
      float a = clamp(1.0 - d / uLightRange[i], 0.0, 1.0);
      sum += uLightColor[i] * (a * a * max(dot(n, l) / d, 0.0));
    }
    if (uFlashParams.w > 0.5) {
      vec3 l = uFlashPos - vWorldPos;
      float d = max(length(l), 0.0001);
      vec3 ln = l / d;
      float a = clamp(1.0 - d / uFlashParams.x, 0.0, 1.0);
      float cone = smoothstep(uFlashParams.y, uFlashParams.z, dot(-ln, uFlashDir));
      sum += uFlashColor * (a * a * cone * max(dot(n, ln), 0.0));
    }
    vec3 lit = base * sum;
  #endif

  // свечение идёт поверх света и тоже берёт рисунок текстуры
  vec3 emis = uEmissive * tex.rgb;

  #ifdef PS1_FOG
    float dist = isOrthographic
      ? -(viewMatrix * vec4(vWorldPos, 1.0)).z
      : distance(vWorldPos, cameraPosition);
    float f = clamp((dist - uFogRange.x) / max(uFogRange.y - uFogRange.x, 0.0001), 0.0, 1.0);
    // свечение пробивает туман вдвое лучше, чтобы лампы и телевизор читались издали
    vec3 col = mix(lit, uFogColor, f) + emis * (1.0 - 0.5 * f);
  #else
    vec3 col = lit + emis;
  #endif
  gl_FragColor = vec4(col, alpha);
}`;

// ---------- шейдеры пост-прохода ----------
const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const POST_FRAG = /* glsl */ `
uniform sampler2D tFrame;
uniform vec2 uRes;       // внутреннее разрешение
uniform float uTime;
uniform float uVhs;
uniform float uScan;
uniform float uChroma;
uniform float uVignette;
uniform float uMono;
uniform vec3 uTint;
uniform float uDither;
uniform float uBits;
varying vec2 vUv;

const float PS1_BAYER[16] = float[16](
  0.0, 8.0, 2.0, 10.0,
  12.0, 4.0, 14.0, 6.0,
  3.0, 11.0, 1.0, 9.0,
  15.0, 7.0, 13.0, 5.0);

// целочисленный хэш: одинаковый на любых видеокартах
float ps1Hash(vec2 p, float s) {
  uvec3 q = uvec3(ivec3(p, s));
  uint h = q.x * 1597334677u ^ q.y * 3812015801u ^ q.z * 2798796415u;
  h ^= h >> 15; h *= 2246822519u; h ^= h >> 13;
  return float(h >> 8) / 16777216.0;
}

void main() {
  vec2 px = floor(vUv * uRes);              // внутренний пиксель
  float tick = floor(uTime * 24.0);         // шум меняется 24 раза в секунду

  // полоса трекинга медленно ползёт по кадру
  float bandY = fract(uTime * 0.045 + 0.3);
  float dy = abs(vUv.y - bandY);
  dy = min(dy, 1.0 - dy);
  float band = smoothstep(0.07, 0.0, dy) * uVhs;
  float shift = floor(band * 3.0 * (ps1Hash(vec2(px.y, 3.0), tick) - 0.25) + 0.5);
  // редкие срывы отдельных строк
  shift += step(1.0 - 0.02 * uVhs, ps1Hash(vec2(px.y, 7.0), tick + 11.0));

  vec2 ipx = 1.0 / uRes;
  vec2 cuv = (px + 0.5 + vec2(shift, 0.0)) * ipx;
  vec3 col = texture2D(tFrame, cuv).rgb;

  // цветность плывёт по горизонтали: красный вправо, синий влево
  float k = min(uChroma * 0.5 * (1.0 + band), 1.0);
  col.r = mix(col.r, texture2D(tFrame, cuv + vec2(ipx.x, 0.0)).r, k);
  col.b = mix(col.b, texture2D(tFrame, cuv - vec2(ipx.x, 0.0)).b, k);

  // шум ленты по яркости
  float n = ps1Hash(px, tick) - 0.5;
  col += n * uVhs * (0.05 + 0.25 * band);

  // строки развёртки по внутренним строкам
  float fy = abs(fract(vUv.y * uRes.y) - 0.5) * 2.0;
  col *= 1.0 - uScan * 0.45 * smoothstep(0.35, 0.95, fy);

  // виньетка
  col *= 1.0 - uVignette * 0.75 * smoothstep(0.25, 0.75, length(vUv - 0.5));

  // ч/б и оттенок
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(luma), uMono) * uTint;
  col = clamp(col, 0.0, 1.0);

  // упорядоченный дизеринг 4x4 и урезание разрядности, в масштабе внутренних пикселей
  ivec2 ip = ivec2(px) & 3;
  float th = (PS1_BAYER[ip.y * 4 + ip.x] + 0.5) / 16.0 - 0.5;
  float levels = exp2(uBits) - 1.0;
  col = floor(col * levels + 0.5 + th * uDither) / levels;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

// ---------- сборка ----------
export function createPS1(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: false, depth: true, stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: !!opts.preserveDrawingBuffer,
  });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.info.autoReset = false;

  // ошибки шейдеров: в консоль, событием ps1-error и отложенным исключением
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const text = ['PS1: ошибка шейдера', gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)]
      .filter(Boolean).join('\n').trim();
    console.error(text);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ps1-error', { detail: text }));
      setTimeout(() => { throw new Error(text); }, 0);
    }
  };

  const look = Object.assign({
    lines: 240, jitter: 1, affine: 0.4, dither: 1, bits: 5,
    vhs: 0.6, scan: 0.35, chroma: 0.6, vignette: 0.6, mono: 0, tint: new THREE.Color(1, 1, 1),
  }, opts.look || {});

  // общие uniform-объекты: одни и те же во всех материалах
  const G = {
    uRes: { value: new THREE.Vector2(320, 240) },
    uJitter: { value: 1 },
    uAffine: { value: 0.4 },
    uAmbient: { value: new THREE.Color(0x050706) },
    uLightPos: { value: new Float32Array(MAX_LIGHTS * 3) },
    uLightColor: { value: new Float32Array(MAX_LIGHTS * 3) },
    uLightRange: { value: new Float32Array(MAX_LIGHTS).fill(1) },
    uLightCount: { value: 0 },
    uFlashPos: { value: new THREE.Vector3() },
    uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
    uFlashColor: { value: new THREE.Color(0, 0, 0) },
    uFlashParams: { value: new THREE.Vector4(9, 0.9, 0.95, 0) },
    uFogColor: { value: new THREE.Color(0x020403) },
    uFogRange: { value: new THREE.Vector2(1.5, 11) },
  };

  const target = new THREE.WebGLRenderTarget(320, 240, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthBuffer: true, stencilBuffer: false, samples: 0, generateMipmaps: false,
  });

  // пост-проход: один полноэкранный треугольник
  const postGeo = new THREE.BufferGeometry();
  postGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  postGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const postMat = new THREE.ShaderMaterial({
    vertexShader: POST_VERT, fragmentShader: POST_FRAG,
    depthTest: false, depthWrite: false,
    uniforms: {
      tFrame: { value: target.texture }, uRes: G.uRes, uTime: { value: 0 },
      uVhs: { value: 0 }, uScan: { value: 0 }, uChroma: { value: 0 }, uVignette: { value: 0 },
      uMono: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) },
      uDither: { value: 1 }, uBits: { value: 5 },
    },
  });
  const postMesh = new THREE.Mesh(postGeo, postMat);
  postMesh.frustumCulled = false;
  const postScene = new THREE.Scene();
  postScene.add(postMesh);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const lights = [];
  const picked = [];
  const camPos = new THREE.Vector3();
  const stats = { calls: 0, triangles: 0 };
  let cssW = 0, cssH = 0, hasFrame = false;

  const ps1 = {
    renderer, look,
    ambient: new THREE.Color(0x050706),
    fog: { color: new THREE.Color(0x020403), near: 1.5, far: 11 },
    flashlight: {
      enabled: false, position: new THREE.Vector3(), direction: new THREE.Vector3(0, 0, -1),
      color: new THREE.Color(0xffffff), intensity: 1.6, range: 9, angle: 0.42, soft: 0.25,
    },

    setSize(w, h) {
      cssW = Math.max(1, Math.floor(w)); cssH = Math.max(1, Math.floor(h));
      renderer.setPixelRatio(Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2));
      renderer.setSize(cssW, cssH, true);
      // короткая сторона = lines, длинная по пропорции, но не больше MAX_LONG
      const lines = Math.max(16, Math.round(look.lines));
      const long = Math.min(MAX_LONG, Math.max(lines, Math.round(lines * Math.max(cssW, cssH) / Math.min(cssW, cssH))));
      const iw = cssW >= cssH ? long : lines, ih = cssW >= cssH ? lines : long;
      if (target.width !== iw || target.height !== ih) { target.setSize(iw, ih); hasFrame = false; }
      G.uRes.value.set(iw, ih);
    },

    material({ map = null, color = 0xffffff, emissive = 0x000000, unlit = false, side = THREE.FrontSide,
      transparent = false, opacity = 1, alphaTest = 0, fog = true, depthWrite = true } = {}) {
      const defines = {};
      if (unlit) defines.PS1_UNLIT = '';
      if (fog) defines.PS1_FOG = '';
      const mat = new THREE.ShaderMaterial({
        vertexShader: SCENE_VERT, fragmentShader: SCENE_FRAG, defines,
        side, transparent, depthWrite,
        uniforms: {
          ...G,
          uColor: { value: new THREE.Color(color) },
          uEmissive: { value: new THREE.Color(emissive) },
          uMap: { value: map },
          uOpacity: { value: opacity },
          uAlphaTest: { value: alphaTest },
          // флаг текстуры следит за uMap сам, uMap можно менять на лету
          uHasMap: { get value() { return mat.uniforms.uMap.value ? 1 : 0; } },
        },
      });
      // штатный clone() размножил бы общие uniform-объекты, поэтому собираем заново
      mat.clone = () => ps1.material({
        map: mat.uniforms.uMap.value, color: mat.uniforms.uColor.value, emissive: mat.uniforms.uEmissive.value,
        unlit, side: mat.side, transparent: mat.transparent, opacity: mat.uniforms.uOpacity.value,
        alphaTest: mat.uniforms.uAlphaTest.value, fog, depthWrite: mat.depthWrite,
      });
      return mat;
    },

    texture(source, { repeat = true } = {}) {
      const t = new THREE.Texture(source);
      t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    },

    addLight({ position, color = 0xffffff, intensity = 1, range = 5 } = {}) {
      let pos = position;
      if (!(pos && pos.isVector3)) {
        pos = Array.isArray(position) ? new THREE.Vector3().fromArray(position)
          : new THREE.Vector3(position?.x || 0, position?.y || 0, position?.z || 0);
      }
      const light = { position: pos, color: new THREE.Color(color), intensity, range, enabled: true };
      lights.push(light);
      return light;
    },

    removeLight(light) {
      const i = lights.indexOf(light);
      if (i >= 0) lights.splice(i, 1);
    },

    render(scene, camera, timeSec = 0, { reuse = false } = {}) {
      syncPost(timeSec);
      if (!reuse || !hasFrame) {
        syncScene(camera);
        renderer.info.reset();
        renderer.setClearColor(ps1.fog.color, 1);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        stats.calls = renderer.info.render.calls;
        stats.triangles = renderer.info.render.triangles;
        hasFrame = true;
      }
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    },

    info() {
      return { calls: stats.calls, triangles: stats.triangles, w: target.width, h: target.height };
    },
  };

  // общие uniform сцены: свет, фонарик, туман, параметры картинки
  function syncScene(camera) {
    G.uJitter.value = look.jitter;
    G.uAffine.value = look.affine;
    G.uAmbient.value.copy(ps1.ambient);
    G.uFogColor.value.copy(ps1.fog.color);
    G.uFogRange.value.set(ps1.fog.near, ps1.fog.far);

    // до восьми включённых источников, ближайших к камере
    camera.updateMatrixWorld();
    camPos.setFromMatrixPosition(camera.matrixWorld);
    picked.length = 0;
    for (const l of lights) {
      if (!l.enabled || !(l.intensity > 0) || !(l.range > 0)) continue;
      // в изометрии камера далеко, свет выбираем от точки слежения (rig ставит ps1.lightFocus)
      l._d = l.position.distanceToSquared(ps1.lightFocus || camPos);
      picked.push(l);
    }
    if (picked.length > MAX_LIGHTS) picked.sort((a, b) => a._d - b._d);
    const n = Math.min(picked.length, MAX_LIGHTS);
    const P = G.uLightPos.value, C = G.uLightColor.value, R = G.uLightRange.value;
    for (let i = 0; i < n; i++) {
      const l = picked[i];
      P[i * 3] = l.position.x; P[i * 3 + 1] = l.position.y; P[i * 3 + 2] = l.position.z;
      C[i * 3] = l.color.r * l.intensity; C[i * 3 + 1] = l.color.g * l.intensity; C[i * 3 + 2] = l.color.b * l.intensity;
      R[i] = Math.max(l.range, 0.001);
    }
    G.uLightCount.value = n;

    const f = ps1.flashlight;
    const on = f.enabled && f.intensity > 0 && f.range > 0;
    G.uFlashPos.value.copy(f.position);
    G.uFlashDir.value.copy(f.direction);
    if (G.uFlashDir.value.lengthSq() < 1e-8) G.uFlashDir.value.set(0, 0, -1);
    G.uFlashDir.value.normalize();
    G.uFlashColor.value.copy(f.color).multiplyScalar(on ? f.intensity : 0);
    const cosOuter = Math.cos(f.angle);
    const cosInner = Math.max(Math.cos(f.angle * (1 - Math.min(Math.max(f.soft, 0), 1))), cosOuter + 1e-4);
    G.uFlashParams.value.set(Math.max(f.range, 0.001), cosOuter, cosInner, on ? 1 : 0);
  }

  function syncPost(timeSec) {
    const u = postMat.uniforms;
    u.uTime.value = timeSec || 0;
    u.uVhs.value = look.vhs;
    u.uScan.value = look.scan;
    u.uChroma.value = look.chroma;
    u.uVignette.value = look.vignette;
    u.uMono.value = look.mono;
    u.uTint.value.copy(look.tint);
    u.uDither.value = look.dither;
    u.uBits.value = Math.min(Math.max(look.bits, 1), 8);
    postMat.uniformsNeedUpdate = true; // при reuse материал и камера не меняются, обновляем сами
  }

  ps1.setSize(opts.width || canvas.clientWidth || 640, opts.height || canvas.clientHeight || 480);
  return ps1;
}
