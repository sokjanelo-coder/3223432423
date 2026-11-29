import * as THREE from 'three';
import { CONTRACT_PAGES } from '../config/contractData.js';
import { CUBE_HALF } from '../config/constants.js';
import { configureUiTextTexture, createScanFanTex } from '../core/textures.js';
import { createTransferPlasmaMat } from '../core/shaders.js';
import { prepareGeometry, mergePreparedGeometries, createChamferedBoxGeometry, createChamferedPlaneGeometry, seg } from '../core/geometryMerge.js';
import { getAtlasBandOffsetV } from '../stages/timelineMath.js';

export function createRiskAbsorptionRig(scene, maxAnisotropy, isMobile, agentSpecs, flagshipPos, lightTextures = false) {
  const scanFanTex = createScanFanTex();

  // Динамический объёмный веер сканирования: от активной сферы ИИ к строке сканера
  const agentScanBeam = new THREE.Group();
  agentScanBeam.visible = false;

  const scanFanGeo = new THREE.BufferGeometry();
  const fanVerts = new Float32Array(3 * 3);
  const fanUvs = new Float32Array([0.5, 0.0, 0.0, 1.0, 1.0, 1.0]);
  scanFanGeo.setAttribute('position', new THREE.BufferAttribute(fanVerts, 3));
  scanFanGeo.setAttribute('uv', new THREE.BufferAttribute(fanUvs, 2));
  const agentBeamMat = new THREE.MeshBasicMaterial({
    map: scanFanTex, color: 0x38bdf8, transparent: true, opacity: 0.46,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const scanFanMesh = new THREE.Mesh(scanFanGeo, agentBeamMat);
  scanFanMesh.frustumCulled = false;

  const scanRaysGeo = new THREE.BufferGeometry();
  const scanRaysVerts = new Float32Array(5 * 6);
  scanRaysGeo.setAttribute('position', new THREE.BufferAttribute(scanRaysVerts, 3));
  const scanRaysMat = new THREE.LineBasicMaterial({
    color: 0xe0f2fe, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const scanRaysLines = new THREE.LineSegments(scanRaysGeo, scanRaysMat);
  scanRaysLines.frustumCulled = false;

  const calibRaysGeo = new THREE.BufferGeometry();
  const calibRaysVerts = new Float32Array(2 * 6);
  calibRaysGeo.setAttribute('position', new THREE.BufferAttribute(calibRaysVerts, 3));
  const calibRaysMat = new THREE.LineBasicMaterial({
    color: 0xa78bfa, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const calibRaysLines = new THREE.LineSegments(calibRaysGeo, calibRaysMat);
  calibRaysLines.frustumCulled = false;

  const scanApertureMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const scanApertureCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 1), scanApertureMat);
  const scanApertureHalo = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.23, 24), scanApertureMat);
  const scanApertureGlow = new THREE.Group();
  scanApertureGlow.add(scanApertureCore, scanApertureHalo);

  agentScanBeam.add(scanFanMesh, scanRaysLines, calibRaysLines, scanApertureGlow);
  scene.add(agentScanBeam);

  // Проекция выявленного риска на передней панели куба + поочерёдное поглощение ИИ-сферами
  const riskCubeCanvas = document.createElement('canvas');
  // Все карточки рисков рисуются ОДИН раз при загрузке в вертикальный атлас (по полосе на лист договора).
  // В кадре карточка переключается сдвигом texture.offset — без перерисовки canvas и без загрузки текстуры в видеопамять.
  const RISK_CARD_W = (isMobile || lightTextures) ? 1024 : 1536;
  const RISK_CARD_H = (isMobile || lightTextures) ? 384 : 576;
  const riskCardCount = CONTRACT_PAGES.length;
  riskCubeCanvas.width = RISK_CARD_W;
  riskCubeCanvas.height = RISK_CARD_H * riskCardCount;
  const riskCubeCtx = riskCubeCanvas.getContext('2d');
  const riskCubeTex = new THREE.CanvasTexture(riskCubeCanvas);
  configureUiTextTexture(riskCubeTex, maxAnisotropy, true);

  const _tmpAccentColor = new THREE.Color();
  function drawRiskCard(pageData, bandIdx, accentHex = 0x38bdf8) {
    const w = 1024;
    const h = 384;
    riskCubeCtx.save();
    // Логическая сетка 1024x384, смещённая в свою полосу атласа
    riskCubeCtx.setTransform(RISK_CARD_W / w, 0, 0, RISK_CARD_H / h, 0, bandIdx * RISK_CARD_H);
    riskCubeCtx.clearRect(0, 0, w, h);

    riskCubeCtx.fillStyle = 'rgba(5, 8, 18, 0.985)';
    riskCubeCtx.fillRect(10, 10, w - 20, h - 20);

    const grad = riskCubeCtx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(159, 18, 57, 0.28)');
    grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.20)');
    grad.addColorStop(1, 'rgba(14, 116, 144, 0.24)');
    riskCubeCtx.fillStyle = grad;
    riskCubeCtx.fillRect(10, 10, w - 20, h - 20);

    riskCubeCtx.strokeStyle = 'rgba(255, 92, 124, 0.96)';
    riskCubeCtx.lineWidth = 4.5;
    riskCubeCtx.strokeRect(10, 10, w - 20, h - 20);

    // Чёткие угловые видоискатели для фокусировки камеры
    riskCubeCtx.strokeStyle = '#7dd3fc';
    riskCubeCtx.lineWidth = 6;
    const cLen = 30;
    [[10, 10, 1, 1], [w - 10, 10, -1, 1], [10, h - 10, 1, -1], [w - 10, h - 10, -1, -1]].forEach(([cx, cy, dx, dy]) => {
      riskCubeCtx.beginPath();
      riskCubeCtx.moveTo(cx + dx * cLen, cy);
      riskCubeCtx.lineTo(cx, cy);
      riskCubeCtx.lineTo(cx, cy + dy * cLen);
      riskCubeCtx.stroke();
    });

    const cHex = '#' + _tmpAccentColor.setHex(accentHex).lerp(new THREE.Color(0xe0f2fe), 0.45).getHexString();
    riskCubeCtx.fillStyle = cHex;
    riskCubeCtx.font = '900 28px monospace';
    riskCubeCtx.textAlign = 'left';
    riskCubeCtx.fillText(`РИСК ПОСТАВКИ • АГЕНТ-0${pageData.agentIndex + 1}`, 38, 54);

    riskCubeCtx.fillStyle = '#9f1239';
    riskCubeCtx.fillRect(38, 70, w - 76, 62);
    riskCubeCtx.strokeStyle = '#ff5c7c';
    riskCubeCtx.lineWidth = 3;
    riskCubeCtx.strokeRect(38, 70, w - 76, 62);
    riskCubeCtx.fillStyle = '#ffffff';
    riskCubeCtx.font = '900 40px "Segoe UI", Arial, sans-serif';
    riskCubeCtx.fillText(`${pageData.riskCode} • [${pageData.severity}]`, 56, 114);

    riskCubeCtx.font = '900 42px "Segoe UI", Arial, sans-serif';
    riskCubeCtx.lineJoin = 'round';
    riskCubeCtx.lineWidth = 5;
    riskCubeCtx.strokeStyle = 'rgba(2, 6, 18, 0.92)';
    riskCubeCtx.fillStyle = '#ffffff';
    const words = pageData.riskText.split(' ');
    let l1 = '';
    let l2 = '';
    for (const wPart of words) {
      if ((l1 + wPart).length <= 30 && !l2) l1 += wPart + ' ';
      else l2 += wPart + ' ';
    }
    riskCubeCtx.strokeText(l1.trim(), 38, 196);
    riskCubeCtx.fillText(l1.trim(), 38, 196);
    if (l2.trim()) {
      riskCubeCtx.strokeText(l2.trim(), 38, 252);
      riskCubeCtx.fillText(l2.trim(), 38, 252);
    }

    // Нижняя строка статуса обнаружения для мгновенного чтения на крупном и дальнем плане
    riskCubeCtx.fillStyle = 'rgba(15, 23, 42, 0.96)';
    riskCubeCtx.fillRect(38, 294, w - 76, 52);
    riskCubeCtx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    riskCubeCtx.lineWidth = 2;
    riskCubeCtx.strokeRect(38, 294, w - 76, 52);
    riskCubeCtx.fillStyle = '#bae6fd';
    riskCubeCtx.font = '900 25px monospace';
    riskCubeCtx.fillText(`ДОГОВОР № 238 • СТР. ${pageData.pageNum}/${CONTRACT_PAGES.length}`, 54, 328);
    riskCubeCtx.fillStyle = '#fda4af';
    riskCubeCtx.textAlign = 'right';
    riskCubeCtx.fillText(`ВЕС УГРОЗЫ: +${Math.round((pageData.riskWeight ?? 0.16) * 100)}%`, w - 54, 328);
    riskCubeCtx.restore();
  }
  CONTRACT_PAGES.forEach((page, idx) => {
    drawRiskCard(page, idx, agentSpecs[page.agentIndex]?.accent ?? 0x38bdf8);
  });
  riskCubeTex.repeat.set(1, 1 / riskCardCount);

  /** Показывает карточку риска нужного листа: меняется только сдвиг UV, текстура не перерисовывается. */
  function showRiskCard(pageIndex) {
    riskCubeTex.offset.y = getAtlasBandOffsetV(pageIndex, riskCardCount);
  }
  showRiskCard(0);

  const riskProjGroup = new THREE.Group();
  riskProjGroup.position.set(0, 0.20, CUBE_HALF + 0.34);
  riskProjGroup.visible = false;
  const riskProjMat = new THREE.MeshBasicMaterial({
    map: riskCubeTex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false,
  });
  const riskProjPlane = new THREE.Mesh(createChamferedPlaneGeometry(3.16, 1.20, 0.10), riskProjMat);
  const riskFrameGeo = createChamferedBoxGeometry(3.26, 1.30, 0.04, { corner: 0.10, edge: 0.016 });
  const riskFrameBackingMat = new THREE.MeshStandardMaterial({
    color: 0x091122, metalness: 0.85, roughness: 0.26, transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  const riskFrameBacking = new THREE.Mesh(riskFrameGeo, riskFrameBackingMat);
  riskFrameBacking.position.z = -0.028;
  const riskEdgeGeo = new THREE.EdgesGeometry(riskFrameGeo, 24);
  const riskProjBorderMat = new THREE.LineBasicMaterial({
    color: 0xff3b5c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const riskFrameRim = new THREE.LineSegments(riskEdgeGeo, riskProjBorderMat);
  riskFrameRim.position.z = 0.016;
  riskProjGroup.add(riskFrameBacking, riskProjPlane, riskFrameRim);
  scene.add(riskProjGroup);

  const absorbRayVerts = new Float32Array(6 * 6);
  const absorbRayGeo = new THREE.BufferGeometry();
  absorbRayGeo.setAttribute('position', new THREE.BufferAttribute(absorbRayVerts, 3));
  const absorbRayMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const absorbRays = new THREE.LineSegments(absorbRayGeo, absorbRayMat);
  absorbRays.frustumCulled = false;

  const absorbOrbCount = 28;
  const absorbOrbGeo = new THREE.OctahedronGeometry(0.075, 0);
  const absorbOrbMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.90,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const absorbOrbsInst = new THREE.InstancedMesh(absorbOrbGeo, absorbOrbMat, absorbOrbCount);
  absorbOrbsInst.frustumCulled = false;
  absorbOrbsInst.visible = false;
  const _orbColor = new THREE.Color();
  for (let k = 0; k < absorbOrbCount; k++) {
    _orbColor.setHex(k % 2 === 0 ? 0xff4d6d : 0x7dd3fc);
    absorbOrbsInst.setColorAt(k, _orbColor);
  }
  if (absorbOrbsInst.instanceColor) absorbOrbsInst.instanceColor.needsUpdate = true;
  scene.add(absorbOrbsInst);

  const absorbRingMat = new THREE.MeshBasicMaterial({
    color: 0xff4d6d, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const absorbRing = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.022, 8, seg(44)), absorbRingMat);
  absorbRing.visible = false;
  scene.add(absorbRays, absorbRing);

  // Потоки передачи от 3 агентов вверх к Флагману объединены в 1 GPU-меш плазмы (1 draw call вместо 3)
  const transferCurves = [];
  const streamTubeGeos = [];
  const _streamCol = new THREE.Color();
  agentSpecs.forEach((spec, idx) => {
    const start = spec.posVec.clone();
    const end = flagshipPos.clone().add(new THREE.Vector3((idx - 1) * 1.3, -1.8, 0.6));
    const mid = new THREE.Vector3().lerpVectors(start, end, 0.5);
    mid.x += (idx - 1) * 1.4;
    mid.z += 1.6;
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    transferCurves.push({ curve, agentIndex: idx });

    const tg = prepareGeometry(new THREE.TubeGeometry(curve, seg(44), 0.072, seg(10), false));
    const vCount = tg.getAttribute('position').count;
    const colArr = new Float32Array(vCount * 3);
    const phaseArr = new Float32Array(vCount);
    _streamCol.setHex(spec.accent);
    for (let v = 0; v < vCount; v++) {
      colArr[v * 3] = _streamCol.r;
      colArr[v * 3 + 1] = _streamCol.g;
      colArr[v * 3 + 2] = _streamCol.b;
      phaseArr[v] = idx * 0.22;
    }
    tg.setAttribute('aStreamColor', new THREE.BufferAttribute(colArr, 3));
    tg.setAttribute('aStreamPhase', new THREE.BufferAttribute(phaseArr, 1));
    streamTubeGeos.push(tg);
  });
  const mergedTransferTubeGeo = mergePreparedGeometries(streamTubeGeos);
  const transferStreamMat = createTransferPlasmaMat(0x38bdf8);
  const transferStreamsMesh = new THREE.Mesh(mergedTransferTubeGeo, transferStreamMat);
  transferStreamsMesh.visible = false;
  scene.add(transferStreamsMesh);
  const transferStreams = transferCurves;

  // Фронтальная проекция реквизитов договора: статичный фон + 3 независимых слоя строк (0 перерисовок canvas на лету!)
  const briefCanvas = document.createElement('canvas');
  briefCanvas.width = 1280;
  briefCanvas.height = 700;
  const briefCtx = briefCanvas.getContext('2d');
  {
    const w = 1280;
    const h = 700;
    briefCtx.fillStyle = 'rgba(5, 8, 20, 0.985)';
    briefCtx.fillRect(20, 20, w - 40, h - 40);

    const grad = briefCtx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
    grad.addColorStop(0.5, 'rgba(79, 70, 229, 0.08)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.16)');
    briefCtx.fillStyle = grad;
    briefCtx.fillRect(20, 20, w - 40, h - 40);

    briefCtx.fillStyle = 'rgba(125, 211, 252, 0.04)';
    for (let y = 36; y < h - 36; y += 24) briefCtx.fillRect(30, y, w - 60, 2.5);

    briefCtx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
    briefCtx.lineWidth = 6;
    briefCtx.strokeRect(20, 20, w - 40, h - 40);

    briefCtx.strokeStyle = 'rgba(224, 242, 254, 0.96)';
    briefCtx.lineWidth = 9;
    const cLen = 54;
    [[20, 20, 1, 1], [w - 20, 20, -1, 1], [20, h - 20, 1, -1], [w - 20, h - 20, -1, -1]].forEach(([cx, cy, dx, dy]) => {
      briefCtx.beginPath();
      briefCtx.moveTo(cx + dx * cLen, cy);
      briefCtx.lineTo(cx, cy);
      briefCtx.lineTo(cx, cy + dy * cLen);
      briefCtx.stroke();
    });

    briefCtx.fillStyle = '#38bdf8';
    briefCtx.font = '800 30px monospace';
    briefCtx.textAlign = 'center';
    briefCtx.fillText('РЕКВИЗИТЫ ДОГОВОРА • SECUDEX', w / 2, 92);

    briefCtx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
    briefCtx.lineWidth = 3.5;
    briefCtx.beginPath();
    briefCtx.moveTo(64, 120);
    briefCtx.lineTo(w - 64, 120);
    briefCtx.stroke();
  }
  const briefTex = new THREE.CanvasTexture(briefCanvas);
  configureUiTextTexture(briefTex, maxAnisotropy, true);

  const briefRowsCanvas = document.createElement('canvas');
  briefRowsCanvas.width = 1280;
  briefRowsCanvas.height = 450;
  const briefRowsCtx = briefRowsCanvas.getContext('2d');
  const briefItems = [
    { text: 'Договор купли-продажи № 238', font: '800 60px "Segoe UI", Arial, sans-serif', color: '#ffffff', badge: 'rgba(56, 189, 248, 0.18)', border: 'rgba(56, 189, 248, 0.65)' },
    { text: '25.12.2026г', font: '800 56px "Segoe UI", Arial, sans-serif', color: '#bae6fd', badge: 'rgba(30, 58, 138, 0.36)', border: 'rgba(125, 211, 252, 0.55)' },
    { text: 'финансовая гарантия - 650000 р', font: '800 54px "Segoe UI", Arial, sans-serif', color: '#fde68a', badge: 'rgba(245, 158, 11, 0.18)', border: 'rgba(251, 191, 36, 0.65)' },
  ];
  briefItems.forEach((item, idx) => {
    const bandTop = idx * 150;
    briefRowsCtx.fillStyle = item.badge;
    briefRowsCtx.strokeStyle = item.border;
    briefRowsCtx.lineWidth = 3.5;
    briefRowsCtx.fillRect(64, bandTop + 15, 1152, 120);
    briefRowsCtx.strokeRect(64, bandTop + 15, 1152, 120);
    briefRowsCtx.fillStyle = item.color;
    briefRowsCtx.font = item.font;
    briefRowsCtx.textAlign = 'center';
    briefRowsCtx.textBaseline = 'middle';
    briefRowsCtx.lineJoin = 'round';
    briefRowsCtx.lineWidth = 6;
    briefRowsCtx.strokeStyle = 'rgba(2, 6, 18, 0.94)';
    briefRowsCtx.strokeText(item.text, 640, bandTop + 76);
    briefRowsCtx.fillText(item.text, 640, bandTop + 76);
  });
  const briefRowsTex = new THREE.CanvasTexture(briefRowsCanvas);
  configureUiTextTexture(briefRowsTex, maxAnisotropy, true);

  const briefProjGroup = new THREE.Group();
  briefProjGroup.visible = false;
  const briefFrameGroup = new THREE.Group();
  const briefMat = new THREE.MeshBasicMaterial({
    map: briefTex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false,
  });
  const briefPlaneW = isMobile ? 3.45 : 4.10;
  const briefPlaneH = briefPlaneW * (500 / 920);
  const briefPlane = new THREE.Mesh(createChamferedPlaneGeometry(briefPlaneW, briefPlaneH, 0.14), briefMat);

  const briefBackingGeo = createChamferedBoxGeometry(briefPlaneW + 0.10, briefPlaneH + 0.10, 0.045, { corner: 0.14, edge: 0.018 });
  const briefBackingMat = new THREE.MeshStandardMaterial({
    color: 0x071022, metalness: 0.84, roughness: 0.28, transparent: true, opacity: 0, depthWrite: false, fog: false,
  });
  const briefBacking = new THREE.Mesh(briefBackingGeo, briefBackingMat);
  briefBacking.position.z = -0.032;

  const briefBorderMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const briefBorderRim = new THREE.LineSegments(new THREE.EdgesGeometry(briefBackingGeo, 24), briefBorderMat);
  briefBorderRim.position.z = 0.016;
  briefFrameGroup.add(briefBacking, briefPlane, briefBorderRim);

  const briefRowBaseYs = [0.22, -0.10, -0.42];
  const briefRowMeshes = briefItems.map((_, idx) => {
    const rowGeo = new THREE.PlaneGeometry(briefPlaneW, briefPlaneH * (150 / 700));
    const uvAttr = rowGeo.attributes.uv;
    const vTop = 1 - idx / 3;
    const vBot = 1 - (idx + 1) / 3;
    for (let k = 0; k < uvAttr.count; k++) {
      uvAttr.setY(k, uvAttr.getY(k) > 0.5 ? vTop : vBot);
    }
    const rowMat = new THREE.MeshBasicMaterial({
      map: briefRowsTex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false,
    });
    const rowMesh = new THREE.Mesh(rowGeo, rowMat);
    rowMesh.position.set(0, briefRowBaseYs[idx] * briefPlaneH * 0.52, 0.012);
    briefFrameGroup.add(rowMesh);
    return rowMesh;
  });

  function drawBriefProjection(bState) {
    briefBackingMat.opacity = Math.min(0.92, (bState.frameAlpha ?? 0) * 0.92);
    const yScale = briefPlaneH / 700;
    for (let idx = 0; idx < briefRowMeshes.length; idx++) {
      const mesh = briefRowMeshes[idx];
      const st = bState.lines[idx];
      const alpha = st ? Math.min(1, Math.max(0, st.alpha)) : 0;
      mesh.visible = alpha > 0.01;
      mesh.material.opacity = alpha;
      const basePxY = [230, 390, 550][idx];
      const worldCenterY = (0.5 - basePxY / 700) * briefPlaneH - (st?.slideY ?? 0) * 1.4 * yScale;
      mesh.position.y = worldCenterY;
    }
  }

  const briefRayVerts = new Float32Array(4 * 6);
  const briefRayGeo = new THREE.BufferGeometry();
  briefRayGeo.setAttribute('position', new THREE.BufferAttribute(briefRayVerts, 3));
  const briefRayMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const briefRays = new THREE.LineSegments(briefRayGeo, briefRayMat);
  briefRays.frustumCulled = false;

  briefProjGroup.add(briefFrameGroup, briefRays);
  scene.add(briefProjGroup);

  // Проекции 5 поглощённых рисков, летящих от малых ИИ-сфер к Главной сфере во время TRANSFER
  // Все 5 карточек делят единый 1024×1280 текстурный атлас (1 загрузка текстуры, 0 лишних атласов)
  const transferCargoGroup = new THREE.Group();
  transferCargoGroup.visible = false;
  scene.add(transferCargoGroup);

  const transferAtlasCanvas = document.createElement('canvas');
  transferAtlasCanvas.width = 1280;
  transferAtlasCanvas.height = 1600;
  const transferAtlasCtx = transferAtlasCanvas.getContext('2d');
  transferAtlasCtx.save();
  transferAtlasCtx.scale(1280 / 1024, 1600 / 1280);
  const vBandH = 256;
  CONTRACT_PAGES.forEach((page, idx) => {
    const y0 = idx * vBandH;
    const accentHex = '#' + new THREE.Color(agentSpecs[page.agentIndex]?.accent ?? 0x38bdf8).getHexString();
    transferAtlasCtx.fillStyle = 'rgba(5, 8, 20, 0.985)';
    transferAtlasCtx.fillRect(14, y0 + 12, 996, vBandH - 24);

    const grad = transferAtlasCtx.createLinearGradient(0, y0, 1024, y0 + vBandH);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.20)');
    grad.addColorStop(0.5, 'rgba(168, 85, 247, 0.12)');
    grad.addColorStop(1, 'rgba(244, 63, 94, 0.22)');
    transferAtlasCtx.fillStyle = grad;
    transferAtlasCtx.fillRect(14, y0 + 12, 996, vBandH - 24);

    transferAtlasCtx.strokeStyle = accentHex;
    transferAtlasCtx.lineWidth = 6;
    transferAtlasCtx.strokeRect(14, y0 + 12, 996, vBandH - 24);

    const brightHeaderHex = '#' + new THREE.Color(agentSpecs[page.agentIndex]?.accent ?? 0x38bdf8)
      .lerp(new THREE.Color(0xe0f2fe), 0.45)
      .getHexString();
    transferAtlasCtx.fillStyle = brightHeaderHex;
    transferAtlasCtx.font = '900 32px monospace';
    transferAtlasCtx.textAlign = 'left';
    transferAtlasCtx.fillText(`АГЕНТ-0${page.agentIndex + 1} → ФЛАГМАН`, 34, y0 + 56);

    const sevLabel = `${page.riskCode} • [${page.severity}]`;
    transferAtlasCtx.fillStyle = '#9f1239';
    transferAtlasCtx.fillRect(496, y0 + 22, 500, 48);
    transferAtlasCtx.strokeStyle = '#ff5c7c';
    transferAtlasCtx.lineWidth = 2.5;
    transferAtlasCtx.strokeRect(496, y0 + 22, 500, 48);
    transferAtlasCtx.fillStyle = '#ffffff';
    transferAtlasCtx.font = '900 29px "Segoe UI", Arial, sans-serif';
    transferAtlasCtx.textAlign = 'right';
    transferAtlasCtx.fillText(sevLabel, 982, y0 + 55);

    transferAtlasCtx.font = '900 46px "Segoe UI", Arial, sans-serif';
    transferAtlasCtx.textAlign = 'left';
    transferAtlasCtx.lineJoin = 'round';
    transferAtlasCtx.lineWidth = 5;
    transferAtlasCtx.strokeStyle = 'rgba(2, 6, 18, 0.94)';
    transferAtlasCtx.fillStyle = '#ffffff';
    const words = page.riskText.split(' ');
    let line1 = '';
    let line2 = '';
    for (const word of words) {
      if ((line1 + word).length <= 30 && !line2) line1 += word + ' ';
      else line2 += word + ' ';
    }
    transferAtlasCtx.strokeText(line1.trim(), 36, y0 + 130);
    transferAtlasCtx.fillText(line1.trim(), 36, y0 + 130);
    if (line2.trim()) {
      transferAtlasCtx.strokeText(line2.trim(), 36, y0 + 188);
      transferAtlasCtx.fillText(line2.trim(), 36, y0 + 188);
    }

    transferAtlasCtx.fillStyle = '#bae6fd';
    transferAtlasCtx.font = '900 26px monospace';
    transferAtlasCtx.fillText('ПОГЛОЩЁННЫЙ РИСК // ПЕРЕДАЧА', 36, y0 + 232);
  });
  transferAtlasCtx.restore();

  const transferAtlasTex = new THREE.CanvasTexture(transferAtlasCanvas);
  configureUiTextTexture(transferAtlasTex, maxAnisotropy, true);

  const cardGeo = new THREE.PlaneGeometry(2.32, 0.74);
  const bandIdxArr = new Float32Array(CONTRACT_PAGES.length);
  const cardAlphaArr = new Float32Array(CONTRACT_PAGES.length);
  for (let i = 0; i < CONTRACT_PAGES.length; i++) {
    bandIdxArr[i] = i;
    cardAlphaArr[i] = 0;
  }
  const bandAttr = new THREE.InstancedBufferAttribute(bandIdxArr, 1);
  const cardAlphaAttr = new THREE.InstancedBufferAttribute(cardAlphaArr, 1);
  cardGeo.setAttribute('aBandIdx', bandAttr);
  cardGeo.setAttribute('aCardOpacity', cardAlphaAttr);

  const transferCardsMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: transferAtlasTex },
    },
    vertexShader: `
      attribute float aBandIdx;
      attribute float aCardOpacity;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vUv = vec2(uv.x, (4.0 - aBandIdx) * 0.2 + uv.y * 0.2);
        vAlpha = aCardOpacity;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.01) discard;
        vec4 tex = texture2D(uMap, vUv);
        gl_FragColor = vec4(tex.rgb, tex.a * vAlpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });

  const transferCardsInst = new THREE.InstancedMesh(cardGeo, transferCardsMat, CONTRACT_PAGES.length);
  transferCardsInst.frustumCulled = false;
  transferCargoGroup.add(transferCardsInst);

  const transferRiskCards = CONTRACT_PAGES.map((page, idx) => ({
    index: idx,
    agentIndex: page.agentIndex,
  }));

  const transferPacketCount = 24;
  const transferPacketInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.085, 8, 8),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    transferPacketCount
  );
  transferPacketInst.frustumCulled = false;
  const _pktColor = new THREE.Color();
  for (let i = 0; i < transferPacketCount; i++) {
    const streamIdx = i % agentSpecs.length;
    _pktColor.setHex(i % 4 === 0 ? 0xff4d6d : (agentSpecs[streamIdx]?.accent ?? 0x38bdf8));
    transferPacketInst.setColorAt(i, _pktColor);
  }
  if (transferPacketInst.instanceColor) transferPacketInst.instanceColor.needsUpdate = true;
  transferCargoGroup.add(transferPacketInst);

  return {
    scanFanTex,
    agentScanBeam,
    scanFanGeo,
    agentBeamMat,
    scanRaysGeo,
    scanRaysMat,
    calibRaysGeo,
    scanApertureGlow,
    scanApertureMat,
    riskProjGroup,
    riskProjMat,
    riskFrameBackingMat,
    riskProjBorderMat,
    showRiskCard,
    absorbRays,
    absorbRayGeo,
    absorbRayMat,
    absorbOrbsInst,
    absorbOrbMat,
    absorbOrbCount,
    absorbRing,
    absorbRingMat,
    transferStreams,
    transferStreamsMesh,
    transferStreamMat,
    transferCargoGroup,
    transferRiskCards,
    transferCardsInst,
    cardAlphaAttr,
    transferPacketInst,
    transferPacketCount,
    briefProjGroup,
    briefFrameGroup,
    briefMat,
    briefBorderMat,
    briefRayGeo,
    briefRayMat,
    briefPlaneW,
    briefPlaneH,
    drawBriefProjection,
  };
}
