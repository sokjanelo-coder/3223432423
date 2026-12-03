import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGES,
  STAGE_DURATIONS,
  INTRO_TIME_SCALE,
  CONTRACT_PAGES,
  CAMERA_LIMITS,
  LOGO_PRELUDE_AUDIO_URL,
  ASSISTANT_GREET_AUDIO_URL,
  ASSISTANT_GREET_TEXT,
  AUDIO_TRACKS,
  getPageDuration,
  clampOrbitAngles,
  getNextUserAction,
  getStageHintText,
  getSlideGroup,
  shouldPlayStartupIntro,
  shouldShowHudOverlays,
  getLogoPreludeState,
  getLogoPreludeLayout,
  CONTRACT_TUNNEL_START_Z,
  CONTRACT_PORTAL_Z,
  CONTRACT_TARGET_Z,
  getContractDropState,
  getBriefProjectionState,
  getPolarAscentCameraState,
  getContinuousPolarRelayState,
  computeDataStreamPoint,
  computeCinemaOptics,
  getPagePairIndices,
  getStorageTelemetry,
  getRulerStepStates,
  DEVICE_TIERS,
  detectDeviceTier,
  getDeviceProfile,
  resolveRenderDpr,
  MIN_RENDER_DPR,
  getTransferRiskCardState,
  getRiskProjectionCameraState,
  computeSpaceFlightMotion,
  getContractBalanceState,
  computeChamferOctagonProfile,
  getAtlasBandOffsetV,
  shouldSampleFpsGuard,
  shouldRunBackgroundWarmup,
  shouldShowAssistantCallButton,
  enforceSecudexObstacleClearance,
  stepAssistantPositionAroundObstacles,
  computeAssistantStageBehavior,
  computeAssistantFlightPose,
  computeAssistantMixerBarHeight,
  computeAssistantEyeGaze,
  computeAssistantBlinkOpenness,
  ASSISTANT_CLICK_LOOK_DURATION_SEC,
  ASSISTANT_ACTION_BUTTON_GLANCE_SEC,
  isAssistantActionStage,
  ASSISTANT_SYSTEM_INSTRUCTION_PRESET,
  ASSISTANT_ARRIVAL_GREETINGS,
  SECUDEX_VERIFICATION_GUARANTEE_INFO,
  GEMINI_LIVE_DEFAULT_MODEL,
  sanitizeGeminiApiKey,
  buildGeminiLiveWsUrl,
  describeAssistantSceneEnvironment,
  buildAssistantSystemInstruction,
  buildAssistantPhantomGreetingPrompt,
  buildGeminiLiveClientTurnMessage,
  buildGeminiLiveSetupMessage,
  pickRandomArrivalGreeting,
} from './timeline.js';
import { createDebugReporter } from './src/core/debugReporter.js';
import {
  createGeminiLiveClient,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
  parsePcmSampleRate,
  parseGeminiLiveServerMessage,
} from './src/audio/geminiLiveClient.js';
import fs from 'node:fs/promises';

function makeDebugReporterHarness(stageRef) {
  const sent = [];
  const handlers = {};
  const consoleCalls = [];
  const clock = { t: 0 };
  const win = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    removeEventListener: (type) => { delete handlers[type]; },
    document: { hidden: false },
    console: { error: (...args) => { consoleCalls.push(args); } },
  };
  const originalConsoleError = win.console.error;
  const nav = { sendBeacon: (url, body) => { sent.push({ url, ...JSON.parse(body) }); return true; } };
  const reporter = createDebugReporter({
    enabled: true, win, nav, now: () => clock.t, getStage: () => stageRef.stage,
  });
  return { sent, handlers, consoleCalls, clock, win, originalConsoleError, reporter };
}

test('page scan duration accelerates progressively across pages', () => {
  const d0 = getPageDuration(0);
  const d1 = getPageDuration(1);
  const d2 = getPageDuration(2);
  const d3 = getPageDuration(3);
  const d4 = getPageDuration(4);
  assert.ok(d0 > d1 && d1 > d2 && d2 > d3 && d3 > d4);
  assert.ok(d0 >= 4.0, 'extended scan duration gives ample time for flip and disintegration');
  assert.equal(CONTRACT_PAGES.length, 5);
  assert.ok(CONTRACT_PAGES.some(p => /поставк/i.test(p.riskText) || /поставк/i.test(p.header)));
  assert.ok(CONTRACT_PAGES.some(p => /650\s*000/.test(p.riskText)));
});

test('beam ascent duration is 2.5 seconds as requested', () => {
  assert.equal(STAGE_DURATIONS.beam_ascent, 2.5);
});

test('free camera orbit allows full 360 horizontal and unrestricted vertical rotation outside animations', () => {
  assert.equal(CAMERA_LIMITS.minAzimuthAngle, -Infinity);
  assert.equal(CAMERA_LIMITS.maxAzimuthAngle, Infinity);
  const fullSpin = clampOrbitAngles(Math.PI * 2.5, 0.15);
  assert.equal(fullSpin.azimuth, Math.PI * 2.5);
  assert.equal(fullSpin.polar, 0.15);

  const behind = clampOrbitAngles(-Math.PI, 2.6);
  assert.equal(behind.azimuth, -Math.PI);
  assert.equal(behind.polar, 2.6);
});

test('button actions and stage hints map cleanly across stages without stale intro text', () => {
  assert.equal(getNextUserAction(STAGES.INTRO)?.action, 'start_scan');
  assert.equal(getNextUserAction(STAGES.SCAN_PAUSED)?.action, 'start_transfer');
  assert.equal(getNextUserAction(STAGES.LOGO_REVEAL)?.action, 'restart');
  assert.equal(getNextUserAction(STAGES.CONTRACT_DROP), null);
  assert.equal(getNextUserAction(STAGES.CONTRACT_BRIEF), null);
  assert.equal(getNextUserAction(STAGES.SCAN), null);
  assert.equal(getSlideGroup(STAGES.CONTRACT_DROP), 'slide-1');
  assert.equal(getSlideGroup(STAGES.CONTRACT_BRIEF), 'slide-1');
  assert.equal(getSlideGroup(STAGES.BEAM_ASCENT), 'slide-3');

  assert.notEqual(getStageHintText(STAGES.WINDOW_FOCUS), getStageHintText(STAGES.INTRO));
  assert.ok(/юрист/i.test(getStageHintText(STAGES.BEAM_ASCENT)));
  assert.ok(/поставк/i.test(getStageHintText(STAGES.SCAN_PAUSED)));
});

test('startup quadcopter and zoom intro only plays once on initial launch', () => {
  assert.equal(shouldPlayStartupIntro(false, STAGES.INTRO), true);
  assert.equal(shouldPlayStartupIntro(true, STAGES.INTRO), false);
  assert.equal(shouldPlayStartupIntro(false, STAGES.SCAN), false);
});

test('HUD stays hidden until initial startup intro completes', () => {
  assert.equal(shouldShowHudOverlays(false, STAGES.LOGO_PRELUDE, 1.5, 6.2), false);
  assert.equal(shouldShowHudOverlays(false, STAGES.INTRO, 2.0, 6.2), false);
  assert.equal(shouldShowHudOverlays(false, STAGES.INTRO, 6.2, 6.2), true);
  assert.equal(shouldShowHudOverlays(true, STAGES.INTRO, 1.0, 6.2), true);
  assert.equal(shouldShowHudOverlays(false, STAGES.CONTRACT_DROP, 0.5, 6.2), true);
});

test('getLogoPreludeState: starts at open portal frame, flies to SECUDEX platform center, smoothly joins INTRO without extra splash phases', () => {
  assert.equal(LOGO_PRELUDE_AUDIO_URL, '/audio.mp3');
  const dur = STAGE_DURATIONS.logo_prelude;
  assert.equal(dur, 5.4);
  const L = getLogoPreludeLayout(false);
  const st = (t, mob = false) => getLogoPreludeState(t, mob, dur, {});
  const camAt = (s) => [s.camX, s.camY, s.camZ];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const angleTo = (s, p) => {
    const f = [s.lookX - s.camX, s.lookY - s.camY, s.lookZ - s.camZ];
    const d = [p.x - s.camX, p.y - s.camY, p.z - s.camZ];
    const dot = f[0] * d[0] + f[1] * d[1] + f[2] * d[2];
    return Math.acos(Math.min(1, dot / Math.hypot(...f) / Math.hypot(...d))) * 180 / Math.PI;
  };

  // Портал далеко и выше платформы; его ось проходит через платформу
  assert.ok(L.center.y > 20 && Math.hypot(L.center.x, L.center.z) > 60, 'portal stands far away and high');

  // Старт (t = 0): портал уже полностью раскрыт, вуали нет, камера прямо перед прорывом смотрит на платформу
  const start = st(0);
  assert.equal(start.darkAlpha, 0, 'no black veil on start');
  assert.ok(Math.abs(start.camSide - L.hoverDist) < 1e-6, 'camera starts directly at the open portal frame');
  assert.ok(angleTo(start, L.target) < 0.5, 'camera aims straight through the open portal at platform center');
  assert.equal(start.open, 1);
  assert.equal(start.curl, 1);
  assert.equal(start.portalVisible, true);
  assert.equal(start.logoAlpha, 0);
  assert.equal(start.flash, 0);
  assert.equal(start.upY, 1, 'no roll');
  for (const c of start.comets) assert.equal(c.alpha, 0, 'no stars or scanners');

  // Пролёт сквозь портал к платформе: сторона меняется, взгляд держит платформу
  const through = st(2.6);
  assert.ok(through.camSide < 0, 'camera has flown through the rift');
  assert.ok(angleTo(through, L.target) < 2, 'platform ahead during the flight');
  assert.equal(through.logoAlpha, 0, 'no logo in rift');
  assert.equal(through.flash, 0, 'no flash');

  // Аудио за 3 с до конца
  assert.equal(st(dur - 3.05).shouldTriggerAudio, false);
  assert.equal(st(dur - 2.95).shouldTriggerAudio, true);

  // Конец заставки — ровно стартовая поза облёта INTRO, портал скрыт, туман восстановлен
  const end = st(dur);
  assert.equal(end.flash, 0);
  assert.equal(end.portalVisible, false);
  assert.equal(end.fogScale, 1, 'scene fog restored for the flyaround');
  assert.ok(Math.abs(end.camX - Math.sin(1.25) * 14.4) < 1e-6);
  assert.ok(Math.abs(end.camY - 13.4) < 1e-6);
  assert.ok(Math.abs(end.camZ - Math.cos(1.25) * 14.4) < 1e-6);
  assert.ok(Math.abs(end.lookY - 3.45) < 1e-6);
  assert.ok(Math.abs(end.lookZ - (-0.2)) < 1e-6);
  assert.ok(Math.abs(end.upY - 1) < 1e-9);
  assert.equal(end.fov, 48);
  const endMob = st(dur, true);
  assert.ok(Math.abs(endMob.camX - Math.sin(1.25) * 16.8) < 1e-6);

  // Непрерывность без рывков на всём пролёте и при стыковке с INTRO
  for (const mob of [false, true]) {
    let prev = st(0, mob);
    for (let i = 1; i <= Math.round(dur * 60); i++) {
      const s = st(i / 60, mob);
      const jump = dist(camAt(s), camAt(prev));
      assert.ok(jump < 1.2, `camera jump ${jump.toFixed(3)} at ${(i / 60).toFixed(3)}s`);
      assert.equal(s.flash, 0);
      assert.equal(s.logoAlpha, 0);
      prev = s;
    }
  }

  // 3D-логотип над кубом в заставке стоит как в облёте
  const bal = getContractBalanceState(STAGES.LOGO_PRELUDE, 0, 0, 0, 3.0);
  assert.equal(bal.mode, 'logo');
  assert.equal(bal.logoScale, 1);
});

