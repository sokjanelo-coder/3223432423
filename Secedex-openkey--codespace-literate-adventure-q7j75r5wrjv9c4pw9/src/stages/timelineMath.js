import { STAGES, STAGE_DURATIONS, RULER_STEP_DEFINITIONS, INTRO_TIME_SCALE } from '../config/stages.js';
import { CONTRACT_PAGES } from '../config/contractData.js';
import { CUBE_HALF, CAMERA_LIMITS } from '../config/constants.js';

export function getPageDuration(pageIndex) {
  const durations = [4.9, 4.5, 4.2, 4.0, 3.85];
  return durations[Math.min(Math.max(0, pageIndex), durations.length - 1)];
}

export function clampOrbitAngles(azimuth, polar) {
  return {
    azimuth: Math.min(CAMERA_LIMITS.maxAzimuthAngle, Math.max(CAMERA_LIMITS.minAzimuthAngle, azimuth)),
    polar: Math.min(CAMERA_LIMITS.maxPolarAngle, Math.max(CAMERA_LIMITS.minPolarAngle, polar)),
  };
}

export function getNextUserAction(stage) {
  switch (stage) {
    case STAGES.INTRO:
      return { action: 'start_scan', label: 'ЗАПУСТИТЬ АНАЛИЗ', audioKey: 'scan' };
    case STAGES.SCAN_PAUSED:
      return { action: 'start_transfer', label: 'ПЕРЕДАТЬ НА АНАЛИЗ ФЛАГМАНА', audioKey: 'transfer' };
    case STAGES.LOGO_REVEAL:
      return { action: 'restart', label: 'ПОВТОРИТЬ СЦЕНУ', audioKey: 'intro' };
    default:
      return null;
  }
}

export function getStageHintText(stage, pageIndex = 0, totalPages = CONTRACT_PAGES.length) {
  switch (stage) {
    case STAGES.LOGO_PRELUDE:
      return 'Разрыв измерения: звёзды и сканеры вскрывают портал к платформе SECUDEX';
    case STAGES.INTRO:
      return 'Нажмите «ЗАПУСТИТЬ АНАЛИЗ» для подачи договора поставки ИИ';
    case STAGES.CONTRACT_DROP:
      return 'Флагман материализует договор поставки № 238 внутри куба';
    case STAGES.CONTRACT_BRIEF:
      return 'Камера справа транслирует ключевые реквизиты договора поставки';
    case STAGES.SCAN:
      return `Лист ${Math.min(totalPages, pageIndex + 1)}/${totalPages}: скан, проекция риска и архивация в накопитель`;
    case STAGES.SCAN_PAUSED:
      return 'Все 5 угроз договора поставки извлечены • накопитель 100%';
    case STAGES.TRANSFER:
      return 'Сферы-агенты передают сводку рисков в Флагманский контур';
    case STAGES.ANALYSIS:
      return 'Флагман сопоставляет риски поставки и финансовой гарантии 650 000 ₽';
    case STAGES.VERDICT:
      return 'Вердикт сформирован: критический уровень риска 84%';
    case STAGES.POWERDOWN:
      return 'Контур концентрирует энергию для отправки импульса юристу';
    case STAGES.BEAM_ASCENT:
      return 'Импульс поднимается и наводится на удалённое окно юриста';
    case STAGES.WINDOW_FOCUS:
      return 'Захват цели: терминал дежурного юриста в дальней перспективе';
    case STAGES.WINDOW_RUSH:
      return 'Сверхскоростной переход отчёта напрямую на экран юриста';
    case STAGES.COLLAPSE:
      return 'Синхронизация канала связи завершена';
    case STAGES.LOGO_REVEAL:
      return 'Глобальный анализ договора поставки завершён';
    default:
      return 'Система SECUDEX активна';
  }
}

export function getSlideGroup(stage) {
  if (stage === STAGES.LOGO_PRELUDE || stage === STAGES.INTRO) return 'slide-0';
  if (stage === STAGES.CONTRACT_DROP || stage === STAGES.CONTRACT_BRIEF || stage === STAGES.SCAN || stage === STAGES.SCAN_PAUSED) return 'slide-1';
  if (stage === STAGES.TRANSFER) return 'slide-2';
  return 'slide-3';
}

export function shouldPlayStartupIntro(hasPlayedStartupIntro, stage) {
  return !hasPlayedStartupIntro && (stage === STAGES.LOGO_PRELUDE || stage === STAGES.INTRO);
}

export function shouldShowHudOverlays(hasPlayedStartupIntro, stage, stageTimer, introDuration = STAGE_DURATIONS.intro) {
  if (stage === STAGES.LOGO_PRELUDE) {
    return false;
  }
  if (shouldPlayStartupIntro(hasPlayedStartupIntro, stage) && stageTimer < introDuration) {
    return false;
  }
  return true;
}

/**
 * Разрешает фоновый пошаговый прогрев оставшихся скрытых стадий только вне активного стартового пролёта:
 * ни во время 3D-преданимации логотипа (LOGO_PRELUDE), ни во время спирального облёта INTRO (6.2 с × INTRO_TIME_SCALE)
 * фоновые задачи не должны блокировать драйвер D3D11 и рвать кадры движения камеры.
 */
export function shouldRunBackgroundWarmup({
  stage = STAGES.LOGO_PRELUDE,
  stageTimer = 0,
  hasPlayedStartupIntro = false,
  introDuration = STAGE_DURATIONS.intro,
} = {}) {
  if (stage === STAGES.LOGO_PRELUDE) return false;
  const safeTimer = Number.isFinite(stageTimer) ? stageTimer : 0;
  if (shouldPlayStartupIntro(hasPlayedStartupIntro, stage) && safeTimer < introDuration) {
    return false;
  }
  return true;
}

// Заставка «Разрыв измерения SECUDEX» (19 с). Камера стоит в голубо-фиолетовом космосе другого измерения.
// Вдали и выше виден контур портала: звезда слева направо режет верхнюю линию, вторая снизу — нижнюю,
// камера плавно подъезжает и замирает, из-за камеры два сканера режут боковые линии, прорыв раскрывается
// (края аккуратно загибаются внутрь), сквозь него вдали видна платформа SECUDEX. Камера пролетает портал,
// останавливается у платформы, плавно разворачивается: в прорыве висит логотип, буквы раскаляются,
// золото-белое ослепление, под белым пиком — стык с облётом INTRO. При другой длительности тайминги масштабируются.
export const LOGO_PRELUDE_BASE_DURATION = 19.0;
export const LOGO_PRELUDE_TIMING = Object.freeze({
  veilDur: 1.0,          // стартовая чёрная вуаль уходит
  star1Start: 1.2,       // звезда 1: слева направо, режет верхнюю линию
  star1Dur: 1.6,
  star2Start: 3.0,       // звезда 2: снизу, режет нижнюю линию
  star2Dur: 1.4,
  approachStart: 4.4,    // кинематографичный подъезд камеры к разрезам
  approachDur: 2.8,
  scanStart: 7.4,        // два сканера из-за камеры режут боковые линии
  scanDur: 0.6,
  openStart: 8.0,        // прорыв раскрывается от центра, остаются рваные края
  openDur: 1.2,
  curlStart: 8.2,        // края прорыва загибаются внутрь
  curlDur: 1.4,
  flightStart: 9.2,      // пролёт сквозь портал к платформе (чуть быстрее подъезда)
  flightDur: 5.0,
  turnStart: 14.8,       // плавный разворот назад к порталу
  turnDur: 1.8,
  zoomStart: 14.9,       // мягкий «телевик» на логотип
  zoomDur: 2.0,
  logoInStart: 15.8,
  logoInDur: 1.0,
  glowStart: 16.7,       // буквы раскаляются
  glowDur: 1.4,
  logoOutStart: 18.15,   // логотип растворяется в свете
  logoOutDur: 0.25,
  flashRiseStart: 17.9,  // плавно, а в самом конце резко — золото-белое ослепление
  flashPeakStart: 18.3,
  flashPeakEnd: 18.5,
  blendStart: 18.33,     // целиком под белым пиком камера переходит на дугу облёта INTRO
  blendEnd: 18.47,
});

