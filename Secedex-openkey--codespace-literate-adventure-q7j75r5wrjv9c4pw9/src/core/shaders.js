import * as THREE from 'three';

export const CinemaOpticsShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChroma: { value: 0 },
    uVignette: { value: 0.14 },
    uGrain: { value: 0 },
    uAnamorphic: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uChroma;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAnamorphic;
    varying vec2 vUv;
    void main() {
      vec2 dir = vUv - 0.5;
      float distSq = dot(dir, dir);
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 col = base.rgb;
      if (uChroma > 0.00001) {
        vec2 shift = dir * (uChroma * distSq * 2.4);
        col.r = texture2D(tDiffuse, vUv - shift).r;
        col.b = texture2D(tDiffuse, vUv + shift).b;
      }

      if (uAnamorphic > 0.001) {
        vec3 s1 = texture2D(tDiffuse, clamp(vUv + vec2(0.008, 0.0), 0.0, 1.0)).rgb;
        vec3 s2 = texture2D(tDiffuse, clamp(vUv - vec2(0.008, 0.0), 0.0, 1.0)).rgb;
        vec3 s3 = texture2D(tDiffuse, clamp(vUv + vec2(0.018, 0.0), 0.0, 1.0)).rgb;
        vec3 s4 = texture2D(tDiffuse, clamp(vUv - vec2(0.018, 0.0), 0.0, 1.0)).rgb;
        vec3 bright = max(vec3(0.0), (s1 + s2 + s3 + s4) * 0.25 - vec3(1.18));
        col += bright * vec3(0.32, 0.72, 1.0) * uAnamorphic;
      }

      float vig = 1.0 - smoothstep(0.26, 0.92, distSq) * uVignette;
      col *= vig;

      if (uGrain > 0.00001) {
        float noise = fract(sin(dot(vUv * 1024.0 + fract(uTime) * 37.0, vec2(12.9898, 78.233))) * 43758.5453);
        col += (noise - 0.5) * uGrain;
      }
      gl_FragColor = vec4(max(col, 0.0), base.a);
    }
  `,
};

export function createBufferZoneEnergyMat(colorHex = 0x38bdf8, flowDir = 1.0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uPulse: { value: 0.35 },
      uFlowDir: { value: flowDir },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vPos;
      void main() {
        vUv = uv;
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uPulse;
      uniform float uFlowDir;
      varying vec2 vUv;
      varying vec3 vPos;
      void main() {
        float gridX = smoothstep(0.92, 0.99, abs(sin(vPos.x * 9.5)));
        float gridY = smoothstep(0.92, 0.99, abs(sin(vPos.y * 9.5)));
        float diagWave = pow(0.5 + 0.5 * sin((vPos.x * uFlowDir * 4.2 + vPos.y * 4.6) - uTime * 3.8), 4.0);
        float rim = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float chev = pow(0.5 + 0.5 * sin((vPos.y * 7.5 - abs(vPos.x) * 3.0 * uFlowDir) - uTime * 4.5), 6.0);
        vec3 col = mix(uColor, vec3(0.88, 0.97, 1.0), clamp(diagWave * 0.65 + chev * 0.45, 0.0, 1.0));
        float alpha = (0.14 + (gridX + gridY) * 0.12 + diagWave * 0.24 + chev * 0.22) * (0.45 + uPulse * 0.75) * (0.4 + 0.6 * rim);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.78));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createVolumetricBeamMat(colorHex, power, opacity, useMap, speed, polarPlasmaTex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uPower: { value: power },
      uOpacity: { value: opacity },
      uUseMap: { value: useMap ? 1.0 : 0.0 },
      uMap: { value: polarPlasmaTex },
      uTime: { value: 0.0 },
      uSpeed: { value: speed },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uOpacity;
      uniform float uUseMap;
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uSpeed;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float fresnel = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float edge = pow(fresnel, uPower);
        float endFade = smoothstep(0.0, 0.025, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
        float streak = uUseMap > 0.5
          ? (0.38 + 0.62 * texture2D(uMap, vec2(vUv.x * 2.0, vUv.y * 6.0 - uTime * uSpeed)).r)
          : 1.0;
        float alpha = edge * endFade * streak * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
}

export function createTransferPlasmaMat(colorHex = 0x38bdf8) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: `
      attribute vec3 aStreamColor;
      attribute float aStreamPhase;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vStreamColor;
      varying float vPhase;
      void main() {
        vUv = uv;
        vStreamColor = aStreamColor;
        vPhase = aStreamPhase;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vStreamColor;
      varying float vPhase;
      void main() {
        float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.35);
        float endFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.90, vUv.x);
        float tt = uTime + vPhase;
        float wave1 = pow(0.5 + 0.5 * sin((vUv.x * 3.4 - tt * 2.6) * 6.28318), 4.0);
        float wave2 = pow(0.5 + 0.5 * sin((vUv.x * 7.0 - tt * 4.1 + 1.4) * 6.28318), 6.0);
        float coreLine = 0.24 + wave1 * 0.95 + wave2 * 0.65;
        vec3 col = mix(vStreamColor, vec3(0.92, 0.98, 1.0), clamp(wave1 * 0.65 + wave2 * 0.45, 0.0, 1.0));
        float alpha = fresnel * endFade * coreLine * uOpacity;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createGpuCloudMat(cloudOrbTex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPullProgress: { value: 0 },
      uTime: { value: 0 },
      uPointSize: { value: 120.0 },
      uOriginMatrix: { value: new THREE.Matrix4() },
      uPortalPos: { value: new THREE.Vector3(-2.15, 0.1, 0.06) },
      uVaultPos: { value: new THREE.Vector3(-4.0, -0.5, 0.0) },
      uMap: { value: cloudOrbTex },
    },
    vertexShader: `
      attribute vec4 aSeed;
      attribute vec3 aColor;
      uniform float uPullProgress;
      uniform float uTime;
      uniform float uPointSize;
      uniform mat4 uOriginMatrix;
      uniform vec3 uPortalPos;
      uniform vec3 uVaultPos;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        float foldP = clamp(uPullProgress / 0.38, 0.0, 1.0);
        float wingEase = smoothstep(0.0, 0.62, foldP);
        float compactEase = smoothstep(0.42, 1.0, foldP);
        float glideP = clamp((uPullProgress - 0.32) / 0.68, 0.0, 1.0);

        float delay = aSeed.z * 0.68;
        float u = clamp((glideP - delay * 0.44) / max(0.001, 1.0 - delay * 0.44), 0.0, 1.0);
        float ue = u * u * (3.0 - 2.0 * u);
        float um = 1.0 - ue;

        vec3 localOrigin = vec3(
          position.x * (1.0 - wingEase * 0.62),
          position.y * (1.0 - compactEase * 0.72),
          position.z + sin(u * 3.14159) * 0.12
        );
        vec3 p0 = (uOriginMatrix * vec4(localOrigin, 1.0)).xyz;
        vec3 p1 = uPortalPos + vec3(
          cos(ue * 4.5 + aSeed.x * 6.2831) * 0.20,
          aSeed.w * 0.28 + sin(uTime * 3.0 + aSeed.y * 12.0) * 0.05,
          sin(ue * 5.2 + aSeed.y * 6.2831) * 0.22
        );
        vec3 pos = um * um * p0 + 2.0 * um * ue * p1 + ue * ue * uVaultPos;

        vAlpha = sin(clamp(uPullProgress, 0.0, 1.0) * 3.14159) * smoothstep(0.0, 0.06, uPullProgress) * (1.0 - smoothstep(0.84, 1.0, ue));
        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = clamp((uPointSize * aSeed.y) / max(1.0, -mvPosition.z), 3.0, 13.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.04 || vAlpha < 0.01) discard;
        gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha * 0.95);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export function createCubeGlassMat(frontSideOnly = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(0x131c36) },
      uTintColor: { value: new THREE.Color(0x4c1d95) },
      uRimColor: { value: new THREE.Color(0x7dd3fc) },
      uSpecDir: { value: new THREE.Vector3(0.45, 0.72, 0.53).normalize() },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uTintColor;
      uniform vec3 uRimColor;
      uniform vec3 uSpecDir;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewDir);
        float ndotv = abs(dot(n, v));
        float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 3.0);

        // Быстрая полированная фаска по периметру бронестекла (без дорогого exp/pow на каждый пиксель)
        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float bevelBand = (1.0 - smoothstep(0.0, 0.038, edgeDist)) * 0.42;
        float innerBevelLine = (1.0 - smoothstep(0.0, 0.012, abs(edgeDist - 0.036))) * 0.28;

        // Студийный блик на стекле, чтобы грани читались как плотный материал
        vec3 halfVec = normalize(uSpecDir + v);
        float ndoth = max(abs(dot(n, halfVec)), 0.0);
        float spec2 = ndoth * ndoth;
        float spec8 = spec2 * spec2;
        float spec = spec8 * spec8 * spec8 * spec8 * 0.48;

        vec3 glassBody = mix(uBaseColor, uTintColor, 0.32 + fresnel * 0.25);
        vec3 col = mix(glassBody, uRimColor, clamp(fresnel * 0.55 + innerBevelLine, 0.0, 0.85));
        col += vec3(0.86, 0.94, 1.0) * (spec + innerBevelLine * 0.35);

        // Прозрачный центр (чтобы договор читался идеально) и плотная стеклянная кромка
        float alpha = clamp(0.045 + fresnel * 0.24 + bevelBand * 0.28 + spec * 0.32, 0.0, 0.52);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: frontSideOnly ? THREE.FrontSide : THREE.DoubleSide,
  });
}

export function createTunnelPulseLinesMat(tunnelLen = 96) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulseSpeed: { value: 1.6 },
      uBoost: { value: 1.0 },
      uTunnelLen: { value: tunnelLen },
      uColorCyan: { value: new THREE.Color(0x38bdf8) },
      uColorHot: { value: new THREE.Color(0x7dd3fc) },
      uColorViolet: { value: new THREE.Color(0xa855f7) },
    },
    vertexShader: `
      attribute float aRingParity;
      varying float vNormZ;
      varying float vParity;
      uniform float uTunnelLen;
      void main() {
        vNormZ = clamp(abs(position.z) / uTunnelLen, 0.0, 1.0);
        vParity = aRingParity;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPulseSpeed;
      uniform float uBoost;
      uniform vec3 uColorCyan;
      uniform vec3 uColorHot;
      uniform vec3 uColorViolet;
      varying float vNormZ;
      varying float vParity;
      void main() {
        float depthFade = max(0.10, 1.0 - vNormZ * 0.92);
        float wave = pow(0.5 + 0.5 * sin(vNormZ * 15.70796 - uTime * uPulseSpeed * 2.4), 4.0);
        vec3 baseCol = mix(uColorCyan, uColorViolet, vParity);
        vec3 col = mix(baseCol, uColorHot, smoothstep(0.55, 0.92, wave));
        float alpha = min(0.95, depthFade * (0.28 + wave * 0.68 * uBoost));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export function createTunnelTickerMat(tickerTex, tunnelLen = 48) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: tickerTex },
      uScroll: { value: 0 },
      uTunnelLen: { value: tunnelLen },
      uBoost: { value: 1.0 },
    },
    vertexShader: `
      attribute float aScrollDir;
      varying vec2 vUv;
      varying float vScrollDir;
      varying float vDepth;
      uniform float uTunnelLen;
      void main() {
        vUv = uv;
        vScrollDir = aScrollDir;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vDepth = clamp(abs(worldPos.z) / uTunnelLen, 0.0, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uScroll;
      uniform float uBoost;
      varying vec2 vUv;
      varying float vScrollDir;
      varying float vDepth;
      void main() {
        vec2 sampleUv = vec2(fract(vUv.x + uScroll * vScrollDir), vUv.y);
        vec4 tex = texture2D(uMap, sampleUv);
        // Микро-пиксельная матрица цифровой строки и плавное затухание вдаль туннеля
        float ledMask = 0.88 + 0.12 * sin(sampleUv.x * 1800.0) * sin(sampleUv.y * 56.0);
        float depthFade = pow(max(0.06, 1.0 - vDepth * 0.88), 1.25);
        float boostGlow = 1.08 + 0.28 * uBoost;
        vec3 col = tex.rgb * ledMask * boostGlow * depthFade;
        float alpha = clamp(tex.a * (0.28 + 0.72 * depthFade), 0.0, 0.98);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.FrontSide,
    toneMapped: false,
  });
}

export function createSpatialCoordGridMat() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorMinor: { value: new THREE.Color(0x38bdf8) },
      uColorMajor: { value: new THREE.Color(0x7dd3fc) },
      uColorAxis: { value: new THREE.Color(0xa78bfa) },
      uOpacity: { value: 0.24 },
      uPulseRadius: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorMinor;
      uniform vec3 uColorMajor;
      uniform vec3 uColorAxis;
      uniform float uOpacity;
      varying vec3 vWorldPos;

      float gridLine(vec2 coord, float scale, float lineWidth) {
        vec2 p = coord / scale;
        vec2 grid = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.0005));
        float line = min(grid.x, grid.y);
        return 1.0 - smoothstep(lineWidth * 0.5, lineWidth * 1.45, line);
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float dist = length(xz);

        // Плавное затухание вдаль и лёгкое приглушение под самым центром фундамента куба
        float farFade = 1.0 - smoothstep(14.0, 56.0, dist);
        if (farFade <= 0.002) discard;

        // Мелкая (1.0 ед.) и крупная (4.0 ед.) координатные сетки с GPU-антиалиасингом
        float minor = gridLine(xz, 1.0, 0.85) * 0.30;
        float major = gridLine(xz, 4.0, 1.10) * 0.72;

        // Тонкие перекрестия "+" в узлах крупной координатной сетки
        vec2 cell = fract((xz + 2.0) / 4.0) - 0.5;
        vec2 cellUnits = abs(cell * 4.0);
        float fw = max(fwidth(xz.x), fwidth(xz.y));
        float crossH = (1.0 - smoothstep(fw * 0.9, fw * 2.1, cellUnits.y)) * (1.0 - smoothstep(0.18, 0.24, cellUnits.x));
        float crossV = (1.0 - smoothstep(fw * 0.9, fw * 2.1, cellUnits.x)) * (1.0 - smoothstep(0.18, 0.24, cellUnits.y));
        float nodeCross = max(crossH, crossV) * 0.65;

        // Координатные оси X и Z
        float axisX = 1.0 - smoothstep(fw * 1.1, fw * 2.6, abs(xz.y));
        float axisZ = 1.0 - smoothstep(fw * 1.1, fw * 2.6, abs(xz.x));
        float axes = max(axisX, axisZ) * 0.55;

        // Едва заметные дальномерные координатные кольца вокруг платформы
        float rRing1 = 1.0 - smoothstep(fw * 1.4, fw * 3.0, abs(dist - 9.5));
        float rRing2 = 1.0 - smoothstep(fw * 1.4, fw * 3.0, abs(dist - 19.0));
        float rRing3 = 1.0 - smoothstep(fw * 1.4, fw * 3.0, abs(dist - 32.0));
        float rings = (rRing1 * 0.55 + rRing2 * 0.38 + rRing3 * 0.22);

        // Деликатная радарная координатная волна от центра платформы
        float waveR = mod(uTime * 3.6, 52.0);
        float waveDelta = (dist - waveR) * 0.34;
        float waveBand = exp(-waveDelta * waveDelta) * (1.0 - waveR / 52.0);

        // Лёгкое смягчение прямо под монолитом куба, чтобы сетка казалась опорой под ним
        float underBase = mix(0.28, 1.0, smoothstep(3.2, 6.8, dist));

        float pattern = clamp(minor + major + nodeCross + axes * 0.65 + rings, 0.0, 1.35);
        float waveLift = pattern * (1.0 + waveBand * 0.85) + waveBand * 0.05;

        vec3 col = mix(uColorMinor, uColorMajor, clamp(major + nodeCross + rings, 0.0, 1.0));
        col = mix(col, uColorAxis, clamp(axes * 0.85, 0.0, 1.0));
        col += vec3(0.45, 0.82, 1.0) * (waveBand * pattern * 0.45);

        float alpha = waveLift * farFade * underBase * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.52));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    extensions: { derivatives: true },
  });
}

export function createSpaceFlightWarpMat() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTravel: { value: new THREE.Vector3() },
      uStreakVec: { value: new THREE.Vector3() },
      uOpacity: { value: 0 },
      uStreakStretch: { value: 1.0 },
    },
    vertexShader: `
      attribute vec3 aBasePos;
      attribute vec3 aStarColor;
      attribute vec3 aStarSeed;
      uniform vec3 uTravel;
      uniform vec3 uStreakVec;
      uniform float uStreakStretch;
      varying vec3 vColor;
      varying vec2 vUv;
      varying float vFade;
      varying float vSeed;

      void main() {
        vUv = uv;
        vColor = aStarColor;
        vSeed = aStarSeed.x;

        // Повторяющийся 3D-объём пространства вокруг камеры: звёзды проходят мимо при движении вперёд и уходят назад при отлёте
        vec3 p = aBasePos;
        p.x = mod(p.x + uTravel.x + 18.0, 36.0) - 18.0;
        p.y = mod(p.y + uTravel.y + 12.0, 24.0) - 12.0;
        p.z = -2.0 - mod(-p.z - 2.0 - uTravel.z, 36.0);

        // Оставляем центральную зону свободной, чтобы звёзды не перекрывали договор и карточки рисков
        float radial = length(p.xy);
        float centerClear = smoothstep(2.2, 4.8, radial);

        // Вектор смещения звезды в системе камеры: голова впереди по движению, хвост сзади
        vec3 streak = uStreakVec * (aStarSeed.y * uStreakStretch);
        float streakLen = length(streak);
        if (streakLen > 9.5) {
          streak = (streak / streakLen) * 9.5;
        }
        vec3 headPos = p;
        vec3 tailPos = p - streak;

        // Перспективное проецирование головы и хвоста для точного направления и утолщения к краю
        vec4 clipH = projectionMatrix * vec4(headPos, 1.0);
        vec4 clipT = projectionMatrix * vec4(tailPos, 1.0);
        vec2 ndcH = clipH.xy / max(0.25, clipH.w);
        vec2 ndcT = clipT.xy / max(0.25, clipT.w);
        vec2 screenDiff = ndcH - ndcT;
        float diffLen = length(screenDiff);
        vec2 dir = diffLen > 0.0005 ? (screenDiff / diffLen) : normalize(ndcH + vec2(0.0001));
        vec2 perp = vec2(-dir.y, dir.x);

        // Тонкий хвост и более объёмная светящаяся голова звезды (PlaneGeometry uv.y в [0..1])
        vec3 viewPos = mix(tailPos, headPos, uv.x);
        vec4 clipPos = projectionMatrix * vec4(viewPos, 1.0);
        float depthScale = clamp(14.0 / max(2.2, -viewPos.z), 0.35, 1.85);
        float profileWidth = mix(0.22, 1.0, smoothstep(0.0, 0.85, uv.x));
        float halfThickness = (0.009 + 0.011 * aStarSeed.z) * depthScale * profileWidth;
        clipPos.xy += perp * ((uv.y - 0.5) * halfThickness * clipPos.w);

        float zFade = smoothstep(-38.0, -30.0, headPos.z) * smoothstep(-2.0, -4.6, headPos.z);
        vFade = zFade * centerClear * clamp(aStarSeed.z * 0.9, 0.45, 1.25);
        gl_Position = clipPos;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vColor;
      varying vec2 vUv;
      varying float vFade;
      varying float vSeed;

      void main() {
        float alphaBase = uOpacity * vFade;
        if (alphaBase <= 0.01) discard;

        // Поперечное мягкое свечение без резких краёв линий
        float across = abs(vUv.y - 0.5) * 2.0;
        float latGlow = exp(-across * across * 5.2);

        // Светящаяся точка-голова звезды на переднем конце (uv.x ~ 0.90) + мягко гаснущий хвост
        float headDist = length(vec2((vUv.x - 0.91) * 5.5, across));
        float starHead = exp(-headDist * headDist * 5.8);
        float tailGrad = pow(smoothstep(0.0, 0.92, vUv.x), 1.65) * smoothstep(1.0, 0.93, vUv.x);

        float alpha = clamp((tailGrad * 0.62 * latGlow + starHead * 1.15) * alphaBase, 0.0, 1.0);
        if (alpha <= 0.01) discard;

        vec3 col = mix(vColor, vec3(1.0), clamp(starHead * 0.82, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
}