test('INTRO flyaround is slowed down by INTRO_TIME_SCALE', () => {
  assert.equal(INTRO_TIME_SCALE, 1.2);
  assert.ok(Math.abs(STAGE_DURATIONS.intro - 6.2 * INTRO_TIME_SCALE) < 1e-9);
});

test('getContractDropState brings contract frontally from rear tunnel through main portal window and digitizes smoothly without flagship laser', () => {
  const start = getContractDropState(0.0);
  assert.equal(start.posY, 0.1);
  assert.equal(start.posZ, CONTRACT_TUNNEL_START_Z);
  assert.equal(start.spinY, 0);
  assert.equal(start.beamOpacity, 0, 'flagship laser beam is disabled');
  assert.equal(start.capsuleOpacity, 0, 'flagship drop capsule is disabled');
  assert.equal(start.contractReveal, 1);

  const midTunnel = getContractDropState(0.28);
  assert.ok(midTunnel.posZ > start.posZ && midTunnel.posZ < CONTRACT_PORTAL_Z, 'glides forward inside rear tunnel toward main window');
  assert.equal(midTunnel.beamOpacity, 0);

  const portalPass = getContractDropState(0.60);
  assert.ok(Math.abs(portalPass.posZ - CONTRACT_PORTAL_Z) < 0.8, 'passes smoothly through main portal window plane');
  assert.ok(portalPass.portalEnergy > 0.75, 'main window energizes during contract passage');
  assert.ok(portalPass.digitizeIntensity > 0.7, 'digitization sweep is active across the window');
  assert.ok(portalPass.digitizeProgress > 0.15 && portalPass.digitizeProgress < 0.9);

  const end = getContractDropState(1.0);
  assert.equal(end.posY, 0.1);
  assert.equal(end.posZ, CONTRACT_TARGET_Z);
  assert.equal(end.scale, 1);
  assert.equal(end.contractReveal, 1);
  assert.equal(end.beamOpacity, 0);
  assert.equal(end.capsuleOpacity, 0);
  assert.equal(end.portalEnergy, 0);
  assert.equal(end.digitizeProgress, 1);
  assert.equal(end.digitizeIntensity, 0);
});

test('getBriefProjectionState advances projection toward camera frontally and reveals 3 lines sequentially', () => {
  const early = getBriefProjectionState(0.10, false);
  assert.ok(early.posZ < 6.5);

  const mid = getBriefProjectionState(0.46, false);
  assert.equal(mid.lines[0].alpha, 1);
  assert.ok(mid.lines[1].alpha > 0.4);
  assert.equal(mid.lines[2].alpha, 0);
  assert.ok(mid.posZ > 7.5, 'projection moves closer to user camera for easy reading');
  assert.ok(mid.posX > 1.0 && mid.posX < 2.6, 'projection stays slightly right of cube center');

  const full = getBriefProjectionState(0.80, false);
  assert.equal(full.lines[0].alpha, 1);
  assert.equal(full.lines[1].alpha, 1);
  assert.equal(full.lines[2].alpha, 1);
  assert.equal(full.lines[2].slideY, 0);
});

test('getPolarAscentCameraState tracks beam vertically from front and pans synchronously toward distant lawyer window', () => {
  const a = getPolarAscentCameraState(0.1, false);
  const b = getPolarAscentCameraState(0.65, false);
  const c = getPolarAscentCameraState(1.0, false);
  assert.equal(a.camZ, b.camZ);
  assert.equal(b.camZ, c.camZ);
  assert.ok(a.camZ > 12, 'camera remains well in front of the vertical beam at z = -1.3');
  assert.ok(a.camY < b.camY && b.camY < c.camY);
  assert.equal(c.camY, 138);
  assert.equal(a.lookZ, -1.3);
  assert.ok(b.lookZ < -10, 'camera begins looking toward distant lawyer window synchronously during ascent');
  assert.equal(c.lookZ, -142);
  assert.equal(c.forwardBeamProgress, 1);
  assert.equal(c.windowReveal, 1);
});

test('computeDataStreamPoint smoothly updates x, y, z within radial bounds', () => {
  const radius = 2.55;
  const outA = { x: 0, y: 0, z: 0 };
  const outB = { x: 0, y: 0, z: 0 };
  computeDataStreamPoint(radius, 1.2, 0.8, 0.655, 0, 1, outA);
  computeDataStreamPoint(radius, 1.2, 0.8, 0.655, 0.5, 1, outB);

  const distA = Math.hypot(outA.x, outA.y, outA.z);
  const distB = Math.hypot(outB.x, outB.y, outB.z);
  assert.ok(distA >= radius * 0.55 && distA <= radius * 0.75);
  assert.ok(distB >= radius * 0.55 && distB <= radius * 0.75);
  assert.notEqual(outA.x, outB.x);
  assert.notEqual(outA.y, outB.y);
  assert.notEqual(outA.z, outB.z);
});

test('computeCinemaOptics keeps contract and near AI spheres razor-sharp without blur or glare', () => {
  const scanOpt = computeCinemaOptics(STAGES.SCAN, 18.5, false);
  assert.equal(scanOpt.focus, 18.5);
  assert.equal(scanOpt.aperture, 0);
  assert.equal(scanOpt.chromaAmount, 0);
  assert.ok(scanOpt.bloomStrength >= 0.12 && scanOpt.bloomStrength <= 0.28);

  const focusOpt = computeCinemaOptics(STAGES.WINDOW_FOCUS, 18, false);
  assert.equal(focusOpt.aperture, 0, 'lawyer window focus must stay crisp with zero DOF blur');

  const warpOpt = computeCinemaOptics(STAGES.WINDOW_RUSH, 120, true);
  assert.equal(warpOpt.focus, 120);
  assert.equal(warpOpt.aperture, 0);
  assert.ok(warpOpt.chromaAmount > scanOpt.chromaAmount);

  const endOpt = computeCinemaOptics(STAGES.LOGO_REVEAL, 10, false);
  assert.equal(endOpt.aperture, 0);
});

test('getContinuousPolarRelayState smoothly bridges BEAM_ASCENT -> WINDOW_FOCUS -> WINDOW_RUSH with C1 continuity', () => {
  const ascentEnd = getContinuousPolarRelayState(STAGES.BEAM_ASCENT, STAGE_DURATIONS.beam_ascent, false);
  const focusStart = getContinuousPolarRelayState(STAGES.WINDOW_FOCUS, 0, false);
  assert.ok(Math.abs(ascentEnd.camY - focusStart.camY) < 0.05);
  assert.ok(Math.abs(ascentEnd.camZ - focusStart.camZ) < 0.05);
  assert.ok(Math.abs(ascentEnd.lookZ - focusStart.lookZ) < 0.05);

  const focusEnd = getContinuousPolarRelayState(STAGES.WINDOW_FOCUS, STAGE_DURATIONS.window_focus, false);
  const rushStart = getContinuousPolarRelayState(STAGES.WINDOW_RUSH, 0, false);
  assert.ok(Math.abs(focusEnd.camY - rushStart.camY) < 0.05);
  assert.ok(Math.abs(focusEnd.camZ - rushStart.camZ) < 0.05);
  assert.ok(Math.abs(focusEnd.fov - rushStart.fov) < 0.05);

  const rushEnd = getContinuousPolarRelayState(STAGES.WINDOW_RUSH, STAGE_DURATIONS.window_rush, false);
  assert.ok(rushEnd.camZ < -120, 'camera rushes all the way into the lawyer portal');
  assert.ok(rushEnd.fov > focusStart.fov, 'FOV smoothly widens into warp');
});

test('getPagePairIndices pre-selects next page beneath current sheet and marks final page cleanly', () => {
  assert.deepEqual(getPagePairIndices(0, 5), { currentIdx: 0, nextIdx: 1, hasNext: true });
  assert.deepEqual(getPagePairIndices(3, 5), { currentIdx: 3, nextIdx: 4, hasNext: true });
  assert.deepEqual(getPagePairIndices(4, 5), { currentIdx: 4, nextIdx: 4, hasNext: false });
});

test('getStorageTelemetry computes battery percentage, IDX-S, K-RISK, and bus flow progressively', () => {
  const idle = getStorageTelemetry(0, 0);
  assert.equal(idle.chargePct, 0);
  assert.equal(idle.indexCoeff, 0);
  assert.equal(idle.riskCoeff, 0);

  const midPull = getStorageTelemetry(1, 0.5);
  assert.equal(midPull.chargePct, 30);
  assert.ok(midPull.indexCoeff > 0.3);
  assert.ok(midPull.riskCoeff > 0.2);
  assert.ok(midPull.flowMbps > 400);

  const full = getStorageTelemetry(5, 0);
  assert.equal(full.chargePct, 100);
  assert.equal(full.storedCount, 5);
  assert.equal(full.indexCoeff, 1.25);
  assert.equal(full.riskCoeff, 0.84);
});