// Облёт INTRO при tIntro = 0 (introDirector.js): угол 1.25, радиус 14.4/16.8 → 12/14, высота 13.4 → 8.6
// за 2.55 * INTRO_TIME_SCALE с (облёт замедлен)
const INTRO_START_ANGLE = 1.25;
const INTRO_SPIN_SEC = 2.55 * INTRO_TIME_SCALE;
const INTRO_OMEGA = (0.75 * Math.PI * 3.2) / INTRO_SPIN_SEC;

const _preludeBeats = {
  veil: 1, approach: 0, flight: 0, turn: 0, zoom: 0, shake: 0,
  cutTop: 0, cutBottom: 0, cutLeft: 0, cutRight: 0, breathe: 0,
  open: 0, curl: 0, rim: 0, logoAlpha: 0, letterGlow: 0, flash: 0, blend: 0, peakEnd: 18.5,
  star1: -1, star2: -1, scanL: -1, scanR: -1,
};

function preludeClamp01(x) {
  return x <= 0 ? 0 : (x >= 1 ? 1 : x);
}

function preludeSmooth(x) {
  const c = preludeClamp01(x);
  return c * c * (3 - 2 * c);
}

function preludeSmoother(x) {
  const c = preludeClamp01(x);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/** Линейная фаза в окне [start, start + dur]: −1 до начала и после конца, иначе 0..1. */
function preludeWindow(t, start, dur) {
  const u = (t - start) / dur;
  return u < 0 || u > 1 ? -1 : u;
}

/** audio.mp3 (3 с) звучит в финале заставки: логотип в прорыве, накал букв, ослепление. */
export function getLogoPreludeAudioStartSec(duration = STAGE_DURATIONS.logo_prelude) {
  const safeDur = Math.max(0.5, Number.isFinite(duration) ? duration : LOGO_PRELUDE_BASE_DURATION);
  return Number(Math.max(0, safeDur - 3.0).toFixed(3));
}

const _layoutCache = {};

/**
 * Геометрия заставки (мировые единицы). Платформа — в начале координат. Портал стоит далеко и выше,
 * его нормаль normal смотрит в измерение; ось портала проходит через центр платформы, поэтому сквозь
 * прорыв она видна вдали. right / up / normal — базис плоскости портала (локальные x, y, h).
 * paths — траектории звёзд и сканеров в локальных координатах портала (сегменты: квадратичная Безье / линия).
 */
export function getLogoPreludeLayout(isMobile = false) {
  const key = isMobile ? 'mobile' : 'desktop';
  if (_layoutCache[key]) return _layoutCache[key];

  const center = { x: 0, y: 34, z: 92 };
  const target = { x: 0, y: 3.5, z: -0.5 };
  let dx = target.x - center.x;
  let dy = target.y - center.y;
  let dz = target.z - center.z;
  const axisLen = Math.hypot(dx, dy, dz);
  dx /= axisLen; dy /= axisLen; dz /= axisLen;
  // right = d × Y, up = right × d: правая и верхняя стороны кадра камеры, смотрящей вдоль оси на платформу
  let rx = -dz;
  let rz = dx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl; rz /= rl;
  const ux = -rz * dy;
  const uy = rz * dx - rx * dz;
  const uz = rx * dy;

  const W = isMobile ? 7.5 : 14.0;
  const H = isMobile ? 11.0 : 8.5;
  const hoverDist = isMobile ? 30 : 24;
  const paths = [
    // Звезда 1: проносится перед камерой слева направо и режет верхнюю линию
    [
      { u0: 0.0, u1: 0.3, p0: [-3.4 * W, 1.6 * H, 8], q: [-1.7 * W, H, 0.3], p1: [-W, H, 0.3] },
      { u0: 0.3, u1: 0.72, p0: [-W, H, 0.3], p1: [W, H, 0.3] },
      { u0: 0.72, u1: 1.0, p0: [W, H, 0.3], q: [1.7 * W, H, 0.3], p1: [3.2 * W, 1.5 * H, 6] },
    ],
    // Звезда 2: выходит снизу и режет нижнюю линию справа налево, как ножом
    [
      { u0: 0.0, u1: 0.3, p0: [1.9 * W, -3.5 * H, 6], q: [1.6 * W, -H, 0.3], p1: [W, -H, 0.3] },
      { u0: 0.3, u1: 0.8, p0: [W, -H, 0.3], p1: [-W, -H, 0.3] },
      { u0: 0.8, u1: 1.0, p0: [-W, -H, 0.3], q: [-1.6 * W, -H, 0.3], p1: [-2.2 * W, -1.6 * H, 3] },
    ],
    // Сканер слева: стартует из-за камеры, режет левую линию сверху вниз
    [
      { u0: 0.0, u1: 0.45, p0: [-0.35 * W, -0.25 * H, hoverDist + 6], q: [-1.3 * W, 1.6 * H, 2], p1: [-W, H, 0.3] },
      { u0: 0.45, u1: 0.92, p0: [-W, H, 0.3], p1: [-W, -H, 0.3] },
      { u0: 0.92, u1: 1.0, p0: [-W, -H, 0.3], q: [-W, -1.3 * H, 0.3], p1: [-1.1 * W, -1.6 * H, 2] },
    ],
    // Сканер справа: зеркально
    [
      { u0: 0.0, u1: 0.45, p0: [0.35 * W, -0.25 * H, hoverDist + 6], q: [1.3 * W, 1.6 * H, 2], p1: [W, H, 0.3] },
      { u0: 0.45, u1: 0.92, p0: [W, H, 0.3], p1: [W, -H, 0.3] },
      { u0: 0.92, u1: 1.0, p0: [W, -H, 0.3], q: [W, -1.3 * H, 0.3], p1: [1.1 * W, -1.6 * H, 2] },
    ],
  ];

  const layout = Object.freeze({
    center,
    target,
    normal: { x: -dx, y: -dy, z: -dz },
    right: { x: rx, y: 0, z: rz },
    up: { x: ux, y: uy, z: uz },
    axisLen,
    halfW: W,
    halfH: H,
    flapW: isMobile ? 1.6 : 2.4,
    startDist: isMobile ? 82 : 70,
    hoverDist,
    stopDist: isMobile ? 30 : 24,
    logoWidth: 1.8 * W,
    logoOffset: 0.6,
    skyRadius: 170, // вся капсула измерения в пределах far = 380 камеры
    fov: isMobile ? 58 : 50,
    fovLogo: isMobile ? 34 : 21,
    paths,
  });
  _layoutCache[key] = layout;
  return layout;
}

function evalCometPath(path, u, o) {
  let seg = path[path.length - 1];
  for (let i = 0; i < path.length; i++) {
    if (u <= path[i].u1) { seg = path[i]; break; }
  }
  const s = preludeClamp01((u - seg.u0) / (seg.u1 - seg.u0));
  if (seg.q) {
    const a = (1 - s) * (1 - s);
    const m = 2 * (1 - s) * s;
    const c = s * s;
    o[0] = a * seg.p0[0] + m * seg.q[0] + c * seg.p1[0];
    o[1] = a * seg.p0[1] + m * seg.q[1] + c * seg.p1[1];
    o[2] = a * seg.p0[2] + m * seg.q[2] + c * seg.p1[2];
  } else {
    o[0] = seg.p0[0] + (seg.p1[0] - seg.p0[0]) * s;
    o[1] = seg.p0[1] + (seg.p1[1] - seg.p0[1]) * s;
    o[2] = seg.p0[2] + (seg.p1[2] - seg.p0[2]) * s;
  }
  return o;
}

const _cA = [0, 0, 0];
const _cB = [0, 0, 0];

/** Голова кометы/сканера в локальных координатах портала + направление полёта (для хвоста). */
function writeComet(comet, path, u) {
  if (u < 0) {
    comet.alpha = 0;
    return;
  }
  evalCometPath(path, u, _cA);
  evalCometPath(path, Math.max(0, u - 0.015), _cB);
  let vx = _cA[0] - _cB[0];
  let vy = _cA[1] - _cB[1];
  let vh = _cA[2] - _cB[2];
  const vl = Math.hypot(vx, vy, vh);
  if (vl < 1e-6) { vx = 1; vy = 0; vh = 0; } else { vx /= vl; vy /= vl; vh /= vl; }
  comet.x = _cA[0];
  comet.y = _cA[1];
  comet.h = _cA[2];
  comet.dx = vx;
  comet.dy = vy;
  comet.dh = vh;
  comet.alpha = preludeSmooth(u / 0.08) * (1 - preludeSmooth((u - 0.9) / 0.1));
}

function createPreludeComets() {
  return [0, 1, 2, 3].map(() => ({ x: 0, y: 0, h: 0, dx: 1, dy: 0, dh: 0, alpha: 0 }));
}

function computeLogoPreludeBeats(stageTimer, duration) {
  const safeDur = Math.max(0.5, Number.isFinite(duration) ? duration : LOGO_PRELUDE_BASE_DURATION);
  const t = Math.min(safeDur, Math.max(0, Number.isFinite(stageTimer) ? stageTimer : 0));
  const k = safeDur / LOGO_PRELUDE_BASE_DURATION;
  const T = LOGO_PRELUDE_TIMING;
  const b = _preludeBeats;

  const veilDur = T.veilDur * k;
  b.veil = t < veilDur ? Math.pow(1 - t / veilDur, 1.5) : 0;

  // Звёзды и сканеры: линейная фаза полёта, разрез тянется ровно за головой (по участку пути вдоль линии)
  b.star1 = preludeWindow(t, T.star1Start * k, T.star1Dur * k);
  b.star2 = preludeWindow(t, T.star2Start * k, T.star2Dur * k);
  b.scanL = preludeWindow(t, T.scanStart * k, T.scanDur * k);
  b.scanR = b.scanL;
  b.cutTop = preludeClamp01(((t - T.star1Start * k) / (T.star1Dur * k) - 0.3) / 0.42);
  b.cutBottom = preludeClamp01(((t - T.star2Start * k) / (T.star2Dur * k) - 0.3) / 0.5);
  b.cutLeft = preludeClamp01(((t - T.scanStart * k) / (T.scanDur * k) - 0.45) / 0.47);
  b.cutRight = b.cutLeft;

  b.approach = preludeSmoother((t - T.approachStart * k) / (T.approachDur * k));
  // Короткий толчок камеры от пролетевших мимо сканеров
  const shakeLin = preludeClamp01((t - T.scanStart * k) / ((T.scanDur + 0.5) * k));
  b.shake = shakeLin > 0 && shakeLin < 1 ? Math.sin(Math.PI * Math.min(1, shakeLin * 3)) * Math.pow(1 - shakeLin, 2) : 0;

  b.open = preludeSmooth((t - T.openStart * k) / (T.openDur * k));
  b.curl = preludeSmoother((t - T.curlStart * k) / (T.curlDur * k));
  // Недорезанная мембрана «дышит» между разрезами, пока прорыв не раскрылся
  b.breathe = preludeSmooth((t - T.approachStart * k) / (1.0 * k)) * (1 - b.open);
  b.rim = 1 - b.curl * 0.55;

  b.flight = preludeSmoother((t - T.flightStart * k) / (T.flightDur * k));
  b.turn = preludeSmoother((t - T.turnStart * k) / (T.turnDur * k));
  b.zoom = preludeSmoother((t - T.zoomStart * k) / (T.zoomDur * k));

  b.logoAlpha = preludeSmooth((t - T.logoInStart * k) / (T.logoInDur * k))
    * (1 - preludeSmooth((t - T.logoOutStart * k) / (T.logoOutDur * k)));
  b.letterGlow = Math.pow(preludeClamp01((t - T.glowStart * k) / (T.glowDur * k)), 2.2);

  // Ослепление: плавный рост, в самом конце резкий выход в золото-белый, удержание, затухание к концу стадии
  const riseS = T.flashRiseStart * k;
  const peakS = T.flashPeakStart * k;
  const peakE = T.flashPeakEnd * k;
  if (t < riseS) b.flash = 0;
  else if (t < peakS) b.flash = Math.pow((t - riseS) / (peakS - riseS), 3.2);
  else if (t < peakE) b.flash = 1;
  else b.flash = t >= safeDur ? 0 : 1 - preludeSmooth((t - peakE) / Math.max(0.05, safeDur - peakE));

  b.blend = preludeSmoother((t - T.blendStart * k) / ((T.blendEnd - T.blendStart) * k));
  b.peakEnd = peakE;
  return b;
}

/**
 * Чистая математика заставки «Разрыв измерения SECUDEX» перед стартовым облётом куба и сфер.
 * - Камера: стоит → кинематографичный подъезд к разрезам → замирает → пролёт по оси портала к платформе →
 *   остановка → плавный разворот (рысканье 180° + тангаж) к порталу. Up всегда мировой Y — без крена.
 * - Под белым пиком ослепления камера переходит на дугу облёта и приходит ровно в стартовую позу INTRO;
 *   дуга продолжена назад во времени с той же скоростью, что у облёта, — стык без рывка.
 * - audio.mp3 запускается за 3 с до конца (shouldTriggerAudio, audioStartSec).
 */
export function getLogoPreludeState(
  stageTimer,
  isMobile = false,
  duration = STAGE_DURATIONS.logo_prelude,
  out = {}
) {
  const safeDur = Math.max(0.5, Number.isFinite(duration) ? duration : STAGE_DURATIONS.logo_prelude);
  const t = Math.min(safeDur, Math.max(0, Number.isFinite(stageTimer) ? stageTimer : 0));
  const k = safeDur / LOGO_PRELUDE_BASE_DURATION;
  const b = computeLogoPreludeBeats(t, safeDur);
  const L = getLogoPreludeLayout(isMobile);
  const audioStartSec = getLogoPreludeAudioStartSec(safeDur);
  const C = L.center;
  const N = L.normal;

  // Поза A — ось портала: s > 0 — в измерении, s < 0 — по другую сторону, у платформы
  const flightLen = L.hoverDist + L.axisLen - L.stopDist;
  const s = L.startDist - (L.startDist - L.hoverDist) * b.approach - flightLen * b.flight;
  const shakeAmp = 0.07 * b.shake;
  const shX = Math.sin(t * 53.0) * shakeAmp;
  const shY = Math.cos(t * 41.0) * shakeAmp;
  const aX = C.x + N.x * s + L.right.x * shX + L.up.x * shY;
  const aY = C.y + N.y * s + L.up.y * shY;
  const aZ = C.z + N.z * s + L.right.z * shX + L.up.z * shY;

  // Взгляд: вдоль оси на платформу (в начале чуть ниже оси — портал «вдали и выше» в кадре),
  // затем разворот к порталу: азимут +180°, тангаж зеркально вверх
  const az0 = Math.atan2(-N.x, -N.z);
  const p0 = Math.asin(-N.y);
  const az = az0 - Math.PI * b.turn;
  const pitch = p0 - 0.16 * (1 - b.approach) * (1 - b.flight) + (-2 * p0) * b.turn;
  const afX = Math.cos(pitch) * Math.sin(az);
  const afY = Math.sin(pitch);
  const afZ = Math.cos(pitch) * Math.cos(az);
  const aDist = 10;
  const aFov = L.fov + 6 * Math.sin(Math.PI * b.flight) + (L.fovLogo - L.fov) * b.zoom;

  // Поза B — дуга облёта INTRO (в t = duration ровно его стартовая поза)
  const startRad = isMobile ? 16.8 : 14.4;
  const endRad = isMobile ? 14.0 : 12.0;
  const back = safeDur - t;
  const ang = INTRO_START_ANGLE - INTRO_OMEGA * back;
  const rad = startRad + ((startRad - endRad) / INTRO_SPIN_SEC) * back;
  const bX = Math.sin(ang) * rad;
  const bY = 13.4 + (4.8 / INTRO_SPIN_SEC) * back;
  const bZ = Math.cos(ang) * rad;
  const bLookY = 3.45 + (0.65 / INTRO_SPIN_SEC) * back;
  const bLookZ = -0.2;
  const bDist = Math.hypot(bX, bLookY - bY, bLookZ - bZ) || 1;
  const bfX = -bX / bDist;
  const bfY = (bLookY - bY) / bDist;
  const bfZ = (bLookZ - bZ) / bDist;

  const w = b.blend;
  out.camX = aX + (bX - aX) * w;
  out.camY = aY + (bY - aY) * w;
  out.camZ = aZ + (bZ - aZ) * w;
  if (w >= 1) {
    out.lookX = 0;
    out.lookY = bLookY;
    out.lookZ = bLookZ;
  } else {
    let fX = afX + (bfX - afX) * w;
    let fY = afY + (bfY - afY) * w;
    let fZ = afZ + (bfZ - afZ) * w;
    const fLen = Math.hypot(fX, fY, fZ) || 1;
    fX /= fLen; fY /= fLen; fZ /= fLen;
    const dist = aDist + (bDist - aDist) * w;
    out.lookX = out.camX + fX * dist;
    out.lookY = out.camY + fY * dist;
    out.lookZ = out.camZ + fZ * dist;
  }
  out.upX = 0;
  out.upY = 1;
  out.upZ = 0;
  out.fov = aFov + (48 - aFov) * w;
  out.warpBoost = 0.12 * Math.sin(Math.PI * b.flight);

  // Камера в локальных координатах портала (x — right, y — up, h — normal): h > 0 — измерение
  const rX = out.camX - C.x;
  const rY = out.camY - C.y;
  const rZ = out.camZ - C.z;
  out.camLocalX = rX * L.right.x + rZ * L.right.z;
  out.camLocalY = rX * L.up.x + rY * L.up.y + rZ * L.up.z;
  out.camSide = rX * N.x + rY * N.y + rZ * N.z;

  if (!out.comets) out.comets = createPreludeComets();
  writeComet(out.comets[0], L.paths[0], b.star1);
  writeComet(out.comets[1], L.paths[1], b.star2);
  writeComet(out.comets[2], L.paths[2], b.scanL);
  writeComet(out.comets[3], L.paths[3], b.scanR);
  let cometA = 0;
  for (let i = 0; i < 4; i++) cometA = Math.max(cometA, out.comets[i].alpha);

  out.progress = t / safeDur;
  out.darkAlpha = b.veil;
  out.sceneObjectsVisible = true;
  out.contour = preludeSmooth((t - 0.5 * k) / (1.4 * k)) * (1 - b.open);
  out.cutTop = b.cutTop;
  out.cutBottom = b.cutBottom;
  out.cutLeft = b.cutLeft;
  out.cutRight = b.cutRight;
  out.breathe = b.breathe;
  out.open = b.open;
  out.curl = b.curl;
  out.rim = b.rim;
  out.logoAlpha = b.logoAlpha;
  out.letterGlow = b.letterGlow;
  out.flash = b.flash;
  out.bloomBoost = Math.max(cometA * 0.3, b.letterGlow * 0.9, b.flash);
  // Туман основной сцены разрежается с дальностью камеры, чтобы платформа читалась издалека сквозь прорыв
  const camDist = Math.hypot(out.camX, out.camY, out.camZ);
  out.fogScale = w >= 1 ? 1 : Math.min(1, Math.max(0.08, 20 / Math.max(1, camDist)));
  out.portalVisible = t < b.peakEnd;
  out.shouldTriggerAudio = t >= audioStartSec;
  out.audioStartSec = audioStartSec;
  return out;
}

export function getContractDropState(progress, startY = 5.25, targetY = 0.1, out = {
  posY: 0.1,
  scale: 0.04,
  spinY: 0,
  beamOpacity: 0,
  capsuleOpacity: 0,
  contractReveal: 0,
}) {
  const p = Math.min(1, Math.max(0, progress));
  if (p < 0.46) {
    const u = p / 0.46;
    const smooth = u * u * (3 - 2 * u);
    out.posY = targetY;
    out.scale = 0.04 + smooth * 0.04;
    out.spinY = smooth * Math.PI * 0.5;
    out.beamOpacity = Math.sin(u * Math.PI * 0.85) * 0.85;
    out.capsuleOpacity = Math.min(1, u * 1.45);
    out.contractReveal = 0;
  } else {
    const u = (p - 0.46) / 0.54;
    const ease = 1 - Math.pow(1 - u, 3);
    out.posY = targetY;
    out.scale = 0.08 + ease * 0.92;
    out.spinY = (1 - ease) * Math.PI * 0.5;
    out.beamOpacity = Math.max(0, (1 - u * 1.65) * 0.65);
    out.capsuleOpacity = Math.max(0, 1 - u * 2.1);
    out.contractReveal = ease;
  }
  return out;
}

export function getBriefProjectionState(progress, isMobileOrOut = false, maybeOut) {
  const isMobile = typeof isMobileOrOut === 'boolean' ? isMobileOrOut : false;
  const out = (typeof isMobileOrOut === 'object' && isMobileOrOut !== null)
    ? isMobileOrOut
    : (maybeOut || {
      frameAlpha: 0,
      rayOpacity: 0,
      posX: isMobile ? 0.36 : 1.75,
      posY: isMobile ? 1.45 : 1.05,
      posZ: 0.9,
      scale: 0.45,
      lines: [
        { alpha: 0, slideY: -18 },
        { alpha: 0, slideY: -18 },
        { alpha: 0, slideY: -18 },
      ],
    });

  const p = Math.min(1, Math.max(0, progress));
  const fadeOut = p > 0.90 ? Math.max(0, 1 - (p - 0.90) / 0.10) : 1;
  const frameIn = Math.min(1, p / 0.14);
  const approachT = Math.min(1, p / 0.36);
  const approachEase = 1 - Math.pow(1 - approachT, 3);

  out.frameAlpha = frameIn * fadeOut;
  out.rayOpacity = Math.min(1, p / 0.12) * fadeOut;

  const startX = isMobile ? 1.95 : 2.95;
  const targetX = isMobile ? 0.25 : 2.35;
  const startY = isMobile ? 2.40 : 1.85;
  const targetY = isMobile ? 0.15 : 0.25;
  const startZ = 0.95;
  const targetZ = isMobile ? 9.1 : 8.0;

  out.posX = startX + (targetX - startX) * approachEase;
  out.posY = startY + (targetY - startY) * approachEase;
  out.posZ = startZ + (targetZ - startZ) * approachEase;
  out.scale = 0.42 + approachEase * 0.58;

  const starts = [0.10, 0.34, 0.58];
  const spans = [0.18, 0.18, 0.18];
  for (let i = 0; i < 3; i++) {
    const t = Math.min(1, Math.max(0, (p - starts[i]) / spans[i]));
    const ease = 1 - Math.pow(1 - t, 3);
    out.lines[i].alpha = ease * fadeOut;
    out.lines[i].slideY = ease >= 1 ? 0 : (1 - ease) * -22;
  }
  return out;
}

export function getPolarAscentCameraState(progress, isMobile = false, out = {
  camY: 11.4,
  camZ: 17.0,
  lookY: 14.9,
  lookZ: -1.3,
  beamHeadY: 29.4,
  forwardBeamProgress: 0,
  windowReveal: 0,
}) {
  const p = Math.min(1, Math.max(0, progress));
  const climbEase = p < 0.85
    ? Math.pow(p / 0.85, 1.55) * 0.88
    : 0.88 + ((p - 0.85) / 0.15) * 0.12;
  const startY = 11.4;
  const topY = 138.0;
  const y = startY + climbEase * (topY - startY);
  const frontZ = isMobile ? 22.0 : 17.0;

  const lookPanT = p <= 0.32 ? 0 : Math.min(1, (p - 0.32) / 0.68);
  const lookEase = lookPanT * lookPanT * (3 - 2 * lookPanT);
  const baseLookY = Math.min(topY, y + 3.5);

  out.camY = y;
  out.camZ = frontZ;
  out.lookY = baseLookY + (topY - baseLookY) * lookEase;
  out.lookZ = -1.3 + (-142.0 - (-1.3)) * lookEase;
  out.beamHeadY = Math.min(topY + 4, y + 18.0 * (1 - p * 0.62));
  out.forwardBeamProgress = p <= 0.44 ? 0 : Math.min(1, (p - 0.44) / 0.52);
  out.windowReveal = p <= 0.10 ? 0.16 : Math.min(1, 0.16 + ((p - 0.10) / 0.80) * 0.84);
  return out;
}

export function computeDataStreamPoint(
  radius,
  baseTheta,
  basePhi,
  baseScale,
  streamPhase,
  index,
  out = { x: 0, y: 0, z: 0 },
) {
  const layer = index % 3;
  const dir = layer === 1 ? -1 : 1;
  const azSpeed = (0.55 + layer * 0.32) * dir;
  const phase = index * 0.47;
  const phi = basePhi + streamPhase * azSpeed + Math.sin(streamPhase * 0.85 + phase) * 0.24;
  const thetaRaw = baseTheta + Math.sin(streamPhase * (1.2 + layer * 0.28) + phase) * 0.16;
  const theta = Math.min(Math.PI - 0.24, Math.max(0.24, thetaRaw));
  const rPulse = 1 + Math.sin(streamPhase * 2.2 + phase * 1.4) * 0.055;
  const dr = radius * baseScale * rPulse;
  const sinT = Math.sin(theta);

  out.x = dr * sinT * Math.cos(phi);
  out.y = dr * Math.cos(theta);
  out.z = dr * sinT * Math.sin(phi);
  return out;
}

export function computeCinemaOptics(stage, camDistance, isWarpActive = false, outOrProfile = {
  focus: 17.6,
  aperture: 0,
  bloomStrength: 0.14,
  chromaAmount: 0,
  anamorphicAmount: 0,
}, maybeProfile = null) {
  const isProfileObj = outOrProfile && 'tier' in outOrProfile;
  const profile = isProfileObj ? outOrProfile : maybeProfile;
  const out = isProfileObj ? {
    focus: 17.6,
    aperture: 0,
    bloomStrength: 0.14,
    chromaAmount: 0,
    anamorphicAmount: 0,
  } : outOrProfile;

  const safeDist = Number.isFinite(camDistance) ? camDistance : 17.6;
  out.focus = Math.min(160, Math.max(3.5, safeDist));

  // Полностью отключаем DOF, чтобы все сцены (включая окно юриста и договор) оставались кристально резкими
  out.aperture = 0;

  let baseBloom = 0.13;
  if (stage === STAGES.POWERDOWN) {
    baseBloom = 0.08;
  } else if (stage === STAGES.ANALYSIS || stage === STAGES.VERDICT || stage === STAGES.BEAM_ASCENT) {
    baseBloom = 0.20;
  } else if (stage === STAGES.CONTRACT_DROP || stage === STAGES.CONTRACT_BRIEF || stage === STAGES.SCAN || stage === STAGES.TRANSFER) {
    baseBloom = 0.14;
  }

  // Заставка: раскалённые разрезы, сканеры, накал букв и ослепление усиливают bloom и оптику (out.preludeBoost 0..1)
  const preludeBoost = stage === STAGES.LOGO_PRELUDE ? Math.min(1, Math.max(0, out.preludeBoost || 0)) : 0;
  if (preludeBoost > 0) baseBloom = Math.max(baseBloom, 0.16) + preludeBoost * 0.55;
  const bloomScale = profile?.bloomStrengthScale ?? 1.0;
  out.bloomStrength = Number((baseBloom * bloomScale).toFixed(3));
  out.chromaAmount = isWarpActive ? 0.0011 : (stage === STAGES.VERDICT || stage === STAGES.BEAM_ASCENT ? 0.00028 : preludeBoost * 0.0008);

  const allowAnamorphic = profile?.anamorphicStreak ?? false;
  if (!allowAnamorphic) {
    out.anamorphicAmount = 0;
  } else if (stage === STAGES.VERDICT || stage === STAGES.BEAM_ASCENT || stage === STAGES.WINDOW_RUSH) {
    out.anamorphicAmount = 0.34;
  } else if (stage === STAGES.ANALYSIS || stage === STAGES.TRANSFER || stage === STAGES.CONTRACT_BRIEF) {
    out.anamorphicAmount = 0.22;
  } else if (stage === STAGES.LOGO_PRELUDE) {
    out.anamorphicAmount = 0.12 + preludeBoost * 0.4;
  } else {
    out.anamorphicAmount = 0.12;
  }
  return out;
}

export function getTransferRiskCardState(progress, cardIndex, totalCards = 5, out = {
  visible: false,
  curveT: 0,
  scale: 0.3,
  opacity: 0,
  absorbPulse: 0,
}) {
  const p = Math.min(1, Math.max(0, progress));
  const staggerSpan = 0.42;
  const flightDur = 0.52;
  const start = (cardIndex / Math.max(1, totalCards - 1)) * staggerSpan;
  const local = (p - start) / flightDur;

  if (local <= 0 || local >= 1) {
    out.visible = false;
    out.curveT = local >= 1 ? 1 : 0;
    out.scale = local >= 1 ? 0.18 : 0.3;
    out.opacity = 0;
    out.absorbPulse = (local >= 0.88 && local <= 1.15) ? Math.sin(Math.min(1, (local - 0.88) / 0.27) * Math.PI) : 0;
    return out;
  }

  const ease = local * local * (3 - 2 * local);
  const fadeIn = Math.min(1, local / 0.18);
  const fadeOut = local > 0.78 ? Math.max(0, 1 - (local - 0.78) / 0.22) : 1;

  out.visible = true;
  out.curveT = ease;
  out.scale = 0.48 + Math.sin(ease * Math.PI) * 0.76;
  out.opacity = fadeIn * fadeOut;
  out.absorbPulse = local >= 0.82 ? Math.sin(((local - 0.82) / 0.18) * Math.PI) : 0;
  return out;
}

export function getPagePairIndices(pageIndex, totalPages = CONTRACT_PAGES.length) {
  const clamped = Math.min(Math.max(0, pageIndex), totalPages - 1);
  const hasNext = clamped < totalPages - 1;
  return {
    currentIdx: clamped,
    nextIdx: hasNext ? clamped + 1 : clamped,
    hasNext,
  };
}

export function getStorageTelemetry(pagesStored, pullProgress = 0, pages = CONTRACT_PAGES) {
  const total = pages.length || 5;
  const baseStored = Math.min(total, Math.max(0, pagesStored));
  const fractional = Math.min(1, Math.max(0, pullProgress));
  const rawFraction = Math.min(1, (baseStored + fractional) / total);
  const chargePct = Math.round(rawFraction * 100);

  let riskAccum = 0;
  for (let i = 0; i < baseStored; i++) {
    riskAccum += pages[i]?.riskWeight ?? 0.16;
  }
  if (fractional > 0 && baseStored < total) {
    riskAccum += (pages[baseStored]?.riskWeight ?? 0.16) * fractional;
  }

  const indexCoeff = Number((rawFraction * 1.25).toFixed(2));
  const riskCoeff = Number(Math.min(0.99, riskAccum).toFixed(2));
  const flowMbps = fractional > 0.02 ? Math.round(420 + fractional * 540) : (baseStored > 0 ? 128 : 0);

  return {
    chargePct,
    rawFraction,
    storedCount: baseStored,
    totalCount: total,
    indexCoeff,
    riskCoeff,
    flowMbps,
    statusLabel: chargePct >= 100 ? 'АНАЛИЗ 100% // ГОТОВ' : (fractional > 0.02 ? 'СКАН И ОЦЕНКА...' : (baseStored > 0 ? 'БУФЕР АНАЛИЗА' : 'ОЖИДАНИЕ')),
  };
}

export function getRulerStepStates(currentStage, pageIndex = 0, threatsExtracted = 0, pages = CONTRACT_PAGES) {
  const activeStepIdx = RULER_STEP_DEFINITIONS.findIndex(step => step.stages.includes(currentStage));
  const safeActiveIdx = activeStepIdx === -1 ? 0 : activeStepIdx;

  return RULER_STEP_DEFINITIONS.map((step, idx) => {
    const status = idx < safeActiveIdx ? 'done' : (idx === safeActiveIdx ? 'active' : 'upcoming');
    const detailLines = [step.baseSummary];

    if (step.id === 'delivery' && (status === 'active' || status === 'done')) {
      detailLines.push('Реквизиты: Договор купли-продажи № 238 • 25.12.2026г • фин. гарантия 650 000 ₽.');
    } else if (step.id === 'scan') {
      const pct = Math.round((Math.min(pages.length, threatsExtracted) / pages.length) * 100);
      if (status === 'active') {
        const cur = pages[Math.min(pages.length - 1, pageIndex)];
        detailLines.push(`Сейчас: лист ${Math.min(pages.length, pageIndex + 1)}/${pages.length} (${cur.riskCode} — ${cur.severity}). Шкала анализа: ${pct}%.`);
      } else if (status === 'done') {
        detailLines.push(`Выполнено: извлечено ${pages.length}/${pages.length} рисков поставки, шкала анализа заполнена на 100%.`);
      }
      if (threatsExtracted > 0) {
        const found = pages.slice(0, threatsExtracted).map(p => `${p.riskCode}: ${p.riskText}`);
        detailLines.push(`Выявлено: ${found.join(' • ')}`);
      }
    } else if (step.id === 'verdict' && (status === 'active' || status === 'done')) {
      detailLines.push('Итоговый индекс угрозы: 84% (критический риск удержания финансовой гарантии 650 000 ₽).');
    }

    return {
      id: step.id,
      num: step.num,
      shortLabel: step.shortLabel,
      title: step.title,
      status,
      statusBadge: status === 'done' ? 'Пройдено' : (status === 'active' ? 'Сейчас' : 'Ожидает'),
      jumpStage: step.stages[0],
      detailLines,
    };
  });
}

function hermite(p0, m0, p1, m1, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p0
    + (t3 - 2 * t2 + t) * m0
    + (-2 * t3 + 3 * t2) * p1
    + (t3 - t2) * m1;
}

export function getContinuousPolarRelayState(stage, stageTimer, isMobile = false, out = {
  camY: 11.4,
  camZ: 17.0,
  lookY: 14.9,
  lookZ: -1.3,
  fov: 48,
  relayProgress: 0,
}) {
  const dAscent = STAGE_DURATIONS.beam_ascent;
  const dFocus = STAGE_DURATIONS.window_focus;
  const dRush = STAGE_DURATIONS.window_rush;
  const totalDur = dAscent + dFocus + dRush;

  let elapsed = 0;
  if (stage === STAGES.BEAM_ASCENT) {
    elapsed = Math.min(dAscent, Math.max(0, stageTimer));
  } else if (stage === STAGES.WINDOW_FOCUS) {
    elapsed = dAscent + Math.min(dFocus, Math.max(0, stageTimer));
  } else if (stage === STAGES.WINDOW_RUSH) {
    elapsed = dAscent + dFocus + Math.min(dRush, Math.max(0, stageTimer));
  }

  const frontZ = isMobile ? 22.0 : 17.0;
  const focusZ = frontZ - 5.0;
  const baseFov = isMobile ? 56 : 48;

  const t1 = dAscent / totalDur;
  const t2 = (dAscent + dFocus) / totalDur;
  const u = Math.min(1, Math.max(0, elapsed / totalDur));
  out.relayProgress = u;

  if (u <= t1) {
    const s = u / t1;
    out.camY = hermite(11.4, 24.0, 138.0, 4.0, s);
    out.camZ = hermite(frontZ, 0.0, frontZ - 1.4, -3.6, s);
    const lookPan = s <= 0.30 ? 0 : (s - 0.30) / 0.70;
    const lookSmooth = lookPan * lookPan * (3 - 2 * lookPan);
    const baseLookY = Math.min(138.0, out.camY + 3.5);
    out.lookY = baseLookY + (138.0 - baseLookY) * lookSmooth;
    out.lookZ = hermite(-1.3, 0.0, -142.0, 0.0, lookSmooth);
    out.fov = baseFov;
  } else if (u <= t2) {
    const s = (u - t1) / (t2 - t1);
    const k = (t2 - t1) / t1;
    const kNext = (1 - t2) / (t2 - t1);
    out.camY = hermite(138.0, 4.0 * k, 138.0, 0.0, s);
    out.camZ = hermite(frontZ - 1.4, -3.6 * k, focusZ, -18.0 / Math.max(0.2, kNext), s);
    out.lookY = 138.0;
    out.lookZ = -142.0;
    out.fov = hermite(baseFov, 0.0, baseFov + 4.0, 12.0 / Math.max(0.2, kNext), s);
  } else {
    const s = (u - t2) / (1 - t2);
    out.camY = 138.0;
    out.camZ = hermite(focusZ, -18.0, -126.0, -210.0, s);
    out.lookY = 138.0;
    out.lookZ = -142.0;
    out.fov = hermite(baseFov + 4.0, 12.0, baseFov + 38.0, 44.0, s);
  }

  return out;
}

export function getRiskProjectionCameraState(pullP, isMobile = false, out = {
  camX: 0,
  camY: 0.25,
  camZ: 16.4,
  lookX: 0,
  lookY: 2.45,
  lookZ: -0.2,
  focusWeight: 0,
  projAlpha: 0,
  projScale: 0.85,
  projY: 0.20,
  projZ: CUBE_HALF + 0.34,
}) {
  const p = Math.min(1, Math.max(0, pullP));
  const baseZ = isMobile ? 20.6 : 16.4;
  const closeZ = isMobile ? 9.55 : 5.65;
  const projRestZ = CUBE_HALF + 0.34;
  const projRestY = 0.20;

  let focusWeight = 0;
  if (p > 0 && p < 0.22) {
    const tIn = p / 0.22;
    focusWeight = tIn * tIn * tIn * (tIn * (tIn * 6 - 15) + 10);
  } else if (p >= 0.22 && p <= 0.68) {
    focusWeight = 1;
  } else if (p > 0.68 && p < 1) {
    const tOut = (p - 0.68) / 0.32;
    const easeOut = tOut * tOut * tOut * (tOut * (tOut * 6 - 15) + 10);
    focusWeight = 1 - easeOut;
  }

  const rawIn = p <= 0 ? 0 : Math.min(1, p / 0.14);
  const fadeIn = rawIn * rawIn * (3 - 2 * rawIn);
  const rawOut = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.24) : 1;
  const fadeOut = rawOut * rawOut * (3 - 2 * rawOut);

  out.focusWeight = focusWeight;
  out.camX = 0;
  out.camY = 0.25 + (0.24 - 0.25) * focusWeight;
  out.camZ = baseZ + (closeZ - baseZ) * focusWeight;
  out.lookX = 0;
  out.lookY = 2.45 + (projRestY - 2.45) * focusWeight;
  out.lookZ = -0.2 + (projRestZ - (-0.2)) * focusWeight;

  out.projAlpha = fadeIn * fadeOut;
  out.projScale = 0.84 + fadeIn * 0.18 - (1 - fadeOut) * 0.44;
  out.projY = projRestY - (1 - fadeOut) * 0.50;
  out.projZ = CUBE_HALF + 0.18 + fadeIn * 0.16;
  return out;
}

