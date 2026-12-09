export const DEVICE_TIERS = {
  MOBILE: 'mobile',
  LAPTOP: 'laptop',
  PC: 'pc',
};

// Трёхуровневая система пресетов качества (старт по умолчанию — medium, без перезагрузки текстур при смене)
export const QUALITY_PRESETS = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
});

export const LOW_EMERGENCY_RENDER_SCALE = 0.85;

export const QUALITY_PRESET_SPECS = Object.freeze({
  [QUALITY_PRESETS.LOW]: Object.freeze({
    id: QUALITY_PRESETS.LOW,
    label: 'Эко (Low)',
    maxDpr: 1.0,
    allowComposer: false,
    allowShadows: false,
    particleStep: 2,
  }),
  [QUALITY_PRESETS.MEDIUM]: Object.freeze({
    id: QUALITY_PRESETS.MEDIUM,
    label: 'Баланс (Medium)',
    maxDpr: 1.25,
    allowComposer: false,
    allowShadows: false,
    particleStep: 1,
  }),
  [QUALITY_PRESETS.HIGH]: Object.freeze({
    id: QUALITY_PRESETS.HIGH,
    label: 'Ультра (High)',
    maxDpr: 1.5,
    allowComposer: true,
    allowShadows: false,
    particleStep: 0,
  }),
});

// Разрешение рендера никогда не опускается ниже 1 физического пикселя на CSS-пиксель (нет размытия).
// FPS добираем ТОЛЬКО количеством частиц и полигонов (geometryDetail / cloudParticleRatio), а не DPR.
export const MIN_RENDER_DPR = 1;
export const INTEGRATED_GPU_MAX_DPR = 1.25;
export const INTEGRATED_GPU_BLOOM_SCALE = 0.25;

const TIER_PROFILES = {
  [DEVICE_TIERS.MOBILE]: {
    tier: DEVICE_TIERS.MOBILE,
    label: 'Телефон (Эко-60 FPS)',
    isMobileLayout: true,
    minDpr: MIN_RENDER_DPR,
    maxDpr: 1.2,
    antialias: true,
    msaaSamples: 2,
    geometryDetail: 0.6,
    bloomResolutionScale: 0.3,
    bloomStrengthScale: 0.85,
    cinemaGrain: 0.0,
    anamorphicStreak: false,
    starCount: 1400,
    galaxyParticleScale: 0.65,
    galaxyNebulaLayers: 1,
    cloudParticleRatio: 0.78,
    dissolveParticles: 700,
    cameraBreathingAmp: 0.015,
    parallaxDepthMul: 0.65,
  },
  [DEVICE_TIERS.LAPTOP]: {
    tier: DEVICE_TIERS.LAPTOP,
    label: 'Ноутбук (Баланс)',
    isMobileLayout: false,
    minDpr: MIN_RENDER_DPR,
    maxDpr: 1.25,
    antialias: true,
    msaaSamples: 2,
    geometryDetail: 0.85,
    bloomResolutionScale: 0.35,
    bloomStrengthScale: 0.96,
    cinemaGrain: 0.0,
    anamorphicStreak: false,
    starCount: 2200,
    galaxyParticleScale: 0.88,
    galaxyNebulaLayers: 2,
    cloudParticleRatio: 0.92,
    dissolveParticles: 1400,
    cameraBreathingAmp: 0.035,
    parallaxDepthMul: 1.0,
  },
  [DEVICE_TIERS.PC]: {
    tier: DEVICE_TIERS.PC,
    label: 'ПК (Ультра-Кино)',
    isMobileLayout: false,
    minDpr: MIN_RENDER_DPR,
    maxDpr: 1.5,
    antialias: true,
    msaaSamples: 4,
    geometryDetail: 1.0,
    bloomResolutionScale: 0.42,
    bloomStrengthScale: 1.12,
    cinemaGrain: 0.004,
    anamorphicStreak: true,
    starCount: 3200,
    galaxyParticleScale: 1.15,
    galaxyNebulaLayers: 3,
    cloudParticleRatio: 1.0,
    dissolveParticles: 2400,
    cameraBreathingAmp: 0.055,
    parallaxDepthMul: 1.35,
  },
};

