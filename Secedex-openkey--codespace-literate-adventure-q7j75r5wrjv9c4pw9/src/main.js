import { STAGES, STAGE_DURATIONS } from './config/stages.js';
import { getDeviceProfile } from './config/deviceProfile.js';
import { shouldPlayStartupIntro, shouldRunBackgroundWarmup, shouldSampleFpsGuard } from './stages/timelineMath.js';
import { createBrushedMetalMaps, createPointSpriteTex } from './core/textures.js';
import { detectGpuInfo, initSceneRenderer } from './core/renderer.js';
import { setGeometryDetail } from './core/geometryMerge.js';
import { createSfxSynth } from './audio/sfxSynth.js';
import { createVoicePlayer } from './audio/voicePlayer.js';
import { createBalancedSpace, createLogoAndBalanceRig } from './scene/environment.js';
import { createCubeRig } from './scene/cubeRig.js';
import { createAiSphereRig } from './scene/aiSpheres.js';
import { createContractRig } from './scene/contractRig.js';
import { createRiskAbsorptionRig } from './scene/riskAbsorption.js';
import { createPolarRelayRig } from './scene/polarRelay.js';
import { createRoboMenuRig } from './scene/roboMenuRig.js';
import { createAssistantRig } from './scene/assistantRig.js';
import { createLogoPreludeRig } from './scene/logoPreludeRig.js';
import { createStageRunner } from './stages/stageRunner.js';
import { createHudController } from './ui/hudController.js';
import { createApiKeyController } from './ui/apiKeyController.js';
import { createSceneWarmup, prewarmStartupRoots, waitForGpuIdle } from './core/warmup.js';
import { createPerfProbe } from './core/perfProbe.js';
import { createDebugReporter } from './core/debugReporter.js';

const state = {
  stage: STAGES.LOGO_PRELUDE,
  stageTimer: 0,
  pageIndex: 0,
  pageTimer: 0,
  paused: false,
  threatsExtracted: 0,
  userInteracting: false,
  userCameraOverride: false,
  introZoomSettled: false,
  hasPlayedStartupIntro: false,
  preludeSceneVisible: false,
};

const urlParams = new URLSearchParams(window.location.search);
// ?debug=perf (или опечатка ?debug-perf) — ошибки и просадки FPS уходят на сервер разработки и пишутся в debug.log (см. README, «Отладка»).
const debugPerfEnabled = urlParams.get('debug') === 'perf' || urlParams.has('debug-perf');
// Подключается первым, чтобы поймать и ошибки сборки сцены.
const debugReporter = createDebugReporter({
  enabled: debugPerfEnabled,
  getStage: () => state.stage,
});
const apiKeyController = createApiKeyController();
const forcedTier = urlParams.get('tier');
const gpuInfo = detectGpuInfo();
const isSoftwareGl = gpuInfo.isSoftwareGl;
const deviceProfile = getDeviceProfile({
  width: window.innerWidth,
  height: window.innerHeight,
  cores: navigator.hardwareConcurrency || 8,
  memoryGb: navigator.deviceMemory || 8,
  coarsePointer: Boolean(window.matchMedia?.('(pointer: coarse)')?.matches),
  forcedTier,
  isIntegratedGpu: gpuInfo.isIntegratedGpu,
});
const isMobile = deviceProfile.isMobileLayout;
debugReporter.report(
  'session-start',
  `${window.location.href} | профиль: ${deviceProfile.label} | GPU: ${gpuInfo.rendererName || 'неизвестно'}`
  + ` | софт-GL: ${isSoftwareGl} | встроенная графика: ${gpuInfo.isIntegratedGpu}`
  + ` | окно ${window.innerWidth}x${window.innerHeight}, DPR ${window.devicePixelRatio}`
);
const container = document.getElementById('canvas-container');
const irisOverlay = document.getElementById('iris-overlay');
const finalLogoScreen = document.getElementById('final-logo-screen');

if (!container) {
  throw new Error('SECUDEX: missing #canvas-container mount element');
}

// Детализация полигонов кубов/блоков/платформы/проекций задаётся ДО создания геометрии.
// Софт-GL и встроенная графика получают пониженную детализацию (0.72 < 0.75 включает отсечение микрофасок <= 3 см) вместо снижения разрешения рендера.
const geometryDetail = Math.min(
  deviceProfile.geometryDetail ?? 1,
  isSoftwareGl ? 0.6 : (gpuInfo.isIntegratedGpu ? 0.72 : 1)
);
setGeometryDetail(geometryDetail);