export function computeSpaceFlightMotion(camVelLocal, prevSmoothVel, dt, rushBoost = 0, out = {
  vx: 0,
  vy: 0,
  vz: 0,
  speed: 0,
  opacity: 0,
  stretch: 1,
}) {
  const safeDt = Math.min(0.1, Math.max(0.001, dt));
  const smoothAlpha = 1 - Math.exp(-12.0 * safeDt);

  // Ограничиваем разовый скачок скорости, чтобы резкие переходы не давали артефактов
  const rawVx = Math.max(-90, Math.min(90, camVelLocal?.x || 0));
  const rawVy = Math.max(-90, Math.min(90, camVelLocal?.y || 0));
  const rawVz = Math.max(-140, Math.min(140, camVelLocal?.z || 0));

  const svx = prevSmoothVel.x + (rawVx - prevSmoothVel.x) * smoothAlpha;
  const svy = prevSmoothVel.y + (rawVy - prevSmoothVel.y) * smoothAlpha;
  const svz = prevSmoothVel.z + (rawVz - prevSmoothVel.z) * smoothAlpha;

  const speed = Math.hypot(svx, svy, svz);
  const boost = Math.min(1, Math.max(0, rushBoost));
  const motionFactor = Math.min(1, Math.max(0, (speed - 3.2) / 26.0));
  const activeIntensity = Math.max(motionFactor, boost);

  // Звёзды в системе координат камеры движутся в сторону, противоположную вектору скорости камеры
  out.vx = -svx;
  out.vy = -svy;
  out.vz = -svz + (boost > 0.05 && Math.abs(svz) < 12 ? boost * 48.0 : 0);
  out.speed = speed;
  out.opacity = activeIntensity <= 0.02 ? 0 : Math.min(0.95, 0.18 + activeIntensity * 0.72);
  out.stretch = 0.055 + activeIntensity * 0.115 + boost * 0.08;
  return out;
}