test('getRulerStepStates marks done/active/upcoming stages and includes live risk & battery details', () => {
  const steps = getRulerStepStates(STAGES.SCAN, 2, 2);
  assert.equal(steps.length, 6);
  assert.equal(steps[0].status, 'done');
  assert.equal(steps[1].status, 'done');
  assert.equal(steps[2].status, 'active');
  assert.equal(steps[3].status, 'upcoming');
  assert.ok(steps[2].detailLines.some(l => /лист 3\/5/i.test(l)));
  assert.ok(steps[2].detailLines.some(l => /40%/.test(l)));
});

test('device tier classification distinguishes weak phone, laptop, and desktop PC with explicit override', () => {
  assert.equal(detectDeviceTier({ width: 390, height: 844, cores: 4, memoryGb: 4, coarsePointer: true }), DEVICE_TIERS.MOBILE);
  assert.equal(detectDeviceTier({ width: 1280, height: 720, cores: 4, memoryGb: 8, coarsePointer: false }), DEVICE_TIERS.LAPTOP);
  assert.equal(detectDeviceTier({ width: 1440, height: 900, cores: 8, memoryGb: 8, coarsePointer: false }), DEVICE_TIERS.PC);
  assert.equal(detectDeviceTier({ width: 1440, height: 900, cores: 8, memoryGb: 8, forcedTier: 'mobile' }), DEVICE_TIERS.MOBILE);

  const pc = getDeviceProfile({ width: 1440, height: 900, cores: 8, memoryGb: 8 });
  const mob = getDeviceProfile({ width: 390, height: 844, cores: 4, memoryGb: 4, coarsePointer: true });
  assert.ok(pc.starCount > mob.starCount);
  assert.ok(pc.galaxyNebulaLayers > mob.galaxyNebulaLayers);
  assert.ok(pc.maxDpr > mob.maxDpr);
  assert.equal(mob.anamorphicStreak, false);
  assert.equal(pc.anamorphicStreak, true);
});

test('render pixelRatio never drops below 1 on any tier, antialias stays on, resolution is not used to gain FPS', () => {
  assert.equal(MIN_RENDER_DPR, 1);
  const envs = [
    { width: 390, height: 844, cores: 4, memoryGb: 4, coarsePointer: true },
    { width: 1280, height: 720, cores: 4, memoryGb: 8 },
    { width: 1920, height: 1080, cores: 12, memoryGb: 16 },
  ];
  for (const env of envs) {
    const p = getDeviceProfile(env);
    assert.ok(p.minDpr >= 1, `minDpr >= 1 for ${p.tier}`);
    assert.ok(p.maxDpr >= p.minDpr);
    assert.equal(p.antialias, true);
    assert.ok(p.msaaSamples > 0, `MSAA enabled in post-processing target for ${p.tier}`);
    assert.ok(p.geometryDetail > 0 && p.geometryDetail <= 1);
  }
  const pc = getDeviceProfile(envs[2]);
  const mob = getDeviceProfile(envs[0]);
  assert.ok(pc.geometryDetail > mob.geometryDetail, 'weaker devices lose polygons, not pixels');

  // Низкий DPR экрана (0.5, зум браузера) и любые «экономные» запросы поднимаются до 1
  assert.equal(resolveRenderDpr({ devicePixelRatio: 0.5, maxDpr: 1.25 }), 1);
  assert.equal(resolveRenderDpr({ devicePixelRatio: 1, maxDpr: 0.75 }), 1);
  assert.equal(resolveRenderDpr({ devicePixelRatio: 2, maxDpr: 0.8, minDpr: 0.5 }), 1);
  assert.equal(resolveRenderDpr({ devicePixelRatio: Number.NaN, maxDpr: 1.25 }), 1);
  assert.equal(resolveRenderDpr({ devicePixelRatio: 3, maxDpr: 1.25 }), 1.25);
  assert.equal(resolveRenderDpr({ devicePixelRatio: 1.1, maxDpr: 1.5 }), 1.1);
  assert.equal(resolveRenderDpr({ devicePixelRatio: 2, maxDpr: 1.5, isSoftwareGl: true }), 1);
});

test('computeCinemaOptics scales bloom and anamorphic flare by device profile while keeping aperture 0', () => {
  const pc = getDeviceProfile({ width: 1920, height: 1080, cores: 12, memoryGb: 16 });
  const mob = getDeviceProfile({ width: 390, height: 844, cores: 4, memoryGb: 2, coarsePointer: true });

  const pcOpt = computeCinemaOptics(STAGES.VERDICT, 15, false, pc);
  const mobOpt = computeCinemaOptics(STAGES.VERDICT, 15, false, mob);
  assert.equal(pcOpt.aperture, 0);
  assert.equal(mobOpt.aperture, 0);
  assert.ok(pcOpt.bloomStrength > mobOpt.bloomStrength);
  assert.ok(pcOpt.bloomStrength <= 0.28);
  assert.ok(pcOpt.anamorphicAmount > 0);
  assert.equal(mobOpt.anamorphicAmount, 0);
});

test('getTransferRiskCardState staggers absorbed risk projections along transfer curves cleanly', () => {
  const firstEarly = getTransferRiskCardState(0.08, 0, 5);
  const lastEarly = getTransferRiskCardState(0.08, 4, 5);
  assert.equal(firstEarly.visible, true);
  assert.equal(lastEarly.visible, false);

  const midCard = getTransferRiskCardState(0.55, 2, 5);
  assert.equal(midCard.visible, true);
  assert.ok(midCard.curveT > 0.2 && midCard.curveT < 0.9);
  assert.ok(midCard.opacity > 0.5);

  const arriving = getTransferRiskCardState(0.90, 4, 5);
  assert.equal(arriving.visible, true);
  assert.ok(arriving.absorbPulse > 0);
});

test('getRiskProjectionCameraState zooms in rapidly to read each risk projection and pulls back smoothly', () => {
  const start = getRiskProjectionCameraState(0, false);
  assert.equal(start.focusWeight, 0);
  assert.equal(start.camZ, 16.4);
  assert.equal(start.projAlpha, 0);

  const readPc = getRiskProjectionCameraState(0.40, false);
  assert.equal(readPc.focusWeight, 1);
  assert.equal(readPc.projAlpha, 1);
  assert.ok(readPc.camZ < 6.0, 'desktop camera zooms right up to risk projection');
  assert.ok(Math.abs(readPc.lookY - readPc.projY) < 0.01);

  const readMob = getRiskProjectionCameraState(0.45, true);
  assert.equal(readMob.focusWeight, 1);
  assert.equal(readMob.projAlpha, 1);
  assert.ok(readMob.camZ <= 9.8 && readMob.camZ >= 9.0, 'mobile camera frames wide card cleanly within portrait viewport');

  const end = getRiskProjectionCameraState(1.0, false);
  assert.equal(end.focusWeight, 0);
  assert.equal(end.camZ, 16.4);
  assert.equal(end.projAlpha, 0);
});

