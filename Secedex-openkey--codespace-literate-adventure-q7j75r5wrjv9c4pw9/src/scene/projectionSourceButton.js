import * as THREE from 'three';
import { createChamferedBoxGeometry, createChamferedPlaneGeometry } from '../core/geometryMerge.js';
import { configureCrispTexture } from '../core/textures.js';

function chamferPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.lineTo(x + w, y + r);
  c.lineTo(x + w, y + h - r); c.lineTo(x + w - r, y + h); c.lineTo(x + r, y + h);
  c.lineTo(x, y + h - r); c.lineTo(x, y + r); c.closePath();
}

function drawProjectorIcon(c, cx, cy, on) {
  c.save();
  c.translate(cx, cy);
  const beam = c.createLinearGradient(0, 40, 0, -80);
  beam.addColorStop(0, on ? 'rgba(125, 211, 252, 0.85)' : 'rgba(167, 139, 250, 0.45)');
  beam.addColorStop(1, 'rgba(125, 211, 252, 0)');
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(-18, 36); c.lineTo(18, 36); c.lineTo(78, -78); c.lineTo(-78, -78); c.closePath();
  c.fill();
  c.strokeStyle = on ? '#7dd3fc' : 'rgba(167, 139, 250, 0.7)';
  c.lineWidth = 6;
  c.setLineDash(on ? [] : [14, 10]);
  c.strokeRect(-78, -92, 156, 30);
  c.setLineDash([]);
  c.fillStyle = '#e0f2fe';
  chamferPath(c, -46, 36, 92, 36, 10);
  c.fill();
  c.fillStyle = on ? '#0ea5e9' : '#7c3aed';
  c.beginPath();
  c.arc(0, 54, 11, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/**
 * Кнопка «Источник проекции» на корпусе излучателя: наклонённый к зрителю пульт с графической табличкой
 * (иконка проектора + подпись + состояние). Табличка рисуется на canvas ТОЛЬКО при смене состояния,
 * в кадре анимируются лишь прозрачность рамки и ход кнопки.
 */
export function createProjectionSourceButton({ chromeMat, maxAnisotropy = 4 }) {
  const group = new THREE.Group();
  group.name = 'ProjectionSourceButton';
  group.position.set(0, 0.235, 2.03);

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x16223d, roughness: 0.44, metalness: 0.8, envMapIntensity: 1.32,
  });
  const housing = new THREE.Mesh(
    createChamferedBoxGeometry(1.10, 0.12, 0.30, { corner: 0.09, edge: 0.03 }),
    housingMat
  );
  const bezel = new THREE.Mesh(
    createChamferedBoxGeometry(1.00, 0.04, 0.24, { corner: 0.07, edge: 0.016 }),
    chromeMat
  );
  bezel.position.y = 0.075;

  const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false, fog: false });
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.014, 0.012), ledMat);
  ledStrip.position.set(0, 0.0, 0.152);

  // Наклон к зрителю (~49°): поверхность читается с обычного ракурса камеры
  const tilt = new THREE.Group();
  tilt.position.set(0, 0.115, 0.0);
  tilt.rotation.x = -0.85;

  const capMat = new THREE.MeshStandardMaterial({
    color: 0x07122a, roughness: 0.34, metalness: 0.28, emissive: 0x0a2a55, emissiveIntensity: 0.5,
  });
  const cap = new THREE.Mesh(createChamferedBoxGeometry(0.92, 0.27, 0.05, { corner: 0.06, edge: 0.014 }), capMat);
  cap.userData.roboButtonId = 'toggle-deploy';

  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 1024;
  labelCanvas.height = 300;
  const ctx = labelCanvas.getContext('2d');
  const labelTex = new THREE.CanvasTexture(labelCanvas);
  configureCrispTexture(labelTex, maxAnisotropy, true);
  const labelMat = new THREE.MeshBasicMaterial({
    map: labelTex, transparent: true, toneMapped: false, fog: false,
  });
  const label = new THREE.Mesh(createChamferedPlaneGeometry(0.88, 0.25, 0.04), labelMat);
  label.position.z = 0.0265;

  const rimMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const rim = new THREE.LineSegments(new THREE.EdgesGeometry(createChamferedPlaneGeometry(0.91, 0.28, 0.05), 24), rimMat);
  rim.position.z = 0.029;

  tilt.add(cap, label, rim);
  group.add(housing, bezel, ledStrip, tilt);

  let lastKey = '';
  function drawLabel(deployed, hovered, pressed) {
    const key = `${deployed}|${hovered}|${pressed}`;
    if (key === lastKey) return;
    lastKey = key;

    const W = labelCanvas.width;
    const H = labelCanvas.height;
    ctx.clearRect(0, 0, W, H);

    chamferPath(ctx, 8, 8, W - 16, H - 16, 40);
    const bg = ctx.createLinearGradient(0, 0, W, H);
    if (deployed) {
      bg.addColorStop(0, hovered ? '#0f4c81' : '#0b2e55');
      bg.addColorStop(1, '#0a1630');
    } else {
      bg.addColorStop(0, hovered ? '#4c1d95' : '#2e1065');
      bg.addColorStop(1, '#0a1630');
    }
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = hovered ? 10 : 7;
    ctx.strokeStyle = deployed ? '#7dd3fc' : '#c4b5fd';
    ctx.stroke();

    drawProjectorIcon(ctx, 170, 150, deployed);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = pressed ? '#bae6fd' : '#ffffff';
    ctx.font = '900 104px "Segoe UI", Arial, sans-serif';
    ctx.fillText('ПРОЕКЦИЯ', 320, 112);

    ctx.font = '800 54px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = deployed ? '#7dd3fc' : '#fde68a';
    ctx.fillText(deployed ? 'ВКЛЮЧЕНА · ЗАКРЫТЬ' : 'ВЫКЛ · ВКЛЮЧИТЬ', 322, 214);

    ctx.beginPath();
    ctx.arc(W - 62, 62, 18, 0, Math.PI * 2);
    ctx.fillStyle = deployed ? '#34d399' : '#fb7185';
    ctx.fill();

    labelTex.needsUpdate = true;
  }
  drawLabel(true, false, false);

  let hoverAmt = 0;
  let pressAmt = 0;
  return {
    group,
    pickMesh: cap,
    update(dt, t, { deployed, hovered, pressed }) {
      drawLabel(deployed, hovered, pressed);
      hoverAmt += ((hovered ? 1 : 0) - hoverAmt) * (1 - Math.exp(-14 * dt));
      pressAmt += ((pressed ? 1 : 0) - pressAmt) * (1 - Math.exp(-24 * dt));
      cap.position.z = -0.012 * pressAmt;
      label.position.z = 0.0265 - 0.012 * pressAmt;
      // Закрытая проекция «зовёт» пульсацией, открытая спокойно светится
      const pulse = deployed ? 0.0 : 0.22 * (0.5 + 0.5 * Math.sin(t * 3.4));
      rimMat.opacity = Math.min(1, 0.5 + hoverAmt * 0.4 + pulse);
      ledMat.color.setHex(deployed ? 0x38bdf8 : 0xc4b5fd);
      capMat.emissiveIntensity = 0.5 + hoverAmt * 0.9 + pulse * 1.4;
    },
  };
}