export function getContractBalanceState(
  stage,
  pageIndex = 0,
  pullP = 0,
  threatsExtracted = 0,
  stageTimer = 0,
  pages = CONTRACT_PAGES,
  out = {
    mode: 'logo',
    logoScale: 1,
    logoSplit: 0,
    scalesReveal: 0,
    absorbProgress: 0,
    supplierPct: 50,
    clientPct: 50,
    tiltRad: 0,
    activeWeightsCount: 0,
  }
) {
  const totalPages = pages.length || 5;
  let totalRiskWeight = 0;
  for (let i = 0; i < totalPages; i++) {
    totalRiskWeight += pages[i]?.riskWeight ?? 0.16;
  }

  // В заставке-портале сцена видна через вырез, поэтому 3D-логотип над кубом стоит как в облёте (без скачка на стыке)
  if (
    stage === STAGES.LOGO_PRELUDE ||
    stage === STAGES.INTRO ||
    stage === STAGES.CONTRACT_DROP ||
    stage === STAGES.CONTRACT_BRIEF
  ) {
    out.mode = 'logo';
    out.logoScale = 1;
    out.logoSplit = 0;
    out.logoAssemble = 1;
    out.wordmarkReveal = 1;
    out.shimmerSweep = -1;
    out.haloPulse = 0;
    out.scalesReveal = 0;
    out.absorbProgress = 0;
    out.supplierPct = 50;
    out.clientPct = 50;
    out.tiltRad = 0;
    out.activeWeightsCount = 0;
    return out;
  }

  if (stage === STAGES.SCAN) {
    const safeTimer = Math.max(0, stageTimer);
    if (pageIndex === 0 && threatsExtracted === 0 && safeTimer < 1.35) {
      out.mode = 'transform_to_scales';
      out.logoScale = Math.max(0, 1 - safeTimer / 0.95);
      out.logoSplit = Math.min(1, safeTimer / 0.70);
      out.scalesReveal = Math.min(1, Math.max(0, (safeTimer - 0.18) / 0.95));
    } else {
      out.mode = 'scales';
      out.logoScale = 0;
      out.logoSplit = 0;
      out.scalesReveal = 1;
    }

    const clampedExtracted = Math.min(totalPages, Math.max(0, threatsExtracted));
    let accumRisk = 0;
    for (let i = 0; i < clampedExtracted; i++) {
      accumRisk += pages[i]?.riskWeight ?? 0.16;
    }

    const safePull = Math.min(1, Math.max(0, pullP));
    const clampedPage = Math.min(totalPages - 1, Math.max(0, pageIndex));
    if (safePull > 0.12 && clampedPage >= clampedExtracted) {
      const partial = Math.min(1, (safePull - 0.12) / 0.65);
      accumRisk += (pages[clampedPage]?.riskWeight ?? 0.16) * partial;
    }

    const normSkew = totalRiskWeight > 0 ? Math.min(1, Math.max(0, accumRisk / totalRiskWeight)) : 0;
    out.supplierPct = Math.round(50 + normSkew * 34);
    out.clientPct = 100 - out.supplierPct;
    out.tiltRad = normSkew * 0.34;
    out.activeWeightsCount = Math.min(
      totalPages,
      clampedExtracted + (safePull >= 0.45 && clampedPage >= clampedExtracted ? 1 : 0)
    );
    out.logoAssemble = 1;
    out.wordmarkReveal = 1;
    out.shimmerSweep = -1;
    out.haloPulse = 0;
    out.absorbProgress = 0;
    return out;
  }

  if (stage === STAGES.SCAN_PAUSED) {
    out.mode = 'scales';
    out.logoScale = 0;
    out.logoSplit = 0;
    out.logoAssemble = 1;
    out.wordmarkReveal = 1;
    out.shimmerSweep = -1;
    out.haloPulse = 0;
    out.scalesReveal = 1;
    out.absorbProgress = 0;
    out.supplierPct = 84;
    out.clientPct = 16;
    out.tiltRad = 0.34;
    out.activeWeightsCount = totalPages;
    return out;
  }

  if (stage === STAGES.TRANSFER) {
    const tp = Math.min(1, Math.max(0, stageTimer / STAGE_DURATIONS.transfer));
    out.absorbProgress = tp < 0.04 ? 0 : Math.min(1, (tp - 0.04) / 0.46);
    out.scalesReveal = tp >= 0.50 ? 0 : Math.max(0, 1 - Math.max(0, (tp - 0.36) / 0.14));

    const ex = tp < 0.42 ? 0 : Math.min(1, (tp - 0.42) / 0.46);
    const exEase = ex * ex * (3 - 2 * ex);
    out.logoScale = ex > 0 ? Math.max(0.02, exEase) : 0;
    out.logoSplit = ex > 0 ? Math.max(0, 1 - ex * 1.15) : 0;
    out.logoAssemble = ex > 0 ? exEase : 0;
    out.wordmarkReveal = ex > 0 ? Math.min(1, Math.max(0, (ex - 0.15) / 0.85)) : 0;
    out.shimmerSweep = ex > 0.25 && ex < 0.98 ? -1 + ((ex - 0.25) / 0.73) * 2.2 : -1;
    out.haloPulse = ex > 0.55 ? Math.sin(Math.min(1, (ex - 0.55) / 0.45) * Math.PI) * 0.65 : 0;

    out.mode = tp < 0.50 ? 'absorb_scales' : 'logo';
    out.supplierPct = 84;
    out.clientPct = 16;
    out.tiltRad = 0.34;
    out.activeWeightsCount = totalPages;
    return out;
  }

  out.mode = 'logo';
  out.logoScale = 1;
  out.logoSplit = 0;
  out.logoAssemble = 1;
  out.wordmarkReveal = 1;
  out.shimmerSweep = -1;
  out.haloPulse = 0;
  out.scalesReveal = 0;
  out.absorbProgress = 0;
  out.supplierPct = 84;
  out.clientPct = 16;
  out.tiltRad = 0;
  out.activeWeightsCount = 0;
  return out;
}

