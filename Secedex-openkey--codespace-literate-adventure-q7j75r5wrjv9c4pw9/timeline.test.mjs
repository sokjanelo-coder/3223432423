import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGES,
  STAGE_DURATIONS,
  INTRO_TIME_SCALE,
  CONTRACT_PAGES,
  CAMERA_LIMITS,
  LOGO_PRELUDE_AUDIO_URL,
  getPageDuration,
  clampOrbitAngles,
  getNextUserAction,
  getStageHintText,
  getSlideGroup,
  shouldPlayStartupIntro,
  shouldShowHudOverlays,
  getLogoPreludeState,
  getLogoPreludeLayout,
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
} from './timeline.js';
import { createDebugReporter } from './src/core/debugReporter.js';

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

test('getLogoPreludeState: dimension rift — stars cut top/bottom, scanners cut sides, flight to platform, turn, logo burns gold-white, joins INTRO', () => {
  assert.equal(LOGO_PRELUDE_AUDIO_URL, '/audio.mp3');
  const dur = STAGE_DURATIONS.logo_prelude;
  assert.equal(dur, 19.0);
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

  // Старт: вуаль, камера стоит в измерении и смотрит сквозь будущий портал на платформу
  const start = st(0.05);
  assert.ok(start.darkAlpha > 0.5);
  assert.ok(start.camSide > L.hoverDist, 'camera starts far in the dimension');
  assert.ok(angleTo(start, L.center) < 15, 'portal is in frame, ahead and higher');
  assert.equal(start.open, 0);
  assert.equal(start.logoAlpha, 0);
  assert.equal(start.flash, 0);
  assert.equal(start.upY, 1, 'no roll');

  // Камера статична, пока звёзды режут верх и низ
  for (let t = 0; t <= 4.3; t += 0.1) assert.ok(dist(camAt(st(t)), camAt(start)) < 1e-9, `camera static at ${t.toFixed(1)}s`);
  const s1 = st(2.0);
  assert.ok(s1.comets[0].alpha > 0.5 && s1.cutTop > 0 && s1.cutTop < 1, 'star 1 cuts the top line');
  assert.equal(s1.cutBottom, 0);
  assert.equal(st(2.9).cutTop, 1);
  assert.ok(st(3.9).cutBottom > 0, 'star 2 cuts the bottom line');
  assert.equal(st(4.3).cutLeft, 0, 'sides still uncut');

  // Плавный подъезд к разрезам, затем замирание перед недорезанным проходом
  const hover = st(7.25);
  assert.ok(Math.abs(hover.camSide - L.hoverDist) < 0.05);
  assert.equal(hover.cutLeft, 0);
  assert.equal(hover.open, 0);

  // Сканеры из-за камеры режут боковые линии
  assert.ok(st(7.42).comets[2].h > hover.camSide, 'scanner starts behind the camera');
  const scan = st(7.7);
  assert.ok(scan.comets[2].alpha > 0.5 && scan.comets[3].alpha > 0.5);
  assert.equal(st(8.05).cutLeft, 1);
  assert.equal(st(8.05).cutRight, 1);

  // Прорыв раскрывается, края загибаются; камера всё ещё стоит
  const opened = st(9.15);
  assert.ok(opened.open > 0.99 && opened.curl > 0.6);
  assert.ok(Math.abs(opened.camSide - L.hoverDist) < 0.05);

  // Пролёт сквозь портал: сторона меняется, взгляд держит платформу
  const through = st(11.8);
  assert.ok(through.camSide < 0, 'camera has flown through the rift');
  assert.ok(angleTo(through, { x: 0, y: 2, z: 0 }) < 10, 'platform ahead during the flight');

  // Остановка у платформы и смотрит на неё
  const stop = st(14.6);
  assert.ok(dist(camAt(stop), [0, 3.5, 0]) < 30, 'camera stopped near the platform');
  assert.ok(angleTo(stop, { x: 0, y: 2, z: 0 }) < 8);
  assert.equal(stop.logoAlpha, 0);

  // Разворот назад: в прорыве висит логотип, буквы раскаляются
  const logo = st(17.0);
  assert.ok(angleTo(logo, L.center) < 2, 'after the turn the camera faces the rift');
  assert.ok(logo.logoAlpha > 0.99);
  assert.equal(logo.upY, 1);
  let prevGlow = 0;
  for (let t = 16.7; t <= 18.15; t += 0.05) {
    const g = st(t).letterGlow;
    assert.ok(g >= prevGlow - 1e-12, 'letters heat up monotonically');
    prevGlow = g;
  }
  assert.ok(prevGlow > 0.99);

  // Ослепление: плавно, в самом конце резко; пик белого и растворение логотипа под ним
  assert.equal(st(17.85).flash, 0);
  assert.ok(st(18.1).flash < 0.2, 'smooth build-up');
  assert.equal(st(18.4).flash, 1);
  assert.ok(st(18.45).logoAlpha < 0.01, 'logo dissolves in the light');
  const late = st(18.8);
  assert.ok(late.flash > 0 && late.flash < 0.6);
  assert.equal(late.portalVisible, false);
  assert.equal(late.fogScale, 1, 'scene fog restored for the flyaround');

  // Аудио за 3 с до конца
  assert.equal(st(dur - 3.05).shouldTriggerAudio, false);
  assert.equal(st(dur - 2.95).shouldTriggerAudio, true);

  // Конец заставки — ровно стартовая поза облёта INTRO
  const end = st(dur);
  assert.equal(end.flash, 0);
  assert.ok(Math.abs(end.camX - Math.sin(1.25) * 14.4) < 1e-6);
  assert.ok(Math.abs(end.camY - 13.4) < 1e-6);
  assert.ok(Math.abs(end.camZ - Math.cos(1.25) * 14.4) < 1e-6);
  assert.ok(Math.abs(end.lookY - 3.45) < 1e-6);
  assert.ok(Math.abs(end.lookZ - (-0.2)) < 1e-6);
  assert.ok(Math.abs(end.upY - 1) < 1e-9);
  assert.equal(end.fov, 48);
  const endMob = st(dur, true);
  assert.ok(Math.abs(endMob.camX - Math.sin(1.25) * 16.8) < 1e-6);

  // Без рывков: за кадр 1/60 с камера не прыгает вне вспышки; под белым пиком смена позы скрыта.
  // Предел — собственная стартовая скорость (замедленного) облёта INTRO
  const spin = 2.55 * INTRO_TIME_SCALE;
  for (const mob of [false, true]) {
    const introStep = Math.hypot((0.75 * Math.PI * 3.2 / spin) * (mob ? 16.8 : 14.4), 4.8 / spin, 2.8 / spin) / 60 * 1.05;
    let prev = st(0, mob);
    for (let i = 1; i <= dur * 60; i++) {
      const s = st(i / 60, mob);
      const jump = dist(camAt(s), camAt(prev));
      if (s.flash < 0.95 && prev.flash < 0.95) assert.ok(jump < introStep, `camera jump ${jump.toFixed(3)} at ${(i / 60).toFixed(3)}s`);
      prev = s;
    }
  }

  // 3D-логотип над кубом в заставке стоит как в облёте (сцена видна через прорыв без скачка на стыке)
  const bal = getContractBalanceState(STAGES.LOGO_PRELUDE, 0, 0, 0, 3.0);
  assert.equal(bal.mode, 'logo');
  assert.equal(bal.logoScale, 1);
});

test('INTRO flyaround is slowed down by INTRO_TIME_SCALE', () => {
  assert.equal(INTRO_TIME_SCALE, 1.2);
  assert.ok(Math.abs(STAGE_DURATIONS.intro - 6.2 * INTRO_TIME_SCALE) < 1e-9);
});

test('getContractDropState beams focal particle at cube center then smoothly unfolds contract', () => {
  const start = getContractDropState(0.18);
  assert.equal(start.posY, 0.1);
  assert.equal(start.contractReveal, 0);
  assert.ok(start.beamOpacity > 0.2);
  assert.ok(start.capsuleOpacity > 0.2);

  const mid = getContractDropState(0.45);
  assert.ok(mid.beamOpacity > 0.1);
  assert.ok(mid.scale <= 0.1);

  const end = getContractDropState(1.0);
  assert.equal(end.posY, 0.1);
  assert.equal(end.scale, 1);
  assert.equal(end.contractReveal, 1);
  assert.equal(end.beamOpacity, 0);
  assert.equal(end.capsuleOpacity, 0);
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
