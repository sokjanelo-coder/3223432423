export const DEVICE_TIERS = {
  MOBILE: 'mobile',
  LAPTOP: 'laptop',
  PC: 'pc',
};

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