test('computeSpaceFlightMotion generates directional forward/backward star motion and fades out at rest', () => {
  const rest = computeSpaceFlightMotion({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0.016, 0);
  assert.equal(rest.opacity, 0);

  const forwardRush = computeSpaceFlightMotion({ x: 0, y: 0, z: -45 }, { x: 0, y: 0, z: -30 }, 0.016, 0);
  assert.ok(forwardRush.vz > 20, 'camera moving forward (-Z) causes stars to stream toward viewer (+Z)');
  assert.ok(forwardRush.opacity > 0.5);

  const backwardPull = computeSpaceFlightMotion({ x: 0, y: 0, z: 45 }, { x: 0, y: 0, z: 30 }, 0.016, 0);
  assert.ok(backwardPull.vz < -20, 'camera pulling back (+Z) causes stars to stream away into depth (-Z)');
  assert.ok(backwardPull.opacity > 0.5);
});

test('getContractBalanceState transforms SECUDEX logo into Cyber-Scales weighted toward Supplier then restores logo on Transfer', () => {
  const pre = getContractBalanceState(STAGES.CONTRACT_BRIEF, 0, 0, 0, 1.0);
  assert.equal(pre.mode, 'logo');
  assert.equal(pre.logoScale, 1);
  assert.equal(pre.scalesReveal, 0);
  assert.equal(pre.supplierPct, 50);
  assert.equal(pre.clientPct, 50);

  const midTransform = getContractBalanceState(STAGES.SCAN, 0, 0, 0, 0.55);
  assert.equal(midTransform.mode, 'transform_to_scales');
  assert.ok(midTransform.logoSplit > 0.5);
  assert.ok(midTransform.scalesReveal > 0.2);

  const midScan = getContractBalanceState(STAGES.SCAN, 2, 0.7, 2, 1.9);
  assert.equal(midScan.mode, 'scales');
  assert.equal(midScan.scalesReveal, 1);
  assert.ok(midScan.supplierPct > 65 && midScan.supplierPct < 80);
  assert.equal(midScan.supplierPct + midScan.clientPct, 100);
  assert.ok(midScan.tiltRad > 0.15, 'positive tiltRad drops Supplier (left) pan downward');
  assert.equal(midScan.activeWeightsCount, 3);

  const pausedFull = getContractBalanceState(STAGES.SCAN_PAUSED, 4, 0, 5, 0.2);
  assert.equal(pausedFull.supplierPct, 84);
  assert.equal(pausedFull.clientPct, 16);
  assert.equal(pausedFull.activeWeightsCount, 5);

  const transferAbsorb = getContractBalanceState(STAGES.TRANSFER, 4, 0, 5, STAGE_DURATIONS.transfer * 0.26);
  assert.equal(transferAbsorb.mode, 'absorb_scales');
  assert.ok(transferAbsorb.absorbProgress > 0.3);

  const transferRestore = getContractBalanceState(STAGES.TRANSFER, 4, 0, 5, STAGE_DURATIONS.transfer * 0.90);
  assert.equal(transferRestore.mode, 'logo');
  assert.equal(transferRestore.scalesReveal, 0);
  assert.ok(transferRestore.logoScale > 0.95);
});

test('computeChamferOctagonProfile computes flat 8-vertex chamfered rectangular cross-section within bounds', () => {
  const prof = computeChamferOctagonProfile(4.0, 1.2, 2.0, 0.35, 0.08);
  assert.equal(prof.points.length, 8);
  assert.ok(Math.abs(prof.outerWidth - 4.0) < 1e-6);
  assert.ok(Math.abs(prof.outerHeight - 1.2) < 1e-6);
  assert.ok(Math.abs(prof.outerDepth - 2.0) < 1e-6);
  assert.equal(prof.edge, 0.08);
  assert.equal(prof.corner, 0.35);

  const flatBox = computeChamferOctagonProfile(2.0, 1.0, 1.0, 0, 0);
  assert.equal(flatBox.points.length, 4);
});

test('getContractDropState and getRiskProjectionCameraState maintain continuity across phase boundaries', () => {
  const beforeSplit = getContractDropState(0.4599);
  const afterSplit = getContractDropState(0.46);
  assert.ok(Math.abs(beforeSplit.scale - afterSplit.scale) < 0.005);
  assert.ok(Math.abs(beforeSplit.spinY - afterSplit.spinY) < 0.01);

  const camA = getRiskProjectionCameraState(0.0);
  const camB = getRiskProjectionCameraState(0.02);
  const camPeak = getRiskProjectionCameraState(0.35);
  assert.equal(camA.focusWeight, 0);
  assert.ok(camB.focusWeight > 0 && camB.focusWeight < 0.05, 'quintic smootherstep starts smoothly with zero jump');
  assert.equal(camPeak.focusWeight, 1);
});

test('getAtlasBandOffsetV selects a pre-rendered card band of a top-to-bottom canvas atlas without redraw', () => {
  const total = CONTRACT_PAGES.length;
  assert.equal(getAtlasBandOffsetV(0, total), 0.8, 'first card is the top band of the canvas (highest V)');
  assert.equal(getAtlasBandOffsetV(total - 1, total), 0, 'last card is the bottom band');
  for (let i = 0; i < total; i++) {
    const off = getAtlasBandOffsetV(i, total);
    assert.ok(off >= 0 && off + 1 / total <= 1 + 1e-9, 'band stays inside the texture');
    if (i > 0) assert.ok(off < getAtlasBandOffsetV(i - 1, total), 'bands do not overlap');
  }
  assert.equal(getAtlasBandOffsetV(-3, total), getAtlasBandOffsetV(0, total), 'index is clamped from below');
  assert.equal(getAtlasBandOffsetV(99, total), 0, 'index is clamped from above');
  assert.equal(getAtlasBandOffsetV(0, 1), 0, 'single-band atlas has no offset');
  assert.equal(getAtlasBandOffsetV(NaN, total), getAtlasBandOffsetV(0, total));
});

test('shouldSampleFpsGuard ignores FPS windows tainted by warmup or stage transitions', () => {
  assert.equal(shouldSampleFpsGuard({ elapsedSec: 5, hidden: false, windowTainted: false }), true);
  assert.equal(shouldSampleFpsGuard({ elapsedSec: 5, hidden: false, windowTainted: true }), false, 'transition/warmup lag must not lower quality');
  assert.equal(shouldSampleFpsGuard({ elapsedSec: 5, hidden: true, windowTainted: false }), false, 'hidden tab is throttled by the browser');
  assert.equal(shouldSampleFpsGuard({ elapsedSec: 0.8, hidden: false, windowTainted: false }), false, 'startup is not sampled');
  assert.equal(shouldSampleFpsGuard(), false);
});

test('shouldRunBackgroundWarmup holds off during logo_prelude and startup intro flyaround, then resumes on idle', () => {
  assert.equal(shouldRunBackgroundWarmup({ stage: STAGES.LOGO_PRELUDE, stageTimer: 0.5, hasPlayedStartupIntro: false }), false);
  assert.equal(shouldRunBackgroundWarmup({ stage: STAGES.LOGO_PRELUDE, stageTimer: 4.5, hasPlayedStartupIntro: false }), false);
  assert.equal(shouldRunBackgroundWarmup({ stage: STAGES.INTRO, stageTimer: 0.0, hasPlayedStartupIntro: false }), false);
  assert.equal(shouldRunBackgroundWarmup({ stage: STAGES.INTRO, stageTimer: 5.9, hasPlayedStartupIntro: false }), false);
  assert.equal(shouldRunBackgroundWarmup({ stage: STAGES.INTRO, stageTimer: STAGE_DURATIONS.intro, hasPlayedStartupIntro: false }), true);
  assert.equal(shouldRunBackgroundWarmup({ stage: STAGES.INTRO, stageTimer: 1.0, hasPlayedStartupIntro: true }), true);
  assert.equal(shouldRunBackgroundWarmup({ stage: STAGES.SCAN, stageTimer: 0.1, hasPlayedStartupIntro: false }), true);
  assert.equal(shouldRunBackgroundWarmup(), false);
});

test('createDebugReporter is a no-op unless enabled and does not patch console.error', () => {
  const con = { error: () => {} };
  const originalError = con.error;
  const win = { addEventListener: () => { throw new Error('must not subscribe'); }, console: con };
  const reporter = createDebugReporter({ enabled: false, win });
  assert.equal(reporter.enabled, false);
  reporter.onFrame(500, 2);
  reporter.report('x', 'y');
  assert.equal(con.error, originalError);
});

test('createDebugReporter reports slow frames at most once per second with the worst frame and stage', () => {
  const stageRef = { stage: 'scan' };
  const { sent, clock, reporter } = makeDebugReporterHarness(stageRef);
  for (let i = 0; i < 20; i++) { clock.t += 16; reporter.onFrame(16, 60); }
  assert.equal(sent.length, 0, 'frames within 33 ms are not reported');

  clock.t += 50; reporter.onFrame(50, 42);
  assert.equal(sent.length, 1, 'first slow frame is reported immediately');
  assert.equal(sent[0].url, '/__debug_log');
  assert.equal(sent[0].type, 'slow-frame');
  assert.equal(sent[0].frameTimeMs, 50);
  assert.equal(sent[0].fps, 42);
  assert.equal(sent[0].stage, 'scan');
  assert.ok(!Number.isNaN(Date.parse(sent[0].timestamp)));

  clock.t += 40; reporter.onFrame(40, 30);
  clock.t += 90; reporter.onFrame(90, 30);
  clock.t += 45; reporter.onFrame(45, 30);
  assert.equal(sent.length, 1, 'slow frames inside the 1 s window are accumulated, not sent');

  clock.t += 900; reporter.onFrame(16, 30);
  assert.equal(sent.length, 2, 'accumulated slow frames are flushed once the window has passed');
  assert.equal(sent[1].frameTimeMs, 90, 'worst frame of the window');
  assert.match(sent[1].message, /: 3$/, 'number of slow frames in the window');

  reporter.onFrame(9000, 30);
  reporter.onFrame(NaN, 30);
  assert.equal(sent.length, 2, 'tab pauses and invalid values are ignored');
  reporter.dispose();
});

test('createDebugReporter flags a frame-time spike right after a stage change even below 33 ms', () => {
  const stageRef = { stage: 'scan' };
  const { sent, clock, reporter } = makeDebugReporterHarness(stageRef);
  for (let i = 0; i < 30; i++) { clock.t += 10; reporter.onFrame(10, 100); }
  clock.t += 25; reporter.onFrame(25, 100);
  assert.equal(sent.length, 0, 'the same frame without a stage change is not a spike');

  stageRef.stage = 'transfer';
  clock.t += 28; reporter.onFrame(28, 100);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, 'stage-spike');
  assert.equal(sent[0].stage, 'transfer');
  assert.equal(sent[0].frameTimeMs, 28);
  assert.match(sent[0].message, /scan → transfer/);

  for (let i = 0; i < 20; i++) { clock.t += 10; reporter.onFrame(10, 100); }
  clock.t += 2000; reporter.onFrame(28, 100);
  assert.equal(sent.length, 1, 'spike detection only covers the first frames of a new stage');
  reporter.dispose();
});

test('createDebugReporter forwards errors, rejections and console.error, throttling identical repeats', () => {
  const stageRef = { stage: 'verdict' };
  const { sent, handlers, consoleCalls, clock, win, originalConsoleError, reporter } = makeDebugReporterHarness(stageRef);

  const boom = new Error('boom');
  handlers.error({ message: 'Uncaught Error: boom', filename: 'main.js', lineno: 7, colno: 3, error: boom });
  assert.equal(sent[0].type, 'error');
  assert.match(sent[0].message, /boom @ main\.js:7:3/);
  assert.equal(sent[0].stack, boom.stack.slice(0, 4000));
  assert.equal(sent[0].stage, 'verdict');

  handlers.unhandledrejection({ reason: new Error('rejected') });
  assert.equal(sent[1].type, 'unhandledrejection');
  assert.equal(sent[1].message, 'rejected');

  for (let i = 0; i < 50; i++) { clock.t += 16; win.console.error('WebGL: INVALID_OPERATION', { code: 1282 }); }
  assert.equal(consoleCalls.length, 50, 'original console.error is always called');
  assert.equal(sent.length, 3, 'identical console errors are not sent every frame');
  assert.equal(sent[2].type, 'console.error');
  assert.equal(sent[2].message, 'WebGL: INVALID_OPERATION {"code":1282}');

  clock.t += 6000; win.console.error('WebGL: INVALID_OPERATION', { code: 1282 });
  assert.equal(sent.length, 4);
  assert.match(sent[3].message, /ещё 49 таких же/);

  reporter.dispose();
  assert.equal(win.console.error, originalConsoleError, 'dispose restores console.error');
  assert.equal(handlers.error, undefined);
});

test('createChamferedBoxGeometry keeps flat faces razor-flat while smoothing bevel normals and proportional UVs', async () => {
  const { createChamferedBoxGeometry } = await import('./src/core/geometryMerge.js');
  const geo = createChamferedBoxGeometry(9.8, 0.36, 7.4, { corner: 0.72, edge: 0.07 });
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');

  let flatTopVerts = 0;
  let bevelVariedTris = 0;
  let maxTopSpanU = -Infinity;
  let minTopSpanU = Infinity;

  for (let i = 0; i < pos.count; i += 3) {
    const n0x = norm.getX(i), n0y = norm.getY(i), n0z = norm.getZ(i);
    const n1x = norm.getX(i + 1), n1y = norm.getY(i + 1), n1z = norm.getZ(i + 1);
    const n2x = norm.getX(i + 2), n2y = norm.getY(i + 2), n2z = norm.getZ(i + 2);
    if (n0y > 0.99 && n1y > 0.99 && n2y > 0.99) {
      flatTopVerts += 3;
      maxTopSpanU = Math.max(maxTopSpanU, uv.getX(i), uv.getX(i + 1), uv.getX(i + 2));
      minTopSpanU = Math.min(minTopSpanU, uv.getX(i), uv.getX(i + 1), uv.getX(i + 2));
    } else if (Math.max(Math.abs(n0x), Math.abs(n0y), Math.abs(n0z)) < 0.96) {
      const diff01 = Math.hypot(n0x - n1x, n0y - n1y, n0z - n1z);
      const diff12 = Math.hypot(n1x - n2x, n1y - n2y, n1z - n2z);
      if (diff01 > 0.05 || diff12 > 0.05) bevelVariedTris++;
    }
  }

  assert.ok(flatTopVerts >= 6, 'top deck faces stay completely flat');
  assert.ok(bevelVariedTris > 0, 'bevel triangles smoothly roll vertex normals to eliminate specular staircase');
  assert.ok(maxTopSpanU - minTopSpanU > 2.0, 'wide platform deck tiles UVs proportionally instead of stretching 1 tile');
  geo.dispose();
});