export function computeChamferOctagonProfile(width, height, depth, cornerChamfer = null, edgeBevel = null) {
  const safeW = Math.max(0.01, width);
  const safeH = Math.max(0.01, height);
  const safeD = Math.max(0.01, depth);

  const rawEdge = edgeBevel === null ? Math.min(safeW, safeH, safeD) * 0.10 : Math.max(0, edgeBevel);
  const edge = Math.min(rawEdge, safeW * 0.24, safeH * 0.34, safeD * 0.24);

  const innerHalfW = Math.max(0.002, safeW * 0.5 - edge);
  const innerHalfD = Math.max(0.002, safeD * 0.5 - edge);
  const rawCorner = cornerChamfer === null ? Math.min(safeW, safeD) * 0.16 : Math.max(0, cornerChamfer);
  const corner = Math.min(rawCorner, innerHalfW * 0.82, innerHalfD * 0.82);

  const coreDepth = Math.max(0.002, safeH - edge * 2);

  const points = corner > 0.0005
    ? [
        [-innerHalfW + corner, -innerHalfD],
        [innerHalfW - corner, -innerHalfD],
        [innerHalfW, -innerHalfD + corner],
        [innerHalfW, innerHalfD - corner],
        [innerHalfW - corner, innerHalfD],
        [-innerHalfW + corner, innerHalfD],
        [-innerHalfW, innerHalfD - corner],
        [-innerHalfW, -innerHalfD + corner],
      ]
    : [
        [-innerHalfW, -innerHalfD],
        [innerHalfW, -innerHalfD],
        [innerHalfW, innerHalfD],
        [-innerHalfW, innerHalfD],
      ];

  return {
    points,
    edge,
    corner,
    coreDepth,
    outerWidth: (innerHalfW + edge) * 2,
    outerHeight: coreDepth + edge * 2,
    outerDepth: (innerHalfD + edge) * 2,
  };
}


