import * as THREE from 'three';
import { STAGES } from '../config/stages.js';
import { CONTRACT_PAGES } from '../config/contractData.js';
import { CUBE_HALF } from '../config/constants.js';
import {
  getNextUserAction, getSlideGroup, getStorageTelemetry, shouldShowHudOverlays,
  clampPanelOffset, stepDissolveProgress, easeDissolve, getDissolveParticleCount, getCrispCanvasWidth,
} from '../stages/timelineMath.js';
import { configureCrispTexture } from '../core/textures.js';
import { createPanelDissolve, DISSOLVE_COMMON_GLSL } from './panelDissolve.js';
import { createProjectionSourceButton } from './projectionSourceButton.js';
import { tweenTo, killTween } from '../core/cameraMotion.js';
import { prepareGeometry, mergePreparedGeometries, createChamferedBoxGeometry, createChamferedPlaneGeometry, seg } from '../core/geometryMerge.js';

/**
 * Стандартный сменный 3D-модуль голо-проектора.
 * Может быть полностью заменён любым Object3D или фабрикой через rig.setProjectorModule(...).
 */
export function createDefaultHoloProjectorModule({ armorMat, chromeMat, glowMat, ringMat }) {
  const mod = new THREE.Group();
  mod.name = 'SecudexHoloProjectorModule';

  const armorParts = [];
  const chromeParts = [];
  const glowParts = [];
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3(1, 1, 1);

  const bodyGeo = createChamferedBoxGeometry(0.92, 0.24, 0.66, { corner: 0.14, edge: 0.03 });
  armorParts.push(prepareGeometry(bodyGeo, _m.makeTranslation(0, 0.12, 0), 0x16223d));
  bodyGeo.dispose();

  const turretGeo = new THREE.CylinderGeometry(0.24, 0.30, 0.12, seg(16));
  chromeParts.push(prepareGeometry(turretGeo, _m.makeTranslation(0, 0.28, -0.02)));
  turretGeo.dispose();

  const finGeo = createChamferedBoxGeometry(0.10, 0.14, 0.06, { corner: 0.015, edge: 0.008 });
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      _p.set(side * 0.49, 0.13, i * 0.14);
      _q.identity();
      _m.compose(_p, _q, _s);
      chromeParts.push(prepareGeometry(finGeo, _m));
    }
  }
  finGeo.dispose();

  const mainLensGeo = new THREE.CylinderGeometry(0.15, 0.18, 0.06, seg(20));
  glowParts.push(prepareGeometry(mainLensGeo, _m.makeTranslation(0, 0.35, -0.02)));
  mainLensGeo.dispose();

  const subLensGeo = new THREE.CylinderGeometry(0.055, 0.07, 0.05, seg(12));
  for (const sx of [-0.30, 0.30]) {
    _p.set(sx, 0.25, 0.05);
    _e.set(0.18, 0, -sx * 0.45);
    _q.setFromEuler(_e);
    _m.compose(_p, _q, _s);
    glowParts.push(prepareGeometry(subLensGeo, _m));
  }
  subLensGeo.dispose();

  mod.add(
    new THREE.Mesh(mergePreparedGeometries(armorParts), armorMat),
    new THREE.Mesh(mergePreparedGeometries(chromeParts), chromeMat),
    new THREE.Mesh(mergePreparedGeometries(glowParts), glowMat)
  );

  const focusRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.014, 8, seg(32)), ringMat);
  focusRing.rotation.x = Math.PI / 2;
  focusRing.position.set(0, 0.355, -0.02);
  mod.add(focusRing);

  const emitterTip = new THREE.Object3D();
  emitterTip.name = 'emitterTip';
  emitterTip.position.set(0, 0.38, -0.02);
  mod.add(emitterTip);

  mod.userData.emitterTip = emitterTip;
  mod.userData.updateModule = (dt, deployVal) => {
    focusRing.rotation.z += dt * (0.45 + deployVal * 1.4);
    focusRing.scale.setScalar(0.92 + deployVal * 0.14);
  };
  return mod;
}