test('shader materials apply Nyquist anti-aliasing on coordinate grid and clean glass rim without specular staircase', async () => {
  const { createSpatialCoordGridMat, createCubeGlassMat } = await import('./src/core/shaders.js');
  const gridMat = createSpatialCoordGridMat();
  const glassMat = createCubeGlassMat(false);
  assert.match(gridMat.fragmentShader, /nyquistFade/, 'coordinate grid applies per-axis Nyquist fade');
  assert.doesNotMatch(glassMat.fragmentShader, /innerBevelLine/, 'glass rim avoids 1px specular staircase line');
  gridMat.dispose();
  glassMat.dispose();
});

test('assistant call projection appears right after intro flyaround settles and hides during brief/polar finale', () => {
  assert.equal(shouldShowAssistantCallButton(false, STAGES.LOGO_PRELUDE, 2.0), false);
  assert.equal(shouldShowAssistantCallButton(false, STAGES.INTRO, STAGE_DURATIONS.intro - 0.2), false);
  assert.equal(shouldShowAssistantCallButton(false, STAGES.INTRO, STAGE_DURATIONS.intro + 0.1), false);
  assert.equal(shouldShowAssistantCallButton(false, STAGES.INTRO, STAGE_DURATIONS.intro + 0.5), true);
  assert.equal(shouldShowAssistantCallButton(true, STAGES.SCAN, 1.0), true);
  assert.equal(shouldShowAssistantCallButton(true, STAGES.CONTRACT_BRIEF, 0.5), false);
  assert.equal(shouldShowAssistantCallButton(true, STAGES.BEAM_ASCENT, 0.5), false);
  assert.equal(shouldShowAssistantCallButton(true, STAGES.LOGO_REVEAL, 0.5), false);
});

test('assistant deep-space perspective flight and 3D sound-wave mixer math behave smoothly', () => {
  const start = computeAssistantFlightPose(0, false, {}, null, 'approach');
  const early = computeAssistantFlightPose(0.05, false, {}, null, 'approach');
  const mid = computeAssistantFlightPose(0.5, false, {}, null, 'approach');
  const end = computeAssistantFlightPose(1, false, {}, null, 'approach');
  assert.ok(start.z < -100 && start.scale < 0.2, 'starts far in deep space in perspective');
  assert.ok(Math.abs(early.z - start.z) < 0.5, 'zero-jerk S-curve avoids abrupt jump at start');
  assert.ok(mid.z > start.z && mid.z < end.z, 'progresses smoothly forward toward platform');
  assert.ok(end.x > 4 && end.z > 2 && Math.abs(end.scale - 1) < 1e-6, 'arrives at hover pose at full scale');
  assert.ok(Math.abs(end.rotZ) < 1e-6, 'levels roll cleanly on arrival for straight projections');

  const depStart = computeAssistantFlightPose(0, false, {}, end, 'depart');
  const depMid = computeAssistantFlightPose(0.5, false, {}, end, 'depart');
  const depEnd = computeAssistantFlightPose(1, false, {}, end, 'depart');
  assert.ok(Math.abs(depStart.z - end.z) < 1e-5, 'departure begins smoothly from current hover pose');
  assert.ok(depMid.z < depStart.z && depEnd.z < -100 && depEnd.scale < 0.2, 'inverse perspective flight accelerates away into deep cosmos');

  const idleCenter = computeAssistantMixerBarHeight(7, 15, 1.2, 0, 0, 0);
  const speakCenter = computeAssistantMixerBarHeight(7, 15, 1.2, 1, 0, 0);
  const speakEdge = computeAssistantMixerBarHeight(0, 15, 1.2, 1, 0, 0);
  const listenCenter = computeAssistantMixerBarHeight(7, 15, 1.2, 0, 1, 0.85);
  assert.ok(speakCenter > idleCenter * 1.8, 'speaking raises center volumetric mixer waves');
  assert.ok(speakCenter > speakEdge, 'center recess bars rise higher than edge bars');
  assert.ok(listenCenter > idleCenter * 2.0 && listenCenter <= 1.0, 'listening mode drives bounded mixer peaks');

  assert.equal(ASSISTANT_GREET_AUDIO_URL, '/assistant_greet.mp3');
  assert.equal(ASSISTANT_GREET_TEXT, 'Обратитесь ко мне');
  assert.equal(AUDIO_TRACKS.assistant_greet.url, '/assistant_greet.mp3');
});

test('assistant performs full 360-degree turn toward stage action and follows/faces user camera', () => {
  const camFront = { x: 0, y: 0, z: 16.6 };
  const camBack = { x: 0, y: 2.0, z: -16.6 };
  const intro = computeAssistantStageBehavior({ stage: STAGES.INTRO, cameraPos: camFront });
  const dropStart = computeAssistantStageBehavior({ stage: STAGES.CONTRACT_DROP, stageTimer: 0.05, cameraPos: camFront });
  const dropEnd = computeAssistantStageBehavior({ stage: STAGES.CONTRACT_DROP, stageTimer: STAGE_DURATIONS.contract_drop, cameraPos: camFront });
  const scanLaser = computeAssistantStageBehavior({ stage: STAGES.SCAN, pageIndex: 0, pageTimer: 1.5, cameraPos: camFront });
  const scanAgent = computeAssistantStageBehavior({ stage: STAGES.SCAN, pageIndex: 0, pageTimer: 4.2, cameraPos: camFront });
  const transferEnd = computeAssistantStageBehavior({ stage: STAGES.TRANSFER, stageTimer: STAGE_DURATIONS.transfer, cameraPos: camFront });
  const verdict = computeAssistantStageBehavior({ stage: STAGES.VERDICT, stageTimer: 0.5, cameraPos: camFront });
  const orbitBack = computeAssistantStageBehavior({ stage: STAGES.INTRO, cameraPos: camBack, userCameraOverride: true });
  const faceUserDuringScan = computeAssistantStageBehavior({ stage: STAGES.SCAN, pageIndex: 0, pageTimer: 1.5, cameraPos: camFront, engagingUser: true });

  assert.ok(dropStart.lookZ < dropEnd.lookZ, 'tracks contract emerging forward from rear tunnel through portal window into cube center');
  assert.ok(scanLaser.y < intro.y && scanAgent.y < scanLaser.y, 'lowers smoothly from intro -> cube scan -> agent sphere');
  assert.ok(scanLaser.rotY < -1.6, 'turns fully past -90 deg toward the cube center rather than clamping halfway');
  assert.ok(scanAgent.rotX > 0.15, 'pitches downward toward active agent sphere during risk absorption');
  assert.ok(transferEnd.y > scanLaser.y + 2.5, 'ascends smoothly with threat transfer toward flagship');
  assert.ok(verdict.y > transferEnd.y && verdict.rotX < -0.05, 'rises to verdict height and gazes up at flagship hologram');
  assert.ok(orbitBack.z < 0 && orbitBack.x < 0, 'follows camera around to opposite side of platform when user orbits');
  assert.ok(Math.abs(faceUserDuringScan.rotY - intro.rotY) < 0.35, 'turns completely back toward camera when engaging user mid-stage');

  // Voice recording pulls assistant noticeably closer toward camera
  const recordingPose = computeAssistantStageBehavior({ stage: STAGES.INTRO, cameraPos: camFront, isRecording: true });
  const distIntro = Math.hypot(intro.x - camFront.x, intro.z - camFront.z);
  const distRec = Math.hypot(recordingPose.x - camFront.x, recordingPose.z - camFront.z);
  assert.ok(distRec < distIntro - 3.0, 'approaches closer to camera when voice recording is activated');

  // Obstacle fly-around: moving from front-right to back-left arcs outside SECUDEX keepout ellipse
  const cur = { x: 5.8, y: 2.5, z: 3.8 };
  const opp = { x: -5.8, y: 2.5, z: -3.8 };
  for (let i = 0; i < 40; i++) {
    stepAssistantPositionAroundObstacles(cur, opp, 0.14, cur);
    const ellipNorm = Math.hypot(cur.x / 5.45, cur.z / 4.65);
    assert.ok(ellipNorm >= 0.99, `step ${i} stayed outside central SECUDEX structure (norm=${ellipNorm.toFixed(3)})`);
  }

  // Summoning from an arbitrary back-left camera angle also stays clear of the platform/cube along entire flight
  const camRearLeft = { x: -14.5, y: 2.0, z: -11.5 };
  const rearTarget = computeAssistantStageBehavior({ stage: STAGES.INTRO, cameraPos: camRearLeft, userCameraOverride: true });
  for (let s = 0; s <= 20; s++) {
    const fp = computeAssistantFlightPose(s / 20, false, {}, rearTarget, 'approach', camRearLeft);
    if (fp.y < 6.35) {
      const ellipNorm = Math.hypot(fp.x / 5.45, fp.z / 4.65);
      assert.ok(ellipNorm >= 0.99, `flight t=${s / 20} stayed outside SECUDEX keepout`);
    }
  }

  // Prelude flight keeps sparks/glare disabled
  const preMid = getLogoPreludeState(STAGE_DURATIONS.logo_prelude * 0.5, false);
  const preOpt = computeCinemaOptics(STAGES.LOGO_PRELUDE, 25, false, getDeviceProfile(DEVICE_TIERS.PC));
  assert.equal(preMid.warpBoost, 0);
  assert.equal(preOpt.anamorphicAmount, 0);
});

