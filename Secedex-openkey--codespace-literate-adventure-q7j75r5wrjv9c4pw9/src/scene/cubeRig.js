import * as THREE from 'three';
import { CUBE_SIZE, CUBE_HALF } from '../config/constants.js';
import { configureCrispTexture, configureUiTextTexture, heightCanvasToNormalTex } from '../core/textures.js';
import { prepareGeometry, mergePreparedGeometries, createChamferedBoxGeometry, seg } from '../core/geometryMerge.js';
import { createCubeGlassMat } from '../core/shaders.js';
import { createRearTunnel } from './environment.js';

function createCubeReactorMaps(maxAnisotropy) {
  const physSize = 256;
  const size = 512;
  const s = physSize / size;
  const colC = document.createElement('canvas'); colC.width = colC.height = physSize;
  const colCtx = colC.getContext('2d'); colCtx.scale(s, s);
  const bumpC = document.createElement('canvas'); bumpC.width = bumpC.height = physSize;
  const bumpCtx = bumpC.getContext('2d'); bumpCtx.scale(s, s);
  const roughC = document.createElement('canvas'); roughC.width = roughC.height = physSize;
  const roughCtx = roughC.getContext('2d'); roughCtx.scale(s, s);
  const emC = document.createElement('canvas'); emC.width = emC.height = physSize;
  const emCtx = emC.getContext('2d'); emCtx.scale(s, s);

  // Монументальные литые бронеплиты с глубокими швами, заклёпками, светотенью и сатиновым контрастом
  colCtx.fillStyle = '#0c1222'; colCtx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#484848'; bumpCtx.fillRect(0, 0, size, size);
  roughCtx.fillStyle = '#929292'; roughCtx.fillRect(0, 0, size, size);
  emCtx.fillStyle = '#000000'; emCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 800; i++) {
    const v = 18 + Math.floor(Math.random() * 26);
    colCtx.fillStyle = `rgba(${v + 14}, ${v + 22}, ${v + 40}, 0.30)`;
    colCtx.fillRect(Math.random() * size, Math.random() * size, 12 + Math.random() * 44, 1.4);
  }
  for (let i = 0; i < 360; i++) {
    const g = 70 + Math.floor(Math.random() * 60);
    bumpCtx.fillStyle = `rgba(${g}, ${g}, ${g}, 0.25)`;
    bumpCtx.fillRect(Math.random() * size, Math.random() * size, 6 + Math.random() * 18, 1.5);
  }

  const step = size / 4;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const px = c * step, py = r * step, pad = 7;

      // Глубокий руст между массивными бронеплитами
      colCtx.strokeStyle = 'rgba(2, 5, 12, 0.98)';
      colCtx.lineWidth = 9;
      colCtx.strokeRect(px, py, step, step);
      bumpCtx.strokeStyle = '#060606'; bumpCtx.lineWidth = 10; bumpCtx.strokeRect(px, py, step, step);
      roughCtx.strokeStyle = '#d8d8d8'; roughCtx.lineWidth = 10; roughCtx.strokeRect(px, py, step, step);

      // Градиент литого объёма внутри каждой бронеплиты
      const isAlt = (r + c) % 2 === 0;
      const plateGrad = colCtx.createLinearGradient(px, py, px + step, py + step);
      plateGrad.addColorStop(0, isAlt ? '#2a3a5e' : '#202f50');
      plateGrad.addColorStop(0.55, isAlt ? '#1d2b49' : '#16213c');
      plateGrad.addColorStop(1, isAlt ? '#121b33' : '#0e162a');
      colCtx.fillStyle = plateGrad;
      colCtx.fillRect(px + pad, py + pad, step - pad * 2, step - pad * 2);

      // Световая верхняя/левая и теневая нижняя/правая фаски
      colCtx.strokeStyle = 'rgba(203, 213, 225, 0.56)';
      colCtx.lineWidth = 2.4;
      colCtx.beginPath();
      colCtx.moveTo(px + pad + 1, py + step - pad - 1);
      colCtx.lineTo(px + pad + 1, py + pad + 1);
      colCtx.lineTo(px + step - pad - 1, py + pad + 1);
      colCtx.stroke();

      colCtx.strokeStyle = 'rgba(4, 7, 16, 0.88)';
      colCtx.lineWidth = 3;
      colCtx.beginPath();
      colCtx.moveTo(px + step - pad - 1, py + pad + 1);
      colCtx.lineTo(px + step - pad - 1, py + step - pad - 1);
      colCtx.lineTo(px + pad + 1, py + step - pad - 1);
      colCtx.stroke();

      bumpCtx.fillStyle = isAlt ? '#e8e8e8' : '#c6c6c6';
      bumpCtx.fillRect(px + pad + 2, py + pad + 2, step - pad * 2 - 4, step - pad * 2 - 4);
      bumpCtx.strokeStyle = '#909090'; bumpCtx.lineWidth = 3;
      bumpCtx.strokeRect(px + pad + 2, py + pad + 2, step - pad * 2 - 4, step - pad * 2 - 4);

      roughCtx.fillStyle = isAlt ? '#525252' : '#848484';
      roughCtx.fillRect(px + pad + 2, py + pad + 2, step - pad * 2 - 4, step - pad * 2 - 4);

      [[px + 14, py + 14], [px + step - 14, py + 14], [px + 14, py + step - 14], [px + step - 14, py + step - 14]].forEach(([bx, by]) => {
        colCtx.fillStyle = '#040710'; colCtx.beginPath(); colCtx.arc(bx, by, 4.2, 0, Math.PI * 2); colCtx.fill();
        colCtx.fillStyle = '#cbd5e1'; colCtx.beginPath(); colCtx.arc(bx - 0.5, by - 0.5, 2.3, 0, Math.PI * 2); colCtx.fill();
        bumpCtx.fillStyle = '#181818'; bumpCtx.beginPath(); bumpCtx.arc(bx, by, 4.2, 0, Math.PI * 2); bumpCtx.fill();
        bumpCtx.fillStyle = '#ffffff'; bumpCtx.beginPath(); bumpCtx.arc(bx, by, 2.4, 0, Math.PI * 2); bumpCtx.fill();
      });

      if (isAlt) {
        // Глубокие индустриальные жалюзи охлаждения
        for (let lv = 0; lv < 4; lv++) {
          const ly = py + 22 + lv * 10;
          colCtx.fillStyle = '#040812'; colCtx.fillRect(px + 22, ly, step - 44, 5.5);
          colCtx.fillStyle = '#475569'; colCtx.fillRect(px + 22, ly + 5.5, step - 44, 1.5);
          bumpCtx.fillStyle = '#101010'; bumpCtx.fillRect(px + 22, ly, step - 44, 5.5);
          bumpCtx.fillStyle = '#d4d4d4'; bumpCtx.fillRect(px + 22, ly + 5.5, step - 44, 2);
        }
        // Утопленная цифровая шина данных и узловые контакты (фирменный cyan + indigo)
        colCtx.strokeStyle = '#050914'; colCtx.lineWidth = 4.5;
        colCtx.beginPath();
        colCtx.moveTo(px + 20, py + step - 26);
        colCtx.lineTo(px + step * 0.54, py + step - 26);
        colCtx.lineTo(px + step * 0.70, py + step - 16);
        colCtx.lineTo(px + step - 18, py + step - 16);
        colCtx.stroke();

        emCtx.strokeStyle = '#38bdf8'; emCtx.lineWidth = 2.4;
        emCtx.beginPath();
        emCtx.moveTo(px + 20, py + step - 26);
        emCtx.lineTo(px + step * 0.54, py + step - 26);
        emCtx.lineTo(px + step * 0.70, py + step - 16);
        emCtx.lineTo(px + step - 18, py + step - 16);
        emCtx.stroke();
        emCtx.fillStyle = '#818cf8';
        emCtx.fillRect(px + 20, py + step - 17, 14, 3);
        emCtx.fillStyle = '#38bdf8';
        emCtx.fillRect(px + 38, py + step - 17, 8, 3);
      } else {
        // Глубокая сервисная ниша с цифровой матрицей и маркировкой сектора
        colCtx.fillStyle = '#0a1122';
        colCtx.fillRect(px + 19, py + 20, step - 38, step - 52);
        colCtx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
        colCtx.lineWidth = 1.6;
        colCtx.strokeRect(px + 19, py + 20, step - 38, step - 52);
        bumpCtx.fillStyle = '#5c5c5c';
        bumpCtx.fillRect(px + 19, py + 20, step - 38, step - 52);

        // Внутренняя микросетка цифровой платы внутри ниши
        colCtx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        colCtx.lineWidth = 1;
        for (let gx = px + 32; gx < px + step - 22; gx += 16) {
          colCtx.beginPath(); colCtx.moveTo(gx, py + 44); colCtx.lineTo(gx, py + step - 34); colCtx.stroke();
        }
        colCtx.fillStyle = 'rgba(186, 230, 253, 0.78)';
        colCtx.font = 'bold 10px monospace';
        colCtx.fillText(`SEC-M${r}${c}`, px + 25, py + 36);

        // Светодиодные сегменты шины в утопленном слоте
        emCtx.fillStyle = '#7c3aed'; emCtx.fillRect(px + 22, py + step - 21, 22, 3);
        emCtx.fillStyle = '#38bdf8'; emCtx.fillRect(px + 48, py + step - 21, 14, 3);
        emCtx.fillStyle = '#67e8f9'; emCtx.fillRect(px + 66, py + step - 21, 6, 3);
        emCtx.fillStyle = '#6366f1'; emCtx.fillRect(px + step - 30, py + 28, 6, 6);
      }
    }
  }

  const colorTex = new THREE.CanvasTexture(colC);
  colorTex.wrapS = colorTex.wrapT = THREE.RepeatWrapping;
  configureCrispTexture(colorTex, maxAnisotropy, true);

  const normalTex = heightCanvasToNormalTex(bumpC, 5.6, 1, 1, maxAnisotropy);
  const roughTex = new THREE.CanvasTexture(roughC);
  roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
  configureCrispTexture(roughTex, maxAnisotropy, false);

  const emissiveTex = new THREE.CanvasTexture(emC);
  emissiveTex.wrapS = emissiveTex.wrapT = THREE.RepeatWrapping;
  configureCrispTexture(emissiveTex, maxAnisotropy, true);

  return { colorTex, normalTex, roughTex, emissiveTex };
}