export function detectDeviceTier({
  width = 1440,
  height = 900,
  cores = 8,
  memoryGb = 8,
  coarsePointer = false,
  forcedTier = null,
} = {}) {
  if (forcedTier && TIER_PROFILES[forcedTier]) {
    return forcedTier;
  }
  const minSide = Math.min(width, height);
  if (width < 640 || (coarsePointer && minSide < 780) || memoryGb <= 3 || cores <= 3) {
    return DEVICE_TIERS.MOBILE;
  }
  if (width >= 1360 && cores >= 8 && memoryGb >= 8 && !coarsePointer) {
    return DEVICE_TIERS.PC;
  }
  return DEVICE_TIERS.LAPTOP;
}

/**
 * Итоговый pixelRatio рендера: не ниже minDpr (>= 1), не выше maxDpr и не выше физического DPR экрана.
 * Программный GL всегда рисует ровно в 1x. Чистая функция — покрыта тестами.
 */
export function resolveRenderDpr({
  devicePixelRatio = 1,
  maxDpr = 1.25,
  minDpr = MIN_RENDER_DPR,
  isSoftwareGl = false,
  isIntegratedGpu = false,
} = {}) {
  const floor = Math.max(MIN_RENDER_DPR, Number.isFinite(minDpr) ? minDpr : MIN_RENDER_DPR);
  if (isSoftwareGl) return floor;
  const device = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  let cap = Math.max(floor, Number.isFinite(maxDpr) ? maxDpr : floor);
  if (isIntegratedGpu) {
    cap = Math.max(floor, Math.min(cap, INTEGRATED_GPU_MAX_DPR));
  }
  return Math.max(floor, Math.min(device, cap));
}

export function getDeviceProfile(env = {}) {
  const tier = detectDeviceTier(env);
  const base = TIER_PROFILES[tier] || TIER_PROFILES[DEVICE_TIERS.LAPTOP];
  const isIntegratedGpu = Boolean(env.isIntegratedGpu);
  return {
    ...base,
    isMobileLayout: env.width !== undefined ? env.width < 640 : base.isMobileLayout,
    ...(isIntegratedGpu
      ? {
        maxDpr: Math.max(base.minDpr, Math.min(base.maxDpr, INTEGRATED_GPU_MAX_DPR)),
        msaaSamples: 0,
        bloomResolutionScale: Math.min(base.bloomResolutionScale, INTEGRATED_GPU_BLOOM_SCALE),
      }
      : {}),
  };
}

/**
 * Выбор стартового пресета качества: по умолчанию ВСЕГДА старт с 'medium' (кроме явного ?preset=).
 * Учитывает GPU/ядра/память (не только ширину экрана) для ограничения потолка повышения (canUpgradeToHigh).
 */
export function selectInitialQualityPreset({
  forcedPreset = null,
  isSoftwareGl = false,
  isIntegratedGpu = false,
  cores = 8,
  memoryGb = 8,
} = {}) {
  if (forcedPreset && QUALITY_PRESET_SPECS[forcedPreset]) {
    return {
      preset: forcedPreset,
      locked: true,
      canUpgradeToHigh: forcedPreset === QUALITY_PRESETS.HIGH || (!isSoftwareGl && !isIntegratedGpu),
    };
  }
  const canUpgradeToHigh = !isSoftwareGl && !isIntegratedGpu && cores >= 6 && memoryGb >= 6;
  return {
    preset: QUALITY_PRESETS.MEDIUM,
    locked: false,
    canUpgradeToHigh,
  };
}

/**
 * Итоговый внутренний pixelRatio для активного пресета качества (CSS-размер холста не меняется):
 * - high: <= 1.5 (и <= native DPR)
 * - medium: <= 1.25 (и <= native DPR)
 * - low: <= 1.0, а при аварийных устойчивых просадках (emergencyScale=true) разрешён 0.85.
 */
export function resolveEffectivePixelRatio({
  devicePixelRatio = 1,
  preset = QUALITY_PRESETS.MEDIUM,
  isSoftwareGl = false,
  isIntegratedGpu = false,
  emergencyScale = false,
} = {}) {
  const spec = QUALITY_PRESET_SPECS[preset] || QUALITY_PRESET_SPECS[QUALITY_PRESETS.MEDIUM];
  const baseDpr = resolveRenderDpr({
    devicePixelRatio,
    maxDpr: spec.maxDpr,
    minDpr: MIN_RENDER_DPR,
    isSoftwareGl,
    isIntegratedGpu,
  });
  if (spec.id === QUALITY_PRESETS.LOW) {
    const capped = Math.min(baseDpr, 1.0);
    return emergencyScale ? Math.round(capped * LOW_EMERGENCY_RENDER_SCALE * 100) / 100 : capped;
  }
  return Math.min(baseDpr, spec.maxDpr);
}

