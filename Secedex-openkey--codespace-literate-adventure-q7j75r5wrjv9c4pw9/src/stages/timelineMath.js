import { STAGES, STAGE_DURATIONS, RULER_STEP_DEFINITIONS, INTRO_TIME_SCALE } from '../config/stages.js';
import { CONTRACT_PAGES } from '../config/contractData.js';
import { CUBE_HALF, CAMERA_LIMITS, AGENT_SPECS, FLAGSHIP_POS } from '../config/constants.js';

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
      return 'Пролёт сквозь открытый портал к центру платформы SECUDEX';
    case STAGES.INTRO:
      return 'Нажмите «ЗАПУСТИТЬ АНАЛИЗ» для подачи договора поставки ИИ';
    case STAGES.CONTRACT_DROP:
      return 'Договор поставки № 238 фронтально выходит из тоннеля через главное окно и оцифровывается';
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

// Укороченная заставка «Пролёт в портал SECUDEX» (5.4 с):
// с первого кадра портал уже полностью раскрыт (рваные края загнуты внутрь, сквозь окно видна платформа
// SECUDEX и галактики). Камера кратко фиксирует этот кадр, пролетает сквозь портал к центру платформы
// и плавно без рывка переходит на стартовую дугу облёта INTRO.
// Все этапы до раскрытия (вуаль, звёзды, сканеры, подъезд, вырезание) и после полёта
// (разворот на 180°, логотип в портале, вспышка ослепления) удалены.
export const LOGO_PRELUDE_BASE_DURATION = 5.4;
export const LOGO_PRELUDE_TIMING = Object.freeze({
  holdDur: 0.35,         // краткая фиксация кадра открытого портала перед стартом полёта
  flightStart: 0.35,     // пролёт сквозь портал к центру платформы SECUDEX
  flightDur: 4.55,
  blendStart: 3.7,       // плавный переход с оси полёта на стартовую дугу облёта INTRO
  blendEnd: 5.4,
});

// Облёт INTRO при tIntro = 0 (introDirector.js): угол 1.25, радиус 14.4/16.8 → 12/14, высота 13.4 → 8.6
// за 2.55 * INTRO_TIME_SCALE с (облёт замедлен)
const INTRO_START_ANGLE = 1.25;
const INTRO_SPIN_SEC = 2.55 * INTRO_TIME_SCALE;
const INTRO_OMEGA = (0.75 * Math.PI * 3.2) / INTRO_SPIN_SEC;

const _preludeBeats = {
  flight: 0,
  blend: 0,
};

function preludeClamp01(x) {
  return x <= 0 ? 0 : (x >= 1 ? 1 : x);
}

function preludeSmoother(x) {
  const c = preludeClamp01(x);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/** audio.mp3 (3 с) звучит в финале пролёта к платформе. */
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
    startDist: hoverDist,
    hoverDist,
    stopDist: isMobile ? 22 : 18,
    skyRadius: 170, // вся капсула измерения в пределах far = 380 камеры
    fov: isMobile ? 58 : 50,
  });
  _layoutCache[key] = layout;
  return layout;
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

  b.flight = preludeSmoother((t - T.flightStart * k) / (T.flightDur * k));
  b.blend = preludeSmoother((t - T.blendStart * k) / ((T.blendEnd - T.blendStart) * k));
  return b;
}