// Авто-оптимизация при просадке FPS: сокращаем ТОЛЬКО частицы облака распада договора (разрешение рендера не меняется).
// Галактики, звёзды и координатная плоскость не затрагиваются.
const QUALITY_STEP_PARTICLE_RATIO = { 1: 0.8, 2: 0.6, 3: 0.4 };
const baseCloudRatio = gpuInfo.isIntegratedGpu
  ? Math.min(deviceProfile.cloudParticleRatio, 0.48)
  : deviceProfile.cloudParticleRatio;
function applyQualityStep(level) {
  const ratio = QUALITY_STEP_PARTICLE_RATIO[level] ?? 1;
  if (contractRig?.disintegrateCloud && contractRig.cloudCount) {
    contractRig.disintegrateCloud.geometry.setDrawRange(
      0,
      Math.max(120, Math.round(contractRig.cloudCount * baseCloudRatio * ratio))
    );
  }
}

const { scene, camera, renderer, controls, composer, isUsingComposer, sceneStats, lights, renderFrame, stepDownPerformance, setPreludeBoost } =
  initSceneRenderer(container, deviceProfile, isSoftwareGl, gpuInfo.isIntegratedGpu, { onQualityStep: applyQualityStep });

const rawMaxAnisotropy = renderer.capabilities.getMaxAnisotropy();
// На встроенной графике (Intel UHD + общая DDR4) ограничение анизотропии до 2x снимает узкое место TMU на 4-слойных PBR-картах без размытия кадра
const maxAnisotropy = isSoftwareGl ? 1 : (gpuInfo.isIntegratedGpu ? Math.min(rawMaxAnisotropy, 2) : rawMaxAnisotropy);
const { roughTex: metalTex, normalTex: metalNormalTex } = createBrushedMetalMaps(maxAnisotropy);
const pointSpriteTex = createPointSpriteTex();

const sfx = createSfxSynth(() => voicePlayer.audioState.muted);
const voicePlayer = createVoicePlayer(state, sfx);

const spaceProfile = gpuInfo.isIntegratedGpu
  ? {
    ...deviceProfile,
    starCount: Math.min(deviceProfile.starCount, 1500),
    galaxyParticleScale: Math.min(deviceProfile.galaxyParticleScale, 0.65),
    galaxyNebulaLayers: 1,
  }
  : deviceProfile;
const spaceData = createBalancedSpace(scene, spaceProfile, camera);
const logoBalanceRig = createLogoAndBalanceRig(scene, maxAnisotropy, isMobile, metalTex, metalNormalTex);
const cubeRig = createCubeRig(scene, maxAnisotropy, metalTex, metalNormalTex, gpuInfo.isIntegratedGpu);
const aiRig = createAiSphereRig(scene, maxAnisotropy, pointSpriteTex);
const useLightTextures = isMobile || gpuInfo.isIntegratedGpu;
const contractRig = createContractRig(scene, maxAnisotropy, useLightTextures);
if (contractRig.disintegrateCloud && contractRig.cloudCount) {
  contractRig.disintegrateCloud.geometry.setDrawRange(
    0,
    Math.max(120, Math.round(contractRig.cloudCount * baseCloudRatio))
  );
}
const riskRig = createRiskAbsorptionRig(scene, maxAnisotropy, isMobile, aiRig.agentSpecs, aiRig.flagshipPos, useLightTextures);
const polarRelayRig = createPolarRelayRig(scene, camera, aiRig.flagshipPos, aiRig.flagshipSphere.radius, maxAnisotropy, metalTex, metalNormalTex);
const logoPreludeRig = createLogoPreludeRig(scene, maxAnisotropy, isMobile);

let stageRunner = null;
const hud = createHudController({
  state,
  onEnterStage: (nextStage, audioKey, options) => stageRunner?.enterStage(nextStage, audioKey, options),
  voicePlayer,
});

const roboMenuRig = createRoboMenuRig({
  scene,
  camera,
  domElement: renderer.domElement,
  controls,
  deviceProfile,
  maxAnisotropy,
  isMobile,
  metalTex,
  metalNormalTex,
  state,
  voicePlayer,
  onEnterStage: (nextStage, audioKey, options) => stageRunner?.enterStage(nextStage, audioKey, options),
  onTogglePause: () => {
    if (state.stage !== STAGES.SCAN) return;
    state.paused = !state.paused;
    hud.syncUI();
  },
  onToggleMute: () => {
    const muted = voicePlayer.toggleMute();
    const muteBtn = document.getElementById('audio-mute-btn');
    const drawerBtn = document.getElementById('audio-drawer-btn');
    if (muteBtn) muteBtn.textContent = muted ? 'Звук: ВЫКЛ' : 'Звук: ВКЛ';
    if (drawerBtn) drawerBtn.textContent = muted ? 'Озвучка: Выкл' : 'Озвучка: Вкл';
  },
  onToggleAudioDrawer: null,
  sfx,
});