test('assistant tracks user pointer hover/clicks on space and non-button blocks with living eye gaze and organic blinks', () => {
  const camFront = { x: 0, y: 0, z: 16.6 };
  const idlePose = computeAssistantStageBehavior({ stage: STAGES.INTRO, cameraPos: camFront });
  const lookLeftBlock = computeAssistantStageBehavior({
    stage: STAGES.INTRO,
    cameraPos: camFront,
    pointerLookTarget: { x: -4.2, y: 1.4, z: 0.2, weight: 1.0, isClick: true },
  });
  const lookHighSpace = computeAssistantStageBehavior({
    stage: STAGES.INTRO,
    cameraPos: camFront,
    pointerLookTarget: { x: 2.0, y: 7.5, z: 1.5, weight: 0.9, isClick: false },
  });

  assert.ok(lookLeftBlock.rotY < idlePose.rotY - 0.5, 'turns head strongly toward left block when clicked');
  assert.ok(Math.abs(lookLeftBlock.headTiltZ) > 0.04, 'applies lively curious head tilt on user click');
  assert.ok(lookHighSpace.rotX < idlePose.rotX - 0.25, 'pitches upward when user hovers high open space');

  // Local eye gaze shifts immediately in the exact direction of target (eye leads head!)
  const assistantPos = { x: 5.5, y: 2.8, z: 3.7 };
  const gazeRight = computeAssistantEyeGaze({
    assistantPos,
    assistantRotX: 0,
    assistantRotY: 0,
    targetWorldPos: { x: 9.5, y: 2.8, z: 8.7 },
    maxOffsetX: 20,
    maxOffsetY: 13,
  });
  const gazeLeftUp = computeAssistantEyeGaze({
    assistantPos,
    assistantRotX: 0,
    assistantRotY: 0,
    targetWorldPos: { x: 1.5, y: 6.2, z: 8.7 },
    maxOffsetX: 20,
    maxOffsetY: 13,
  });
  assert.ok(gazeRight.pixelX > 8, 'target to local right shifts pupils right');
  assert.ok(gazeLeftUp.pixelX < -8, 'target to local left shifts pupils left');
  assert.ok(gazeLeftUp.pixelY < -5, 'target above shifts pupils up on visor canvas (negative Y)');

  // Organic non-mechanical blinks + reflex blink on user click
  const openMid = computeAssistantBlinkOpenness(3.2, 0);
  const blinking = computeAssistantBlinkOpenness(1.91, 0);
  const reflexMid = computeAssistantBlinkOpenness(3.2, 0.5);
  assert.equal(openMid, 1.0);
  assert.ok(blinking < 0.25, 'organic blink closes smoothly');
  assert.ok(reflexMid < 0.25, 'reflex blink responds immediately to user click');
});

test('Gemini Live API preset instruction, setup message, and PCM16 streaming helpers work cleanly', () => {
  assert.ok(ASSISTANT_SYSTEM_INSTRUCTION_PRESET.includes('SECUDEX'), 'preset includes SECUDEX context');
  assert.ok(ASSISTANT_SYSTEM_INSTRUCTION_PRESET.includes('238'), 'preset includes contract #238');
  assert.ok(ASSISTANT_SYSTEM_INSTRUCTION_PRESET.includes('650 000'), 'preset includes 650 000 RUB guarantee');
  assert.ok(ASSISTANT_SYSTEM_INSTRUCTION_PRESET.includes('84%'), 'preset includes 84% risk verdict');

  assert.equal(sanitizeGeminiApiKey('  "AIzaSyTestKey_123" \n'), 'AIzaSyTestKey_123');
  assert.equal(sanitizeGeminiApiKey('   '), '');

  const wsUrl = buildGeminiLiveWsUrl('AIzaSyTestKey_123');
  assert.match(wsUrl, /^wss:\/\/generativelanguage\.googleapis\.com\/ws\/.*BidiGenerateContent\?key=AIzaSyTestKey_123$/);
  assert.equal(buildGeminiLiveWsUrl(''), '');

  const customInst = buildAssistantSystemInstruction('Кастомный пресет юриста', {
    stage: STAGES.SCAN,
    threatsExtracted: 3,
  });
  assert.match(customInst, /^Кастомный пресет юриста/);
  assert.match(customInst, /scan/);
  assert.match(customInst, /3 из 5/);

  const setupMsg = buildGeminiLiveSetupMessage({
    model: GEMINI_LIVE_DEFAULT_MODEL,
    systemInstruction: customInst,
    voiceName: 'Puck',
  });
  assert.equal(setupMsg.setup.model, `models/${GEMINI_LIVE_DEFAULT_MODEL}`);
  assert.deepEqual(setupMsg.setup.generationConfig.responseModalities, ['AUDIO']);
  assert.equal(setupMsg.setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Puck');
  assert.equal(setupMsg.setup.systemInstruction.parts[0].text, customInst);
  assert.equal(setupMsg.setup.generationConfig.thinkingConfig, undefined, 'thinkingConfig omitted for gemini-3.8-live compatibility');

  // PCM16 little-endian roundtrip
  const orig = new Float32Array([0, 0.5, -0.5, 0.99, -0.99]);
  const b64 = float32ToPcm16Base64(orig);
  const decoded = pcm16Base64ToFloat32(b64);
  assert.equal(decoded.length, orig.length);
  for (let i = 0; i < orig.length; i++) {
    assert.ok(Math.abs(decoded[i] - orig[i]) < 0.001, `sample ${i} preserved within 16-bit precision`);
  }

  assert.equal(parsePcmSampleRate('audio/pcm;rate=24000'), 24000);
  assert.equal(parsePcmSampleRate('audio/pcm;rate=16000'), 16000);
  assert.equal(parsePcmSampleRate('audio/pcm'), 24000);

  const setupEvt = parseGeminiLiveServerMessage({ setupComplete: {} });
  assert.equal(setupEvt.setupComplete, true);

  const audioEvt = parseGeminiLiveServerMessage({
    serverContent: {
      modelTurn: {
        parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: b64 } }],
      },
      interrupted: false,
      turnComplete: true,
    },
  });
  assert.equal(audioEvt.audioChunks.length, 1);
  assert.equal(audioEvt.audioChunks[0].sampleRate, 24000);
  assert.equal(audioEvt.audioChunks[0].base64, b64);
  assert.equal(audioEvt.turnComplete, true);
});

test('API key button widget is present on site open and not hidden during intro cinematic', async () => {
  const html = await fs.readFile(new URL('./index.html', import.meta.url), 'utf8');
  const css = await fs.readFile(new URL('./src/ui/hud.css', import.meta.url), 'utf8');
  assert.match(html, /id="api-key-widget"/);
  assert.match(html, /id="api-key-btn"/);
  assert.match(html, /id="api-key-input"/);
  assert.doesNotMatch(
    css,
    /body\.intro-cinematic-active\s+#api-key-widget/,
    'API key button stays visible right upon opening the site'
  );
});

test('assistant turns only to camera, 2s screen/button clicks, and active scan/transfer/verdict actions (no passive hover)', async () => {
  assert.equal(ASSISTANT_CLICK_LOOK_DURATION_SEC, 2.0, 'screen/button click look lasts 2 seconds before returning to camera');
  assert.ok(ASSISTANT_ACTION_BUTTON_GLANCE_SEC > 0.3 && ASSISTANT_ACTION_BUTTON_GLANCE_SEC < 1.2);

  // Action stages vs camera-facing idle stages
  assert.equal(isAssistantActionStage(STAGES.INTRO, false), false, 'overview faces camera');
  assert.equal(isAssistantActionStage(STAGES.SCAN_PAUSED, false), false, 'post-scan wait faces camera');
  assert.equal(isAssistantActionStage(STAGES.SCAN, true), false, 'paused scan faces camera');
  assert.equal(isAssistantActionStage(STAGES.CONTRACT_DROP, false), true);
  assert.equal(isAssistantActionStage(STAGES.CONTRACT_BRIEF, false), true);
  assert.equal(isAssistantActionStage(STAGES.SCAN, false), true);
  assert.equal(isAssistantActionStage(STAGES.TRANSFER, false), true);
  assert.equal(isAssistantActionStage(STAGES.ANALYSIS, false), true);
  assert.equal(isAssistantActionStage(STAGES.VERDICT, false), true);
  assert.equal(isAssistantActionStage(STAGES.POWERDOWN, false), true);

  // Camera-facing behavior on INTRO, SCAN_PAUSED, and paused SCAN
  const camFront = { x: 0, y: 0, z: 16.6 };
  const introPose = computeAssistantStageBehavior({ stage: STAGES.INTRO, cameraPos: camFront });
  const scanPausedPose = computeAssistantStageBehavior({ stage: STAGES.SCAN_PAUSED, cameraPos: camFront });
  const pausedScanPose = computeAssistantStageBehavior({ stage: STAGES.SCAN, pageIndex: 1, pageTimer: 1.5, isPaused: true, cameraPos: camFront });
  assert.ok(Math.abs(scanPausedPose.lookX - camFront.x) < 1e-6 && Math.abs(scanPausedPose.lookZ - camFront.z) < 1e-6);
  assert.ok(Math.abs(pausedScanPose.lookX - camFront.x) < 1e-6 && Math.abs(pausedScanPose.lookZ - camFront.z) < 1e-6);

  // Clicking a button or screen point turns strongly toward the click even during greeting engagement,
  // and returning weight to 0 after 2s returns cleanly to facing the camera
  const clickedBtn = computeAssistantStageBehavior({
    stage: STAGES.INTRO,
    cameraPos: camFront,
    engagingUser: true,
    pointerLookTarget: { x: 0, y: -2.2, z: 6.5, weight: 1.0, isClick: true },
  });
  assert.ok(Math.abs(clickedBtn.rotY - introPose.rotY) > 0.25 || Math.abs(clickedBtn.rotX - introPose.rotX) > 0.25);

  const afterTwoSec = computeAssistantStageBehavior({
    stage: STAGES.INTRO,
    cameraPos: camFront,
    pointerLookTarget: { x: 0, y: -2.2, z: 6.5, weight: 0, isClick: false },
  });
  assert.ok(Math.abs(afterTwoSec.rotY - introPose.rotY) < 1e-6);
  assert.ok(Math.abs(afterTwoSec.rotX - introPose.rotX) < 1e-6);

  // Verify assistantRig.js has no passive hover look tracking and handles screen + 3D panel + 2D button clicks
  const rigSrc = await fs.readFile(new URL('./src/scene/assistantRig.js', import.meta.url), 'utf8');
  const moveIdx = rigSrc.indexOf("window.addEventListener('pointermove'");
  const downIdx = rigSrc.indexOf("window.addEventListener('pointerdown'");
  assert.ok(moveIdx > 0 && downIdx > moveIdx);
  const pointerMoveBlock = rigSrc.slice(moveIdx, downIdx);
  assert.doesNotMatch(pointerMoveBlock, /registerPointerLookAction/, 'pointermove must never trigger passive hover look');
  const pointerDownBlock = rigSrc.slice(downIdx, rigSrc.indexOf('function finishPointer'));
  assert.match(pointerDownBlock, /getPointerHitWorldPoint/, 'pointerdown tracks 3D panel button presses');
  assert.match(pointerDownBlock, /isDomButtonTarget/, 'pointerdown tracks all 2D DOM button presses');
  assert.match(pointerDownBlock, /source:\s*'screen'/, 'pointerdown tracks screen clicks');
  assert.match(rigSrc, /pointerGazeTimer\s*=\s*ASSISTANT_CLICK_LOOK_DURATION_SEC/, 'click look uses 2s constant');
});

