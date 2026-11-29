import * as THREE from 'three';

export function configureCrispTexture(tex, maxAnisotropy = 4, srgb = true) {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

export function configureUiTextTexture(tex, maxAnisotropy = 4, srgb = true) {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapNearestFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

export function heightCanvasToNormalTex(canvas, strength = 2.6, repeatX = 1, repeatY = 1, maxAnisotropy = 4) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  const inv255 = 1 / 255;

  const xLeft = new Int32Array(w);
  const xRight = new Int32Array(w);
  for (let x = 0; x < w; x++) {
    xLeft[x] = (x === 0 ? w - 1 : x - 1) * 4;
    xRight[x] = (x === w - 1 ? 0 : x + 1) * 4;
  }

  for (let y = 0; y < h; y++) {
    const rowTop = (y === 0 ? h - 1 : y - 1) * w * 4;
    const rowMid = y * w * 4;
    const rowBot = (y === h - 1 ? 0 : y + 1) * w * 4;
    for (let x = 0; x < w; x++) {
      const xl = xLeft[x];
      const xc = x * 4;
      const xr = xRight[x];

      const tl = src[rowTop + xl] * inv255;
      const t = src[rowTop + xc] * inv255;
      const tr = src[rowTop + xr] * inv255;
      const l = src[rowMid + xl] * inv255;
      const r = src[rowMid + xr] * inv255;
      const bl = src[rowBot + xl] * inv255;
      const b = src[rowBot + xc] * inv255;
      const br = src[rowBot + xr] * inv255;

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      const nx = -dx * strength;
      const ny = -dy * strength;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1.0);

      const idx = rowMid + xc;
      out[idx] = (nx * invLen * 0.5 + 0.5) * 255 + 0.5;
      out[idx + 1] = (ny * invLen * 0.5 + 0.5) * 255 + 0.5;
      out[idx + 2] = (invLen * 0.5 + 0.5) * 255 + 0.5;
      out[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createBrushedMetalMaps(maxAnisotropy = 4) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const v = 96 + Math.floor(Math.random() * 68);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 28 + Math.random() * 64, 1);
  }
  const roughTex = new THREE.CanvasTexture(c);
  roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(3, 3);
  configureCrispTexture(roughTex, maxAnisotropy, false);
  const normalTex = heightCanvasToNormalTex(c, 1.85, 3, 3, maxAnisotropy);
  return { roughTex, normalTex };
}

export function createPaperNormalTex(maxAnisotropy = 4) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 120 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 1);
  }
  return heightCanvasToNormalTex(c, 0.22, 4, 5, maxAnisotropy);
}

export function createPointSpriteTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.35, 'rgba(186, 230, 253, 0.85)');
  g.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCloudOrbTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(186,230,253,0.85)');
  g.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBeamFalloffTex() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(56, 189, 248, 0.05)');
  g.addColorStop(0.2, 'rgba(56, 189, 248, 0.55)');
  g.addColorStop(0.85, 'rgba(186, 230, 253, 0.9)');
  g.addColorStop(1, 'rgba(224, 242, 254, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createScanGlowTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(56, 189, 248, 0)');
  g.addColorStop(0.38, 'rgba(56, 189, 248, 0.45)');
  g.addColorStop(0.5, 'rgba(224, 242, 254, 1.0)');
  g.addColorStop(0.62, 'rgba(56, 189, 248, 0.45)');
  g.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createScanFanTex() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(224, 242, 254, 0.72)');
  g.addColorStop(0.22, 'rgba(56, 189, 248, 0.26)');
  g.addColorStop(0.82, 'rgba(56, 189, 248, 0.12)');
  g.addColorStop(1, 'rgba(186, 230, 253, 0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
  ctx.fillRect(0, 0, 5, 256);
  ctx.fillRect(251, 0, 5, 256);
  for (let x = 28; x < 232; x += 34) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x, 0, 2, 256);
  }
  for (let y = 16; y < 256; y += 26) {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return configureCrispTexture(tex, 4, true);
}

export function createPolarPlasmaTex() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 128, 512);
  for (let x = 8; x < 120; x += 14) {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, 'rgba(56, 189, 248, 0.15)');
    g.addColorStop(0.25, 'rgba(186, 230, 253, 0.85)');
    g.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.75, 'rgba(125, 211, 252, 0.72)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0.15)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 5, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 4);
  return configureCrispTexture(tex, 4, true);
}

let _pendingFinalLogoBake = null;

export function ensureFinalLogoCanvasReady() {
  if (typeof _pendingFinalLogoBake === 'function') {
    const fn = _pendingFinalLogoBake;
    _pendingFinalLogoBake = null;
    fn();
  }
}

function drawDownscaledGlow(dstCtx, srcCanvas, sx, sy, sw, sh, dstW, dstH, shadowColor, blurSmallPx) {
  const glowW = Math.max(64, Math.round(dstW * 0.25));
  const glowH = Math.max(24, Math.round(dstH * 0.25));
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowW;
  glowCanvas.height = glowH;
  const gCtx = glowCanvas.getContext('2d');
  const pad = Math.ceil(blurSmallPx * 2);
  gCtx.save();
  gCtx.shadowColor = shadowColor;
  gCtx.shadowBlur = blurSmallPx;
  gCtx.drawImage(srcCanvas, sx, sy, sw, sh, pad, pad, Math.max(1, glowW - pad * 2), Math.max(1, glowH - pad * 2));
  gCtx.restore();

  const scaleX = dstW / Math.max(1, glowW - pad * 2);
  const scaleY = dstH / Math.max(1, glowH - pad * 2);
  dstCtx.save();
  dstCtx.imageSmoothingEnabled = true;
  dstCtx.drawImage(
    glowCanvas,
    0,
    0,
    glowW,
    glowH,
    -pad * scaleX,
    -pad * scaleY,
    glowW * scaleX,
    glowH * scaleY
  );
  dstCtx.restore();
}