// Экспортируем ссылку на робо-меню для удобной горячей замены 3D-объекта проектора в runtime
window.__SECUDEX_ROBO_MENU__ = roboMenuRig;

const assistantRig = createAssistantRig({
  scene,
  camera,
  domElement: renderer.domElement,
  controls,
  deviceProfile,
  maxAnisotropy,
  isMobile,
  metalTex,
  metalNormalTex,
  pointSpriteTex,
  cubeRig,
  roboMenuRig,
  apiKeyController,
  state,
  voicePlayer,
  sfx,
});
window.__SECUDEX_ASSISTANT__ = assistantRig;

stageRunner = createStageRunner({
  state,
  isMobile,
  isSoftwareGl,
  deviceProfile,
  camera,
  controls,
  lights,
  spaceData,
  cubeRig,
  aiRig,
  contractRig,
  riskRig,
  polarRelayRig,
  logoBalanceRig,
  logoPreludeRig,
  setPreludeBoost,
  roboMenuRig,
  assistantRig,
  sfx,
  voicePlayer,
  hud,
  irisOverlay,
  finalLogoScreen,
});

function isInitialIntroLocked() {
  if (state.stage === STAGES.LOGO_PRELUDE) return true;
  return shouldPlayStartupIntro(state.hasPlayedStartupIntro, state.stage) && state.stageTimer < STAGE_DURATIONS.intro;
}
controls.addEventListener('start', () => {
  if (isInitialIntroLocked()) {
    state.userInteracting = false;
    return;
  }
  state.userInteracting = true;
  state.userCameraOverride = true;
});
controls.addEventListener('end', () => {
  state.userInteracting = false;
});

// Поддержка ?autostart=1 / brief / transfer / beam / intro (+ optional &stageTime= / &pageTime= / &tier=)
const autostartMode = urlParams.get('autostart');
const forcedStageTime = parseFloat(urlParams.get('stageTime') || '');
const forcedPageIndex = parseInt(urlParams.get('pageIndex') || '', 10);
const forcedPageTime = parseFloat(urlParams.get('pageTime') || '');
if (autostartMode === '1') {
  stageRunner.enterStage(STAGES.SCAN);
} else if (autostartMode === 'brief') {
  stageRunner.enterStage(STAGES.CONTRACT_BRIEF);
} else if (autostartMode === 'transfer') {
  stageRunner.enterStage(STAGES.TRANSFER);
} else if (autostartMode === 'beam') {
  stageRunner.enterStage(STAGES.BEAM_ASCENT);
} else if (autostartMode === 'intro') {
  stageRunner.enterStage(STAGES.INTRO, 'intro', { fromPrelude: true });
} else {
  stageRunner.resetVisualsForStage(STAGES.LOGO_PRELUDE);
  controls.enabled = false;
  hud.syncUI();
}
if (Number.isFinite(forcedPageIndex) && forcedPageIndex >= 0 && forcedPageIndex < 5) {
  state.pageIndex = forcedPageIndex;
  state.threatsExtracted = forcedPageIndex;
  contractRig.setPagePair(forcedPageIndex);
  hud.syncUI();
}
if (Number.isFinite(forcedStageTime) && forcedStageTime >= 0) {
  state.stageTimer = forcedStageTime;
  state.paused = true;
}
if (Number.isFinite(forcedPageTime) && forcedPageTime >= 0) {
  state.pageTimer = forcedPageTime;
  if (state.stage === STAGES.SCAN) {
    state.stageTimer = Math.max(state.stageTimer, 1.8);
  }
  state.paused = true;
}

function afterDraw(cb) {
  try {
    const gl = renderer.getContext();
    const sync = gl.fenceSync && gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      window.setTimeout(cb, 16);
      return;
    }
    gl.flush();
    const poll = () => {
      const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        window.setTimeout(cb, 16);
      }
    };
    window.setTimeout(poll, 5);
  } catch {
    window.setTimeout(cb, 16);
  }
}