test('assistant phantom greeting on appearance, 10 galactic arrival phrases, full SECUDEX architecture prompt, and Live API clientContent turn work end-to-end', async () => {
  // 1) Ровно 10 уникальных фраз о прибытии из другой галактики сквозь пространство и время ради пользователя в SECUDEX
  assert.equal(ASSISTANT_ARRIVAL_GREETINGS.length, 10);
  const uniqueSet = new Set(ASSISTANT_ARRIVAL_GREETINGS);
  assert.equal(uniqueSet.size, 10, 'all 10 arrival greetings are unique');
  for (let i = 0; i < 10; i++) {
    const phrase = ASSISTANT_ARRIVAL_GREETINGS[i];
    assert.match(phrase, /галактик/i, `phrase ${i} mentions galaxy`);
    assert.match(phrase, /пространств.*врем/i, `phrase ${i} mentions crossing space-time`);
    assert.match(phrase, /Секьюдекс/i, `phrase ${i} mentions SECUDEX`);
    assert.equal(pickRandomArrivalGreeting(() => i / 10), phrase);
  }

  // 2) Системный промпт раскрывает всю архитектуру SECUDEX, резервный слот фин. гарантии и 3D-окружение
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /другой галактики/i);
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /давно несёшь здесь вахту/i);
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /НЕ обычный шаблонный ИИ-анализ/i);
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /ИИ-Флагман/);
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /20 до 60 страниц/);
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /глобальный вердикт договорных обременений/i);
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /профессиональному практикующему юристу/i);
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /специализированному ИИ перепроверки/i);
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /финансовую гарантию на качество проверки/i);
  assert.ok(ASSISTANT_SYSTEM_INSTRUCTION_PRESET.includes(SECUDEX_VERIFICATION_GUARANTEE_INFO), 'includes reserved placeholder for SECUDEX verification guarantee details');
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /Кибер-весы/i);
  assert.match(ASSISTANT_SYSTEM_INSTRUCTION_PRESET, /TLS-Q/);

  // 3) Скрытый фантомный промпт варьируется выбранной фразой и содержит контекст 3D-сцены
  const envDesc = describeAssistantSceneEnvironment({
    stage: STAGES.SCAN,
    pageIndex: 2,
    threatsExtracted: 2,
    paused: true,
    userCameraOverride: true,
  });
  assert.match(envDesc, /лист 3 из 5/);
  assert.match(envDesc, /ПУНКТ 3\.1/);
  assert.match(envDesc, /паузу/);
  assert.match(envDesc, /вручную вращает камеру/);

  const chosen = ASSISTANT_ARRIVAL_GREETINGS[4];
  const phantomPrompt = buildAssistantPhantomGreetingPrompt(chosen, { stage: STAGES.INTRO, threatsExtracted: 0 });
  assert.ok(phantomPrompt.includes(chosen), 'phantom prompt embeds the exact chosen arrival greeting');
  assert.match(phantomPrompt, /представься,\s*кто ты/i);
  assert.match(phantomPrompt, /что ты можешь/i);
  assert.match(phantomPrompt, /20–60 страниц/);

  const turnMsg = buildGeminiLiveClientTurnMessage(phantomPrompt);
  assert.equal(turnMsg.clientContent.turnComplete, true);
  assert.equal(turnMsg.clientContent.turns.length, 1);
  assert.equal(turnMsg.clientContent.turns[0].role, 'user');
  assert.equal(turnMsg.clientContent.turns[0].parts[0].text, phantomPrompt);
  assert.equal(buildGeminiLiveClientTurnMessage('   '), null);

  // 4) Проверка немедленной отправки setup -> setupComplete -> clientContent (фантомный промпт) в GeminiLiveClient даже без микрофона
  const prevWs = globalThis.WebSocket;
  const prevWin = globalThis.window;
  const sentFrames = [];
  let openedSocket = null;

  class FakeWebSocket {
    static OPEN = 1;
    static CONNECTING = 0;
    constructor(url) {
      this.url = url;
      this.readyState = FakeWebSocket.CONNECTING;
      openedSocket = this;
    }
    send(payload) {
      sentFrames.push(JSON.parse(payload));
    }
    close() {
      this.readyState = 3;
    }
  }

  globalThis.WebSocket = FakeWebSocket;
  globalThis.window = prevWin || {};
  try {
    let setupDoneCount = 0;
    const client = createGeminiLiveClient({
      getApiKey: () => 'AIzaSyFakeLiveTestKey',
      getSystemInstruction: () => ASSISTANT_SYSTEM_INSTRUCTION_PRESET,
      onSetupComplete: () => { setupDoneCount++; },
    });

    const started = await client.start({ initialPrompt: phantomPrompt, optionalMic: true });
    assert.equal(started, true);
    assert.ok(openedSocket, 'WebSocket opened immediately without waiting on microphone dialog');

    openedSocket.readyState = FakeWebSocket.OPEN;
    openedSocket.onopen();
    assert.equal(sentFrames.length, 1, 'setup message sent on WebSocket open');
    assert.ok(sentFrames[0].setup);

    await openedSocket.onmessage({ data: JSON.stringify({ setupComplete: {} }) });
    assert.equal(setupDoneCount, 1);
    assert.equal(sentFrames.length, 2, 'hidden phantom prompt sent immediately upon setupComplete');
    assert.equal(sentFrames[1].clientContent.turns[0].parts[0].text, phantomPrompt);
    assert.equal(sentFrames[1].clientContent.turnComplete, true);

    client.stop();
  } finally {
    globalThis.WebSocket = prevWs;
    globalThis.window = prevWin;
  }
});

test('cube PBR texture stack uses seamless Simplex noise, packed ORM (AO+Roughness+Metalness), no aliasing emissiveMap, and Specular AA', async () => {
  const THREE = await import('three');
  const { sampleTileableSimplex2D, createBrushedMetalMaps } = await import('./src/core/textures.js');
  const { applyPbrSpecularAntiAliasing, createCubeGlassMat } = await import('./src/core/shaders.js');
  const { createCubeReactorMaps } = await import('./src/scene/cubeRig.js');

  // 1) Бесшовность тайлинга Simplex-шума по обеим осям [0..1)
  for (const t of [0.13, 0.47, 0.89]) {
    const diffU = Math.abs(sampleTileableSimplex2D(0.0, t, 8) - sampleTileableSimplex2D(0.999999, t, 8));
    const diffV = Math.abs(sampleTileableSimplex2D(t, 0.0, 8) - sampleTileableSimplex2D(t, 0.999999, 8));
    assert.ok(diffU < 1e-3 && diffV < 1e-3, 'tileable Simplex noise matches seamlessly across wrap borders');
  }

  // 2) Оптимизированный набор текстур куба: colorTex + normalTex + ormTex (emissiveTex удалена)
  const maps = createCubeReactorMaps(4);
  assert.ok(maps.colorTex && maps.normalTex && maps.ormTex);
  assert.equal(maps.emissiveTex, undefined, 'aliasing raster emissiveMap removed from cube armor');
  assert.equal(maps.ormTex.channel, 0, 'ORM map uses primary UV channel 0 without extra attribute');

  const ormData = maps.ormTex.image.data;
  const colData = maps.colorTex.image.data;
  // Тексель в центре межплитного шва (x=0, y=64) vs на плоской поверхности бронеплиты (x=64, y=108)
  const seamIdx = (64 * 512 + 0) * 4;
  const plateIdx = (108 * 512 + 64) * 4;
  assert.ok(ormData[seamIdx] < 115 && ormData[plateIdx] > 235, 'ORM R-channel encodes physical cavity AO in seams');
  assert.ok(ormData[seamIdx + 1] > 195 && ormData[plateIdx + 1] < 140, 'ORM G-channel raises roughness in seams to prevent seam glare');
  assert.ok(ormData[seamIdx + 2] < 75 && ormData[plateIdx + 2] > 180, 'ORM B-channel separates dielectric seam from metallic titanium plate');

  let maxChannel = 0;
  for (let i = 0; i < colData.length; i += 4) {
    maxChannel = Math.max(maxChannel, colData[i], colData[i + 1], colData[i + 2]);
  }
  assert.ok(maxChannel < 95, 'no baked 2D white highlight strokes in cube armor albedo');

  // 3) Шлифованный металл без Canvas2D 1px-ступенек и шейдерный Specular AA + компрессия цветных бликов
  const brushed = createBrushedMetalMaps(4);
  assert.ok(brushed.roughTex.isDataTexture && brushed.normalTex.isDataTexture);

  const stdMat = applyPbrSpecularAntiAliasing(new THREE.MeshStandardMaterial(), {
    minRoughness: 0.22,
    specShoulder: 0.38,
  });
  const fakeShader = {
    uniforms: {},
    fragmentShader: '#include <common>\nvoid main(){\n#include <normal_fragment_maps>\n#include <aomap_fragment>\n}',
  };
  stdMat.onBeforeCompile(fakeShader);
  assert.match(fakeShader.fragmentShader, /specAaKernel2/, 'injects derivative Specular AA kernel');
  assert.match(fakeShader.fragmentShader, /specRatio/, 'injects hue-preserving highlight rolloff');

  const glassMat = createCubeGlassMat(true);
  assert.match(glassMat.fragmentShader, /cornerSdf/, 'glass uses smooth rounded SDF seal');

  maps.colorTex.dispose();
  maps.normalTex.dispose();
  maps.ormTex.dispose();
  brushed.roughTex.dispose();
  brushed.normalTex.dispose();
  stdMat.dispose();
  glassMat.dispose();
});