export function createLogoTextureAndFallback(logoUrl, maxAnisotropy = 4, onReady) {
  let tex = null;
  if (onReady) {
    const placeholderCanvas = document.createElement('canvas');
    placeholderCanvas.width = 16;
    placeholderCanvas.height = 8;
    tex = new THREE.CanvasTexture(placeholderCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const bake = () => {
      const natW = img.naturalWidth || 1024;
      const natH = img.naturalHeight || 512;
      const scaleDown = natW > 768 ? 768 / natW : 1;
      const srcW = Math.max(16, Math.round(natW * scaleDown));
      const srcH = Math.max(16, Math.round(natH * scaleDown));
      const tmpCanvas = document.createElement('canvas');
      tmpCanvas.width = srcW;
      tmpCanvas.height = srcH;
      const tmpCtx = tmpCanvas.getContext('2d');
      tmpCtx.clearRect(0, 0, srcW, srcH);
      tmpCtx.drawImage(img, 0, 0, srcW, srcH);
      const imgData = tmpCtx.getImageData(0, 0, srcW, srcH);
      const data = imgData.data;

      let minX = srcW;
      let minY = srcH;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < srcH; y++) {
        const rowOff = y * srcW;
        for (let x = 0; x < srcW; x++) {
          const i = (rowOff + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
          if (maxC < 26) {
            data[i + 3] = 0;
          } else {
            if (maxC < 78) {
              data[i + 3] = ((maxC - 26) * 255 / 52) | 0;
            }
            if (maxC > 135) {
              data[i] = r * 1.18 > 255 ? 255 : (r * 1.18) | 0;
              data[i + 1] = g * 1.18 > 255 ? 255 : (g * 1.18) | 0;
              data[i + 2] = b * 1.18 > 255 ? 255 : (b * 1.18) | 0;
            }
            if (data[i + 3] > 28) {
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }
      }
      tmpCtx.putImageData(imgData, 0, 0);

    const hasBounds = maxX > minX && maxY > minY;
    const padX = Math.round((maxX - minX) * 0.04);
    const padY = Math.round((maxY - minY) * 0.14);
    const sx = hasBounds ? Math.max(0, minX - padX) : 0;
    const sy = hasBounds ? Math.max(0, minY - padY) : 0;
    const sw = hasBounds ? Math.min(srcW - sx, maxX - minX + padX * 2) : srcW;
    const sh = hasBounds ? Math.min(srcH - sy, maxY - minY + padY * 2) : srcH;

      const outW = 1024;
      const outH = Math.max(256, Math.round(outW * (sh / Math.max(1, sw))));

      if (onReady) {
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, outW, outH);
        drawDownscaledGlow(ctx, tmpCanvas, sx, sy, sw, sh, outW, outH, 'rgba(2, 6, 23, 0.96)', 4);
        ctx.drawImage(tmpCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
        const loadedTex = new THREE.CanvasTexture(canvas);
        configureUiTextTexture(loadedTex, maxAnisotropy, true);
        onReady(outW / outH, loadedTex);
      }

      const finalCanvas = typeof document !== 'undefined' ? document.getElementById('final-logo-canvas') : null;
      if (finalCanvas) {
        finalCanvas.width = outW;
        finalCanvas.height = outH;
        const fCtx = finalCanvas.getContext('2d');
        fCtx.clearRect(0, 0, outW, outH);
        drawDownscaledGlow(fCtx, tmpCanvas, sx, sy, sw, sh, outW, outH, 'rgba(96, 165, 250, 0.62)', 6);
        fCtx.drawImage(tmpCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
      }
    };

    if (onReady) {
      bake();
      return;
    }

    // Не блокируем кадры во время LOGO_PRELUDE (14 с) и облёта INTRO (6.2 с):
    // запекаем финальный экран в спокойную паузу после стартового интро или по требованию перед показом финала.
    _pendingFinalLogoBake = bake;
    const scheduleIdle = () => {
      if (!_pendingFinalLogoBake) return;
      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => ensureFinalLogoCanvasReady(), { timeout: 2000 });
      } else {
        ensureFinalLogoCanvasReady();
      }
    };
    if (typeof window !== 'undefined') {
      window.setTimeout(scheduleIdle, 12500);
    } else {
      ensureFinalLogoCanvasReady();
    }
  };
  img.onerror = () => {
    const paintFallback = () => {
      const fb = document.createElement('canvas');
      fb.width = 1024;
      fb.height = 280;
      const ctx = fb.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, fb.width, fb.height);
        ctx.font = '900 132px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText('SECUDEX', fb.width / 2, fb.height / 2);
      }
      const finalCanvas = typeof document !== 'undefined' ? document.getElementById('final-logo-canvas') : null;
      if (finalCanvas) {
        finalCanvas.width = fb.width;
        finalCanvas.height = fb.height;
        finalCanvas.getContext('2d')?.drawImage(fb, 0, 0);
      }
      if (onReady) {
        const fbTex = new THREE.CanvasTexture(fb);
        configureUiTextTexture(fbTex, maxAnisotropy, true);
        onReady(fb.width / fb.height, fbTex);
      }
    };
    if (onReady) paintFallback();
    else _pendingFinalLogoBake = paintFallback;
  };
  img.src = logoUrl;
  return tex;
}