// Диагностика лагов: ?debug=perf — в консоль пишется время каждого enterStage и первых кадров после него
const perfProbe = createPerfProbe(debugPerfEnabled);
if (perfProbe.enabled) {
  const rawEnterStage = stageRunner.enterStage;
  stageRunner.enterStage = (...args) => {
    const t0 = performance.now();
    rawEnterStage(...args);
    perfProbe.markEnterStage(args[0], performance.now() - t0);
  };
}

// Звуковой граф собирается сразу на этапе инициализации (без создания AudioContext посреди анимации)
sfx.prebuild?.();

const sharedWarmedTextures = new WeakSet();
// Прогреваем ВСЕ ключевые контуры сцен, шейдеры и текстуры до первого кадра,
// чтобы на переходах logo_prelude → intro → contract_drop → scan → transfer → beam не было фризов компиляции D3D11/ANGLE.
const startupWarmRoots = [
  spaceData.spaceGroup,
  spaceData.coordGridMesh,
  camera,
  logoBalanceRig.logoGroup,
  cubeRig.cubeGroup,
  aiRig.aiRootGroup,
  roboMenuRig.root,
  assistantRig.assistantGroup,
  assistantRig.callGroup,
  assistantRig.dockTransferGroup,
  contractRig.contractPivot,
  contractRig.portalDigitizeGroup,
  contractRig.flipSheetGroup,
  contractRig.archivedSheetGroup,
  contractRig.disintegrateCloud,
  riskRig.briefProjGroup,
  riskRig.riskProjGroup,
  riskRig.agentScanBeam,
  riskRig.absorbRays,
  riskRig.absorbRing,
  riskRig.absorbOrbsInst,
  riskRig.transferStreamsMesh,
  riskRig.transferCargoGroup,
  polarRelayRig.polarBeamGroup,
  polarRelayRig.polarForwardGroup,
  polarRelayRig.lawyerWindow?.group,
  ...logoPreludeRig.warmRoots,
];

const startupExtraTextures = [...(contractRig.warmupTextures || [])];
const textureWarmTasks = [];
const sceneWarmup = createSceneWarmup({
  renderer,
  scene,
  camera,
  direct: () => !isUsingComposer(),
  skipRoots: startupWarmRoots,
  warmedTexSet: sharedWarmedTextures,
  extraTasks: textureWarmTasks,
  onLog: perfProbe.enabled ? (msg) => perfProbe.log(msg) : null,
});

let lastFrameTime = performance.now();
let startTimestamp = lastFrameTime;
let fpsFrameCount = 0;
let fpsWindowStart = lastFrameTime;
let currentFps = 60;
let perfPushAccum = 0;
let lowFpsStreak = 0;

// Страж FPS не учитывает окна замера, в которые попал прогрев сцены или смена стадии/листа:
// разовый лаг перехода не должен навсегда снижать качество (обратного повышения качества нет).
const FPS_GUARD_HOLD_MS = 1000;
// Если прогрев по какой-то причине не завершился, страж всё равно включается через это время
const WARMUP_GUARD_MAX_SEC = 24;
let fpsWindowTainted = false;
let fpsGuardHoldUntilMs = 0;
let lastGuardStage = state.stage;
let lastGuardPage = state.pageIndex;