test('modular cybertronian assistant keeps dimensions within 20%, mounts flush side-facing SECUDEX S-shields, and preserves visor + projection', async () => {
  const THREE = await import('three');
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const gradientColors = [];
  const grad = { addColorStop(_stop, color) { gradientColors.push(String(color)); } };
  const makeCtx = () => ({
    save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
    bezierCurveTo() {}, arc() {}, fill() {}, stroke() {}, clip() {}, translate() {},
    setTransform() {}, setLineDash() {}, drawImage() {}, fillText() {}, roundRect() {},
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
  });

  globalThis.window = {
    devicePixelRatio: 1,
    addEventListener() {},
    removeEventListener() {},
    setTimeout: () => 0,
  };
  globalThis.document = {
    createElement(tag) {
      return tag === 'canvas' ? { width: 256, height: 256, getContext: makeCtx } : {};
    },
  };

  try {
    const { createAssistantRig } = await import('./src/scene/assistantRig.js');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const domElement = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }), style: {} };
    const rig = createAssistantRig({
      scene,
      camera,
      domElement,
      controls: null,
      deviceProfile: { tier: 'pc' },
      maxAnisotropy: 4,
      isMobile: false,
      metalTex: null,
      metalNormalTex: null,
      pointSpriteTex: null,
      cubeRig: null,
      roboMenuRig: null,
      apiKeyController: null,
      state: { stage: STAGES.INTRO, hasPlayedStartupIntro: true, stageTimer: 10, paused: false },
      voicePlayer: null,
      sfx: null,
    });

    const bodyPivot = rig.assistantGroup.children[0];
    const projAnchor = rig.assistantGroup.children[1];
    const leftShield = bodyPivot.getObjectByName('AssistantSideShieldLeft');
    const rightShield = bodyPivot.getObjectByName('AssistantSideShieldRight');
    const crownMod = bodyPivot.getObjectByName('AssistantCrownModule');

    assert.ok(leftShield && rightShield, 'both flush side-mounted SECUDEX S-shield ear modules exist');
    assert.ok(crownMod, 'modular cybertronian crown crest & fin module exists');

    // Measure local bounding box (before MONOLITH_SCALE) against baseline core [1.933, 1.917, 0.865]
    const savedScale = bodyPivot.scale.clone();
    bodyPivot.scale.set(1, 1, 1);
    rig.assistantGroup.visible = true;
    bodyPivot.updateMatrixWorld(true);

    const coreBox = new THREE.Box3();
    const fullBox = new THREE.Box3();
    const allMeshes = [];
    bodyPivot.traverse((obj) => {
      if (!obj.isMesh) return;
      allMeshes.push(obj);
      const b = new THREE.Box3().setFromObject(obj);
      fullBox.union(b);
      if (obj.parent !== leftShield && obj.parent !== rightShield) coreBox.union(b);
    });
    const coreSize = new THREE.Vector3();
    const fullSize = new THREE.Vector3();
    coreBox.getSize(coreSize);
    fullBox.getSize(fullSize);

    assert.ok(Math.abs(coreSize.x - 1.933) / 1.933 <= 0.20, `core width ${coreSize.x.toFixed(3)} stays within ±20%`);
    assert.ok(Math.abs(fullSize.y - 1.917) / 1.917 <= 0.20, `height ${fullSize.y.toFixed(3)} stays within ±20%`);
    assert.ok(Math.abs(fullSize.z - 0.865) / 0.865 <= 0.20, `depth ${fullSize.z.toFixed(3)} stays within ±20%`);

    // Side shields must face strictly sideways (±90 deg around Y), pressed flush to flanks (not rotated frontally)
    assert.ok(Math.abs(leftShield.rotation.y + Math.PI * 0.5) < 1e-6, 'left S-shield faces strictly -X');
    assert.ok(Math.abs(rightShield.rotation.y - Math.PI * 0.5) < 1e-6, 'right S-shield faces strictly +X');

    // Raycast verifies solid opaque convex faceted visor surface (with emissiveMap facial animation),
    // solid opaque 3D metallic facet ribs, protruding 3D volumetric eyes, and purely side-facing S-shield relief
    const visorScreen = bodyPivot.getObjectByName('AssistantFacetedVisorScreen');
    const visorRibs = bodyPivot.getObjectByName('AssistantFacetedVisorRibs');
    assert.ok(visorScreen && visorRibs, 'solid convex faceted visor surface and solid 3D metallic facet ribs exist');
    assert.equal(visorScreen.material.transparent, false, 'faceted visor surface is solid and opaque');
    assert.ok(visorScreen.material.emissiveMap, 'living facial animation renders on top of solid PBR facets via emissiveMap');
    assert.equal(visorRibs.material.transparent, false, 'facet ribs are solid opaque 3D metallic geometry');
    assert.equal(visorScreen.geometry.index, null, 'faceted visor uses non-indexed flat-shaded geometry');
    const visorTriCount = visorScreen.geometry.getAttribute('position').count / 3;
    assert.ok(visorTriCount >= 80 && visorTriCount <= 180, `low-poly faceted visor stays lightweight (${visorTriCount} tris)`);
    assert.ok(
      gradientColors.some((col) => /#8b5cf6|#a855f7|#c084fc/i.test(col)),
      'cached iris sprites include small SECUDEX purple pupils'
    );

    const rc = new THREE.Raycaster();
    rc.set(new THREE.Vector3(0.01, 0.03, 5), new THREE.Vector3(0, 0, -1));
    const centerHits = rc.intersectObjects(allMeshes, false);
    assert.equal(centerHits[0]?.object, visorScreen, 'solid convex faceted visor is frontmost and unobstructed');

    // Boldly convex visor deck and volumetric faceted eyes protrude well ahead of surrounding armor (>0.35 / >0.44)
    rc.set(new THREE.Vector3(-0.225, 0.0225, 5), new THREE.Vector3(0, 0, -1));
    const leftEyeHit = rc.intersectObject(visorScreen, false)[0];
    rc.set(new THREE.Vector3(0.225, 0.0225, 5), new THREE.Vector3(0, 0, -1));
    const rightEyeHit = rc.intersectObject(visorScreen, false)[0];
    rc.set(new THREE.Vector3(0.315, 0.0225, 5), new THREE.Vector3(0, 0, -1));
    const eyeSlopeHit = rc.intersectObject(visorScreen, false)[0];
    rc.set(new THREE.Vector3(0.08, 0.36, 5), new THREE.Vector3(0, 0, -1));
    const hudHit = rc.intersectObject(visorScreen, false)[0];
    rc.set(new THREE.Vector3(0.48, 0.16, 5), new THREE.Vector3(0, 0, -1));
    const skirtHit = rc.intersectObject(visorScreen, false)[0];

    assert.ok(leftEyeHit && rightEyeHit && eyeSlopeHit && hudHit && skirtHit);
    assert.ok(Math.abs(leftEyeHit.point.z - rightEyeHit.point.z) < 1e-5, 'left and right 3D eye prisms are symmetric');
    assert.ok(leftEyeHit.point.z > 0.44, `eye geometry protrudes boldly forward (${leftEyeHit.point.z.toFixed(3)})`);
    assert.ok(leftEyeHit.point.z > hudHit.point.z + 0.07, 'eye geometry protrudes convexly ahead of main visor deck');
    assert.ok(hudHit.point.z > 0.35 && hudHit.point.z > skirtHit.point.z + 0.05, 'visor deck protrudes boldly ahead of outer bevels');
    const slopeNorm = eyeSlopeHit.face.normal.clone().transformDirection(visorScreen.matrixWorld);
    assert.ok(Math.abs(slopeNorm.x) > 0.35, 'faceted 45-deg diamond eye slope has strong angled normal for crisp 3D volume');

    rc.set(new THREE.Vector3(5, 0.04, -0.08), new THREE.Vector3(-1, 0, 0));
    const rightSideHits = rc.intersectObjects(allMeshes, false);
    assert.equal(rightSideHits[0]?.object.parent, rightShield, 'right SECUDEX S-shield is clearly visible from the right side');
    const rightNorm = rightSideHits[0].face.normal.clone().transformDirection(rightSideHits[0].object.matrixWorld);
    assert.ok(rightNorm.x > 0.99 && Math.abs(rightNorm.z) < 0.01, 'right S-shield normal points purely outward (+X)');

    // Restore scale, summon and step into hovering to confirm projection capability and side-shield lock
    bodyPivot.scale.copy(savedScale);
    rig.assistantGroup.visible = false;
    rig.summon();
    for (let i = 0; i < 120; i++) rig.update(0.04, i * 0.04);
    assert.equal(rig.getMode(), 'hovering');
    assert.equal(projAnchor.visible, true, 'holographic projection deploys and remains functional');
    assert.ok(Math.abs(leftShield.rotation.y + Math.PI * 0.5) < 1e-6, 'left S-shield stays strictly flush during animation');
    assert.ok(Math.abs(rightShield.rotation.y - Math.PI * 0.5) < 1e-6, 'right S-shield stays strictly flush during animation');
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
  }
});

test('integrated GPU profile keeps native-quality DPR (no blur), disables composer MSAA, lowers bloom buffer scale, and dynamic textures skip mipmaps', async () => {
  const THREE = await import('three');
  const { configureDynamicTexture } = await import('./src/core/textures.js');

  const igpuLaptop = getDeviceProfile({ width: 1562, height: 754, cores: 8, memoryGb: 8, isIntegratedGpu: true });
  const discretePc = getDeviceProfile({ width: 1920, height: 1080, cores: 12, memoryGb: 16, isIntegratedGpu: false });

  assert.equal(igpuLaptop.maxDpr, 1.25);
  assert.equal(igpuLaptop.msaaSamples, 0);
  assert.ok(igpuLaptop.bloomResolutionScale <= 0.25);
  assert.equal(discretePc.maxDpr, 1.5);
  assert.equal(discretePc.msaaSamples, 4);

  assert.equal(resolveRenderDpr({ devicePixelRatio: 1.23, maxDpr: 1.5, isIntegratedGpu: true }), 1.23);
  assert.equal(resolveRenderDpr({ devicePixelRatio: 1.0, maxDpr: 1.5, isIntegratedGpu: true }), 1);
  assert.equal(resolveRenderDpr({ devicePixelRatio: 0.75, maxDpr: 1.5, isIntegratedGpu: true }), 1);

  const tex = new THREE.Texture();
  configureDynamicTexture(tex, 2, true);
  assert.equal(tex.generateMipmaps, false);
  assert.equal(tex.minFilter, THREE.LinearFilter);
  assert.equal(tex.magFilter, THREE.LinearFilter);
  assert.equal(tex.anisotropy, 2);
  tex.dispose();
});