/**
 * Ограничивает смещение перетаскиваемой панели так, чтобы она оставалась в пределах допустимой области.
 * Чистая функция (покрыта тестами): bounds = { minX, maxX, minY, maxY } в локальных единицах корня меню.
 */
export function clampPanelOffset(x, y, bounds) {
  const b = bounds || { minX: -3, maxX: 3, minY: -1, maxY: 3 };
  return {
    x: Math.min(b.maxX, Math.max(b.minX, Number.isFinite(x) ? x : 0)),
    y: Math.min(b.maxY, Math.max(b.minY, Number.isFinite(y) ? y : 0)),
  };
}

/**
 * Прогресс растворения панели «песком на ветру»: 0 — панель цела, 1 — полностью рассеяна.
 * direction = +1 растворение, -1 сборка обратно. Плавное ускорение в начале и замедление в конце.
 */
export function stepDissolveProgress(progress, dt, direction, duration = 1.4) {
  const speed = 1 / Math.max(0.05, duration);
  const next = progress + direction * dt * speed;
  return Math.min(1, Math.max(0, next));
}

export function easeDissolve(p) {
  const x = Math.min(1, Math.max(0, p));
  return x * x * (3 - 2 * x);
}

/**
 * Число частиц песка: зависит от профиля устройства (слабые устройства получают меньше частиц, а не меньшее разрешение).
 */