/**
 * Устойчивый адаптивный гистерезис качества (low / medium / high):
 * - Понижение: только при серии подряд тяжёлых окон (downStreak >= downWindowsRequired, avgFrameMs > downThresholdMs)
 * - Повышение: только после длительной стабильной работы (>= upStableRequiredMs подряд с avgFrameMs < upThresholdMs и без спайков)
 * - Игнорирует окна прогрева / смены стадий (canSample === false).
 */
export function createQualityHysteresisRegulator({
  initialPreset = QUALITY_PRESETS.MEDIUM,
  canUpgradeToHigh = true,
  locked = false,
  downThresholdMs = 30,
  emergencyDownThresholdMs = 42,
  upThresholdMs = 18,
  upMaxSpikeMs = 28,
  downWindowsRequired = 3,
  upStableRequiredMs = 13000,
} = {}) {
  let preset = QUALITY_PRESET_SPECS[initialPreset] ? initialPreset : QUALITY_PRESETS.MEDIUM;
  let emergencyScale = false;
  let downStreak = 0;
  let upStableMs = 0;

  return {
    getState() {
      return { preset, emergencyScale, downStreak, upStableMs };
    },
    setPreset(nextPreset, nextEmergency = false) {
      if (QUALITY_PRESET_SPECS[nextPreset]) {
        preset = nextPreset;
        emergencyScale = preset === QUALITY_PRESETS.LOW ? Boolean(nextEmergency) : false;
        downStreak = 0;
        upStableMs = 0;
      }
      return { preset, emergencyScale };
    },
    evaluateWindow({ avgFrameMs = 16.6, maxFrameMs = 16.6, windowMs = 2000, canSample = true } = {}) {
      if (locked || !canSample || !Number.isFinite(avgFrameMs) || avgFrameMs <= 0) {
        return { preset, emergencyScale, changed: false, reason: 'skipped' };
      }

      const safeWindowMs = Math.max(200, Number.isFinite(windowMs) ? windowMs : 2000);
      const isSlow = preset === QUALITY_PRESETS.LOW && !emergencyScale
        ? avgFrameMs > emergencyDownThresholdMs
        : avgFrameMs > downThresholdMs;

      if (isSlow) {
        downStreak++;
        upStableMs = 0;
        if (downStreak >= downWindowsRequired) {
          downStreak = 0;
          if (preset === QUALITY_PRESETS.HIGH) {
            preset = QUALITY_PRESETS.MEDIUM;
            emergencyScale = false;
            return { preset, emergencyScale, changed: true, reason: 'step_down_medium' };
          }
          if (preset === QUALITY_PRESETS.MEDIUM) {
            preset = QUALITY_PRESETS.LOW;
            emergencyScale = false;
            return { preset, emergencyScale, changed: true, reason: 'step_down_low' };
          }
          if (preset === QUALITY_PRESETS.LOW && !emergencyScale && avgFrameMs > emergencyDownThresholdMs) {
            emergencyScale = true;
            return { preset, emergencyScale, changed: true, reason: 'step_down_low_scale' };
          }
        }
        return { preset, emergencyScale, changed: false, reason: 'slow_accumulating' };
      }

      downStreak = 0;
      const isSmooth = avgFrameMs < upThresholdMs && maxFrameMs < upMaxSpikeMs;
      if (isSmooth) {
        upStableMs += safeWindowMs;
        if (upStableMs >= upStableRequiredMs) {
          upStableMs = 0;
          if (preset === QUALITY_PRESETS.LOW && emergencyScale) {
            emergencyScale = false;
            return { preset, emergencyScale, changed: true, reason: 'step_up_low_full_scale' };
          }
          if (preset === QUALITY_PRESETS.LOW) {
            preset = QUALITY_PRESETS.MEDIUM;
            return { preset, emergencyScale, changed: true, reason: 'step_up_medium' };
          }
          if (preset === QUALITY_PRESETS.MEDIUM && canUpgradeToHigh) {
            preset = QUALITY_PRESETS.HIGH;
            return { preset, emergencyScale, changed: true, reason: 'step_up_high' };
          }
        }
      } else {
        upStableMs = 0;
      }

      return { preset, emergencyScale, changed: false, reason: 'steady' };
    },
  };
}