function createPortalFieldTex(maxAnisotropy) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 256, 18, 256, 256, 270);
  g.addColorStop(0, 'rgba(56, 189, 248, 0.78)');
  g.addColorStop(0.55, 'rgba(99, 102, 241, 0.42)');
  g.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 512; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  for (let x = 0; x < 512; x += 32) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
  for (let y = 8; y < 512; y += 64) {
    ctx.fillRect(28, y, 456, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return configureCrispTexture(tex, maxAnisotropy, true);
}

export function createCubeRig(scene, maxAnisotropy, metalTex, metalNormalTex, frontSideGlass = false) {
  const half = CUBE_HALF;
  const up = new THREE.Vector3(0, 1, 0);

  const cubeGroup = new THREE.Group();
  cubeGroup.position.set(0, 0.1, 0);
  scene.add(cubeGroup);

  const cubeReactorMaps = createCubeReactorMaps(maxAnisotropy);
  const portalFieldTex = createPortalFieldTex(maxAnisotropy);

  const cyberArmorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0.80,
    normalMap: metalNormalTex, normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: metalTex, envMapIntensity: 1.58,
  });
  const cubeReactorArmorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: cubeReactorMaps.colorTex,
    normalMap: cubeReactorMaps.normalTex,
    normalScale: new THREE.Vector2(2.65, 2.65),
    roughnessMap: cubeReactorMaps.roughTex,
    roughness: 0.44,
    metalness: 0.76,
    envMapIntensity: 1.68,
    emissive: 0xffffff,
    emissiveMap: cubeReactorMaps.emissiveTex,
    emissiveIntensity: 0.78,
  });
  const cyberChromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0e2f7, roughness: 0.22, metalness: 0.91,
    normalMap: metalNormalTex, normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: metalTex, envMapIntensity: 1.85,
  });
  const violetAccentMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed, emissive: 0x5b21b6, emissiveIntensity: 0.85, roughness: 0.42, metalness: 0.84,
    normalMap: metalNormalTex, normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: metalTex, envMapIntensity: 1.50,
  });
  const electrodeGlowMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 1.52, roughness: 0.20, metalness: 0.30,
  });
  const glassMat = createCubeGlassMat(frontSideGlass);
  // Тонкие технологические швы и трассы в фирменном циановом цвете без эффекта проволочной сетки
  const staticLineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 });

  // Сборник статической геометрии куба для объединения по материалам (снижение Draw Calls)
  const staticRoot = new THREE.Group();
  const matBuckets = new Map([
    [cyberArmorMat, []],
    [cubeReactorArmorMat, []],
    [cyberChromeMat, []],
    [violetAccentMat, []],
    [electrodeGlowMat, []],
    [glassMat, []],
  ]);
  const lineGeosToMerge = [];

  const beamDirs = [
    { p: [-half, 0, -half], r: [0, 0, 0] }, { p: [half, 0, -half], r: [0, 0, 0] },
    { p: [-half, 0, half], r: [0, 0, 0] }, { p: [half, 0, half], r: [0, 0, 0] },
    { p: [0, -half, -half], r: [0, 0, Math.PI / 2] }, { p: [0, half, -half], r: [0, 0, Math.PI / 2] },
    { p: [0, -half, half], r: [0, 0, Math.PI / 2] }, { p: [0, half, half], r: [0, 0, Math.PI / 2] },
    { p: [-half, -half, 0], r: [Math.PI / 2, 0, 0] }, { p: [half, -half, 0], r: [Math.PI / 2, 0, 0] },
    { p: [-half, half, 0], r: [Math.PI / 2, 0, 0] }, { p: [half, half, 0], r: [Math.PI / 2, 0, 0] },
  ];
  // Монументальные балки куба (оптимизировано: глубокие фаски на силовых массивах, лёгкие боксы на тонких полосах и рёбрах)
  const barGeo = createChamferedBoxGeometry(0.32, CUBE_SIZE, 0.32, { corner: 0.055, edge: 0.024 });
  const shroudGeo = createChamferedBoxGeometry(0.39, 1.26, 0.39, { corner: 0.075, edge: 0.028 });
  const stripGeo1 = new THREE.BoxGeometry(0.064, CUBE_SIZE - 0.16, 0.34);
  const stripGeo2 = new THREE.BoxGeometry(0.34, CUBE_SIZE - 0.16, 0.064);
  const railGeo = new THREE.CylinderGeometry(0.022, 0.022, CUBE_SIZE - 0.48, 6);
  const finGeo = new THREE.BoxGeometry(0.44, 0.036, 0.44);
  const bushingGeo = new THREE.CylinderGeometry(0.078, 0.108, 0.13, 8);
  const collarGeo = new THREE.CylinderGeometry(0.064, 0.064, 0.036, 8);
  const tipConeGeo = new THREE.ConeGeometry(0.034, 0.16, 8);
  const centerLockGeo = createChamferedBoxGeometry(0.46, 0.44, 0.46, { corner: 0.09, edge: 0.03 });
  const centerChromeGeo = createChamferedBoxGeometry(0.50, 0.19, 0.50, { corner: 0.10, edge: 0.022 });
  const centerPlasmaGeo = new THREE.BoxGeometry(0.51, 0.044, 0.51);

  beamDirs.forEach(d => {
    const beamGroup = new THREE.Group();
    const barMesh = new THREE.Mesh(barGeo, cyberArmorMat);
    barMesh.userData.vColor = 0x241046;
    beamGroup.add(
      barMesh,
      new THREE.Mesh(stripGeo1, violetAccentMat),
      new THREE.Mesh(stripGeo2, violetAccentMat)
    );
    [-1.25, 1.25].forEach(sy => {
      const shroud = new THREE.Mesh(shroudGeo, cubeReactorArmorMat);
      shroud.position.y = sy;
      beamGroup.add(shroud);
    });
    [-0.94, -0.82, -0.70, 0.70, 0.82, 0.94].forEach(fy => {
      const fin = new THREE.Mesh(finGeo, cyberChromeMat);
      fin.position.y = fy;
      beamGroup.add(fin);
    });
    const centerLock = new THREE.Mesh(centerLockGeo, cyberArmorMat);
    centerLock.userData.vColor = 0x181f38;
    beamGroup.add(
      centerLock,
      new THREE.Mesh(centerChromeGeo, cyberChromeMat),
      new THREE.Mesh(centerPlasmaGeo, electrodeGlowMat)
    );
    [[-0.175, -0.175], [0.175, 0.175], [-0.175, 0.175], [0.175, -0.175]].forEach(([ox, oz]) => {
      const rail = new THREE.Mesh(railGeo, cyberChromeMat);
      rail.position.set(ox, 0, oz);
      beamGroup.add(rail);
    });
    beamGroup.position.set(...d.p);
    beamGroup.rotation.set(...d.r);
    staticRoot.add(beamGroup);

    [-1.12, 0, 1.12].forEach((along) => {
      const worldPt = new THREE.Vector3(0, along, 0).applyEuler(beamGroup.rotation).add(beamGroup.position);
      const inward = worldPt.clone().negate().normalize();
      const edgeNode = new THREE.Group();
      edgeNode.position.copy(worldPt);
      edgeNode.quaternion.setFromUnitVectors(up, inward);
      const bushing = new THREE.Mesh(bushingGeo, cyberArmorMat);
      bushing.userData.vColor = 0x1b2644;
      bushing.position.y = 0.14;
      const collar = new THREE.Mesh(collarGeo, cyberChromeMat);
      collar.position.y = 0.22;
      const tip = new THREE.Mesh(tipConeGeo, electrodeGlowMat);
      tip.position.y = 0.30;
      edgeNode.add(bushing, collar, tip);
      staticRoot.add(edgeNode);
    });
  });

  // Тяжёлые литые угловые замки-бастионы куба со скошенными гранями
  const cCoreGeo = createChamferedBoxGeometry(0.60, 0.60, 0.60, { corner: 0.12, edge: 0.045 });
  const cBar1 = createChamferedBoxGeometry(0.66, 0.22, 0.66, { corner: 0.13, edge: 0.03 });
  const cBar2 = createChamferedBoxGeometry(0.22, 0.66, 0.66, { corner: 0.05, edge: 0.025 });
  const cBar3 = createChamferedBoxGeometry(0.66, 0.66, 0.22, { corner: 0.05, edge: 0.025 });
  const cOctGeo = new THREE.OctahedronGeometry(0.35, 0);
  const pinBaseGeo = new THREE.CylinderGeometry(0.08, 0.115, 0.17, 8);
  const pinRingGeo = new THREE.TorusGeometry(0.074, 0.016, 6, seg(16));
  const pinGlowGeo = new THREE.SphereGeometry(0.052, seg(10), seg(10));

  for (const x of [-half, half]) {
    for (const y of [-half, half]) {
      for (const z of [-half, half]) {
        const node = new THREE.Group();
        const cBar2Mesh = new THREE.Mesh(cBar2, cyberArmorMat);
        cBar2Mesh.userData.vColor = 0x1b1538;
        const cBar3Mesh = new THREE.Mesh(cBar3, cyberArmorMat);
        cBar3Mesh.userData.vColor = 0x1b1538;
        node.add(
          new THREE.Mesh(cCoreGeo, cubeReactorArmorMat),
          new THREE.Mesh(cBar1, cyberChromeMat),
          cBar2Mesh,
          cBar3Mesh,
          new THREE.Mesh(cOctGeo, violetAccentMat)
        );
        const inward = new THREE.Vector3(-x, -y, -z).normalize();
        const cornerPin = new THREE.Group();
        cornerPin.quaternion.setFromUnitVectors(up, inward);
        const pinBase = new THREE.Mesh(pinBaseGeo, cyberChromeMat);
        pinBase.position.y = 0.32;
        const pinRing = new THREE.Mesh(pinRingGeo, electrodeGlowMat);
        pinRing.rotation.x = Math.PI / 2;
        pinRing.position.y = 0.40;
        const pinGlow = new THREE.Mesh(pinGlowGeo, electrodeGlowMat);
        pinGlow.position.y = 0.45;
        cornerPin.add(pinBase, pinRing, pinGlow);
        node.add(cornerPin);
        node.position.set(x, y, z);
        staticRoot.add(node);
      }
    }
  }

  // Монументальный многоярусный монолит-фундамент (стилобат + бастионное плато + нижний кессон-киль)
  const pedestalGroup = new THREE.Group();
  pedestalGroup.position.set(0, -half - 0.08, 0.45);

  const pedUpper = new THREE.Mesh(new THREE.CylinderGeometry(2.74, 3.24, 0.30, 8), cubeReactorArmorMat);
  pedUpper.rotation.y = Math.PI / 8;
  pedUpper.position.set(0, -0.05, -0.45);
  const pedUpperRim = new THREE.Mesh(new THREE.CylinderGeometry(2.86, 3.06, 0.09, 8), cyberChromeMat);
  pedUpperRim.rotation.y = Math.PI / 8;
  pedUpperRim.position.set(0, 0.08, -0.45);
  const pedGlowRing = new THREE.Mesh(new THREE.TorusGeometry(2.92, 0.032, 8, seg(48)), electrodeGlowMat);
  pedGlowRing.rotation.x = Math.PI / 2;
  pedGlowRing.position.set(0, -0.15, -0.45);

  // Ярус 1: Верхняя тяжёлая бронепалуба-стилобат с глубокими фасками
  const plateauTopGeo = createChamferedBoxGeometry(9.8, 0.36, 7.4, { corner: 0.72, edge: 0.07 });
  const plateauTop = new THREE.Mesh(plateauTopGeo, cubeReactorArmorMat);
  plateauTop.position.set(0, -0.34, 0.05);

  // Металлический борт-карниз по верхнему периметру вместо плоских проволочных линий
  const plateauTrimGeo = createChamferedBoxGeometry(10.06, 0.11, 7.66, { corner: 0.76, edge: 0.03 });
  const plateauTrim = new THREE.Mesh(plateauTrimGeo, cyberChromeMat);
  plateauTrim.position.set(0, -0.47, 0.05);

  // Ярус 2: Основной глубокий монолитный фундамент-бастион
  const plateauBaseGeo = createChamferedBoxGeometry(11.6, 0.62, 9.1, { corner: 0.92, edge: 0.10 });
  const plateauBase = new THREE.Mesh(plateauBaseGeo, cyberArmorMat);
  plateauBase.userData.vColor = 0x152038;
  plateauBase.position.set(0, -0.82, 0.05);

  // Ярус 3: Массивный цокольный плинтус-ступень
  const plateauPlinthGeo = createChamferedBoxGeometry(12.2, 0.24, 9.6, { corner: 1.02, edge: 0.055 });
  const plateauPlinth = new THREE.Mesh(plateauPlinthGeo, cubeReactorArmorMat);
  plateauPlinth.position.set(0, -1.18, 0.05);

  // Ярус 4: Глубокий нижний киль-кессон под фундаментом
  const plateauKeelGeo = createChamferedBoxGeometry(9.4, 0.56, 6.8, { corner: 0.66, edge: 0.08 });
  const plateauKeel = new THREE.Mesh(plateauKeelGeo, cyberArmorMat);
  plateauKeel.userData.vColor = 0x0d1527;
  plateauKeel.position.set(0, -1.52, -0.05);

  // Фронтальный силовой пояс-отбойник и утопленная цифровая световая шина
  const frontSillChrome = new THREE.Mesh(createChamferedBoxGeometry(9.9, 0.22, 0.34, { corner: 0.08, edge: 0.04 }), cyberChromeMat);
  frontSillChrome.position.set(0, -0.62, 4.62);
  const frontSillArmor = new THREE.Mesh(createChamferedBoxGeometry(9.4, 0.14, 0.38, { corner: 0.05, edge: 0.025 }), cyberArmorMat);
  frontSillArmor.userData.vColor = 0x1a2644;
  frontSillArmor.position.set(0, -0.62, 4.64);
  const frontSillGlow = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.044, 0.40), electrodeGlowMat);
  frontSillGlow.position.set(0, -0.62, 4.65);
  const topDeckGlow = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.038, 0.12), electrodeGlowMat);
  topDeckGlow.position.set(0, -0.175, 3.72);

  pedestalGroup.add(
    pedUpper, pedUpperRim, pedGlowRing,
    plateauTop, plateauTrim,
    plateauBase, plateauPlinth,
    plateauKeel,
    frontSillChrome, frontSillArmor, frontSillGlow, topDeckGlow
  );

  // Боковые несущие рельсы-брусья и массивные боковые контрфорсы
  const sideRailGeo = createChamferedBoxGeometry(0.28, 0.22, 7.5, { corner: 0.08, edge: 0.036 });
  const sideGlowGeo = new THREE.BoxGeometry(0.055, 0.044, 6.9);
  const sidePierGeo = createChamferedBoxGeometry(0.54, 0.88, 0.82, { corner: 0.12, edge: 0.045 });
  const cornerBastionGeo = createChamferedBoxGeometry(0.92, 1.02, 0.92, { corner: 0.16, edge: 0.055 });
  const cornerBastionCapGeo = createChamferedBoxGeometry(0.76, 0.14, 0.76, { corner: 0.14, edge: 0.03 });
  [-1, 1].forEach((sideSign) => {
    const sr = new THREE.Mesh(sideRailGeo, cyberChromeMat);
    sr.position.set(sideSign * 5.76, -0.64, 0.05);
    const sg = new THREE.Mesh(sideGlowGeo, electrodeGlowMat);
    sg.position.set(sideSign * 5.88, -0.64, 0.05);
    pedestalGroup.add(sr, sg);
    [-2.4, 0.05, 2.5].forEach((pz) => {
      const pier = new THREE.Mesh(sidePierGeo, cubeReactorArmorMat);
      pier.position.set(sideSign * 5.72, -0.84, pz);
      pedestalGroup.add(pier);
    });
    // 4 массивных угловых опорных бастиона по 45° срезам фундамента
    [-1, 1].forEach((zSign) => {
      const cb = new THREE.Mesh(cornerBastionGeo, cubeReactorArmorMat);
      cb.position.set(sideSign * 5.22, -0.82, 0.05 + zSign * 3.96);
      cb.rotation.y = Math.PI / 4;
      const cbCap = new THREE.Mesh(cornerBastionCapGeo, cyberChromeMat);
      cbCap.position.set(sideSign * 5.22, -0.28, 0.05 + zSign * 3.96);
      cbCap.rotation.y = Math.PI / 4;
      pedestalGroup.add(cb, cbCap);
    });
  });

  // Встроенные в бронепалубу цифровые каналы-шины к трём подиумам агентов ИИ (визуальная связь ролей)
  const deckBusSpecs = [
    { from: [-1.85, 0.10], to: [-3.10, 1.75] },
    { from: [0, 0.55], to: [0, 2.35] },
    { from: [1.85, 0.10], to: [3.10, 1.75] },
  ];
  deckBusSpecs.forEach(({ from, to }) => {
    const dx = to[0] - from[0];
    const dz = to[1] - from[1];
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const mx = (from[0] + to[0]) * 0.5;
    const mz = (from[1] + to[1]) * 0.5;
    const channel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, len), cyberArmorMat);
    channel.userData.vColor = 0x0b1224;
    channel.position.set(mx, -0.155, mz);
    channel.rotation.y = ang;
    const trace = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, len - 0.10), electrodeGlowMat);
    trace.position.set(mx, -0.152, mz);
    trace.rotation.y = ang;
    pedestalGroup.add(channel, trace);
  });

  // Тяжёлые фронтальные и тыловые бастионные контрфорсы с металлическими оголовками
  const deckButtressGeo = createChamferedBoxGeometry(0.62, 0.94, 0.88, { corner: 0.14, edge: 0.05 });
  const deckButtressCapGeo = new THREE.BoxGeometry(0.68, 0.14, 0.94);
  [-4.1, -2.05, 0, 2.05, 4.1].forEach((bx) => {
    const fb = new THREE.Mesh(deckButtressGeo, cubeReactorArmorMat);
    fb.position.set(bx, -0.82, 4.48);
    const fbCap = new THREE.Mesh(deckButtressCapGeo, cyberChromeMat);
    fbCap.position.set(bx, -0.34, 4.48);
    const rb = new THREE.Mesh(deckButtressGeo, cyberArmorMat);
    rb.userData.vColor = 0x1a2846;
    rb.position.set(bx, -0.82, -4.32);
    const rbCap = new THREE.Mesh(deckButtressCapGeo, cyberChromeMat);
    rbCap.position.set(bx, -0.34, -4.32);
    pedestalGroup.add(fb, fbCap, rb, rbCap);
  });

  // 3 массивных многоступенчатых посадочных подиума на плато под периферийными сферами ИИ
  const dockBaseOuterGeo = new THREE.CylinderGeometry(1.06, 1.24, 0.16, seg(12));
  const dockBaseInnerGeo = new THREE.CylinderGeometry(0.90, 1.00, 0.10, seg(16));
  const dockRingGeo = new THREE.TorusGeometry(0.96, 0.032, 8, seg(32));
  [[-3.2, 1.90], [0, 2.50], [3.2, 1.90]].forEach(([dx, dz]) => {
    const dbo = new THREE.Mesh(dockBaseOuterGeo, cubeReactorArmorMat);
    dbo.position.set(dx, -0.18, dz);
    const dbi = new THREE.Mesh(dockBaseInnerGeo, cyberChromeMat);
    dbi.position.set(dx, -0.09, dz);
    const dr = new THREE.Mesh(dockRingGeo, electrodeGlowMat);
    dr.rotation.x = Math.PI / 2;
    dr.position.set(dx, -0.05, dz);
    pedestalGroup.add(dbo, dbi, dr);
  });

  const strutGeo = createChamferedBoxGeometry(0.84, 0.44, 0.26, { corner: 0.06, edge: 0.03 });
  const finTipGeo = createChamferedBoxGeometry(0.20, 0.30, 0.30, { corner: 0.05, edge: 0.025 });
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const fin = new THREE.Group();
    fin.position.set(Math.cos(ang) * 3.06, -0.12, Math.sin(ang) * 3.06 - 0.45);
    fin.rotation.y = -ang;
    const strut = new THREE.Mesh(strutGeo, cyberChromeMat);
    const finTip = new THREE.Mesh(finTipGeo, violetAccentMat);
    finTip.position.x = 0.36;
    fin.add(strut, finTip);
    pedestalGroup.add(fin);
  }
  staticRoot.add(pedestalGroup);

  const floorPadRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.028, 8, seg(48)), cyberChromeMat);
  floorPadRing.rotation.x = Math.PI / 2;
  floorPadRing.position.y = -half + 0.07;
  const floorPadGlow = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.016, 8, seg(48)), electrodeGlowMat);
  floorPadGlow.rotation.x = Math.PI / 2;
  floorPadGlow.position.y = -half + 0.075;
  staticRoot.add(floorPadRing, floorPadGlow);

  // 5 бронестёкол куба с физической фаской и отражающим бликом (без кислотного проволочного каркаса)
  const glassPlaneGeo = new THREE.PlaneGeometry(CUBE_SIZE - 0.16, CUBE_SIZE - 0.16);
  [
    { pos: [0, 0, half - 0.04], rot: [0, 0, 0] },
    { pos: [-half + 0.04, 0, 0], rot: [0, -Math.PI / 2, 0] },
    { pos: [half - 0.04, 0, 0], rot: [0, Math.PI / 2, 0] },
    { pos: [0, half - 0.04, 0], rot: [-Math.PI / 2, 0, 0] },
    { pos: [0, -half + 0.04, 0], rot: [Math.PI / 2, 0, 0] },
  ].forEach(cfg => {
    const pane = new THREE.Mesh(glassPlaneGeo, glassMat);
    pane.position.set(...cfg.pos);
    pane.rotation.set(...cfg.rot);
    staticRoot.add(pane);
  });

  const backWallStatic = new THREE.Group();
  backWallStatic.position.set(0, 0, -half + 0.05);
  const bwTop = new THREE.Mesh(createChamferedBoxGeometry(CUBE_SIZE - 0.12, 0.28, 0.24, { corner: 0.04, edge: 0.025 }), cubeReactorArmorMat);
  bwTop.position.y = (CUBE_SIZE - 0.14) / 2 - 0.13;
  const bwBottom = new THREE.Mesh(createChamferedBoxGeometry(CUBE_SIZE - 0.12, 0.28, 0.24, { corner: 0.04, edge: 0.025 }), cubeReactorArmorMat);
  bwBottom.position.y = -(CUBE_SIZE - 0.14) / 2 + 0.13;
  const bwLeft = new THREE.Mesh(createChamferedBoxGeometry(0.28, CUBE_SIZE - 0.56, 0.24, { corner: 0.04, edge: 0.025 }), cubeReactorArmorMat);
  bwLeft.position.x = -(CUBE_SIZE - 0.14) / 2 + 0.13;
  const bwRight = new THREE.Mesh(createChamferedBoxGeometry(0.28, CUBE_SIZE - 0.56, 0.24, { corner: 0.04, edge: 0.025 }), cubeReactorArmorMat);
  bwRight.position.x = (CUBE_SIZE - 0.14) / 2 - 0.13;
  backWallStatic.add(bwTop, bwBottom, bwLeft, bwRight);

  const bwRibGeo = new THREE.BoxGeometry(0.10, CUBE_SIZE - 0.28, 0.22);
  [-1.88, 1.88].forEach(bx => {
    const rib = new THREE.Mesh(bwRibGeo, cyberChromeMat);
    rib.position.x = bx;
    backWallStatic.add(rib);
  });
  const bwHBeamGeo = new THREE.BoxGeometry(CUBE_SIZE - 0.28, 0.14, 0.22);
  const bwHGlowGeo = new THREE.BoxGeometry(3.64, 0.032, 0.24);
  [-1.92, 1.92].forEach(by => {
    const hBeam = new THREE.Mesh(bwHBeamGeo, cyberArmorMat);
    hBeam.position.y = by;
    const hGlow = new THREE.Mesh(bwHGlowGeo, electrodeGlowMat);
    hGlow.position.y = by;
    backWallStatic.add(hBeam, hGlow);
  });
  const bwRollerGeo = new THREE.CylinderGeometry(0.045, 0.045, 3.68, seg(10));
  [-1.82, 1.82].forEach(rx => {
    const feedRoller = new THREE.Mesh(bwRollerGeo, electrodeGlowMat);
    feedRoller.position.set(rx, 0, 0.11);
    backWallStatic.add(feedRoller);
  });
  staticRoot.add(backWallStatic);

  const portalGlowMat = new THREE.MeshBasicMaterial({
    map: portalFieldTex, color: 0xbae6fd, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const portalSlot = new THREE.Mesh(new THREE.PlaneGeometry(3.56, 3.56), portalGlowMat);
  portalSlot.position.set(0, 0, -half + 0.13);
  cubeGroup.add(portalSlot);

  const rearTunnel = createRearTunnel(cyberArmorMat, maxAnisotropy);
  rearTunnel.rearTunnelGroup.position.set(0, 0, -half + 0.05);
  cubeGroup.add(rearTunnel.rearTunnelGroup);

  const fPlateGeo = createChamferedBoxGeometry(0.50, 0.50, 0.10, { corner: 0.06, edge: 0.022 });
  const fFlangeGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.10, 6);
  const fInsGeo = new THREE.CylinderGeometry(0.115, 0.135, 0.12, 8);
  const fOuterCapGeo = new THREE.CylinderGeometry(0.062, 0.082, 0.07, 6);
  const fRodGeo = new THREE.CylinderGeometry(0.017, 0.026, 0.24, 6);
  const fTipGeo = new THREE.SphereGeometry(0.030, 6, 5);
  const fCapBlockGeo = new THREE.BoxGeometry(0.54, 0.15, 0.14);
  const fBusGlowGeo = new THREE.BoxGeometry(0.34, 0.028, 0.155);
  const fPinGeo = new THREE.ConeGeometry(0.028, 0.16, 6);
  const fPodGeo = createChamferedBoxGeometry(0.30, 1.54, 0.20, { corner: 0.05, edge: 0.028 });
  const fPodTrimGeo = new THREE.BoxGeometry(0.08, 1.32, 0.225);
  const fPodPipeGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.72, 6);

  const tracePts = [
    new THREE.Vector3(-1.82, 1.82, 0), new THREE.Vector3(-1.56, 1.56, 0),
    new THREE.Vector3(1.82, 1.82, 0), new THREE.Vector3(1.56, 1.56, 0),
    new THREE.Vector3(-1.82, -1.82, 0), new THREE.Vector3(-1.56, -1.56, 0),
    new THREE.Vector3(1.82, -1.82, 0), new THREE.Vector3(1.56, -1.56, 0),
    new THREE.Vector3(-1.56, 1.56, 0), new THREE.Vector3(1.56, 1.56, 0),
    new THREE.Vector3(-1.56, -1.56, 0), new THREE.Vector3(1.56, -1.56, 0),
    new THREE.Vector3(-1.56, 1.56, 0), new THREE.Vector3(-1.56, -1.56, 0),
    new THREE.Vector3(1.56, 1.56, 0), new THREE.Vector3(1.56, -1.56, 0),
  ];
  const traceGeo = new THREE.BufferGeometry().setFromPoints(tracePts);

  const emitterConfigs = [];
  [
    { pos: [0, 0, half - 0.02], rot: [0, 0, 0], center: false },
    { pos: [-half + 0.02, 0, 0], rot: [0, -Math.PI / 2, 0], center: true },
    { pos: [half - 0.02, 0, 0], rot: [0, Math.PI / 2, 0], center: true },
    { pos: [0, half - 0.02, 0], rot: [-Math.PI / 2, 0, 0], center: true },
    { pos: [0, -half + 0.02, 0], rot: [Math.PI / 2, 0, 0], center: true },
  ].forEach(cfg => {
    const fGroup = new THREE.Group();
    fGroup.position.set(...cfg.pos);
    fGroup.rotation.set(...cfg.rot);

    const cOff = 1.56;
    [[-cOff, cOff], [cOff, cOff], [-cOff, -cOff], [cOff, -cOff]].forEach(([ex, ey]) => {
      const mod = new THREE.Group();
      mod.position.set(ex, ey, 0);
      const flange = new THREE.Mesh(fFlangeGeo, cyberChromeMat);
      flange.rotation.x = Math.PI / 2;
      const insulator = new THREE.Mesh(fInsGeo, cyberArmorMat);
      insulator.rotation.x = Math.PI / 2;
      insulator.position.z = -0.05;
      const outerCap = new THREE.Mesh(fOuterCapGeo, electrodeGlowMat);
      outerCap.rotation.x = Math.PI / 2;
      outerCap.position.z = 0.06;
      [-0.045, 0.045].forEach(px => {
        const rod = new THREE.Mesh(fRodGeo, cyberChromeMat);
        rod.rotation.x = Math.PI / 2;
        rod.position.set(px, 0, -0.15);
        const tip = new THREE.Mesh(fTipGeo, electrodeGlowMat);
        tip.position.set(px, 0, -0.27);
        mod.add(rod, tip);
      });
      mod.add(new THREE.Mesh(fPlateGeo, cubeReactorArmorMat), flange, insulator, outerCap);
      fGroup.add(mod);
    });

    fGroup.add(new THREE.LineSegments(traceGeo, staticLineMat));

    [-0.74, 0.74].forEach(bx => {
      [-1.78, 1.78].forEach(by => {
        const capBlock = new THREE.Mesh(fCapBlockGeo, cyberArmorMat);
        capBlock.position.set(bx, by, 0);
        const busGlow = new THREE.Mesh(fBusGlowGeo, electrodeGlowMat);
        busGlow.position.set(bx, by, 0);
        const pin = new THREE.Mesh(fPinGeo, electrodeGlowMat);
        pin.rotation.x = -Math.PI / 2;
        pin.position.set(bx, by, -0.1);
        fGroup.add(capBlock, busGlow, pin);
      });
    });

    if (cfg.center) {
      [-1.42, 1.42].forEach(mx => {
        const pod = new THREE.Mesh(fPodGeo, cubeReactorArmorMat);
        pod.position.set(mx, 0, 0);
        const podTrim = new THREE.Mesh(fPodTrimGeo, violetAccentMat);
        podTrim.position.set(mx, 0, 0);
        const podPipe = new THREE.Mesh(fPodPipeGeo, cyberChromeMat);
        podPipe.position.set(mx > 0 ? mx - 0.15 : mx + 0.15, 0, 0.02);
        fGroup.add(pod, podTrim, podPipe);
      });
      emitterConfigs.push({ pos: cfg.pos, rot: cfg.rot });
    }
    staticRoot.add(fGroup);
  });

  // 4 вращающихся эмиттера граней через 3 InstancedMesh (3 draw calls вместо 44)
  const emitterOuterChromeGeo = new THREE.TorusGeometry(0.62, 0.052, seg(10), seg(32));
  const hexBaseGeo = new THREE.CylinderGeometry(0.22, 0.27, 0.12, 6);
  hexBaseGeo.rotateX(Math.PI / 2);
  const emitterArmorParts = [
    prepareGeometry(new THREE.TorusGeometry(0.49, 0.04, 8, seg(24)), null, 0x150929),
    prepareGeometry(hexBaseGeo, null, 0x1e1138),
  ];
  hexBaseGeo.dispose();
  const clampSrc = new THREE.BoxGeometry(0.13, 0.25, 0.12);
  const _emMat = new THREE.Matrix4();
  const _emQuat = new THREE.Quaternion();
  const _emEuler = new THREE.Euler();
  const _emPos = new THREE.Vector3();
  const _emScale = new THREE.Vector3(1, 1, 1);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    _emPos.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0);
    _emEuler.set(0, 0, a + Math.PI / 2);
    _emQuat.setFromEuler(_emEuler);
    _emMat.compose(_emPos, _emQuat, _emScale);
    emitterArmorParts.push(prepareGeometry(clampSrc, _emMat, 0x150929));
  }
  clampSrc.dispose();
  const emitterOuterArmorGeo = mergePreparedGeometries(emitterArmorParts);

  const coilRingGeo = new THREE.TorusGeometry(0.37, 0.024, 8, seg(24));
  const centerNeedleGeo = new THREE.ConeGeometry(0.058, 0.34, 8);
  centerNeedleGeo.rotateX(-Math.PI / 2);
  centerNeedleGeo.translate(0, 0, -0.21);
  const emitterInnerGlowGeo = mergePreparedGeometries([
    prepareGeometry(coilRingGeo),
    prepareGeometry(centerNeedleGeo),
  ]);
  coilRingGeo.dispose();
  centerNeedleGeo.dispose();

  const emitterCount = emitterConfigs.length;
  const emitterOuterChromeInst = new THREE.InstancedMesh(emitterOuterChromeGeo, cyberChromeMat, emitterCount);
  const emitterOuterArmorInst = new THREE.InstancedMesh(emitterOuterArmorGeo, cyberArmorMat, emitterCount);
  const emitterInnerGlowInst = new THREE.InstancedMesh(emitterInnerGlowGeo, electrodeGlowMat, emitterCount);
  cubeGroup.add(emitterOuterChromeInst, emitterOuterArmorInst, emitterInnerGlowInst);

  const emitterQuats = emitterConfigs.map(cfg => new THREE.Quaternion().setFromEuler(new THREE.Euler(...cfg.rot)));
  const emitterOffsets = emitterConfigs.map(cfg => new THREE.Vector3(...cfg.pos));
  const emitterSpinOuter = new Float32Array(emitterCount);
  const emitterSpinInner = new Float32Array(emitterCount);
  const _spinQuat = new THREE.Quaternion();
  const _finalQuat = new THREE.Quaternion();
  const _zAxis = new THREE.Vector3(0, 0, 1);

  function updateEmitters(dt) {
    for (let i = 0; i < emitterCount; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      emitterSpinOuter[i] += dt * 0.52 * dir;
      emitterSpinInner[i] -= dt * 0.63 * dir;

      _spinQuat.setFromAxisAngle(_zAxis, emitterSpinOuter[i]);
      _finalQuat.copy(emitterQuats[i]).multiply(_spinQuat);
      _emMat.compose(emitterOffsets[i], _finalQuat, _emScale);
      emitterOuterChromeInst.setMatrixAt(i, _emMat);
      emitterOuterArmorInst.setMatrixAt(i, _emMat);

      _spinQuat.setFromAxisAngle(_zAxis, emitterSpinInner[i]);
      _finalQuat.copy(emitterQuats[i]).multiply(_spinQuat);
      _emMat.compose(emitterOffsets[i], _finalQuat, _emScale);
      emitterInnerGlowInst.setMatrixAt(i, _emMat);
    }
    emitterOuterChromeInst.instanceMatrix.needsUpdate = true;
    emitterOuterArmorInst.instanceMatrix.needsUpdate = true;
    emitterInnerGlowInst.instanceMatrix.needsUpdate = true;
  }
  updateEmitters(0);

  // -------------------------------------------------------------------------
  // Монументальные боковые треугольные контрфорсы-буферы и массивные башни над ними
  // -------------------------------------------------------------------------
  const towerX = half + 0.80; // 2.975 (внешний край 3.695 — вписывается в экран телефона и ПК)
  const towerW = 1.48;
  const towerH = 3.38;
  const towerD = 1.66;
  const bufBotY = -2.10;
  const bufTopY = 2.10;
  const towerCenterY = bufTopY + 0.02 + towerH / 2; // 3.81
  const bufInnerX = half - 0.04; // 2.135
  const bufOuterX = half + 1.56; // 3.735

  function buildBufferTriangleGeo(sideSign) {
    const shape = new THREE.Shape();
    const xIn = sideSign * bufInnerX;
    const xOut = sideSign * bufOuterX;
    if (sideSign < 0) {
      shape.moveTo(xIn, bufBotY);
      shape.lineTo(xOut, bufBotY);
      shape.lineTo(xIn, bufTopY);
    } else {
      shape.moveTo(xIn, bufBotY);
      shape.lineTo(xIn, bufTopY);
      shape.lineTo(xOut, bufBotY);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.52,
      bevelEnabled: true,
      bevelThickness: 0.085,
      bevelSize: 0.065,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -0.76 + 0.05);
    return geo;
  }

  function buildBufferEnergyPlaneGeo(sideSign) {
    const shape = new THREE.Shape();
    const xIn = sideSign * (bufInnerX + 0.18);
    const xOut = sideSign * (bufOuterX - 0.30);
    const yBot = bufBotY + 0.24;
    const yTop = bufTopY - 0.42;
    if (sideSign < 0) {
      shape.moveTo(xIn, yBot);
      shape.lineTo(xOut, yBot);
      shape.lineTo(xIn, yTop);
    } else {
      shape.moveTo(xIn, yBot);
      shape.lineTo(xIn, yTop);
      shape.lineTo(xOut, yBot);
    }
    shape.closePath();
    const front = new THREE.ShapeGeometry(shape);
    const back = front.clone();
    front.translate(0, 0, 0.905);
    back.translate(0, 0, -0.805);
    return mergePreparedGeometries([prepareGeometry(front), prepareGeometry(back)]);
  }

  const leftTriEnergyGeo = buildBufferEnergyPlaneGeo(-1);
  const rightTriEnergyGeo = buildBufferEnergyPlaneGeo(1);
  const leftTriVertCount = leftTriEnergyGeo.getAttribute('position').count;
  const rightTriVertCount = rightTriEnergyGeo.getAttribute('position').count;
  const mergedBufEnergyGeo = mergePreparedGeometries([leftTriEnergyGeo, rightTriEnergyGeo]);
  const aSideAttr = new Float32Array(leftTriVertCount + rightTriVertCount);
  aSideAttr.fill(-1.0, 0, leftTriVertCount);
  aSideAttr.fill(1.0, leftTriVertCount, leftTriVertCount + rightTriVertCount);
  mergedBufEnergyGeo.setAttribute('aSide', new THREE.BufferAttribute(aSideAttr, 1));

  // Утопленные технологические цифровые решётки потоков в треугольных буферах (левый: архив cyan, правый: проектор indigo)
  const bufferZoneEnergyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulseLeft: { value: 0.35 },
      uPulseRight: { value: 0.35 },
      uColorLeft: { value: new THREE.Color(0x38bdf8) },
      uColorRight: { value: new THREE.Color(0x818cf8) },
    },
    vertexShader: `
      attribute float aSide;
      varying float vSide;
      varying vec3 vPos;
      void main() {
        vSide = aSide;
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPulseLeft;
      uniform float uPulseRight;
      uniform vec3 uColorLeft;
      uniform vec3 uColorRight;
      varying float vSide;
      varying vec3 vPos;
      void main() {
        float pulse = vSide < 0.0 ? uPulseLeft : uPulseRight;
        vec3 baseCol = vSide < 0.0 ? uColorLeft : uColorRight;
        float flowDir = vSide < 0.0 ? -1.0 : 1.0;
        float louver = smoothstep(0.70, 0.96, abs(sin(vPos.y * 12.0)));
        float dataCol = smoothstep(0.86, 0.98, abs(sin(vPos.x * 11.0)));
        float chev = pow(0.5 + 0.5 * sin((vPos.y * 7.5 - abs(vPos.x) * 3.8 * flowDir) - uTime * 3.8), 5.0);
        vec3 col = mix(baseCol, vec3(0.88, 0.97, 1.0), chev * 0.60);
        float alpha = (0.09 + louver * 0.11 + dataCol * 0.07 + chev * 0.28) * (0.42 + pulse * 0.68);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.58));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bufferZonesEnergyMesh = new THREE.Mesh(mergedBufEnergyGeo, bufferZoneEnergyMat);
  cubeGroup.add(bufferZonesEnergyMesh);

  const conduitVGeo = new THREE.CylinderGeometry(0.095, 0.11, 0.38, seg(10));
  const sleeveVGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.12, seg(10));
  const pylonSpan = (towerCenterY - towerH / 2) - bufBotY;
  const towerCornerRailGeo = createChamferedBoxGeometry(0.28, towerH + 0.10, 0.12, { corner: 0.032, edge: 0.022 });
  const towerEdgeNeonGeo = new THREE.BoxGeometry(0.040, towerH - 0.24, 0.030);
  const towerFlankFinGeo = createChamferedBoxGeometry(0.26, 0.15, towerD - 0.30, { corner: 0.05, edge: 0.028 });
  const towerPilasterGeo = createChamferedBoxGeometry(0.14, towerH - 0.16, 0.20, { corner: 0.032, edge: 0.024 });
  const towerBodyGeo = createChamferedBoxGeometry(towerW, towerH, towerD, { corner: 0.24, edge: 0.058 });
  const towerCapGeo = createChamferedBoxGeometry(towerW + 0.26, 0.24, towerD + 0.26, { corner: 0.26, edge: 0.048 });
  const towerPlinthGeo = createChamferedBoxGeometry(towerW + 0.34, 0.22, towerD + 0.32, { corner: 0.28, edge: 0.048 });
  const towerCrownGeo = createChamferedBoxGeometry(1.24, 0.22, 1.24, { corner: 0.18, edge: 0.04 });
  const towerCrownCapGeo = createChamferedBoxGeometry(0.92, 0.12, 0.92, { corner: 0.14, edge: 0.026 });
  const towerVisorGeo = new THREE.BoxGeometry(1.08, 0.048, 1.18);
  const towerWaistGeo = createChamferedBoxGeometry(towerW + 0.22, 0.18, towerD + 0.22, { corner: 0.25, edge: 0.038 });
  const towerWaistNeonGeo = new THREE.BoxGeometry(towerW + 0.24, 0.032, towerD + 0.24);

  [-1, 1].forEach((sideSign) => {
    const sx = sideSign * towerX;

    // 1. Массивный литой треугольный контрфорс-буфер (без плоской голографической проволоки по контуру)
    const triBodyGeo = buildBufferTriangleGeo(sideSign);
    const triBodyMesh = new THREE.Mesh(triBodyGeo, cubeReactorArmorMat);
    staticRoot.add(triBodyMesh);

    // Нижняя тяжёлая горизонтальная плита-опора треугольного буфера с утопленной световой канавкой
    const triBaseWidth = bufOuterX - bufInnerX + 0.24;
    const triBaseCenterX = sideSign * ((bufInnerX + bufOuterX) * 0.5);
    const triBaseSill = new THREE.Mesh(createChamferedBoxGeometry(triBaseWidth, 0.24, 1.76, { corner: 0.14, edge: 0.042 }), cyberChromeMat);
    triBaseSill.position.set(triBaseCenterX, bufBotY - 0.05, 0.05);
    const triBaseArmor = new THREE.Mesh(new THREE.BoxGeometry(triBaseWidth - 0.08, 0.12, 1.82), cyberArmorMat);
    triBaseArmor.userData.vColor = 0x16223d;
    triBaseArmor.position.set(triBaseCenterX, bufBotY - 0.05, 0.05);
    const triBaseNeon = new THREE.Mesh(new THREE.BoxGeometry(triBaseWidth - 0.18, 0.036, 1.84), electrodeGlowMat);
    triBaseNeon.position.set(triBaseCenterX, bufBotY - 0.05, 0.05);
    // Внутренний вертикальный опорный пилон треугольника + два горизонтальных ребра жёсткости
    const triInnerCol = new THREE.Mesh(new THREE.BoxGeometry(0.22, bufTopY - bufBotY, 1.72), cyberChromeMat);
    triInnerCol.position.set(sideSign * (bufInnerX + 0.08), (bufTopY + bufBotY) * 0.5, 0.05);
    const triStepRib1 = new THREE.Mesh(new THREE.BoxGeometry(triBaseWidth * 0.58, 0.16, 1.70), cyberArmorMat);
    triStepRib1.userData.vColor = 0x1e2c4d;
    triStepRib1.position.set(sideSign * (bufInnerX + triBaseWidth * 0.28), -0.35, 0.05);
    const triStepRib2 = new THREE.Mesh(new THREE.BoxGeometry(triBaseWidth * 0.80, 0.16, 1.70), cyberArmorMat);
    triStepRib2.userData.vColor = 0x1a2644;
    triStepRib2.position.set(sideSign * (bufInnerX + triBaseWidth * 0.39), -1.25, 0.05);
    staticRoot.add(triBaseSill, triBaseArmor, triBaseNeon, triInnerCol, triStepRib1, triStepRib2);

    // Мощная диагональная несущая балка-косынка вдоль гипотенузы контрфорса
    const hypStart = new THREE.Vector3(sideSign * bufOuterX, bufBotY, 0.05);
    const hypEnd = new THREE.Vector3(sideSign * bufInnerX, bufTopY, 0.05);
    const hypLen = hypStart.distanceTo(hypEnd);
    const hypMid = new THREE.Vector3().lerpVectors(hypStart, hypEnd, 0.5);
    const hypQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3().subVectors(hypEnd, hypStart).normalize()
    );
    const hypBeam = new THREE.Mesh(createChamferedBoxGeometry(0.26, hypLen, 1.78, { corner: 0.06, edge: 0.036 }), cyberChromeMat);
    hypBeam.position.copy(hypMid);
    hypBeam.quaternion.copy(hypQuat);
    const hypCore = new THREE.Mesh(new THREE.BoxGeometry(0.14, hypLen - 0.12, 1.84), cyberArmorMat);
    hypCore.userData.vColor = 0x1a2442;
    hypCore.position.copy(hypMid);
    hypCore.quaternion.copy(hypQuat);
    const hypNeon = new THREE.Mesh(new THREE.BoxGeometry(0.042, hypLen - 0.22, 1.86), electrodeGlowMat);
    hypNeon.position.copy(hypMid);
    hypNeon.quaternion.copy(hypQuat);
    staticRoot.add(hypBeam, hypCore, hypNeon);

    // Массивная внешняя опорная колонна-бастион от фундамента до башни
    const pylonX = sideSign * (towerX + towerW / 2 - 0.02);
    const outerPylon = new THREE.Mesh(createChamferedBoxGeometry(0.36, pylonSpan, 1.74, { corner: 0.08, edge: 0.04 }), cyberArmorMat);
    outerPylon.userData.vColor = 0x182542;
    outerPylon.position.set(pylonX, bufBotY + pylonSpan / 2, 0.05);
    // Внешние грани брони, хрома и неона НЕ лежат в одной плоскости (иначе z-fighting-мерцание с обеих сторон):
    // броня +0.18, хром +0.21 (выступает на 3 см), неон +0.235 (ещё на 2.5 см). По высоте хром короче брони.
    const outerPylonChrome = new THREE.Mesh(createChamferedBoxGeometry(0.16, pylonSpan - 0.06, 1.80, { corner: 0.04, edge: 0.024 }), cyberChromeMat);
    outerPylonChrome.position.set(pylonX + sideSign * 0.13, bufBotY + pylonSpan / 2 + 0.01, 0.05);
    const outerPylonNeon = new THREE.Mesh(new THREE.BoxGeometry(0.040, pylonSpan - 0.18, 1.82), electrodeGlowMat);
    outerPylonNeon.position.set(pylonX + sideSign * 0.215, bufBotY + pylonSpan / 2, 0.05);
    const pylonShoe = new THREE.Mesh(createChamferedBoxGeometry(0.50, 0.30, 1.88, { corner: 0.10, edge: 0.04 }), cyberChromeMat);
    pylonShoe.position.set(pylonX - sideSign * 0.04, bufBotY + 0.10, 0.05);
    staticRoot.add(outerPylon, outerPylonChrome, outerPylonNeon, pylonShoe);

    // 2. Монументальная многоступенчатая бронебашня (цоколь + тело + пояс + карниз + крона)
    const towerStatic = new THREE.Group();
    towerStatic.position.set(sx, towerCenterY, 0.05);

    const towerBody = new THREE.Mesh(towerBodyGeo, cubeReactorArmorMat);
    const towerCapTop = new THREE.Mesh(towerCapGeo, cyberChromeMat);
    towerCapTop.position.y = towerH / 2 + 0.08;
    const towerCrown = new THREE.Mesh(towerCrownGeo, cyberArmorMat);
    towerCrown.userData.vColor = 0x1b2948;
    towerCrown.position.y = towerH / 2 + 0.26;
    const towerCrownCap = new THREE.Mesh(towerCrownCapGeo, cyberChromeMat);
    towerCrownCap.position.y = towerH / 2 + 0.40;
    const towerVisor = new THREE.Mesh(towerVisorGeo, electrodeGlowMat);
    towerVisor.position.y = towerH / 2 + 0.25;
    const towerCapBot = new THREE.Mesh(towerCapGeo, cyberChromeMat);
    towerCapBot.position.y = -towerH / 2 - 0.04;
    const towerPlinth = new THREE.Mesh(towerPlinthGeo, cyberArmorMat);
    towerPlinth.userData.vColor = 0x141f38;
    towerPlinth.position.y = -towerH / 2 - 0.18;
    const towerWaistBelt = new THREE.Mesh(towerWaistGeo, cyberChromeMat);
    towerWaistBelt.position.y = 0.06;
    const towerWaistNeon = new THREE.Mesh(towerWaistNeonGeo, electrodeGlowMat);
    towerWaistNeon.position.y = 0.06;

    towerStatic.add(
      towerBody, towerCapTop, towerCrown, towerCrownCap, towerVisor,
      towerCapBot, towerPlinth, towerWaistBelt, towerWaistNeon
    );

    // 4 массивных угловых стальных бруса по 45° фаскам башни с утопленным световым швом
    [-1, 1].forEach((sxSign) => {
      [-1, 1].forEach((szSign) => {
        const cx = sxSign * (towerW * 0.5 - 0.105);
        const cz = szSign * (towerD * 0.5 - 0.105);
        const chamferYaw = sxSign * szSign * (Math.PI / 4);
        const rail = new THREE.Mesh(towerCornerRailGeo, cyberChromeMat);
        rail.position.set(cx, 0, cz);
        rail.rotation.y = chamferYaw;
        towerStatic.add(rail);
        if (szSign > 0) {
          const neonEdge = new THREE.Mesh(towerEdgeNeonGeo, electrodeGlowMat);
          neonEdge.position.set(cx + sxSign * 0.042, 0, cz + szSign * 0.042);
          neonEdge.rotation.y = chamferYaw;
          towerStatic.add(neonEdge);
        }
      });
    });

    // Передние рельефные пилястры по бокам экранов + мощные внешние боковые радиаторные рёбра
    [-towerW / 2 + 0.15, towerW / 2 - 0.15].forEach((px) => {
      const pilaster = new THREE.Mesh(towerPilasterGeo, cyberArmorMat);
      pilaster.userData.vColor = 0x1e2c4d;
      pilaster.position.set(px, 0, towerD / 2 + 0.06);
      towerStatic.add(pilaster);
    });
    for (let f = -3; f <= 3; f++) {
      const fin = new THREE.Mesh(towerFlankFinGeo, cyberChromeMat);
      fin.position.set(sideSign * (towerW / 2 + 0.10), f * 0.42, 0);
      towerStatic.add(fin);
    }

    // Тяжёлая вертикальная силовая муфта от основания башни вниз к кубу и буферу
    const vc = new THREE.Mesh(conduitVGeo, cyberChromeMat);
    vc.position.set(-sideSign * (towerW / 2 - 0.16), -towerH / 2 - 0.16, 0);
    const vs = new THREE.Mesh(sleeveVGeo, electrodeGlowMat);
    vs.position.set(-sideSign * (towerW / 2 - 0.16), -towerH / 2 - 0.11, 0);
    towerStatic.add(vc, vs);
    staticRoot.add(towerStatic);
  });

  // -------------------------------------------------------------------------
  // Левая Башня Архива: 5 слотов хранения + верхний дисплей "ШКАЛА АНАЛИЗА И РИСКОВ"
  // -------------------------------------------------------------------------
  const leftStorageGroup = new THREE.Group();
  leftStorageGroup.position.set(-towerX, towerCenterY, 0.05);

  const vaultSlots = [];
  const bayBezelGeo = new THREE.BoxGeometry(1.12, 0.23, 1.58);
  const coreBarGeo = new THREE.BoxGeometry(0.92, 0.12, 1.64);
  const vaultCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.92,
    metalness: 0.52,
    roughness: 0.24,
    envMapIntensity: 0.95,
  });
  const vaultCoreInst = new THREE.InstancedMesh(coreBarGeo, vaultCoreMat, 5);
  leftStorageGroup.add(vaultCoreInst);

  const _slotAnchorDummy = new THREE.Object3D();
  const _slotColor = new THREE.Color();
  const slotColorsState = new Int32Array(5).fill(-1);

  for (let s = 0; s < 5; s++) {
    const sy = -1.32 + s * 0.28;
    const anchor = new THREE.Object3D();
    anchor.position.set(0.0, sy, 0.04);
    leftStorageGroup.add(anchor);

    const bayBezel = new THREE.Mesh(bayBezelGeo, cyberArmorMat);
    bayBezel.userData.vColor = 0x182542;
    bayBezel.position.set(-towerX, towerCenterY + sy, 0.09);
    staticRoot.add(bayBezel);

    _slotAnchorDummy.position.set(0.0, sy, 0.04);
    _slotAnchorDummy.updateMatrix();
    vaultCoreInst.setMatrixAt(s, _slotAnchorDummy.matrix);
    _slotColor.setHex(0x0c1528);
    vaultCoreInst.setColorAt(s, _slotColor);
    vaultSlots.push({ group: anchor, lit: false });
  }
  vaultCoreInst.instanceMatrix.needsUpdate = true;
  if (vaultCoreInst.instanceColor) vaultCoreInst.instanceColor.needsUpdate = true;

  // Раздельные лёгкие текстуры экранов башен вместо гигантского атласа 2048x920 с mipmaps:
  // левый экран (512x460) обновляется напрямую, а правый экран предрисован в атлас 4 состояний и переключается UV-сдвигом за 0 мс.
  const storageCanvas = document.createElement('canvas');
  storageCanvas.width = 512;
  storageCanvas.height = 460;
  const storageCtx = storageCanvas.getContext('2d');
  const storageScreenTex = new THREE.CanvasTexture(storageCanvas);
  // Мипмапы: экран башни на экране в разы меньше холста, без них текст рябит. Холст маленький (512x460),
  // перерисовка идёт не чаще ~7 раз в секунду (STORAGE_REDRAW_MIN_MS). Пирамида пересобирается при каждой перерисовке:
  // если на scan появятся slow-frame в debug.log, вернуть здесь generateMipmaps = false.
  configureCrispTexture(storageScreenTex, maxAnisotropy, true);

  const scrW = 1.22;
  const scrH = 1.14;
  const scrLocalY = 0.80;
  const scrBezelZ = 0.05 + towerD / 2 + 0.095;
  // Передняя грань рамки-бескожуха = scrBezelZ + 0.055 (0.11 / 2). Экран и контур ДОЛЖНЫ лежать перед ней,
  // иначе текст пропадает за рамкой при малейшей потере точности depth-буфера (MSAA, дальний ракурс).
  const scrSurfaceZ = scrBezelZ + 0.055 + 0.012;
  const scrRimZ = scrSurfaceZ + 0.004;

  // Глубокий бронекожух-рамка экранов башен с верхним и нижним козырьками
  const towerMonitorBezelGeo = createChamferedBoxGeometry(scrW + 0.14, scrH + 0.14, 0.11, { corner: 0.06, edge: 0.024 });
  const towerMonitorHoodGeo = createChamferedBoxGeometry(scrW + 0.18, 0.09, 0.22, { corner: 0.05, edge: 0.018 });
  const leftMonitorBezel = new THREE.Mesh(towerMonitorBezelGeo, cyberArmorMat);
  leftMonitorBezel.userData.vColor = 0x16223d;
  leftMonitorBezel.position.set(-towerX, towerCenterY + scrLocalY, scrBezelZ);
  const leftMonitorHood = new THREE.Mesh(towerMonitorHoodGeo, cyberChromeMat);
  leftMonitorHood.position.set(-towerX, towerCenterY + scrLocalY + scrH * 0.5 + 0.06, scrBezelZ + 0.05);
  const rightMonitorBezel = new THREE.Mesh(towerMonitorBezelGeo, cyberArmorMat);
  rightMonitorBezel.userData.vColor = 0x16223d;
  rightMonitorBezel.position.set(towerX, towerCenterY + scrLocalY, scrBezelZ);
  const rightMonitorHood = new THREE.Mesh(towerMonitorHoodGeo, cyberChromeMat);
  rightMonitorHood.position.set(towerX, towerCenterY + scrLocalY + scrH * 0.5 + 0.06, scrBezelZ + 0.05);
  staticRoot.add(leftMonitorBezel, leftMonitorHood, rightMonitorBezel, rightMonitorHood);

  const leftScrGeo = new THREE.PlaneGeometry(scrW, scrH);
  leftScrGeo.translate(-towerX, towerCenterY + scrLocalY, scrSurfaceZ);
  cubeGroup.add(new THREE.Mesh(
    leftScrGeo,
    new THREE.MeshBasicMaterial({ map: storageScreenTex, side: THREE.DoubleSide, toneMapped: false })
  ));

  const storageScreenRim = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(scrW + 0.03, scrH + 0.03)),
    staticLineMat
  );
  storageScreenRim.position.set(-towerX, towerCenterY + scrLocalY, scrRimZ);
  staticRoot.add(storageScreenRim);
  cubeGroup.add(leftStorageGroup);

  // -------------------------------------------------------------------------
  // Правая Башня Проекции: оптический излучатель + дисплей реквизитов договора
  // -------------------------------------------------------------------------
  const rightTowerGroup = new THREE.Group();
  rightTowerGroup.position.set(towerX, towerCenterY, 0.05);

  const projBayLocalY = -0.78;
  const projBayFrame = new THREE.Mesh(createChamferedBoxGeometry(1.12, 1.10, 0.22, { corner: 0.14, edge: 0.036 }), cyberArmorMat);
  projBayFrame.userData.vColor = 0x16223d;
  projBayFrame.position.set(towerX, towerCenterY + projBayLocalY, 0.05 + towerD / 2 + 0.03);
  const projRingOuter = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.048, seg(10), seg(24)), cyberChromeMat);
  projRingOuter.position.set(towerX, towerCenterY + projBayLocalY, 0.05 + towerD / 2 + 0.15);
  const projBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.24, seg(16)), cyberArmorMat);
  projBarrel.userData.vColor = 0x1b2744;
  projBarrel.rotation.x = Math.PI / 2;
  projBarrel.position.set(towerX, towerCenterY + projBayLocalY, 0.05 + towerD / 2 + 0.17);
  const projRimLines = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(scrW + 0.03, scrH + 0.03)),
    staticLineMat
  );
  projRimLines.position.set(towerX, towerCenterY + scrLocalY, scrRimZ);
  staticRoot.add(projBayFrame, projRingOuter, projBarrel, projRimLines);

  const rightCamLensMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.55, roughness: 0.2,
  });
  const rightCamLens = new THREE.Mesh(new THREE.SphereGeometry(0.15, seg(16), seg(16)), rightCamLensMat);
  rightCamLens.position.set(0, projBayLocalY, towerD / 2 + 0.26);
  rightTowerGroup.add(rightCamLens);

  const PROJ_SCREEN_STATES = [
    { key: 'ОЖИДАНИЕ|0', statusLabel: 'ОЖИДАНИЕ', active: false },
    { key: 'МАТЕРИАЛИЗАЦИЯ|1', statusLabel: 'МАТЕРИАЛИЗАЦИЯ', active: true },
    { key: 'ПРОЕКЦИЯ В ПОЛЕ|1', statusLabel: 'ПРОЕКЦИЯ В ПОЛЕ', active: true },
    { key: 'СИНХРОНИЗАЦИЯ|0', statusLabel: 'СИНХРОНИЗАЦИЯ', active: false },
  ];
  const projBandCount = PROJ_SCREEN_STATES.length;
  const projCanvas = document.createElement('canvas');
  projCanvas.width = 512;
  projCanvas.height = 460 * projBandCount;
  const projCtx = projCanvas.getContext('2d');

  function paintProjectionTowerBand(bandIdx, statusLabel, active) {
    const vw = 512;
    const vh = 460;
    projCtx.save();
    projCtx.setTransform(1, 0, 0, 1, 0, bandIdx * vh);
    projCtx.fillStyle = '#030816';
    projCtx.fillRect(0, 0, vw, vh);

    projCtx.strokeStyle = active ? '#7dd3fc' : '#6366f1';
    projCtx.lineWidth = 8;
    projCtx.strokeRect(8, 8, vw - 16, vh - 16);

    projCtx.fillStyle = '#7dd3fc';
    projCtx.font = '900 32px "Segoe UI", Arial, sans-serif';
    projCtx.textAlign = 'left';
    projCtx.fillText('БАШНЯ ПРОЕКЦИИ', 22, 50);

    projCtx.fillStyle = active ? 'rgba(56, 189, 248, 0.22)' : 'rgba(15, 23, 42, 0.94)';
    projCtx.strokeStyle = active ? '#38bdf8' : 'rgba(99, 102, 241, 0.72)';
    projCtx.lineWidth = 3.5;
    projCtx.fillRect(20, 68, vw - 40, 62);
    projCtx.strokeRect(20, 68, vw - 40, 62);
    projCtx.fillStyle = active ? '#ffffff' : '#e0e7ff';
    projCtx.font = '900 30px monospace';
    projCtx.textAlign = 'center';
    projCtx.fillText(statusLabel, vw / 2, 110);

    const rows = [
      { label: 'ТИП', val: 'ДОГ. ПОСТАВКИ', col: '#ffffff' },
      { label: 'НОМЕР', val: '№ 238', col: '#38bdf8' },
      { label: 'ДАТА', val: '25.12.2026', col: '#e0f2fe' },
      { label: 'ГАРАНТ', val: '650 000 ₽', col: '#fde68a' },
    ];
    rows.forEach((r, idx) => {
      const ry = 194 + idx * 66;
      projCtx.fillStyle = 'rgba(15, 23, 42, 0.96)';
      projCtx.fillRect(20, ry - 44, vw - 40, 56);
      projCtx.fillStyle = '#cbd5e1';
      projCtx.font = '800 26px "Segoe UI", Arial, sans-serif';
      projCtx.textAlign = 'left';
      projCtx.fillText(r.label, 30, ry - 6);
      projCtx.fillStyle = r.col;
      projCtx.font = '900 30px monospace';
      projCtx.textAlign = 'right';
      projCtx.fillText(r.val, vw - 30, ry - 5);
    });

    projCtx.fillStyle = '#7dd3fc';
    projCtx.font = '800 22px monospace';
    projCtx.textAlign = 'center';
    projCtx.fillText('SECUDEX // ПРОЕКТОР', vw / 2, vh - 18);
    projCtx.restore();
  }

  PROJ_SCREEN_STATES.forEach((st, idx) => paintProjectionTowerBand(idx, st.statusLabel, st.active));
  const projScreenTex = new THREE.CanvasTexture(projCanvas);
  // Атлас статичен: мипмапы строятся один раз при загрузке и убирают рябь текста на дальнем плане
  configureCrispTexture(projScreenTex, maxAnisotropy, true);
  projScreenTex.repeat.set(1, 1 / projBandCount);

  const rightScrGeo = new THREE.PlaneGeometry(scrW, scrH);
  rightScrGeo.translate(towerX, towerCenterY + scrLocalY, scrSurfaceZ);
  cubeGroup.add(new THREE.Mesh(
    rightScrGeo,
    new THREE.MeshBasicMaterial({ map: projScreenTex, side: THREE.DoubleSide, toneMapped: false })
  ));
  cubeGroup.add(rightTowerGroup);

  let lastProjScreenKey = '';
  function drawProjectionTowerDisplay(statusLabel = 'ОЖИДАНИЕ', active = false) {
    const key = `${statusLabel}|${active ? 1 : 0}`;
    if (key === lastProjScreenKey) return;
    lastProjScreenKey = key;
    const bandIdx = PROJ_SCREEN_STATES.findIndex((st) => st.key === key);
    if (bandIdx >= 0) {
      projScreenTex.offset.y = (projBandCount - 1 - bandIdx) / projBandCount;
    } else {
      paintProjectionTowerBand(0, statusLabel, active);
      projScreenTex.offset.y = (projBandCount - 1) / projBandCount;
      projScreenTex.needsUpdate = true;
    }
  }
  drawProjectionTowerDisplay('ОЖИДАНИЕ', false);

  // Финальное объединение всей статической геометрии куба по материалам (6 draw calls вместо ~600!)
  // с немедленным освобождением временных исходных буферов для экономии GPU/RAM памяти
  staticRoot.updateMatrixWorld(true);
  const tempGeosToDispose = new Set();
  staticRoot.traverse(obj => {
    if (obj.isMesh && matBuckets.has(obj.material)) {
      const vColor = obj.material === cyberArmorMat ? (obj.userData.vColor ?? 0x150929) : null;
      matBuckets.get(obj.material).push(prepareGeometry(obj.geometry, obj.matrixWorld, vColor));
      tempGeosToDispose.add(obj.geometry);
    } else if (obj.isLineSegments) {
      const lg = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      lg.applyMatrix4(obj.matrixWorld);
      for (const key of Object.keys(lg.attributes)) {
        if (key !== 'position') lg.deleteAttribute(key);
      }
      lineGeosToMerge.push(lg);
      tempGeosToDispose.add(obj.geometry);
    }
  });
  tempGeosToDispose.forEach(g => g?.dispose?.());

  matBuckets.forEach((geos, mat) => {
    const merged = mergePreparedGeometries(geos);
    if (merged) {
      cubeGroup.add(new THREE.Mesh(merged, mat));
    }
  });
  if (lineGeosToMerge.length > 0) {
    const mergedLines = mergePreparedGeometries(lineGeosToMerge);
    if (mergedLines) {
      cubeGroup.add(new THREE.LineSegments(mergedLines, staticLineMat));
    }
  }

  // Пока лист втягивается в накопитель, процент и поток меняются каждый кадр.
  // Экран рисуется на компактном 512x460 холсте без mipmap-перегенерации не чаще ~7 раз в секунду; смена числа листов рисуется сразу.
  const STORAGE_REDRAW_MIN_MS = 140;
  let lastDrawnKey = '';
  let lastStorageStructKey = '';
  let lastStorageDrawAt = -Infinity;
  function drawStorageTelemetry(telemetry) {
    const key = `${telemetry.chargePct}|${telemetry.storedCount}|${telemetry.statusLabel}|${telemetry.flowMbps}`;
    if (key === lastDrawnKey) return;
    const structKey = `${telemetry.storedCount}|${telemetry.statusLabel}`;
    const nowMs = performance.now();
    if (structKey === lastStorageStructKey && nowMs - lastStorageDrawAt < STORAGE_REDRAW_MIN_MS) return;
    lastDrawnKey = key;
    lastStorageStructKey = structKey;
    lastStorageDrawAt = nowMs;

    const pct = telemetry.chargePct;
    const vw = 512;
    const vh = 460;
    storageCtx.save();
    storageCtx.setTransform(1, 0, 0, 1, 0, 0);
    storageCtx.fillStyle = '#030816';
    storageCtx.fillRect(0, 0, vw, vh);

    storageCtx.strokeStyle = pct >= 80 ? '#ff5c7c' : '#38bdf8';
    storageCtx.lineWidth = 8;
    storageCtx.strokeRect(8, 8, vw - 16, vh - 16);

    storageCtx.fillStyle = '#7dd3fc';
    storageCtx.font = '900 30px "Segoe UI", Arial, sans-serif';
    storageCtx.textAlign = 'left';
    storageCtx.fillText('ШКАЛА АНАЛИЗА И РИСКОВ', 20, 48);

    if (pct >= 80) {
      storageCtx.fillStyle = '#881337';
      storageCtx.fillRect(18, 66, 224, 84);
      storageCtx.strokeStyle = '#ff5c7c';
      storageCtx.lineWidth = 3;
      storageCtx.strokeRect(18, 66, 224, 84);
      storageCtx.fillStyle = '#ffffff';
    } else {
      storageCtx.fillStyle = '#ffffff';
    }
    storageCtx.font = '900 84px Arial, sans-serif';
    storageCtx.fillText(`${pct}%`, 22, 138);

    const bx = 256, by = 74, bw = 232, bh = 60;
    storageCtx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    storageCtx.lineWidth = 4;
    storageCtx.strokeRect(bx, by, bw, bh);

    const segW = (bw - 24) / 5;
    for (let s = 0; s < 5; s++) {
      const segMin = s * 20;
      const segFill = Math.min(1, Math.max(0, (pct - segMin) / 20));
      const sx = bx + 8 + s * (segW + 2);
      storageCtx.fillStyle = 'rgba(30, 41, 59, 0.88)';
      storageCtx.fillRect(sx, by + 8, segW - 2, bh - 16);
      if (segFill > 0.02) {
        storageCtx.fillStyle = s >= 4 ? '#f43f5e' : (s >= 3 ? '#a855f7' : '#38bdf8');
        storageCtx.fillRect(sx, by + 8, (segW - 2) * segFill, bh - 16);
      }
    }

    storageCtx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    storageCtx.lineWidth = 3;
    storageCtx.beginPath();
    storageCtx.moveTo(20, 162); storageCtx.lineTo(vw - 20, 162);
    storageCtx.stroke();

    const rows = [
      { label: 'IDX-S', val: telemetry.indexCoeff.toFixed(2), color: '#38bdf8', danger: false },
      { label: 'К-РИСК', val: telemetry.riskCoeff.toFixed(2), color: pct >= 60 ? '#ffffff' : '#fde047', danger: pct >= 60 },
      { label: 'ЛИСТЫ', val: `${telemetry.storedCount}/${telemetry.totalCount}`, color: '#ffffff', danger: false },
      { label: 'ПОТОК', val: `${telemetry.flowMbps} MB/s`, color: '#e9d5ff', danger: false },
    ];
    rows.forEach((r, idx) => {
      const ry = 220 + idx * 54;
      storageCtx.fillStyle = r.danger ? '#881337' : 'rgba(15, 23, 42, 0.96)';
      storageCtx.fillRect(20, ry - 40, vw - 40, 48);
      if (r.danger) {
        storageCtx.strokeStyle = '#ff5c7c';
        storageCtx.lineWidth = 2.5;
        storageCtx.strokeRect(20, ry - 40, vw - 40, 48);
      }
      storageCtx.fillStyle = '#ffffff';
      storageCtx.font = '800 30px "Segoe UI", Arial, sans-serif';
      storageCtx.textAlign = 'left';
      storageCtx.fillText(r.label, 30, ry - 6);
      storageCtx.fillStyle = r.color;
      storageCtx.font = '900 34px monospace';
      storageCtx.textAlign = 'right';
      storageCtx.fillText(r.val, vw - 30, ry - 5);
    });

    if (pct >= 100) {
      storageCtx.fillStyle = '#881337';
      storageCtx.fillRect(20, vh - 46, vw - 40, 34);
      storageCtx.fillStyle = '#ffffff';
    } else {
      storageCtx.fillStyle = '#7dd3fc';
    }
    storageCtx.font = '900 24px monospace';
    storageCtx.textAlign = 'center';
    storageCtx.fillText(telemetry.statusLabel, vw / 2, vh - 20);
    storageCtx.restore();
    storageScreenTex.needsUpdate = true;
  }

  function updateStorageDisplay(telemetry) {
    const filledFloat = telemetry.rawFraction * vaultSlots.length;
    let colorDirty = false;
    for (let i = 0; i < vaultSlots.length; i++) {
      const slot = vaultSlots[i];
      const cellFill = Math.min(1, Math.max(0, filledFloat - i));
      const isActive = cellFill > 0.05;
      slot.lit = cellFill >= 0.99;
      const targetHex = isActive ? (i >= 3 ? 0xf43f5e : 0x0ea5e9) : 0x0c1528;
      if (slotColorsState[i] !== targetHex) {
        slotColorsState[i] = targetHex;
        _slotColor.setHex(targetHex);
        vaultCoreInst.setColorAt(i, _slotColor);
        colorDirty = true;
      }
    }
    if (colorDirty && vaultCoreInst.instanceColor) {
      vaultCoreInst.instanceColor.needsUpdate = true;
    }
    drawStorageTelemetry(telemetry);
  }

  function setVaultSlotLit(idx, lit) {
    const slot = vaultSlots[idx];
    if (!slot) return;
    slot.lit = lit;
    const targetHex = lit ? (idx >= 3 ? 0xf43f5e : 0x0ea5e9) : 0x0c1528;
    if (slotColorsState[idx] !== targetHex) {
      slotColorsState[idx] = targetHex;
      _slotColor.setHex(targetHex);
      vaultCoreInst.setColorAt(idx, _slotColor);
      if (vaultCoreInst.instanceColor) vaultCoreInst.instanceColor.needsUpdate = true;
    }
  }

  drawStorageTelemetry({
    chargePct: 0,
    rawFraction: 0,
    storedCount: 0,
    totalCount: 5,
    indexCoeff: 0,
    riskCoeff: 0,
    flowMbps: 0,
    statusLabel: 'ОЖИДАНИЕ',
  });

  function updateBufferZones(t, pulseLeft = 0.35, pulseRight = 0.35) {
    bufferZoneEnergyMat.uniforms.uTime.value = t;
    bufferZoneEnergyMat.uniforms.uPulseLeft.value = pulseLeft;
    bufferZoneEnergyMat.uniforms.uPulseRight.value = pulseRight;
  }

  return {
    cubeGroup,
    updateEmitters,
    portalFieldTex,
    portalGlowMat,
    vaultSlots,
    setVaultSlotLit,
    updateStorageDisplay,
    drawStorageTelemetry,
    drawProjectionTowerDisplay,
    updateBufferZones,
    rightCamLens,
    rightCamLensMat,
    updateRearTunnel: rearTunnel.updateTunnel,
    materials: {
      electrodeGlowMat,
      violetAccentMat,
      cubeReactorArmorMat,
    },
  };
}