export function getDissolveParticleCount(profile) {
  const count = profile?.dissolveParticles;
  if (Number.isFinite(count) && count > 0) return Math.round(count);
  return 1400;
}

/**
 * Размер canvas текстуры панели по её реальному размеру на экране: текст рисуется в физических пикселях
 * (CSS-пиксели × DPR), поэтому не мылится. Шаги по 256 px — canvas не пересоздаётся при малых изменениях.
 */
export function getCrispCanvasWidth(screenWidthCssPx, dpr = 1, minW = 1024, maxW = 2560) {
  const target = Math.max(1, screenWidthCssPx) * Math.max(1, dpr) * 1.25;
  const stepped = Math.ceil(target / 256) * 256;
  return Math.min(maxW, Math.max(minW, stepped));
}

/**
 * Сдвиг текстуры по V для полосы вертикального атласа (полосы нарисованы на canvas сверху вниз, texture.repeat.y = 1 / total).
 * Позволяет заранее нарисовать все карточки в одну текстуру и переключать их без перерисовки и повторной загрузки в видеопамять.
 */
export function getAtlasBandOffsetV(bandIndex, totalBands) {
  const total = Math.max(1, Math.floor(totalBands) || 1);
  const idx = Math.min(total - 1, Math.max(0, Math.floor(bandIndex) || 0));
  return (total - 1 - idx) / total;
}

/**
 * Можно ли учитывать очередное окно замера FPS в авто-страже качества.
 * windowTainted = в окно попал прогрев сцены или смена стадии/листа: такой разовый лаг не должен навсегда снижать качество.
 */
export function shouldSampleFpsGuard({ elapsedSec = 0, hidden = false, windowTainted = false, minElapsedSec = 1.2 } = {}) {
  return elapsedSec > minElapsedSec && !hidden && !windowTainted;
}