/**
 * Чистая математика заставки «Пролёт в портал SECUDEX» перед стартовым облётом куба и сфер.
 * - С t = 0 портал полностью открыт (open = 1, curl = 1), камера стоит перед прорывом на hoverDist
 *   и смотрит вдоль оси портала на центр платформы SECUDEX.
 * - Далее камера пролетает сквозь портал к платформе и в финальной части плавно выходит на дугу
 *   облёта INTRO (в t = duration — ровно стартовая поза INTRO). Up всегда мировой Y — без крена.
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
  const b = computeLogoPreludeBeats(t, safeDur);
  const L = getLogoPreludeLayout(isMobile);
  const audioStartSec = getLogoPreludeAudioStartSec(safeDur);
  const C = L.center;
  const N = L.normal;

  // Поза A — ось портала: s > 0 — перед прорывом в измерении, s < 0 — по сторону платформы SECUDEX
  const flightLen = L.hoverDist + L.axisLen - L.stopDist;
  const s = L.hoverDist - flightLen * b.flight;
  const aX = C.x + N.x * s;
  const aY = C.y + N.y * s;
  const aZ = C.z + N.z * s;

  // Взгляд строго вдоль оси портала на центр платформы SECUDEX
  const afX = -N.x;
  const afY = -N.y;
  const afZ = -N.z;
  const aDist = Math.max(10, L.axisLen + s);
  const aFov = L.fov + 5 * Math.sin(Math.PI * b.flight);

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
  out.warpBoost = 0;

  // Камера в локальных координатах портала (x — right, y — up, h — normal): h > 0 — измерение
  const rX = out.camX - C.x;
  const rY = out.camY - C.y;
  const rZ = out.camZ - C.z;
  out.camLocalX = rX * L.right.x + rZ * L.right.z;
  out.camLocalY = rX * L.up.x + rY * L.up.y + rZ * L.up.z;
  out.camSide = rX * N.x + rY * N.y + rZ * N.z;

  if (!out.comets) out.comets = createPreludeComets();
  for (let i = 0; i < 4; i++) out.comets[i].alpha = 0;

  out.progress = t / safeDur;
  out.darkAlpha = 0;
  out.sceneObjectsVisible = true;
  out.contour = 0;
  out.cutTop = 1;
  out.cutBottom = 1;
  out.cutLeft = 1;
  out.cutRight = 1;
  out.breathe = 0;
  out.open = 1;
  out.curl = 1;
  out.rim = 0.45;
  out.logoAlpha = 0;
  out.letterGlow = 0;
  out.flash = 0;
  out.bloomBoost = 0;
  // Туман основной сцены разрежается с дальностью камеры, чтобы платформа читалась издалека сквозь прорыв
  const camDist = Math.hypot(out.camX, out.camY, out.camZ);
  out.fogScale = w >= 1 ? 1 : Math.min(1, Math.max(0.08, 20 / Math.max(1, camDist)));
  // Портал скрывается, как только камера пролетела сквозь него и вышла на дугу облёта
  out.portalVisible = out.camSide > -6 && w < 0.85;
  out.shouldTriggerAudio = t >= audioStartSec;
  out.audioStartSec = audioStartSec;
  return out;
}

export const CONTRACT_TUNNEL_START_Z = -18.5;
export const CONTRACT_PORTAL_Z = -CUBE_HALF + 0.13;
export const CONTRACT_TARGET_Z = 0.15;

/**
 * Фронтальный приход договора из заднего тоннеля сквозь главное портальное окно куба
 * с плавной оцифровкой при проходе через плоскость окна (без лазерной подачи от Флагмана).
 */
