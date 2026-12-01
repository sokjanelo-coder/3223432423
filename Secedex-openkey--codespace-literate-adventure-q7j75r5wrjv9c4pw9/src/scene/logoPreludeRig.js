import * as THREE from 'three';
import { LOGO_ASSET_URL } from '../config/constants.js';
import { getLogoPreludeLayout } from '../stages/timelineMath.js';

// Заставка «Разрыв измерения SECUDEX».
// Измерение — голубо-фиолетовый космос (капсула за мембраной + сама мембрана портала). Небо рисуется по
// направлению взгляда, поэтому любая непрозрачная поверхность измерения бесшовна и читается как бесконечный
// космос. Звёзды и сканеры режут контур портала; после раскрытия сквозь прорыв видна настоящая сцена SECUDEX
// (платформа, куб, сферы, галактики). Края прорыва — кольцевой лоскут, загибаемый вершинным шейдером.
// Логотип — исходная картинка на своём чёрном фоне с мягкой растушёвкой краёв.
// Все эффекты процедурные: ни одной новой текстуры кроме логотипа, ~7 draw calls.

const WORLD_VERTEX = `
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Общие функции неба измерения (вставляются в несколько шейдеров)
const DIM_SKY_CHUNK = `
  uniform float uTime;
  float h31(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float vn(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
      f.z
    );
  }
  float fbm(vec3 p) {
    float a = 0.5;
    float s = 0.0;
    for (int i = 0; i < SKY_OCTAVES; i++) {
      s += a * vn(p);
      p = p * 2.03 + vec3(1.7, 9.2, 3.1);
      a *= 0.5;
    }
    return s;
  }
  float starLayer(vec3 d, float s, float thr) {
    vec3 p = d * s;
    vec3 i = floor(p);
    float h = h31(i);
    if (h < thr) return 0.0;
    vec3 c = vec3(h31(i + 7.1), h31(i + 3.7), h31(i + 11.3)) * 0.6 + 0.2;
    float r = length(fract(p) - c);
    float sz = 0.04 + 0.07 * fract(h * 37.0);
    return smoothstep(sz, 0.0, r) * (0.4 + 0.6 * fract(h * 91.0));
  }
  // Космос другого измерения: глубокий синий, голубые волокна, фиолетовые облака, тёмные пылевые прожилки
  vec3 dimSky(vec3 d) {
    float n1 = fbm(d * 1.7 + vec3(0.0, 0.0, uTime * 0.006));
    float n2 = vn(d * 3.1 + 7.3);
    float dust = smoothstep(0.42, 0.72, vn(d * 6.5 + 2.0) * 0.65 + vn(d * 13.0) * 0.35);
    vec3 deep = vec3(0.008, 0.016, 0.05);
    vec3 blue = vec3(0.05, 0.2, 0.52);
    vec3 cyan = vec3(0.16, 0.6, 0.95);
    vec3 violet = vec3(0.36, 0.13, 0.62);
    float neb = smoothstep(0.32, 0.86, n1);
    vec3 c = mix(blue, violet, smoothstep(0.3, 0.75, n2));
    c = mix(c, cyan, smoothstep(0.66, 0.95, n1) * 0.55);
    vec3 col = deep + c * neb * 0.62 * (1.0 - dust * 0.55);
    float st = starLayer(d, 70.0, 0.78) + starLayer(d, 150.0, 0.85) * 0.6;
    vec3 starTint = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.9, 0.78), fract(n2 * 7.0));
    col += starTint * st * (1.0 - dust * 0.7) * 1.4;
    return col;
  }
`;

const CAPSULE_FRAGMENT = `
  varying vec3 vWorld;
  ${DIM_SKY_CHUNK}
  void main() {
    gl_FragColor = vec4(dimSky(normalize(vWorld - cameraPosition)), 1.0);
  }