export function createRoboMenuRig({
  scene,
  camera,
  domElement,
  controls = null,
  deviceProfile = null,
  maxAnisotropy,
  isMobile,
  metalTex,
  metalNormalTex,
  state,
  voicePlayer,
  onEnterStage,
  onTogglePause,
  onToggleAudioDrawer,
  onToggleMute,
  sfx,
}) {
  const platformY = 0.1 - CUBE_HALF - 0.56;
  const root = new THREE.Group();
  root.position.set(0, platformY, 5.10);
  scene.add(root);

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.80,
    normalMap: metalNormalTex || null,
    normalScale: metalNormalTex ? new THREE.Vector2(0.75, 0.75) : undefined,
    roughnessMap: metalTex || null,
    envMapIntensity: 1.60,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0e2f7,
    roughness: 0.22,
    metalness: 0.91,
    normalMap: metalNormalTex || null,
    normalScale: metalNormalTex ? new THREE.Vector2(0.45, 0.45) : undefined,
    roughnessMap: metalTex || null,
    envMapIntensity: 1.85,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.52,
    roughness: 0.20,
    metalness: 0.30,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.25,
    roughness: 0.22,
    metalness: 0.7,
  });

  // Монументальное консольное ответвление-причал от переднего фундамента платформы (слито в 3 меша)
  const armArmorParts = [];
  const armChromeParts = [];
  const armGlowParts = [];
  const _m = new THREE.Matrix4();

  const dockCollarGeo = createChamferedBoxGeometry(2.15, 0.40, 0.56, { corner: 0.12, edge: 0.04 });
  armArmorParts.push(prepareGeometry(dockCollarGeo, _m.makeTranslation(0, -0.02, -0.32), 0x131d36));
  dockCollarGeo.dispose();

  const boomGeo = createChamferedBoxGeometry(0.28, 0.24, 1.72, { corner: 0.05, edge: 0.025 });
  const boomRailGeo = createChamferedBoxGeometry(0.10, 0.065, 1.62, { corner: 0.02, edge: 0.012 });
  for (const sx of [-0.56, 0.56]) {
    armArmorParts.push(prepareGeometry(boomGeo, _m.makeTranslation(sx, -0.04, 0.44), 0x182542));
    armChromeParts.push(prepareGeometry(boomRailGeo, _m.makeTranslation(sx, 0.10, 0.44)));
  }
  boomGeo.dispose();
  boomRailGeo.dispose();

  const spineGeo = createChamferedBoxGeometry(0.44, 0.18, 1.56, { corner: 0.06, edge: 0.024 });
  armArmorParts.push(prepareGeometry(spineGeo, _m.makeTranslation(0, -0.06, 0.42), 0x0f182c));
  spineGeo.dispose();

  const fiberGeo = new THREE.BoxGeometry(0.08, 0.03, 1.44);
  armGlowParts.push(prepareGeometry(fiberGeo, _m.makeTranslation(0, 0.04, 0.42)));
  fiberGeo.dispose();

  const podKeelGeo = createChamferedBoxGeometry(1.74, 0.20, 1.18, { corner: 0.22, edge: 0.036 });
  armArmorParts.push(prepareGeometry(podKeelGeo, _m.makeTranslation(0, -0.22, 1.44), 0x0d1527));
  podKeelGeo.dispose();

  const podBaseGeo = createChamferedBoxGeometry(2.04, 0.34, 1.44, { corner: 0.28, edge: 0.048 });
  armArmorParts.push(prepareGeometry(podBaseGeo, _m.makeTranslation(0, -0.02, 1.44), 0x16223d));
  podBaseGeo.dispose();

  const podTrimGeo = createChamferedBoxGeometry(1.74, 0.10, 1.18, { corner: 0.24, edge: 0.024 });
  armChromeParts.push(prepareGeometry(podTrimGeo, _m.makeTranslation(0, 0.16, 1.44)));
  podTrimGeo.dispose();

  const socketRingGeo = new THREE.CylinderGeometry(0.50, 0.60, 0.085, 8);
  armChromeParts.push(prepareGeometry(socketRingGeo, _m.makeTranslation(0, 0.22, 1.44)));
  socketRingGeo.dispose();

  const socketGlowGeo = new THREE.TorusGeometry(0.47, 0.018, 8, seg(32));
  socketGlowGeo.rotateX(Math.PI / 2);
  armGlowParts.push(prepareGeometry(socketGlowGeo, _m.makeTranslation(0, 0.255, 1.44)));
  socketGlowGeo.dispose();

  const branchGroup = new THREE.Group();
  branchGroup.add(
    new THREE.Mesh(mergePreparedGeometries(armArmorParts), armorMat),
    new THREE.Mesh(mergePreparedGeometries(armChromeParts), chromeMat),
    new THREE.Mesh(mergePreparedGeometries(armGlowParts), glowMat)
  );
  root.add(branchGroup);

  // Стандартизированный сменный слот для проецирующего 3D-объекта
  const emitterMount = new THREE.Group();
  emitterMount.name = 'ProjectorEmitterMount';
  emitterMount.position.set(0, 0.24, 1.44);
  root.add(emitterMount);

  let activeProjectorModule = null;
  function setProjectorModule(moduleOrFactory) {
    if (activeProjectorModule) emitterMount.remove(activeProjectorModule);
    const nextMod = typeof moduleOrFactory === 'function'
      ? moduleOrFactory({ armorMat, chromeMat, glowMat, ringMat })
      : moduleOrFactory;
    if (nextMod) {
      activeProjectorModule = nextMod;
      emitterMount.add(nextMod);
    }
    return activeProjectorModule;
  }
  setProjectorModule(createDefaultHoloProjectorModule);

  const holoAnchor = new THREE.Group();
  holoAnchor.position.set(0, 0.62, 1.44);
  root.add(holoAnchor);

  const panelW = isMobile ? 5.15 : 5.75;
  const panelH = isMobile ? 1.52 : 1.56;

  const coneShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeploy: { value: 1 },
      uColor: { value: new THREE.Color(0x38bdf8) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uDeploy;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float beamH = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float edgeX = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float scan = 0.72 + 0.28 * sin(vUv.y * 34.0 - uTime * 5.2);
        float rays = 0.75 + 0.25 * sin(vUv.x * 28.0);
        float alpha = beamH * edgeX * scan * rays * 0.24 * uDeploy;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(uColor * (1.1 + (1.0 - vUv.y) * 0.4), alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

  const coneGeo = new THREE.BufferGeometry();
  coneGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -0.22, 0.0, 0.0,
    0.22, 0.0, 0.0,
    panelW * 0.47, 0.44, 0.12,
    -panelW * 0.47, 0.44, 0.12,
  ]), 3));
  coneGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  coneGeo.setIndex([0, 1, 2, 0, 2, 3]);
  holoAnchor.add(new THREE.Mesh(coneGeo, coneShaderMat));

  const panelPivot = new THREE.Group();
  panelPivot.position.set(0, 1.18, 0.28);
  panelPivot.rotation.x = -0.34;
  holoAnchor.add(panelPivot);

  const BUTTON_DEFS = [
    { id: 'primary', x: 0.03, y: 0.22, w: 0.38, h: 0.34, kind: 'primary' },
    { id: 'pause',   x: 0.43, y: 0.22, w: 0.19, h: 0.34, kind: 'secondary' },
    { id: 'audio',   x: 0.64, y: 0.22, w: 0.19, h: 0.34, kind: 'secondary' },
    { id: 'reset',   x: 0.85, y: 0.22, w: 0.12, h: 0.34, kind: 'danger' },
    { id: 'slide-0', x: 0.03, y: 0.62, w: 0.22, h: 0.29, kind: 'tab', slideIdx: 0, label: '1. ОБЗОР' },
    { id: 'slide-1', x: 0.27, y: 0.62, w: 0.22, h: 0.29, kind: 'tab', slideIdx: 1, label: '2. СКАН' },
    { id: 'slide-2', x: 0.51, y: 0.62, w: 0.22, h: 0.29, kind: 'tab', slideIdx: 2, label: '3. ПЕРЕДАЧА' },
    { id: 'slide-3', x: 0.75, y: 0.62, w: 0.22, h: 0.29, kind: 'tab', slideIdx: 3, label: '4. ВЕРДИКТ' },
    // Кнопка «×» в шапке: панель рассеивается песком; вернуть её можно кнопкой «ПРОЕКЦИЯ» на корпусе излучателя
    { id: 'close', x: 0.925, y: 0.045, w: 0.05, h: 0.14, kind: 'close' },
  ];

  // Логическая сетка рисования 1536x420, а реальный canvas крупнее (≥2048 px по ширине):
  // текст рисуется в физических пикселях экрана и остаётся чётким при любом зуме и DPR (без роста draw calls).
  const canvasW = 1536;
  const canvasH = 420;
  const _fovRad = THREE.MathUtils.degToRad(camera.fov || 48);
  const _estDist = isMobile ? 21.8 : 16.6;
  const _estCssW = (panelW / (2 * _estDist * Math.tan(_fovRad / 2))) * Math.max(1, window.innerHeight);
  const _isLightProfile = deviceProfile?.tier === 'mobile' || deviceProfile?.tier === 'laptop';
  const texW = getCrispCanvasWidth(_estCssW, Math.min(window.devicePixelRatio || 1, 2), _isLightProfile ? 1536 : 2048, _isLightProfile ? 1792 : 2560);
  const texScale = texW / canvasW;
  const texH = Math.round(canvasH * texScale);
  const panelCanvas = document.createElement('canvas');
  panelCanvas.width = texW;
  panelCanvas.height = texH;
  const pCtx = panelCanvas.getContext('2d');
  const panelTex = new THREE.CanvasTexture(panelCanvas);
  // Холст панели в несколько раз крупнее её размера на экране, поэтому без мипмапов текст кнопок рябил и «сыпался».
  // Пирамида пересобирается только при перерисовке холста (наведение, нажатие, смена стадии), а не в каждом кадре.
  configureCrispTexture(panelTex, maxAnisotropy, true);

  const panelBackMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: panelTex },
      uTime: { value: 0 },
      uOpacity: { value: 0.96 },
      uDissolve: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      ${DISSOLVE_COMMON_GLSL}
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uDissolve;
      varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        // Линии развёртки убраны: они делали мелкий текст мыльным. Остался лишь мягкий световой проход.
        float sw = (vUv.x - fract(uTime * 0.14)) * 11.0;
        float sweep = exp(-sw * sw) * 0.10;
        vec3 col = tex.rgb + vec3(0.22, 0.76, 0.98) * sweep * tex.a;
        float a = tex.a * uOpacity;
        // Растворение песком: зерно слева направо, на фронте — раскалённая кромка
        float l = (dissolveWave(uDissolve) - dissolveOrder(vUv)) / 0.38;
        if (l > 0.0) discard;
        float edge = smoothstep(-0.12, 0.0, l);
        col += vec3(0.45, 0.85, 1.0) * edge * 1.4;
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  // Сама панель — поверхность для перетаскивания (кнопки лежат чуть ближе к камере и ловят клик первыми)
  const panelMesh = new THREE.Mesh(createChamferedPlaneGeometry(panelW, panelH, 0.14), panelBackMat);
  panelMesh.userData.roboButtonId = 'panel-drag';
  panelPivot.add(panelMesh);

  // Интерактивные 3D-кэпы с физическим ходом по Z при наведении и клике
  const buttonEntries = [];
  const capHighlightMatBase = new THREE.MeshBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
  });

  BUTTON_DEFS.forEach((def) => {
    const bw = def.w * panelW;
    const bh = def.h * panelH;
    const cx = (def.x + def.w * 0.5 - 0.5) * panelW;
    const cy = (0.5 - (def.y + def.h * 0.5)) * panelH;

    const capGroup = new THREE.Group();
    capGroup.position.set(cx, cy, 0.032);

    const capGeo = createChamferedPlaneGeometry(bw, bh, 0.055);
    const capMat = capHighlightMatBase.clone();
    const capMesh = new THREE.Mesh(capGeo, capMat);
    capMesh.userData.roboButtonId = def.id;

    const rimMat = new THREE.LineBasicMaterial({
      color: def.kind === 'primary' ? 0x7dd3fc : (def.kind === 'danger' ? 0xfda4af : 0x38bdf8),
      transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const rimMesh = new THREE.LineSegments(new THREE.EdgesGeometry(capGeo, 24), rimMat);
    rimMesh.position.z = 0.008;

    capGroup.add(capMesh, rimMesh);
    panelPivot.add(capGroup);
    buttonEntries.push({
      def, capGroup, capMesh, capMat, rimMat,
      hoverAmount: 0, pressAmount: 0,
      hoverTarget: 0, pressTarget: 0, hoverTween: null, pressTween: null,
    });
  });

  // Частицы-«песок» для растворения панели: геометрия создаётся один раз, в кадре меняется только uniform
  const dissolve = createPanelDissolve({
    panelW, panelH, panelTex, count: getDissolveParticleCount(deviceProfile),
  });
  panelPivot.add(dissolve.points);

  // Кнопка «ПРОЕКЦИЯ» (источник проекции) на корпусе излучателя: включает/возвращает панель
  const sourceBtn = createProjectionSourceButton({ chromeMat, maxAnisotropy });
  root.add(sourceBtn.group);
  const deployBtnMesh = sourceBtn.pickMesh;

  let isDeployed = true;
  let dissolveP = 0; // 0 — панель цела, 1 — рассеяна
  const panelOffset = { x: 0, y: 0 }; // смещение панели пользователем (локально в root)
  const PANEL_BOUNDS = isMobile
    ? { minX: -1.2, maxX: 1.2, minY: -0.6, maxY: 3.2 }
    : { minX: -4.2, maxX: 4.2, minY: -0.6, maxY: 4.0 };
  let deployAnim = shouldShowHudOverlays(state.hasPlayedStartupIntro, state.stage, state.stageTimer) ? 1.0 : 0.0;
  holoAnchor.visible = deployAnim > 0.015;
  let hoveredId = null;
  let pressedId = null;
  let lastDrawKey = '';

  function traceChamfer(ctx, x, y, w, h, c) {
    ctx.beginPath();
    ctx.moveTo(x + c, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c); ctx.lineTo(x, y + c); ctx.closePath();
  }

  function redrawPanelCanvas(force = false) {
    const nextAct = getNextUserAction(state.stage);
    const activeSlide = getSlideGroup(state.stage);
    const primaryLabel = nextAct ? nextAct.label : 'ИДЕТ ПРОЦЕСС...';
    const primaryEnabled = Boolean(nextAct);
    const pauseEnabled = state.stage === STAGES.SCAN;
    const pauseLabel = state.paused ? 'ПРОДОЛЖИТЬ' : 'ПАУЗА';
    const audioMuted = Boolean(voicePlayer?.audioState?.muted);
    const audioLabel = audioMuted ? 'ЗВУК: ВЫКЛ' : 'ЗВУК: ВКЛ';
    const stored = (
      state.stage === STAGES.LOGO_PRELUDE ||
      state.stage === STAGES.INTRO ||
      state.stage === STAGES.CONTRACT_DROP ||
      state.stage === STAGES.CONTRACT_BRIEF
    )
      ? 0 : state.threatsExtracted;
    const tel = getStorageTelemetry(stored, 0);

    const drawKey = `${primaryLabel}|${primaryEnabled}|${pauseEnabled}|${pauseLabel}|${audioMuted}|${activeSlide}|${hoveredId}|${pressedId}|${state.threatsExtracted}|${tel.chargePct}`;
    if (!force && drawKey === lastDrawKey) return;
    lastDrawKey = drawKey;

    const w = canvasW, h = canvasH;
    // Рисуем в логической сетке 1536x420, но на реальном холсте texW x texH — текст чёткий в физических пикселях
    pCtx.setTransform(1, 0, 0, 1, 0, 0);
    pCtx.clearRect(0, 0, texW, texH);
    pCtx.setTransform(texScale, 0, 0, texScale, 0, 0);
    // Подгоняет шрифт под ширину кнопки: надпись всегда целиком и крупно, без обрезки
    const fitFont = (text, weight, px, maxW, family) => {
      pCtx.font = `${weight} ${px}px ${family}`;
      const wText = pCtx.measureText(text).width;
      const size = wText > maxW ? Math.max(20, Math.floor(px * maxW / wText)) : px;
      pCtx.font = `${weight} ${size}px ${family}`;
    };
    const SANS = '"Segoe UI", Arial, sans-serif';

    traceChamfer(pCtx, 8, 8, w - 16, h - 16, 30);
    const bgGrad = pCtx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, 'rgba(6, 12, 28, 0.90)');
    bgGrad.addColorStop(0.5, 'rgba(11, 18, 42, 0.88)');
    bgGrad.addColorStop(1, 'rgba(7, 14, 32, 0.90)');
    pCtx.fillStyle = bgGrad;
    pCtx.fill();
    pCtx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
    pCtx.lineWidth = 4;
    pCtx.stroke();

    pCtx.fillStyle = 'rgba(14, 165, 233, 0.14)';
    pCtx.fillRect(42, 22, w - 84, 52);
    pCtx.fillStyle = '#7dd3fc';
    pCtx.textAlign = 'left';
    pCtx.textBaseline = 'middle';
    fitFont('SECUDEX // КОНСОЛЬ УПРАВЛЕНИЯ', 800, 34, 600, SANS);
    pCtx.fillText('SECUDEX // КОНСОЛЬ УПРАВЛЕНИЯ', 62, 49);

    pCtx.fillStyle = state.threatsExtracted > 0 ? '#fda4af' : '#bae6fd';
    pCtx.textAlign = 'right';
    const statusText = `УГРОЗ: ${state.threatsExtracted}/${CONTRACT_PAGES.length}  •  АНАЛИЗ: ${tel.chargePct}%`;
    fitFont(statusText, 800, 32, 640, SANS);
    pCtx.fillText(statusText, w - 168, 49);

    BUTTON_DEFS.forEach((def) => {
      const bx = def.x * w, by = def.y * h, bw = def.w * w, bh = def.h * h;
      const isHover = hoveredId === def.id;
      const isPress = pressedId === def.id;
      let label = def.label || '';
      let disabled = false;
      let isActiveTab = false;
      if (def.id === 'primary') { label = primaryLabel; disabled = !primaryEnabled; }
      else if (def.id === 'pause') { label = pauseLabel; disabled = !pauseEnabled; }
      else if (def.id === 'audio') { label = audioLabel; }
      else if (def.id === 'reset') { label = 'СБРОС'; }
      else if (def.id === 'close') { label = '×'; }
      else if (def.kind === 'tab') { isActiveTab = activeSlide === def.id; }

      traceChamfer(pCtx, bx, by, bw, bh, def.id === 'close' ? 10 : 16);
      if (def.id === 'close') {
        pCtx.fillStyle = isHover ? 'rgba(190, 18, 60, 0.82)' : 'rgba(30, 41, 59, 0.82)';
      } else if (def.id === 'primary' && !disabled) {
        const g = pCtx.createLinearGradient(bx, by, bx + bw, by + bh);
        g.addColorStop(0, isHover ? '#0284c7' : '#0369a1');
        g.addColorStop(1, isHover ? '#7c3aed' : '#5b21b6');
        pCtx.fillStyle = g;
      } else if (def.id === 'reset') {
        pCtx.fillStyle = isHover ? 'rgba(159, 18, 57, 0.72)' : 'rgba(136, 19, 55, 0.42)';
      } else if (isActiveTab) {
        pCtx.fillStyle = isHover ? 'rgba(56, 189, 248, 0.36)' : 'rgba(99, 102, 241, 0.34)';
      } else if (disabled) {
        pCtx.fillStyle = 'rgba(15, 23, 42, 0.62)';
      } else {
        pCtx.fillStyle = isHover ? 'rgba(30, 58, 138, 0.62)' : 'rgba(15, 23, 42, 0.82)';
      }
      pCtx.fill();

      pCtx.lineWidth = isHover || isActiveTab ? 4 : 2.5;
      pCtx.strokeStyle = disabled ? 'rgba(100, 116, 139, 0.35)'
        : (def.id === 'reset' ? (isHover ? '#ff5c7c' : 'rgba(251, 113, 133, 0.7)')
          : ((isActiveTab || isHover || def.id === 'primary') ? '#7dd3fc' : 'rgba(56, 189, 248, 0.45)'));
      pCtx.stroke();

      if (isActiveTab) {
        pCtx.fillStyle = '#38bdf8';
        pCtx.fillRect(bx + 10, by + 18, 7, bh - 36);
      }

      pCtx.textAlign = 'center';
      pCtx.textBaseline = 'middle';
      if (def.id === 'close') {
        pCtx.font = `900 54px ${SANS}`;
      } else {
        fitFont(label, def.id === 'primary' ? 900 : 800, def.id === 'primary' ? 40 : 36, bw - 36, SANS);
      }
      pCtx.fillStyle = disabled ? '#64748b' : (isPress ? '#bae6fd' : '#ffffff');
      pCtx.fillText(label, bx + bw * 0.5, by + bh * 0.5 + (def.id === 'close' ? -3 : 0) + (isPress ? 2 : 0));
    });
    panelTex.needsUpdate = true;
  }



  // Raycaster-взаимодействие (мышь + тач, не мешает перетаскиванию OrbitControls)
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2(-99, -99);
  const pickTargets = [...buttonEntries.map(b => b.capMesh), panelMesh, deployBtnMesh];
  let pointerDownPos = null;
  let pointerDownBtn = null;

  // Перетаскивание панели: плоскость z=const через панель, смещение = разность точек пересечения луча (1:1 с курсором)
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const _dragHit = new THREE.Vector3();
  const _panelWorld = new THREE.Vector3();
  const DRAG_THRESHOLD_PX = 8;
  const drag = {
    armed: false, active: false, viaPanel: false,
    startHit: new THREE.Vector3(), startOffset: { x: 0, y: 0 }, lockedControls: false, prevControlsEnabled: true,
  };
  const isPanelShown = () => deployAnim > 0.35 && dissolveP < 0.05;

  function releaseControlsLock() {
    if (drag.lockedControls && controls) controls.enabled = drag.prevControlsEnabled;
    drag.lockedControls = false;
  }

  function updateNdc(ev) {
    const rect = domElement.getBoundingClientRect();
    pointerNdc.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    pointerNdc.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  function pickButton(ev) {
    if (!root.visible) return null;
    updateNdc(ev);
    raycaster.setFromCamera(pointerNdc, camera);
    const activeTargets = isPanelShown() ? pickTargets : [deployBtnMesh];
    const hits = raycaster.intersectObjects(activeTargets, false);
    return hits.length > 0 ? (hits[0].object.userData.roboButtonId || null) : null;
  }

  function triggerButtonAction(btnId) {
    if (!btnId) return;
    if (btnId === 'toggle-deploy') {
      isDeployed = !isDeployed;
      // Панель собирается из песка над излучателем (на исходном месте)
      if (isDeployed) { panelOffset.x = 0; panelOffset.y = 0; }
      sfx?.playDataTransferSound?.(false);
      return;
    }
    if (btnId === 'close') {
      isDeployed = false;
      sfx?.playDataTransferSound?.(false);
      return;
    }
    if (btnId === 'primary') {
      const act = getNextUserAction(state.stage);
      if (!act) return;
      if (act.action === 'start_scan') onEnterStage(STAGES.CONTRACT_DROP, 'scan', { smoothSlide: true });
      else if (act.action === 'start_transfer') onEnterStage(STAGES.TRANSFER, 'transfer', { smoothSlide: true });
      else if (act.action === 'restart') onEnterStage(STAGES.LOGO_PRELUDE);
    } else if (btnId === 'pause') {
      if (state.stage === STAGES.SCAN) onTogglePause?.();
    } else if (btnId === 'audio') {
      onToggleMute?.();
      onToggleAudioDrawer?.();
    } else if (btnId === 'reset') {
      onEnterStage(STAGES.INTRO, 'intro', { smoothSlide: true });
    } else if (btnId.startsWith('slide-')) {
      const idx = Number(btnId.slice(6));
      if (idx === 0) onEnterStage(STAGES.INTRO, 'intro', { smoothSlide: true });
      else if (idx === 1) onEnterStage(STAGES.CONTRACT_DROP, 'scan', { smoothSlide: true });
      else if (idx === 2) onEnterStage(STAGES.TRANSFER, 'transfer', { smoothSlide: true });
      else if (idx === 3) onEnterStage(STAGES.ANALYSIS, 'finale', { smoothSlide: true });
    }
    redrawPanelCanvas();
  }

  // Точка пересечения луча курсора с плоскостью панели (в мировых координатах)
  function pointerOnPanelPlane(ev) {
    updateNdc(ev);
    raycaster.setFromCamera(pointerNdc, camera);
    panelPivot.getWorldPosition(_panelWorld);
    dragPlane.constant = -_panelWorld.z;
    return raycaster.ray.intersectPlane(dragPlane, _dragHit) ? _dragHit : null;
  }

  function setDomCursor(value) {
    if (domElement.style.cursor !== value) domElement.style.cursor = value;
  }

  domElement.addEventListener('pointermove', (ev) => {
    if (drag.armed) {
      const moved = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (!drag.active && moved >= DRAG_THRESHOLD_PX) {
        drag.active = true;
        pressedId = null; // нажатие превратилось в перетаскивание — кнопка не сработает
        redrawPanelCanvas();
      }
      if (drag.active) {
        const hit = pointerOnPanelPlane(ev);
        if (hit) {
          const next = clampPanelOffset(
            drag.startOffset.x + (hit.x - drag.startHit.x),
            drag.startOffset.y + (hit.y - drag.startHit.y),
            PANEL_BOUNDS
          );
          panelOffset.x = next.x;
          panelOffset.y = next.y;
        }
        setDomCursor('grabbing');
        return;
      }
    }
    const hitId = pickButton(ev);
    if (hitId !== hoveredId) {
      hoveredId = hitId;
      redrawPanelCanvas();
    }
    setDomCursor(hoveredId === 'panel-drag' ? 'grab' : (hoveredId ? 'pointer' : ''));
  }, { passive: true });

  // capture на window: срабатывает ДО OrbitControls, поэтому камера не вращается, пока тянем панель или жмём кнопку
  window.addEventListener('pointerdown', (ev) => {
    if (ev.target !== domElement) return;
    const hitId = pickButton(ev);
    if (!hitId) {
      pointerDownPos = null;
      pointerDownBtn = null;
      return;
    }
    pointerDownPos = { x: ev.clientX, y: ev.clientY };
    pointerDownBtn = hitId;
    if (hitId !== 'panel-drag') {
      pressedId = hitId;
      redrawPanelCanvas();
    }
    // Перетаскивание можно начать с фона панели или с любой её кнопки (кроме кнопки источника на корпусе)
    drag.viaPanel = hitId !== 'toggle-deploy';
    if (drag.viaPanel) {
      const hit = pointerOnPanelPlane(ev);
      if (hit) {
        drag.armed = true;
        drag.active = false;
        drag.startHit.copy(hit);
        drag.startOffset.x = panelOffset.x;
        drag.startOffset.y = panelOffset.y;
      }
    }
    if (controls && !drag.lockedControls) {
      drag.prevControlsEnabled = controls.enabled;
      controls.enabled = false;
      drag.lockedControls = true;
    }
  }, { capture: true, passive: true });

  function finishPointer(ev) {
    const wasDragging = drag.active;
    // Сначала возвращаем камеру, а уже потом запускаем действие: enterStage сам решает, включены ли controls
    releaseControlsLock();
    if (!wasDragging && pointerDownBtn && pointerDownPos && ev.type === 'pointerup') {
      const moved = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      const upHit = pickButton(ev);
      if (moved < 12 && upHit === pointerDownBtn && pointerDownBtn !== 'panel-drag') triggerButtonAction(pointerDownBtn);
    }
    drag.armed = false;
    drag.active = false;
    if (pressedId !== null) {
      pressedId = null;
      redrawPanelCanvas();
    }
    if (wasDragging) setDomCursor(hoveredId === 'panel-drag' ? 'grab' : '');
    pointerDownPos = null;
    pointerDownBtn = null;
  }
  window.addEventListener('pointerup', finishPointer, { passive: true });
  window.addEventListener('pointercancel', finishPointer, { passive: true });

  redrawPanelCanvas(true);

  function update(dt, t) {
    const hudAllowed = shouldShowHudOverlays(state.hasPlayedStartupIntro, state.stage, state.stageTimer);
    const hideInPolar = (
      (state.stage === STAGES.LOGO_PRELUDE && !state.preludeSceneVisible) ||
      state.stage === STAGES.BEAM_ASCENT || state.stage === STAGES.WINDOW_FOCUS ||
      state.stage === STAGES.WINDOW_RUSH || state.stage === STAGES.COLLAPSE ||
      state.stage === STAGES.LOGO_REVEAL
    );
    root.visible = !hideInPolar;
    if (!root.visible) {
      if (!hudAllowed) {
        deployAnim = 0;
        holoAnchor.visible = false;
      }
      return;
    }

    // Появление/скрытие по интро и стадиям — прежнее плавное «выдвижение»; закрытие пользователем — растворение песком
    const targetDeploy = hudAllowed ? 1.0 : 0.0;
    deployAnim += (targetDeploy - deployAnim) * (1 - Math.exp(-7.5 * dt));
    dissolveP = stepDissolveProgress(dissolveP, dt, isDeployed ? -1 : 1, isDeployed ? 1.0 : 1.4);
    const dissolveEased = easeDissolve(dissolveP);

    activeProjectorModule?.userData?.updateModule?.(dt, deployAnim * (1 - dissolveEased), t);

    const eased = deployAnim * deployAnim * (3 - 2 * deployAnim);
    // Конус и панель живут, пока идёт растворение; после полного рассеивания всё скрыто и ничего не рисуется
    holoAnchor.visible = eased > 0.015 && dissolveP < 0.999;
    if (holoAnchor.visible) {
      panelPivot.position.set(
        panelOffset.x,
        0.34 + eased * 0.86 + Math.sin(t * 2.1) * 0.018 * eased + panelOffset.y,
        0.04 + eased * 0.24
      );
      panelPivot.scale.set(0.18 + eased * 0.82, Math.max(0.02, eased), 1);

      coneShaderMat.uniforms.uTime.value = t;
      coneShaderMat.uniforms.uDeploy.value = eased * (1 - dissolveEased);
      panelBackMat.uniforms.uTime.value = t;
      panelBackMat.uniforms.uOpacity.value = eased * 0.96;
      panelBackMat.uniforms.uDissolve.value = dissolveEased;
      // Масштаб точек: пиксели на единицу мира для текущего размера окна и поля зрения
      dissolve.setProgress(
        dissolveEased, t,
        window.innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
      );

      for (let i = 0; i < buttonEntries.length; i++) {
        const b = buttonEntries[i];
        const targetH = hoveredId === b.def.id ? 1 : 0;
        const targetP = pressedId === b.def.id ? 1 : 0;
        // Реакции кнопок на наведение/нажатие — твины gsap.to() (запускаются только при смене состояния)
        if (b.hoverTarget !== targetH) {
          b.hoverTarget = targetH;
          killTween(b.hoverTween);
          b.hoverTween = tweenTo(b, { hoverAmount: targetH, duration: 0.22, ease: 'power2.out', overwrite: 'auto' });
        }
        if (b.pressTarget !== targetP) {
          b.pressTarget = targetP;
          killTween(b.pressTween);
          b.pressTween = tweenTo(b, {
            pressAmount: targetP,
            duration: targetP ? 0.1 : 0.32,
            ease: targetP ? 'power2.out' : 'back.out(2.2)',
            overwrite: 'auto',
          });
        }

        b.capGroup.position.z = 0.028 + b.hoverAmount * 0.055 - b.pressAmount * 0.045;
        const alive = eased * (1 - dissolveEased);
        b.capMat.opacity = (b.hoverAmount * 0.16 + b.pressAmount * 0.14) * alive;
        b.rimMat.opacity = (0.38 + b.hoverAmount * 0.52) * alive;
      }
      redrawPanelCanvas();
    }

    sourceBtn.update(dt, t, {
      deployed: isDeployed,
      hovered: hoveredId === 'toggle-deploy',
      pressed: pressedId === 'toggle-deploy',
    });
  }

  return {
    root,
    branchGroup,
    emitterMount,
    setProjectorModule,
    getProjectorModule: () => activeProjectorModule,
    setDeployed: (val) => { isDeployed = Boolean(val); },
    // Без принудительной перерисовки: холст панели обновляется, только если изменилось то, что на нём нарисовано
    sync: () => redrawPanelCanvas(),
    update,
  };
}