export function getContractDropState(
  progress,
  startZ = CONTRACT_TUNNEL_START_Z,
  targetZ = CONTRACT_TARGET_Z,
  out = {
    posY: 0.1,
    posZ: CONTRACT_TUNNEL_START_Z,
    scale: 1,
    spinY: 0,
    beamOpacity: 0,
    capsuleOpacity: 0,
    contractReveal: 1,
    entryAlpha: 0,
    portalEnergy: 0,
    digitizeProgress: 0,
    digitizeIntensity: 0,
  }
) {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const s01 = (v) => {
    const c = v <= 0 ? 0 : (v >= 1 ? 1 : v);
    return c * c * (3 - 2 * c);
  };

  const safeTargetZ = Number.isFinite(targetZ) ? targetZ : CONTRACT_TARGET_Z;
  const safeStartZ = (Number.isFinite(startZ) && startZ < safeTargetZ) ? startZ : CONTRACT_TUNNEL_START_Z;

  // Плавное фронтальное движение из глубины тоннеля через главное окно (z ≈ -2.045) в центр куба (z = 0.15)
  const travel = 1 - Math.pow(1 - p, 2.35);
  const posZ = p >= 1 ? safeTargetZ : (p <= 0 ? safeStartZ : safeStartZ + (safeTargetZ - safeStartZ) * travel);

  // Всплеск энергии главного окна при прохождении договора сквозь плоскость портала
  const distToPortal = Math.abs(posZ - CONTRACT_PORTAL_Z);
  const portalProximity = Math.exp(-Math.pow(distToPortal / 1.95, 2));
  const portalGate = s01(p / 0.16) * (1 - s01((p - 0.86) / 0.14));

  // Плавная волна оцифровки, проходящая по документу при выходе сквозь главное окно
  const digitizeProgress = s01((p - 0.42) / 0.50);
  const digitizeIn = s01((p - 0.36) / 0.18);
  const digitizeOut = 1 - s01((p - 0.78) / 0.20);

  out.posY = 0.1;
  out.posZ = posZ;
  out.scale = 0.94 + 0.06 * s01(p);
  out.spinY = 0;
  out.beamOpacity = 0;
  out.capsuleOpacity = 0;
  out.contractReveal = 1;
  out.entryAlpha = s01(p / 0.12);
  out.portalEnergy = portalProximity * portalGate;
  out.digitizeProgress = digitizeProgress;
  out.digitizeIntensity = digitizeIn * digitizeOut;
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
    out.anamorphicAmount = 0;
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

/**
 * Разрешает вылет проекционной кнопки «ВЫЗВАТЬ ПОМОЩНИКА» из круглой линзы правой башни:
 * строго после завершения облёта INTRO и начала раскрытия первой панели управления (задержка 0.45 с).
 * Скрывается в заставке, в момент брифинга договора (когда правая линза занята карточкой) и в полярном финале.
 */
export function shouldShowAssistantCallButton(
  hasPlayedStartupIntro,
  stage,
  stageTimer,
  introDuration = STAGE_DURATIONS.intro
) {
  if (
    stage === STAGES.LOGO_PRELUDE ||
    stage === STAGES.CONTRACT_BRIEF ||
    stage === STAGES.BEAM_ASCENT ||
    stage === STAGES.WINDOW_FOCUS ||
    stage === STAGES.WINDOW_RUSH ||
    stage === STAGES.COLLAPSE ||
    stage === STAGES.LOGO_REVEAL
  ) {
    return false;
  }
  if (shouldPlayStartupIntro(hasPlayedStartupIntro, stage)) {
    return (Number.isFinite(stageTimer) ? stageTimer : 0) >= introDuration + 0.45;
  }
  return true;
}

export function wrapAngleRad(rad) {
  let a = Number.isFinite(rad) ? rad : 0;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const SECUDEX_KEEPOUT_RX = 5.45;
const SECUDEX_KEEPOUT_RZ = 4.65;
const SECUDEX_KEEPOUT_Y_MAX = 6.35;
const FLAGSHIP_KEEPOUT_R = 4.30;

/**
 * Гарантирует, что 3D-точка помощника не входит внутрь куба/башен платформы и Флагманской сферы.
 */
export function enforceSecudexObstacleClearance(pos, out = pos) {
  let x = Number.isFinite(pos?.x) ? pos.x : 5.65;
  let y = Number.isFinite(pos?.y) ? pos.y : 2.85;
  let z = Number.isFinite(pos?.z) ? pos.z : 3.65;

  // 1) Нижний эллиптический цилиндр: куб, треугольные контрфорсы, башни и платформа
  if (y > -3.6 && y < SECUDEX_KEEPOUT_Y_MAX) {
    const nx = x / SECUDEX_KEEPOUT_RX;
    const nz = z / SECUDEX_KEEPOUT_RZ;
    const norm = Math.hypot(nx, nz);
    if (norm < 1.02) {
      if (norm > 1e-4) {
        const push = 1.02 / norm;
        x *= push;
        z *= push;
      } else {
        x = SECUDEX_KEEPOUT_RX * 1.04;
        z = 1.2;
      }
    }
  }

  // 2) Верхняя Флагманская сфера
  const fx = x - FLAGSHIP_POS.x;
  const fy = y - FLAGSHIP_POS.y;
  const fz = z - FLAGSHIP_POS.z;
  const fDist = Math.hypot(fx, fy, fz);
  if (fDist < FLAGSHIP_KEEPOUT_R) {
    if (fDist > 1e-4) {
      const push = FLAGSHIP_KEEPOUT_R / fDist;
      x = FLAGSHIP_POS.x + fx * push;
      y = FLAGSHIP_POS.y + fy * push;
      z = FLAGSHIP_POS.z + fz * push;
    } else {
      x = FLAGSHIP_POS.x + FLAGSHIP_KEEPOUT_R;
    }
  }

  out.x = x;
  out.y = y;
  out.z = z;
  return out;
}

/**
 * Плавный шаг позиции помощника от cur к target с автоматическим облётом платформы по касательной дуге,
 * если прямой отрезок пересекает куб или башни (исключает прохождение сквозь текстуры с любого ракурса).
 */
export function stepAssistantPositionAroundObstacles(cur, target, alpha, out = cur) {
  const a = Math.min(1, Math.max(0, Number.isFinite(alpha) ? alpha : 0));
  const cx = cur.x;
  const cy = cur.y;
  const cz = cur.z;
  const tx = target.x;
  const ty = target.y;
  const tz = target.z;

  // Проверяем, пересекает ли хорда cur -> target запретный эллипс платформы
  const ncx = cx / SECUDEX_KEEPOUT_RX;
  const ncz = cz / SECUDEX_KEEPOUT_RZ;
  const ntx = tx / SECUDEX_KEEPOUT_RX;
  const ntz = tz / SECUDEX_KEEPOUT_RZ;
  const dx = ntx - ncx;
  const dz = ntz - ncz;
  const segLenSq = dx * dx + dz * dz;
  let crossesStructure = false;

  if (segLenSq > 1e-5 && Math.min(cy, ty) < SECUDEX_KEEPOUT_Y_MAX) {
    const tClosest = Math.min(1, Math.max(0, -(ncx * dx + ncz * dz) / segLenSq));
    const px = ncx + dx * tClosest;
    const pz = ncz + dz * tClosest;
    if (px * px + pz * pz < 1.06) {
      crossesStructure = true;
    }
  }

  if (crossesStructure) {
    // Облёт по кратчайшей полярной дуге вокруг внешнего контура платформы
    const angCur = Math.atan2(ncx, ncz);
    const angTgt = Math.atan2(ntx, ntz);
    const nextAng = wrapAngleRad(angCur + wrapAngleRad(angTgt - angCur) * a);
    const rCur = Math.hypot(ncx, ncz);
    const rTgt = Math.hypot(ntx, ntz);
    const safeR = Math.max(1.12, rCur + (rTgt - rCur) * a);
    out.x = Math.sin(nextAng) * safeR * SECUDEX_KEEPOUT_RX;
    out.z = Math.cos(nextAng) * safeR * SECUDEX_KEEPOUT_RZ;
    out.y = cy + (ty - cy) * a;
  } else {
    out.x = cx + (tx - cx) * a;
    out.y = cy + (ty - cy) * a;
    out.z = cz + (tz - cz) * a;
  }

  return enforceSecudexObstacleClearance(out, out);
}

export const ASSISTANT_CLICK_LOOK_DURATION_SEC = 2.0;
export const ASSISTANT_ACTION_BUTTON_GLANCE_SEC = 0.7;

/**
 * Определяет, выполняет ли сейчас сцена активное действие (подача договора, брифинг, скан,
 * передача Флагману, анализ, вердикт), за которым помощник должен наблюдать.
 * В обзоре (INTRO), на паузе и в ожидании после скана (SCAN_PAUSED) помощник смотрит на камеру.
 */
export function isAssistantActionStage(stage, isPaused = false) {
  if (stage === STAGES.SCAN) return !isPaused;
  return (
    stage === STAGES.CONTRACT_DROP ||
    stage === STAGES.CONTRACT_BRIEF ||
    stage === STAGES.TRANSFER ||
    stage === STAGES.ANALYSIS ||
    stage === STAGES.VERDICT ||
    stage === STAGES.POWERDOWN
  );
}

/**
 * Целевая позиция (поворот на месте на камеру + лёгкий подлёт за камерой + сближение при записи голоса
 * + плавная адаптация высоты и полный 360° разворот к действию каждого шага) с защитой от пролёта сквозь платформу.
 */
export function computeAssistantStageBehavior({
  stage = STAGES.INTRO,
  stageTimer = 0,
  pageIndex = 0,
  pageTimer = 0,
  isMobile = false,
  isPaused = false,
  engagingUser = false,
  isRecording = false,
  cameraPos = null,
  controlsTarget = null,
  userCameraOverride = false,
  pointerLookTarget = null,
} = {}, out = {}) {
  const camX = Number.isFinite(cameraPos?.x) ? cameraPos.x : 0;
  const camY = Number.isFinite(cameraPos?.y) ? cameraPos.y : -0.1;
  const camZ = Number.isFinite(cameraPos?.z) ? cameraPos.z : (isMobile ? 21.8 : 16.6);
  const tgtX = Number.isFinite(controlsTarget?.x) ? controlsTarget.x : 0;
  const tgtY = Number.isFinite(controlsTarget?.y) ? controlsTarget.y : 2.65;
  const tgtZ = Number.isFinite(controlsTarget?.z) ? controlsTarget.z : -0.3;

  const vx = camX - tgtX;
  const vz = camZ - tgtZ;
  const distXZ = Math.hypot(vx, vz);
  const fx = distXZ > 0.25 ? vx / distXZ : 0;
  const fz = distXZ > 0.25 ? vz / distXZ : 1;
  // Экранный вектор «вправо» относительно текущего ракурса камеры
  const rx = fz;
  const rz = -fx;

  // Базовая якорная точка на правом фланге платформы
  let x = isMobile ? 4.25 : 5.75;
  let y = isMobile ? 2.55 : 2.85;
  let z = isMobile ? 3.95 : 3.75;
  let lookX = camX;
  let lookY = camY + 0.15;
  let lookZ = camZ;
  let trackAction = false;

  const smooth01 = (v) => {
    const c = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
    return c * c * (3 - 2 * c);
  };

  if (stage === STAGES.CONTRACT_DROP) {
    const rawP = Math.min(1, Math.max(0, stageTimer / Math.max(0.1, STAGE_DURATIONS.contract_drop)));
    const dp = smooth01(rawP);
    const travel = 1 - Math.pow(1 - rawP, 2.35);
    const contractZ = CONTRACT_TUNNEL_START_Z + (CONTRACT_TARGET_Z - CONTRACT_TUNNEL_START_Z) * travel;
    x = isMobile ? 4.30 : 5.70;
    y = (isMobile ? 2.25 : 2.35) + ((isMobile ? 1.78 : 1.88) - (isMobile ? 2.25 : 2.35)) * dp;
    z = isMobile ? 3.90 : 3.65;
    lookX = 0;
    lookY = 0.15;
    lookZ = Math.max(-7.5, contractZ);
    trackAction = true;
  } else if (stage === STAGES.CONTRACT_BRIEF) {
    x = isMobile ? 4.40 : 6.10;
    y = isMobile ? 2.05 : 2.15;
    z = isMobile ? 3.90 : 3.70;
    lookX = 0;
    lookY = 0.75;
    lookZ = 2.25;
    trackAction = true;
  } else if (stage === STAGES.SCAN) {
    const safeIdx = Math.min(CONTRACT_PAGES.length - 1, Math.max(0, Math.floor(pageIndex) || 0));
    const curPage = CONTRACT_PAGES[safeIdx] || CONTRACT_PAGES[0];
    const pageDur = getPageDuration(safeIdx);
    const p = Math.min(1, Math.max(0, pageTimer / Math.max(0.1, pageDur)));
    const agentPos = AGENT_SPECS[curPage.agentIndex]?.pos || [0, -1.85, 2.8];

    if (p < 0.46) {
      const scanWave = Math.sin(Math.min(1, Math.max(0, (p - 0.14) / 0.32)) * Math.PI);
      x = isMobile ? 4.25 : 5.65;
      y = (isMobile ? 1.42 : 1.50) - scanWave * 0.18;
      z = isMobile ? 3.90 : 3.65;
      lookX = 0;
      lookY = 0.55 - scanWave * 0.75;
      lookZ = 0.25;
    } else if (p < 0.72) {
      x = isMobile ? 4.35 : 5.80;
      y = isMobile ? 1.15 : 1.22;
      z = isMobile ? 4.00 : 3.80;
      lookX = 0;
      lookY = 0.22;
      lookZ = 2.55;
    } else {
      x = isMobile ? 4.25 : 5.60;
      y = isMobile ? 0.82 : 0.78;
      z = isMobile ? 3.95 : 3.75;
      lookX = agentPos[0];
      lookY = agentPos[1] + 0.25;
      lookZ = agentPos[2];
    }
    trackAction = !isPaused;
  } else if (stage === STAGES.SCAN_PAUSED) {
    // Сканирование завершено — помощник поворачивается обратно к камере в ожидании команды отправки Флагману
    x = isMobile ? 4.25 : 5.65;
    y = isMobile ? 2.15 : 2.35;
    z = isMobile ? 3.95 : 3.75;
    trackAction = false;
  } else if (stage === STAGES.TRANSFER) {
    const tp = smooth01(stageTimer / Math.max(0.1, STAGE_DURATIONS.transfer));
    x = isMobile ? 4.20 : 5.55;
    y = (isMobile ? 1.55 : 1.65) + ((isMobile ? 4.75 : 5.35) - (isMobile ? 1.55 : 1.65)) * tp;
    z = (isMobile ? 3.85 : 3.55) + ((isMobile ? 2.85 : 2.55) - (isMobile ? 3.85 : 3.55)) * tp;
    lookX = 0;
    lookY = -0.6 + (FLAGSHIP_POS.y - -0.6) * tp;
    lookZ = 1.6 + (FLAGSHIP_POS.z - 1.6) * tp;
    trackAction = true;
  } else if (stage === STAGES.ANALYSIS) {
    x = isMobile ? 4.15 : 5.45;
    y = isMobile ? 5.20 : 5.85;
    z = isMobile ? 2.85 : 2.45;
    lookX = FLAGSHIP_POS.x;
    lookY = FLAGSHIP_POS.y;
    lookZ = FLAGSHIP_POS.z;
    trackAction = true;
  } else if (stage === STAGES.VERDICT || stage === STAGES.POWERDOWN) {
    x = isMobile ? 4.15 : 5.50;
    y = isMobile ? 6.20 : 6.95;
    z = isMobile ? 2.65 : 2.25;
    lookX = FLAGSHIP_POS.x;
    lookY = FLAGSHIP_POS.y + 0.75;
    lookZ = FLAGSHIP_POS.z;
    trackAction = true;
  }

  // Точка комфортного положения справа перед камерой (используется для мягкого подлёта к камере и облёта, если камера сзади/слева)
  const sideFlank = isMobile ? 3.65 : 5.10;
  const fwdFlank = Math.min(7.4, Math.max(3.4, distXZ * 0.34));
  const camSideX = tgtX + rx * sideFlank + fx * fwdFlank;
  const camSideZ = tgtZ + rz * sideFlank + fz * fwdFlank;

  // Проверяем, находится ли камера на другой стороне платформы относительно базовой точки
  const homeLen = Math.max(0.001, Math.hypot(x, z));
  const camSideDot = (x / homeLen) * fx + (z / homeLen) * fz;

  if (isRecording) {
    // При нажатии записи голоса помощник заметно подлетает ближе к камере (сохраняя удобный обзор проекции)
    const recDist = isMobile ? 7.6 : 6.8;
    const recSide = isMobile ? 1.65 : 2.35;
    const pullFwd = Math.max(3.2, distXZ - recDist);
    x = tgtX + rx * recSide + fx * pullFwd;
    z = tgtZ + rz * recSide + fz * pullFwd;
    const recY = Math.min(7.0, Math.max(1.3, camY + 1.15));
    y = y * 0.30 + recY * 0.70;
  } else if (camSideDot < -0.18) {
    // Камера зашла на обратную/дальнюю сторону куба: помощник перелетает вокруг платформы на сторону камеры
    x = camSideX;
    z = camSideZ;
    if (!trackAction || engagingUser) {
      const camFollowY = Math.min(6.8, Math.max(1.35, camY + 1.25));
      y = y * 0.45 + camFollowY * 0.55;
    }
  } else if (userCameraOverride || engagingUser) {
    // В передней полусфере: остаётся в своей зоне, поворачивается на месте к камере и лишь слегка подлетает за ней
    const subtlePull = engagingUser ? 0.36 : 0.24;
    x += (camSideX - x) * subtlePull;
    z += (camSideZ - z) * subtlePull;
    if (!trackAction || engagingUser) {
      const camFollowY = Math.min(6.6, Math.max(1.35, camY + 1.20));
      y += (camFollowY - y) * (engagingUser ? 0.32 : 0.18);
    }
  }

  out.x = x;
  out.y = y;
  out.z = z;
  enforceSecudexObstacleClearance(out, out);
  x = out.x;
  y = out.y;
  z = out.z;

  // При обращении к пользователю (клик по корпусу, речь, запись голоса) или в обзоре — полный поворот на камеру
  if (engagingUser || isRecording || !trackAction) {
    lookX = camX;
    lookY = camY + 0.15;
    lookZ = camZ;
  }

  // При нажатии курсором на экран или кнопку — помощник поворачивается к точке нажатия (через 2 с возвращается к камере)
  let headTiltZ = 0;
  const rawPtrWeight = Number.isFinite(pointerLookTarget?.weight)
    ? Math.min(1, Math.max(0, pointerLookTarget.weight))
    : 0;
  if (
    rawPtrWeight > 0.001 &&
    !isRecording &&
    Number.isFinite(pointerLookTarget?.x) &&
    Number.isFinite(pointerLookTarget?.y) &&
    Number.isFinite(pointerLookTarget?.z)
  ) {
    const ptrW = (engagingUser && !pointerLookTarget.isClick) ? rawPtrWeight * 0.45 : rawPtrWeight;
    lookX += (pointerLookTarget.x - lookX) * ptrW;
    lookY += (pointerLookTarget.y - lookY) * ptrW;
    lookZ += (pointerLookTarget.z - lookZ) * ptrW;

    // Лёгкий живой наклон головы (любопытство при взгляде на клик пользователя)
    const sideDelta = (pointerLookTarget.x - x) * rx + (pointerLookTarget.z - z) * rz;
    const tiltDir = Math.max(-1, Math.min(1, sideDelta / 6.5));
    headTiltZ = -tiltDir * (pointerLookTarget.isClick ? 0.115 : 0.065) * ptrW;
  }

  const dx = lookX - x;
  const dy = lookY - y;
  const dz = lookZ - z;
  const horiz = Math.max(0.001, Math.hypot(dx, dz));

  const rotY = Math.atan2(dx, dz);
  const rotX = Math.min(0.62, Math.max(-0.68, -Math.atan2(dy, horiz)));

  out.rotX = rotX;
  out.rotY = rotY;
  out.headTiltZ = headTiltZ;
  out.lookX = lookX;
  out.lookY = lookY;
  out.lookZ = lookZ;
  return out;
}

/**
 * Весомая космическая траектория подлёта ('approach') и обратного перспективного отлёта ('depart'),
 * адаптированная к текущему ракурсу камеры: при вызове с любой стороны помощник вылетает из дальнего космоса
 * по внешнему коридору, облетает платформу/куб/Флагман и никогда не проходит сквозь текстуры.
 */
export function computeAssistantFlightPose(
  progress,
  isMobile = false,
  out = {},
  targetPose = null,
  direction = 'approach',
  cameraPos = null
) {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const u = p * p * p * (p * (p * 6 - 15) + 10);
  const iu = 1 - u;

  const hoverX = Number.isFinite(targetPose?.x) ? targetPose.x : (isMobile ? 4.25 : 5.75);
  const hoverY = Number.isFinite(targetPose?.y) ? targetPose.y : (isMobile ? 2.55 : 2.85);
  const hoverZ = Number.isFinite(targetPose?.z) ? targetPose.z : (isMobile ? 3.95 : 3.75);
  const hoverYaw = Number.isFinite(targetPose?.rotY) ? targetPose.rotY : (isMobile ? -0.18 : -0.26);
  const hoverPitch = Number.isFinite(targetPose?.rotX) ? targetPose.rotX : 0;

  // Строим коридор дальнего космоса по открытому правому флангу текущего ракурса камеры
  const camX = Number.isFinite(cameraPos?.x) ? cameraPos.x : 0;
  const camZ = Number.isFinite(cameraPos?.z) ? cameraPos.z : (isMobile ? 21.8 : 16.6);
  const camDistXZ = Math.hypot(camX, camZ);
  const fx = camDistXZ > 0.25 ? camX / camDistXZ : 0;
  const fz = camDistXZ > 0.25 ? camZ / camDistXZ : 1;
  const rx = fz;
  const rz = -fx;

  const deepSide = isMobile ? 34.0 : 46.0;
  const deepBack = 124.0;
  const deepX = rx * deepSide - fx * deepBack;
  const deepY = isMobile ? 21.0 : 25.5;
  const deepZ = rz * deepSide - fz * deepBack;

  const midSide = isMobile ? 24.0 : 32.0;
  const midBack = 58.0;
  const nearSide = isMobile ? 9.5 : 11.8;

  let p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z, p3x, p3y, p3z;
  if (direction === 'depart') {
    p0x = hoverX; p0y = hoverY; p0z = hoverZ;
    p1x = hoverX + rx * 4.5 - fx * 3.8; p1y = hoverY + 2.6; p1z = hoverZ + rz * 4.5 - fz * 3.8;
    p2x = rx * midSide - fx * midBack; p2y = deepY * 0.68; p2z = rz * midSide - fz * midBack;
    p3x = deepX; p3y = deepY; p3z = deepZ;
  } else {
    p0x = deepX; p0y = deepY; p0z = deepZ;
    p1x = rx * midSide - fx * midBack; p1y = deepY * 0.70; p1z = rz * midSide - fz * midBack;
    p2x = rx * nearSide + fx * 2.2; p2y = hoverY + 1.8; p2z = rz * nearSide + fz * 2.2;
    p3x = hoverX; p3y = hoverY; p3z = hoverZ;
  }

  const b0 = iu * iu * iu;
  const b1 = 3 * iu * iu * u;
  const b2 = 3 * iu * u * u;
  const b3 = u * u * u;

  out.x = b0 * p0x + b1 * p1x + b2 * p2x + b3 * p3x;
  out.y = b0 * p0y + b1 * p1y + b2 * p2y + b3 * p3y;
  out.z = b0 * p0z + b1 * p1z + b2 * p2z + b3 * p3z;

  // Жёсткий обход препятствий на каждом кадре траектории
  enforceSecudexObstacleClearance(out, out);

  const tx = 3 * iu * iu * (p1x - p0x) + 6 * iu * u * (p2x - p1x) + 3 * u * u * (p3x - p2x);
  const ty = 3 * iu * iu * (p1y - p0y) + 6 * iu * u * (p2y - p1y) + 3 * u * u * (p3y - p2y);
  const tz = 3 * iu * iu * (p1z - p0z) + 6 * iu * u * (p2z - p1z) + 3 * u * u * (p3z - p2z);
  const tHoriz = Math.max(0.001, Math.hypot(tx, tz));
  const flightYaw = Math.atan2(tx, tz);
  const flightPitch = Math.min(0.45, Math.max(-0.45, -Math.atan2(ty, tHoriz)));
  const speedBell = Math.sin(p * Math.PI);

  if (direction === 'depart') {
    const turnAway = Math.min(1, Math.max(0, (p - 0.04) / 0.42));
    const turnEase = turnAway * turnAway * (3 - 2 * turnAway);
    out.rotY = hoverYaw + wrapAngleRad(flightYaw - hoverYaw) * turnEase;
    out.rotX = hoverPitch * (1 - turnEase) + (flightPitch - 0.14 * speedBell) * turnEase;
    out.rotZ = 0.22 * speedBell * (1 - p * 0.35);
    const shrink = Math.min(1, Math.max(0, (p - 0.18) / 0.82));
    out.scale = 1.0 - 0.88 * (shrink * shrink * (3 - 2 * shrink));
  } else {
    const settle = Math.min(1, Math.max(0, (p - 0.56) / 0.44));
    const settleEase = settle * settle * (3 - 2 * settle);
    const brakeFlare = Math.sin(settle * Math.PI) * -0.14;
    out.rotY = flightYaw + wrapAngleRad(hoverYaw - flightYaw) * settleEase;
    out.rotX = flightPitch * (1 - settleEase) + hoverPitch * settleEase + brakeFlare;
    out.rotZ = -0.22 * speedBell * (1 - settleEase);
    const grow = Math.min(1, Math.max(0, p / 0.68));
    out.scale = 0.12 + 0.88 * (grow * grow * (3 - 2 * grow));
  }
  return out;
}

/**
 * Высота [0.08..1.0] одного объёмного столбика 3D-микшера звуковых волн в углублении пентагона.
 */
export function computeAssistantMixerBarHeight(
  barIndex,
  barCount,
  timeSec,
  speakingEnergy = 0,
  listeningEnergy = 0,
  liveMicLevel = 0
) {
  const count = Math.max(1, barCount);
  const u = count > 1 ? (barIndex / (count - 1)) * 2 - 1 : 0;
  const bell = Math.exp(-u * u * 1.95);
  const t = Number.isFinite(timeSec) ? timeSec : 0;

  const idle = (0.11 + 0.055 * (0.5 + 0.5 * Math.sin(t * 2.5 + barIndex * 0.62))) * (0.55 + 0.45 * bell);

  const sp = Math.min(1, Math.max(0, speakingEnergy));
  const speechCadence = 0.52 + 0.48 * (0.5 + 0.5 * Math.sin(t * 6.4 + 0.35));
  const speechHarmonic = Math.abs(
    Math.sin(t * 10.8 + barIndex * 0.78) * 0.58 +
    Math.sin(t * 17.6 - barIndex * 1.18) * 0.42
  );
  const speechLevel = sp * bell * (0.24 + 0.76 * speechHarmonic * speechCadence);

  const ls = Math.min(1, Math.max(0, listeningEnergy));
  const micAmp = Math.min(1, Math.max(0, liveMicLevel));
  const listenWave = 0.35 + 0.65 * Math.abs(Math.sin(t * 7.4 - Math.abs(u) * 4.2));
  const listenLevel = ls * bell * Math.max(0.24 + 0.52 * listenWave, 0.20 + 0.80 * micAmp * (0.6 + 0.4 * listenWave));

  return Math.min(1, Math.max(0.08, Math.max(idle, speechLevel, listenLevel)));
}

/**
 * Вычисляет локальное направление взгляда глаз помощника на 3D-цель (курсор, клик или этап сцены),
 * переводя мировой вектор цели в локальную систему координат лица (обратный YXZ-поворот).
 * Глаза опережают поворот корпуса, создавая живую вестибуло-окулярную реакцию.
 */
export function computeAssistantEyeGaze({
  assistantPos = null,
  assistantRotX = 0,
  assistantRotY = 0,
  targetWorldPos = null,
  maxOffsetX = 18,
  maxOffsetY = 12,
} = {}, out = { normX: 0, normY: 0, pixelX: 0, pixelY: 0 }) {
  if (
    !assistantPos ||
    !targetWorldPos ||
    !Number.isFinite(targetWorldPos.x) ||
    !Number.isFinite(targetWorldPos.y) ||
    !Number.isFinite(targetWorldPos.z)
  ) {
    out.normX = 0;
    out.normY = 0;
    out.pixelX = 0;
    out.pixelY = 0;
    return out;
  }

  const dx = targetWorldPos.x - (Number.isFinite(assistantPos.x) ? assistantPos.x : 0);
  const dy = targetWorldPos.y - (Number.isFinite(assistantPos.y) ? assistantPos.y : 0);
  const dz = targetWorldPos.z - (Number.isFinite(assistantPos.z) ? assistantPos.z : 0);

  const cosY = Math.cos(assistantRotY);
  const sinY = Math.sin(assistantRotY);
  const lx = dx * cosY - dz * sinY;
  const lz1 = dx * sinY + dz * cosY;

  const cosX = Math.cos(assistantRotX);
  const sinX = Math.sin(assistantRotX);
  const ly = dy * cosX + lz1 * sinX;
  const lz = -dy * sinX + lz1 * cosX;

  const yawLocal = Math.atan2(lx, Math.max(0.35, lz));
  const pitchLocal = Math.atan2(ly, Math.max(0.35, Math.hypot(lx, Math.max(0.12, lz))));

  const normX = Math.max(-1, Math.min(1, yawLocal / 0.72));
  // На canvas визора ось Y направлена вниз, а в 3D +Y вверх — инвертируем знак для естественного взгляда вверх/вниз
  const normY = Math.max(-1, Math.min(1, -pitchLocal / 0.58));

  out.normX = normX;
  out.normY = normY;
  out.pixelX = normX * maxOffsetX;
  out.pixelY = normY * maxOffsetY;
  return out;
}

const BLINK_CYCLE_LEN = 19.6;
// Неравномерные живые интервалы моргания (включая редкое естественное двойное моргание на 9.1 / 9.44 с)
const BLINK_EVENTS = [
  { t: 1.85, dur: 0.17 },
  { t: 5.95, dur: 0.19 },
  { t: 9.10, dur: 0.15 },
  { t: 9.44, dur: 0.17 },
  { t: 13.85, dur: 0.18 },
  { t: 17.40, dur: 0.16 },
];

/**
 * Естественное неритмичное моргание (быстрое закрытие, плавное открытие) + рефлекторное моргание при клике.
 */
export function computeAssistantBlinkOpenness(timeSec, reflexBlink = 0) {
  const t = Number.isFinite(timeSec) ? ((timeSec % BLINK_CYCLE_LEN) + BLINK_CYCLE_LEN) % BLINK_CYCLE_LEN : 0;
  let openness = 1.0;

  for (let i = 0; i < BLINK_EVENTS.length; i++) {
    const ev = BLINK_EVENTS[i];
    const dt = t - ev.t;
    if (dt >= 0 && dt <= ev.dur) {
      const u = dt / ev.dur;
      // Быстрое смыкание (0..0.38) и мягкое раскрытие (0.38..1.0)
      const closeFactor = u < 0.38
        ? Math.sin((u / 0.38) * Math.PI * 0.5)
        : Math.cos(((u - 0.38) / 0.62) * Math.PI * 0.5);
      openness = Math.min(openness, 1.0 - closeFactor * 0.94);
    }
  }

  const r = Math.min(1, Math.max(0, Number.isFinite(reflexBlink) ? reflexBlink : 0));
  if (r > 0.01) {
    const reflexClose = Math.sin(r * Math.PI);
    openness = Math.min(openness, 1.0 - reflexClose * 0.86);
  }
  return Math.max(0.06, Math.min(1.0, openness));
}