`;

// Мембрана портала: плоскость в локальных координатах портала (x — right, y — up, z — normal в измерение).
// Со стороны измерения — космос измерения + тонкий контур + раскалённые разрезы, после раскрытия — дыра;
// со стороны SECUDEX — только окно прорыва, сквозь которое виден космос измерения.
const LOCAL_VERTEX = `
  varying vec3 vWorld;
  varying vec2 vLocal;
  void main() {
    vLocal = position.xy;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BOX_CHUNK = `
  uniform vec2 uHalf;
  uniform float uFlapW;
  float sdBox(vec2 p, vec2 b) {
    vec2 q = abs(p) - b;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  }
`;


const MEMBRANE_FRAGMENT = `
  uniform float uCamSide;
  uniform float uContour;
  uniform vec4 uCuts;
  uniform float uBreathe;
  uniform float uOpen;
  varying vec3 vWorld;
  varying vec2 vLocal;
  ${DIM_SKY_CHUNK}
  ${BOX_CHUNK}
  // Разрез по прямой: s — координата вдоль линии от точки старта, across — поперёк, len — пройденная длина.
  // У головы разреза (где сейчас звезда / сканер) кромка раскалена, хвост остывает в холодную щель.
  vec3 cutFx(float s, float across, float len, float px) {
    if (len <= 0.0) return vec3(0.0);
    float sc = clamp(s, 0.0, len);
    float dist = length(vec2(s - sc, across));
    float heat = exp(-(len - sc) / 5.0);
    float w = px * 1.2 + 0.03 + 0.08 * uBreathe;
    float core = exp(-dist * dist / (w * w));
    float glow = exp(-dist * 1.7) * 0.32 + exp(-dist * 0.42) * 0.07;
    vec3 slit = vec3(0.62, 0.84, 1.0) * 1.7;
    vec3 hot = vec3(1.0, 0.86, 0.62) * 3.2;
    return mix(slit, hot, heat) * core + mix(vec3(0.25, 0.45, 1.0), vec3(1.0, 0.62, 0.3), heat) * glow;
  }
  void main() {
    vec2 p = vLocal;
    float d = sdBox(p, uHalf);
    bool opened = uOpen > 0.001;
    if (uCamSide >= 0.0) {
      if (opened && d < uFlapW) discard;
    } else if (!opened || d >= uFlapW) {
      discard;
    }
    vec3 dir = normalize(vWorld - cameraPosition);
    // Недорезанная мембрана «дышит»: лёгкое линзирование космоса внутри контура
    float inBox = 1.0 - smoothstep(-0.6, 0.6, d);
    dir = normalize(dir + uBreathe * inBox * 0.006 * vec3(sin(p.y * 0.7 + uTime * 1.3), cos(p.x * 0.5 + uTime * 1.1), 0.0));
    vec3 col = dimSky(dir);
    if (uCamSide < 0.0) {
      // Взгляд в измерение сквозь прорыв: у кромки космос подсвечен, как линза пространства-времени
      col += vec3(0.22, 0.5, 1.0) * exp(-abs(d) * 1.4) * 0.12;
    } else {
      float px = max(fwidth(p.x) + fwidth(p.y), 1e-3);
      float dl = abs(d);
      float line = exp(-dl * dl / (px * px * 2.5)) * 0.7 + exp(-dl * 1.5) * 0.1;
      vec3 lineTint = mix(vec3(0.3, 0.72, 1.0), vec3(0.62, 0.4, 1.0), 0.5 + 0.5 * sin(p.x * 0.18 + p.y * 0.1));
      col += lineTint * line * uContour * 0.55;
      vec3 cuts = cutFx(p.x + uHalf.x, p.y - uHalf.y, 2.0 * uHalf.x * uCuts.x, px)
                + cutFx(uHalf.x - p.x, p.y + uHalf.y, 2.0 * uHalf.x * uCuts.y, px)
                + cutFx(uHalf.y - p.y, p.x + uHalf.x, 2.0 * uHalf.y * uCuts.z, px)
                + cutFx(uHalf.y - p.y, p.x - uHalf.x, 2.0 * uHalf.y * uCuts.w, px);
      col += cuts * (1.0 - uOpen);
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

// Вырезанный кусок мембраны: прогибается и уходит внутрь (в мир SECUDEX), распадаясь с тлеющими краями
const PIECE_VERTEX = `
  uniform float uOpen;
  uniform vec2 uHalf;
  varying vec3 vWorld;
  varying vec2 vLocal;
  void main() {
    vec3 p = position;
    vLocal = p.xy;
    vec2 q = p.xy / uHalf;
    float sag = 1.0 - 0.28 * dot(q, q);
    float o = uOpen;
    p.z -= pow(o, 1.4) * 15.0 * sag + o * o * 3.0 * sin(q.x * 2.3 + q.y * 1.7);
    p.xy *= 1.0 - 0.22 * o * sag;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PIECE_FRAGMENT = `
  uniform float uOpen;
  varying vec3 vWorld;
  varying vec2 vLocal;
  ${DIM_SKY_CHUNK}
  uniform vec2 uHalf;
  void main() {
    // Кусок распадается от центра к краям одним мягким фронтом с лёгкой рваностью и тонкой тлеющей кромкой
    vec2 q = vLocal / uHalf;
    float r = length(q * vec2(1.0, 0.85)) / 1.3;
    float n = vn(vec3(vLocal * 0.18, 1.0)) * 0.75 + vn(vec3(vLocal * 0.6, 4.0)) * 0.25;
    float edge = (r + (n - 0.5) * 0.22) - (uOpen * 1.5 - 0.15);
    if (edge < 0.0) discard;
    vec3 col = dimSky(normalize(vWorld - cameraPosition)) * (1.0 - uOpen * 0.35);
    col += mix(vec3(1.0, 0.8, 0.5), vec3(0.4, 0.75, 1.0), smoothstep(0.0, 0.04, edge)) * exp(-edge * 55.0) * 2.2;
    gl_FragColor = vec4(col, 1.0);
  }
`;


// Рваные края прорыва: кольцевой лоскут от кромки окна (aRad = 0) до шарнира в мембране (aRad = 1).
// При раскрытии лоскут аккуратно загибается по дуге внутрь, в мир SECUDEX, — «загнутый прорыв».
const FLAP_VERTEX = `
  attribute vec2 aOut;
  attribute float aRad;
  attribute float aAlong;
  attribute float aBend; // 1 — вдоль стороны окна, 0 — продление за угол (остаётся плоским)
  uniform float uCurl;
  uniform float uFlapW;
  varying vec3 vWorld;
  varying float vRad;
  varying float vAlong;
  void main() {
    vRad = aRad;
    vAlong = aAlong;
    vec2 hinge = position.xy + aOut * uFlapW;
    float u = (1.0 - aRad) * uFlapW;
    float wob = 0.85 + 0.3 * sin(aAlong * 0.37);
    float kk = uCurl * 2.7 * wob * aBend / uFlapW;
    float inward = u;
    float z = 0.0;
    if (kk > 1e-4) {
      float R = 1.0 / kk;
      inward = R * sin(u * kk);
      z = -R * (1.0 - cos(u * kk));
    }
    vec3 p = vec3(hinge - aOut * inward, z);
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FLAP_FRAGMENT = `
  uniform float uRim;
  varying vec3 vWorld;
  varying float vRad;
  varying float vAlong;
  ${DIM_SKY_CHUNK}
  void main() {
    float tear = vn(vec3(vAlong * 0.55, 0.0, 1.0)) * 0.55 + vn(vec3(vAlong * 2.3, 3.0, 2.0)) * 0.45;
    float e = vRad - tear * 0.38;
    if (e < 0.0) discard;
    vec3 col = dimSky(normalize(vWorld - cameraPosition)) * 0.85;
    // Тлеющая кромка разрыва: горячее золото у самого края, остывает в голубое
    vec3 rimCol = mix(vec3(1.0, 0.82, 0.52) * 2.4, vec3(0.35, 0.7, 1.0) * 1.2, smoothstep(0.0, 0.06, e));
    col += rimCol * exp(-e * 34.0) * uRim * 0.85;
    col += vec3(0.25, 0.45, 1.0) * exp(-e * 6.0) * 0.12;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// Звёзды и сканеры: billboard-ядро + хвост вдоль экранной проекции направления полёта (один instanced draw)
const COMET_VERTEX = `
  attribute vec3 aHead;
  attribute vec3 aDir;
  attribute vec4 aParams; // alpha, kind (0 — звезда, 1 — сканер), длина хвоста, радиус головы
  varying vec2 vSC;
  varying vec4 vParams;
  void main() {
    vParams = aParams;
    vec4 hv = modelViewMatrix * vec4(aHead, 1.0);
    vec2 d2 = (modelViewMatrix * vec4(aDir, 0.0)).xy;
    float dl = length(d2);
    d2 = dl > 1e-4 ? d2 / dl : vec2(1.0, 0.0);
    vec2 perp = vec2(-d2.y, d2.x);
    float tail = aParams.z * clamp(dl * 1.6, 0.25, 1.0);
    float r = aParams.w;
    float s = mix(-tail, r * 2.0, uv.x);
    float c = (uv.y - 0.5) * 4.0 * r;
    vSC = vec2(s / max(tail, 1e-3), c / r);
    hv.xy += d2 * s + perp * c;
    gl_Position = projectionMatrix * hv;
  }
`;

const COMET_FRAGMENT = `
  varying vec2 vSC;
  varying vec4 vParams;
  void main() {
    float a = vParams.x;
    if (a < 0.002) discard;
    float s = vSC.x;
    float c = vSC.y;
    float head = exp(-(c * c + s * s * 400.0) * 0.9);
    float width = mix(0.16, 0.7, clamp(1.0 + s, 0.0, 1.0));
    float tail = s < 0.0 ? exp(-c * c / (width * width) * 0.8) * pow(1.0 + s, 2.2) : 0.0;
    float halo = exp(-(c * c) * 0.9 - s * s * 30.0) * 0.35;
    vec3 starCol = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.92, 0.78), 0.5);
    vec3 scanCol = vec3(0.35, 0.85, 1.0);
    vec3 col = mix(starCol, scanCol, vParams.y);
    vec3 outC = vec3(1.0) * head * 6.0 + col * (tail * 2.2 + halo);
    gl_FragColor = vec4(outC * a, 1.0);
  }
`;

const LOGO_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Исходный логотип на своём чёрном фоне (края фона мягко растушёваны в космос прорыва).
// Белые буквы (min-канал высокий; цветной щит — низкий) раскаляются в золото-белое и светят ореолом.
const LOGO_FRAGMENT = `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uGlow;
  uniform vec2 uTexel;
  varying vec2 vUv;
  float letterMask(vec2 uv) {
    vec3 c = texture2D(uMap, uv).rgb;
    return smoothstep(0.55, 0.85, min(c.r, min(c.g, c.b)));
  }
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    vec2 e = smoothstep(vec2(0.0), vec2(0.12, 0.16), vUv) * smoothstep(vec2(0.0), vec2(0.12, 0.16), 1.0 - vUv);
    float frameA = e.x * e.y;
    float m = letterMask(vUv);
    float halo = 0.0;
    if (uGlow > 0.002) {
      for (int i = 0; i < GLOW_TAPS; i++) {
        float ang = float(i) * 6.2831853 / float(GLOW_TAPS);
        vec2 o = vec2(cos(ang), sin(ang)) * uTexel;
        halo += letterMask(vUv + o * 6.0) + letterMask(vUv + o * 16.0) * 0.6;
      }
      halo /= float(GLOW_TAPS) * 1.6;
    }
    vec3 gold = vec3(1.0, 0.86, 0.55);
    vec3 heat = mix(vec3(1.0), gold, smoothstep(0.2, 1.0, uGlow));
    vec3 col = tex.rgb;
    col = mix(col, heat * (1.0 + uGlow * 5.0), m * smoothstep(0.0, 0.6, uGlow));
    col += gold * halo * uGlow * uGlow * 3.2;
    float a = uOpacity * max(frameA, min(1.0, (m + halo) * uGlow));
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;

// Ослепление «объектив сгорает в свете»: яркое золото-белое ядро, длинные тонкие лучи, анаморфная полоса,
// затем полный тёплый белый кадр в момент пика.
const FLARE_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FLARE_FRAGMENT = `
  uniform float uFlash;
  uniform float uAspect;
  uniform float uTime;
  uniform vec2 uCenter;
  varying vec2 vUv;
  float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float rayNoise(float a, float count, float seed) {
    float x = a * count;
    float i = floor(x);
    float f = fract(x);
    float r0 = h11(i + seed);
    float r1 = h11(mod(i + 1.0, count) + seed);
    float n = mix(r0, r1, f * f * (3.0 - 2.0 * f));
    float spike = pow(1.0 - abs(f - 0.5) * 2.0, 6.0) * r0;
    return n * 0.35 + spike;
  }
  void main() {
    float f = uFlash;
    if (f <= 0.001) discard;
    vec2 p = (vUv - uCenter) * vec2(uAspect, 1.0);
    float r = length(p);
    float a = atan(p.y, p.x) / 6.2831853 + 0.5;
    float spread = 0.08 + f * 1.25;
    float core = exp(-r * r / (0.0012 + f * f * 0.06)) * (0.6 + f * 1.8);
    float halo = exp(-r / (0.05 + f * 0.34)) * f * 0.9;
    float rays1 = rayNoise(a + uTime * 0.006, 48.0, 1.0);
    float rays2 = rayNoise(a - uTime * 0.004 + 0.013, 96.0, 7.0);
    float rays = (pow(rays1, 2.2) * 1.3 + pow(rays2, 3.0) * 0.8) * exp(-r / (spread * 0.55)) * (0.4 + f);
    float streak = exp(-abs(p.y) * (90.0 - f * 60.0)) * exp(-abs(p.x) / (0.2 + f * 1.4)) * f * 0.9;
    vec3 gold = vec3(1.0, 0.84, 0.52);
    vec3 warm = vec3(1.0, 0.94, 0.82);
    vec3 col = warm * (core + halo) + gold * rays + mix(gold, warm, 0.5) * streak;
    // Пик: экран полностью заливает тёплым золото-белым (с запасом яркости под тонмаппинг композера)
    float white = smoothstep(0.6, 1.0, f);
    col = mix(col, vec3(4.0, 3.75, 3.3), white);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const LOGO_ASPECT = 636 / 418;

function addLocal(target, C, R, U, N, x, y, h) {
  target.set(
    C.x + R.x * x + U.x * y + N.x * h,
    C.y + R.y * x + U.y * y + N.y * h,
    C.z + R.z * x + U.z * y + N.z * h
  );
  return target;
}

/**
 * Кольцевой лоскут вокруг окна: вершины на кромке окна (aRad = 0) и на шарнире (aRad = 1).
 * Полосы сторон вытянуты за углы на ширину лоскута — скруглённые углы выреза мембраны закрыты без щелей.
 */
function createFlapGeometry(halfW, halfH, flapW, segPerUnit) {
  const ew = halfW + flapW;
  const eh = halfH + flapW;
  const sides = [
    { a: [-ew, halfH], b: [ew, halfH], out: [0, 1] },
    { a: [halfW, eh], b: [halfW, -eh], out: [1, 0] },
    { a: [ew, -halfH], b: [-ew, -halfH], out: [0, -1] },
    { a: [-halfW, -eh], b: [-halfW, eh], out: [-1, 0] },
  ];
  const pos = [];
  const outs = [];
  const rads = [];
  const alongs = [];
  const bends = [];
  const idx = [];
  const RINGS = 6;
  let along = 0;
  let base = 0;
  for (const s of sides) {
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const segs = Math.max(8, Math.round(len * segPerUnit));
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const x = s.a[0] + (s.b[0] - s.a[0]) * f;
      const y = s.a[1] + (s.b[1] - s.a[1]) * f;
      for (let j = 0; j <= RINGS; j++) {
        pos.push(x, y, 0);
        outs.push(s.out[0], s.out[1]);
        rads.push(j / RINGS);
        alongs.push(along + f * len);
        // Доля продления за угол окна: там лоскут не загибается и закрывает скруглённый угол мембраны
        const tang = s.out[0] === 0 ? Math.abs(x) - halfW : Math.abs(y) - halfH;
        bends.push(Math.min(1, Math.max(0, 1 - tang / (flapW * 0.35))));
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < RINGS; j++) {
        const a = base + i * (RINGS + 1) + j;
        const b = a + RINGS + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    base += (segs + 1) * (RINGS + 1);
    along += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(outs, 2));
  g.setAttribute('aRad', new THREE.Float32BufferAttribute(rads, 1));
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(alongs, 1));
  g.setAttribute('aBend', new THREE.Float32BufferAttribute(bends, 1));
  g.setIndex(idx);
  return g;
}

export function createLogoPreludeRig(scene, maxAnisotropy = 4, isMobile = false) {
  const L = getLogoPreludeLayout(isMobile);
  const C = new THREE.Vector3(L.center.x, L.center.y, L.center.z);
  const R = new THREE.Vector3(L.right.x, L.right.y, L.right.z);
  const U = new THREE.Vector3(L.up.x, L.up.y, L.up.z);
  const N = new THREE.Vector3(L.normal.x, L.normal.y, L.normal.z);
  const defines = { SKY_OCTAVES: isMobile ? 3 : 4, GLOW_TAPS: isMobile ? 6 : 10 };

  const root = new THREE.Group();
  root.name = 'LogoPreludeRift';
  root.visible = false;
  scene.add(root);

  // Локальный базис портала: x — right, y — up, z — normal (в измерение)
  const portal = new THREE.Group();
  portal.matrixAutoUpdate = false;
  portal.matrix.makeBasis(R, U, N).setPosition(C);
  root.add(portal);

  const timeU = { value: 0 };
  const halfU = { value: new THREE.Vector2(L.halfW, L.halfH) };
  const flapWU = { value: L.flapW };
  const openU = { value: 0 };

  // Слои измерения — в прозрачном списке с renderOrder 900+, то есть после всей основной сцены.
  // Пока камера в измерении, они рисуются без теста глубины и перекрывают всё, что не в окне прорыва:
  // звёзды и пыль сцены SECUDEX не попадают в другое измерение, а сквозь окно сцена видна как есть.
  const dimMats = [];
  const baseMat = (vertexShader, fragmentShader, uniforms, extra = {}) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: timeU, ...uniforms },
      vertexShader,
      fragmentShader,
      defines,
      transparent: true,
      fog: false,
      toneMapped: false,
      ...extra,
    });
    dimMats.push(m);
    return m;
  };

  // Капсула измерения: коробка по сторону измерения без грани на плоскости портала (её роль играет мембрана)
  const S = L.skyRadius;
  const capsuleGeo = new THREE.BoxGeometry(S * 2, S * 2, S);
  capsuleGeo.translate(0, 0, S / 2);
  capsuleGeo.setDrawRange(0, 30); // грани px, nx, py, ny, pz; nz (z = 0) отброшена
  const capsule = new THREE.Mesh(capsuleGeo, baseMat(WORLD_VERTEX, CAPSULE_FRAGMENT, {}, { side: THREE.BackSide }));
  capsule.frustumCulled = false;
  capsule.renderOrder = 900;
  portal.add(capsule);

  const membraneUniforms = {
    uHalf: halfU,
    uFlapW: flapWU,
    uOpen: openU,
    uCamSide: { value: 1 },
    uContour: { value: 0 },
    uCuts: { value: new THREE.Vector4() },
    uBreathe: { value: 0 },
  };
  const membrane = new THREE.Mesh(
    new THREE.PlaneGeometry(S * 2, S * 2, 1, 1),
    baseMat(LOCAL_VERTEX, MEMBRANE_FRAGMENT, membraneUniforms, {
      side: THREE.DoubleSide,
      extensions: { derivatives: true },
    })
  );
  membrane.frustumCulled = false;
  membrane.renderOrder = 901;
  portal.add(membrane);

  // Вырезанный кусок мембраны, уходящий внутрь
  const piece = new THREE.Mesh(
    new THREE.PlaneGeometry(L.halfW * 2, L.halfH * 2, isMobile ? 16 : 28, isMobile ? 20 : 16),
    baseMat(PIECE_VERTEX, PIECE_FRAGMENT, { uOpen: openU, uHalf: halfU }, { side: THREE.DoubleSide })
  );
  piece.frustumCulled = false;
  piece.renderOrder = 902;
  piece.visible = false;
  portal.add(piece);

  // Загибающиеся рваные края прорыва
  const flapUniforms = { uCurl: { value: 0 }, uFlapW: flapWU, uRim: { value: 1 } };
  const flap = new THREE.Mesh(
    createFlapGeometry(L.halfW, L.halfH, L.flapW, isMobile ? 1.6 : 2.6),
    baseMat(FLAP_VERTEX, FLAP_FRAGMENT, flapUniforms, { side: THREE.DoubleSide })
  );
  flap.frustumCulled = false;
  flap.renderOrder = 903;
  flap.visible = false;
  portal.add(flap);

  // Логотип из public/assets — исходная картинка без изменений, висит в центре прорыва лицом к миру SECUDEX.
  // Плоскость развёрнута на 180° вокруг локального Y: после разворота камеры надпись читается слева направо.
  const logoTex = new THREE.TextureLoader().load(LOGO_ASSET_URL);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = Math.max(1, maxAnisotropy);
  logoTex.minFilter = THREE.LinearMipmapLinearFilter;
  logoTex.magFilter = THREE.LinearFilter;
  const logoUniforms = {
    uMap: { value: logoTex },
    uOpacity: { value: 0 },
    uGlow: { value: 0 },
    uTexel: { value: new THREE.Vector2(1 / 636, 1 / 418) },
  };
  const logoMat = new THREE.ShaderMaterial({
    uniforms: logoUniforms,
    vertexShader: LOGO_VERTEX,
    fragmentShader: LOGO_FRAGMENT,
    defines,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
  const logoMesh = new THREE.Mesh(new THREE.PlaneGeometry(L.logoWidth, L.logoWidth / LOGO_ASPECT), logoMat);
  logoMesh.rotation.y = Math.PI;
  logoMesh.position.z = -L.logoOffset;
  logoMesh.renderOrder = 940;
  logoMesh.frustumCulled = false;
  logoMesh.visible = false;
  portal.add(logoMesh);

  // Звёзды и сканеры: 4 инстанса одного квада (один draw call); головы — из локальных координат портала
  const cometBase = new THREE.PlaneGeometry(1, 1, 1, 1);
  cometBase.translate(0.5, 0.5, 0);
  const cometGeo = new THREE.InstancedBufferGeometry();
  cometGeo.index = cometBase.index;
  cometGeo.setAttribute('position', cometBase.getAttribute('position'));
  cometGeo.setAttribute('uv', cometBase.getAttribute('uv'));
  const headAttr = new THREE.InstancedBufferAttribute(new Float32Array(12), 3);
  const dirAttr = new THREE.InstancedBufferAttribute(new Float32Array(12), 3);
  // alpha, kind (0 — звезда, 1 — сканер), длина хвоста, радиус головы
  const paramAttr = new THREE.InstancedBufferAttribute(new Float32Array([
    0, 0, 26, 0.75,
    0, 0, 22, 0.7,
    0, 1, 14, 0.4,
    0, 1, 14, 0.4,
  ]), 4);
  headAttr.setUsage(THREE.DynamicDrawUsage);
  dirAttr.setUsage(THREE.DynamicDrawUsage);
  paramAttr.setUsage(THREE.DynamicDrawUsage);
  cometGeo.setAttribute('aHead', headAttr);
  cometGeo.setAttribute('aDir', dirAttr);
  cometGeo.setAttribute('aParams', paramAttr);
  cometGeo.instanceCount = 4;
  const comets = new THREE.Mesh(cometGeo, new THREE.ShaderMaterial({
    vertexShader: COMET_VERTEX,
    fragmentShader: COMET_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  }));
  dimMats.push(comets.material);
  comets.frustumCulled = false;
  comets.renderOrder = 960;
  comets.visible = false;
  root.add(comets);

  // Полноэкранное ослепление — отдельно от портала: оно ещё затухает, когда портал уже убран
  const flareUniforms = {
    uFlash: { value: 0 },
    uAspect: { value: 16 / 9 },
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
  };
  const flareMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: flareUniforms,
      vertexShader: FLARE_VERTEX,
      fragmentShader: FLARE_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  flareMesh.renderOrder = 1000;
  flareMesh.frustumCulled = false;
  flareMesh.visible = false;
  scene.add(flareMesh);

  // Туман основной сцены разрежается во время заставки, чтобы платформа читалась издалека сквозь прорыв
  const baseFogDensity = scene.fog && 'density' in scene.fog ? scene.fog.density : null;
  function setFogScale(k) {
    if (baseFogDensity !== null && scene.fog) scene.fog.density = baseFogDensity * k;
  }

  const _w = new THREE.Vector3();
  const _logoCenter = addLocal(new THREE.Vector3(), C, R, U, N, 0, 0, -L.logoOffset);

  /** Кадр заставки: state — результат getLogoPreludeState. camera — для центра ослепления на логотипе. */
  function update(state, t = 0, aspect = 16 / 9, camera = null) {
    root.visible = Boolean(state.portalVisible);
    timeU.value = t;
    if (root.visible) {
      const open = state.open || 0;
      // Капсула измерения нужна только изнутри него; из мира SECUDEX измерение видно только сквозь окно мембраны
      const inDimension = (state.camSide ?? 1) >= 0;
      capsule.visible = inDimension;
      for (let i = 0; i < dimMats.length; i++) dimMats[i].depthTest = !inDimension;
      openU.value = open;
      membraneUniforms.uCamSide.value = state.camSide ?? 1;
      membraneUniforms.uContour.value = state.contour || 0;
      membraneUniforms.uCuts.value.set(state.cutTop || 0, state.cutBottom || 0, state.cutLeft || 0, state.cutRight || 0);
      membraneUniforms.uBreathe.value = state.breathe || 0;
      piece.visible = open > 0.001 && open < 0.999;
      flap.visible = open > 0.001;
      flapUniforms.uCurl.value = state.curl || 0;
      flapUniforms.uRim.value = state.rim ?? 1;
      logoMesh.visible = (state.logoAlpha || 0) > 0.003;
      logoUniforms.uOpacity.value = state.logoAlpha || 0;
      logoUniforms.uGlow.value = state.letterGlow || 0;

      let anyComet = false;
      const list = state.comets || [];
      for (let i = 0; i < 4; i++) {
        const c = list[i];
        const a = c ? c.alpha : 0;
        paramAttr.array[i * 4] = a;
        if (a > 0.002) {
          anyComet = true;
          addLocal(_w, C, R, U, N, c.x, c.y, c.h);
          headAttr.setXYZ(i, _w.x, _w.y, _w.z);
          _w.set(0, 0, 0).addScaledVector(R, c.dx).addScaledVector(U, c.dy).addScaledVector(N, c.dh);
          dirAttr.setXYZ(i, _w.x, _w.y, _w.z);
        }
      }
      comets.visible = anyComet;
      if (anyComet) {
        headAttr.needsUpdate = true;
        dirAttr.needsUpdate = true;
        paramAttr.needsUpdate = true;
      }
    }
    setFogScale(state.fogScale ?? 1);

    flareMesh.visible = (state.flash || 0) > 0.001;
    if (flareMesh.visible) {
      flareUniforms.uFlash.value = state.flash;
      flareUniforms.uAspect.value = aspect;
      flareUniforms.uTime.value = t;
      if (camera && (state.logoAlpha || 0) > 0.003) {
        _w.copy(_logoCenter).project(camera);
        const inFront = _w.z < 1;
        flareUniforms.uCenter.value.set(
          inFront ? Math.min(0.9, Math.max(0.1, _w.x * 0.5 + 0.5)) : 0.5,
          inFront ? Math.min(0.9, Math.max(0.1, _w.y * 0.5 + 0.5)) : 0.5
        );
      }
    }
  }

  function hide() {
    root.visible = false;
    flareMesh.visible = false;
    setFogScale(1);
  }

  return { root, flareMesh, warmRoots: [root, flareMesh], update, hide };
}