function runFrame(now) {
  const nowMs = typeof now === 'number' ? now : performance.now();
  const maxDt = isSoftwareGl ? 0.65 : 0.05;
  const rawDtSec = Math.max(0.0001, (nowMs - lastFrameTime) / 1000);
  const dt = Math.min(rawDtSec, maxDt);
  lastFrameTime = nowMs;
  const elapsedSec = (nowMs - startTimestamp) * 0.001;

  if (nowMs < fpsGuardHoldUntilMs || (!sceneWarmup.done && elapsedSec < WARMUP_GUARD_MAX_SEC)) {
    fpsWindowTainted = true;
  }

  fpsFrameCount++;
  const fpsSpan = nowMs - fpsWindowStart;
  if (fpsSpan >= 500) {
    currentFps = (fpsFrameCount * 1000) / fpsSpan;
    fpsFrameCount = 0;
    fpsWindowStart = nowMs;

    // Автоматический страж производительности: при устойчивой просадке FPS сам облегчает рендер без мерцания
    const guardSample = shouldSampleFpsGuard({ elapsedSec, hidden: document.hidden, windowTainted: fpsWindowTainted });
    fpsWindowTainted = false;
    if (guardSample) {
      if (currentFps < 34) {
        lowFpsStreak++;
        if (lowFpsStreak >= 2) {
          if (stepDownPerformance(currentFps)) {
            lowFpsStreak = 0;
          }
        }
      } else {
        lowFpsStreak = 0;
      }
    } else {
      lowFpsStreak = 0;
    }
  }

  const stageBeforeUpdate = state.stage;
  const updateStartMs = perfProbe.enabled ? performance.now() : 0;
  stageRunner.update(dt, elapsedSec);
  // Автоматические переходы стадий происходят внутри update() и раньше в ?debug=perf не попадали.
  // Для них sync = время всего update() в кадре перехода.
  if (perfProbe.enabled && state.stage !== stageBeforeUpdate) {
    perfProbe.markEnterStage(`${state.stage} [авто]`, performance.now() - updateStartMs);
  }
  if (state.stage !== lastGuardStage || state.pageIndex !== lastGuardPage) {
    lastGuardStage = state.stage;
    lastGuardPage = state.pageIndex;
    fpsGuardHoldUntilMs = nowMs + FPS_GUARD_HOLD_MS;
    fpsWindowTainted = true;
  }

  // Фоновый прогрев оставшихся стадий запускается строго после окончания LOGO_PRELUDE и стартового облёта INTRO,
  // чтобы ни одна компиляция или загрузка текстуры не дёргала кадры заставки и спирального облёта.
  if (!sceneWarmup.done && shouldRunBackgroundWarmup({
    stage: state.stage,
    stageTimer: state.stageTimer,
    hasPlayedStartupIntro: state.hasPlayedStartupIntro,
  })) {
    sceneWarmup.step();
  }

  renderFrame(state.stage, spaceData.isWarpActive(), elapsedSec);
  perfProbe.onFrame(rawDtSec * 1000);
  debugReporter.onFrame(rawDtSec * 1000, currentFps);

  perfPushAccum += rawDtSec;
  if (perfPushAccum >= 0.25) {
    perfPushAccum = 0;
    hud.updatePerfStats({
      fps: currentFps,
      calls: sceneStats.calls,
      triangles: sceneStats.triangles,
      dpr: sceneStats.dpr,
      tierLabel: sceneStats.tierLabel || deviceProfile.label,
    });
  }
}

function scheduleNextTick() {
  if (isSoftwareGl) {
    afterDraw(() => tick(performance.now()));
  } else {
    requestAnimationFrame(tick);
  }
}

// Исключение внутри кадра раньше обрывало цепочку requestAnimationFrame: сцена «застывала» навсегда,
// а кнопки продолжали издавать звуки (обработчики кликов живут отдельно от цикла кадров).
// Теперь следующий кадр планируется всегда, а ошибка уходит в console.error (при ?debug=perf — в debug.log со стеком).
const TICK_ERROR_REPEAT_MS = 2000;
let lastTickErrorKey = '';
let lastTickErrorAtMs = -Infinity;
function tick(now) {
  try {
    runFrame(now);
  } catch (err) {
    const key = String(err?.message || err);
    const t = performance.now();
    if (key !== lastTickErrorKey || t - lastTickErrorAtMs >= TICK_ERROR_REPEAT_MS) {
      lastTickErrorKey = key;
      lastTickErrorAtMs = t;
      console.error(`SECUDEX: ошибка в кадре анимации на стадии ${state.stage} (цикл продолжает работу):`, err);
    }
  } finally {
    scheduleNextTick();
  }
}

// До запуска таймера анимации выставляем стартовую позу t=0 (открытый портал), параллельно компилируем
// стартовый контур (LOGO_PRELUDE + INTRO), отрисовываем начальный кадр и дожидаемся готовности GPU.
if (irisOverlay && state.stage === STAGES.LOGO_PRELUDE) {
  irisOverlay.style.opacity = '0';
}
stageRunner.update(0, 0);

const bootWarmStartMs = performance.now();
prewarmStartupRoots({
  renderer,
  scene,
  camera,
  roots: startupWarmRoots,
  extraTextures: startupExtraTextures,
  forComposer: isUsingComposer(),
  direct: !isUsingComposer(),
  warmedTexSet: sharedWarmedTextures,
  timeoutMs: 4200,
})
  .then(() => {
    renderFrame(state.stage, spaceData.isWarpActive(), 0);
    return waitForGpuIdle(renderer, 1800);
  })
  .finally(() => {
    if (perfProbe.enabled) {
      perfProbe.log(`startup prewarm ready in ${(performance.now() - bootWarmStartMs).toFixed(0)}ms`);
    }
    lastFrameTime = performance.now();
    startTimestamp = lastFrameTime;
    fpsWindowStart = lastFrameTime;
    fpsFrameCount = 0;
    scheduleNextTick();
  });
