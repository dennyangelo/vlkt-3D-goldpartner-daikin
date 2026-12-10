import * as THREE from 'three';
import { traceFieldToShapes } from './contourTracer';

/**
 * Generates a refined, balanced luxury studio environment map calibrated for authentic
 * warm champagne-amber 24K gold (#D4AA32 -> #F7E39A -> #8D671B) without harsh yellow blowouts.
 */
export function createLuxuryGoldEnvironment(
  renderer: THREE.WebGLRenderer,
): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#0E0E10');

  const addPanel = (
    color: string,
    intensity: number,
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0],
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.lookAt(...lookAt);
    envScene.add(mesh);
  };

  // Soft warm champagne overhead diffuser
  addPanel('#FFF6DC', 2.4, 16, 5.0, [0, 10, 4]);
  // Balanced warm gold side softboxes
  addPanel('#F5DDA0', 2.2, 5.0, 13, [9.5, 4.0, 7.5]);
  addPanel('#E8C56E', 1.85, 4.5, 12, [-9.5, 3.0, 6.5]);
  // Gentle front off-axis specular panel for smooth satin-gold graduation
  addPanel('#FDF2D2', 1.7, 3.2, 10, [-3.8, 2.4, 11]);
  addPanel('#EAD08A', 1.35, 3.0, 9, [4.8, -1.0, 10.5]);
  // Soft back rim softboxes for clean 3D silhouette separation
  addPanel('#F7E3AA', 2.0, 14, 5.0, [0, 6.0, -10.5]);
  addPanel('#D9ECFA', 1.1, 6.0, 9, [10, 2, -6.5]);
  // Rich antique bronze floor bounce (preserves deep gold shadow warmth)
  addPanel('#5A4216', 1.0, 22, 22, [0, -10, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTexture = pmrem.fromScene(envScene, 0.04).texture;

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();

  return envTexture;
}

/**
 * Generates an ultra-fine satin brushed-gold micro-grain texture.
 */
export function createBrushedGoldTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 512;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, width, height);

  let seed = 2026;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 3200; i++) {
    const x = Math.floor(rand() * width);
    const y = Math.floor(rand() * height);
    const len = 80 + rand() * 260;
    const shade = Math.floor(118 + rand() * 20);
    const alpha = 0.04 + rand() * 0.06;
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, ${alpha})`;
    ctx.fillRect(x, y, len, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a delicate, whisper-fine 4-point champagne glint sprite texture.
 */
export function createStarGlintTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  const halo = ctx.createRadialGradient(half, half, 0, half, half, half * 0.34);
  halo.addColorStop(0, 'rgba(255, 250, 232, 0.95)');
  halo.addColorStop(0.28, 'rgba(247, 224, 152, 0.45)');
  halo.addColorStop(0.65, 'rgba(212, 170, 50, 0.1)');
  halo.addColorStop(1, 'rgba(212, 170, 50, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const drawRay = (angleRad: number, length: number, thickness: number, alpha: number) => {
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(angleRad);
    const g = ctx.createLinearGradient(-length, 0, length, 0);
    g.addColorStop(0, 'rgba(245, 222, 148, 0)');
    g.addColorStop(0.4, `rgba(252, 238, 185, ${alpha * 0.5})`);
    g.addColorStop(0.5, `rgba(255, 253, 245, ${alpha})`);
    g.addColorStop(0.6, `rgba(252, 238, 185, ${alpha * 0.5})`);
    g.addColorStop(1, 'rgba(245, 222, 148, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.quadraticCurveTo(0, -thickness, length, 0);
    ctx.quadraticCurveTo(0, thickness, -length, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawRay(0, half * 0.9, 2.8, 0.88);
  drawRay(Math.PI / 2, half * 0.9, 2.8, 0.88);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a soft, realistic floating drop-shadow texture with smooth alpha falloff
 * so the emblem stays grounded cleanly on transparent or solid website backgrounds.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.02,
    size / 2,
    size / 2,
    size * 0.49,
  );
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.28, 'rgba(0, 0, 0, 0.44)');
  grad.addColorStop(0.58, 'rgba(0, 0, 0, 0.16)');
  grad.addColorStop(0.84, 'rgba(0, 0, 0, 0.04)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a silky-smooth rounded pill outer glow texture in warm champagne gold
 * for the Official Gold Partner bar so it radiates a subtle luxury halo without harsh edges.
 */
export function createPlaqueGlowHaloTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  // Build soft stadium distance-field glow so edges fade cleanly to 0 alpha in every direction
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  // Normalized pill core box inside the canvas
  const coreHalfW = 0.36;
  const coreHalfH = 0.12;
  const aspect = width / height; // 4.0

  for (let y = 0; y < height; y++) {
    const ny = (y / (height - 1) - 0.5) * 2; // -1..1
    for (let x = 0; x < width; x++) {
      const nx = (x / (width - 1) - 0.5) * 2; // -1..1
      // Signed distance to capsule in normalized height space
      const dx = Math.max(0, Math.abs(nx) - coreHalfW) * aspect;
      const dy = Math.max(0, Math.abs(ny) - coreHalfH);
      const dist = Math.hypot(dx, dy);

      // Smooth Gaussian-like radial falloff fading cleanly to 0 well before canvas edges
      const edgeFadeX = Math.max(0, 1 - Math.pow(Math.abs(nx), 4));
      const edgeFadeY = Math.max(0, 1 - Math.pow(Math.abs(ny), 3));
      const glow = Math.exp(-dist * dist * 4.4) * edgeFadeX * edgeFadeY;

      const idx = (y * width + x) * 4;
      // Warm champagne gold glow (#F8DA7E)
      data[idx] = 248;
      data[idx + 1] = 214;
      data[idx + 2] = 118;
      data[idx + 3] = Math.round(Math.min(1, glow) * 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

/**
 * Generates a silky-smooth Sobel normal map from the lion gold artwork.
 */
function createSobelNormalTexture(
  srcCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    lum[i] = (0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2]) / 255;
  }

  let a: Float32Array = lum;
  let b: Float32Array = new Float32Array(w * h);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        b[i] =
          (a[i - w - 1] +
            2 * a[i - w] +
            a[i - w + 1] +
            2 * a[i - 1] +
            4 * a[i] +
            2 * a[i + 1] +
            a[i + w - 1] +
            2 * a[i + w] +
            a[i + w + 1]) /
          16;
      }
    }
    const tmp = a;
    a = b;
    b = tmp;
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const out = outImg.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(w - 1, x + 1);
      const ym = Math.max(0, y - 1);
      const yp = Math.min(h - 1, y + 1);

      const tl = a[ym * w + xm];
      const t = a[ym * w + x];
      const tr = a[ym * w + xp];
      const l = a[y * w + xm];
      const r = a[y * w + xp];
      const bl = a[yp * w + xm];
      const bt = a[yp * w + x];
      const br = a[yp * w + xp];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * bt + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const p = (y * w + x) * 4;
      out[p] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      out[p + 1] = Math.round(((dy * invLen) * 0.5 + 0.5) * 255);
      out[p + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      out[p + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates ultra-crisp 4K vector PBR textures for the sculpted 3D "OFFICIAL GOLD PARTNER" gold pill:
 * - Albedo: authentic brushed 24K champagne gold + deep jet-black engraved lettering
 * - Metalness: 0.97 pure solid gold surface vs 0.05 matte obsidian enamel letters
 * - Roughness: 0.16 fine horizontal brushed satin gold vs 0.58 matte obsidian letters
 * - Normal: gentle 3D vertical pillowed dome curvature across the pill + crisp recessed micro-bevel around each letter
 * - Emissive: warm champagne gold glow strictly masked to the gold surface (pure black on text)
 */
async function buildOfficialPartnerPlaqueTextures(
  maxAnisotropy: number,
): Promise<{
  map: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}> {
  // Ensure Inter Bold / Plus Jakarta Sans Bold is fully loaded before crisp 4K vector rendering
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.race([
        document.fonts.load('700 180px "Inter"'),
        new Promise((resolve) => setTimeout(resolve, 700)),
      ]);
      await document.fonts.ready;
    } catch {
      // Fall back cleanly to system grotesque bold
    }
  }

  const width = 4096;
  const height = 384;

  // 1. Render razor-sharp 4K vector mask of "OFFICIAL GOLD PARTNER"
  const textCanvas = document.createElement('canvas');
  textCanvas.width = width;
  textCanvas.height = height;
  const tCtx = textCanvas.getContext('2d', { willReadFrequently: true })!;
  tCtx.clearRect(0, 0, width, height);

  const label = 'OFFICIAL GOLD PARTNER';
  const fontFamily = '"Inter", "Plus Jakarta Sans", "Helvetica Neue", Arial, sans-serif';
  const fontSize = 218;
  tCtx.font = `700 ${fontSize}px ${fontFamily}`;
  tCtx.textBaseline = 'middle';
  tCtx.textAlign = 'left';
  tCtx.fillStyle = '#FFFFFF';

  // Measure and distribute clean tight corporate tracking matching the exact official lockup span
  const targetTextWidth = width * 0.875;
  const chars = Array.from(label);
  const rawWidths = chars.map((ch) => tCtx.measureText(ch).width);
  const rawTotal = rawWidths.reduce((sum, w) => sum + w, 0);
  const extraSpace = targetTextWidth - rawTotal;
  const tracking = extraSpace / Math.max(1, chars.length - 1);

  let cursorX = (width - targetTextWidth) * 0.5;
  const centerY = height * 0.525;
  for (let idx = 0; idx < chars.length; idx++) {
    tCtx.fillText(chars[idx], cursorX, centerY);
    cursorX += rawWidths[idx] + tracking;
  }

  const maskData = tCtx.getImageData(0, 0, width, height).data;

  // Compute slightly blurred height mask for crisp 3D recessed engraving micro-bevels around each letter
  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = width;
  blurCanvas.height = height;
  const bCtx = blurCanvas.getContext('2d', { willReadFrequently: true })!;
  bCtx.filter = 'blur(4.5px)';
  bCtx.drawImage(textCanvas, 0, 0);
  bCtx.filter = 'none';
  const blurData = bCtx.getImageData(0, 0, width, height).data;

  // 2. Build synchronized 4K Albedo, Metalness, Roughness, Emissive, and Normal canvases
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(width, height);
  const aOut = aImg.data;

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = width;
  metalCanvas.height = height;
  const mCtx = metalCanvas.getContext('2d')!;
  const mImg = mCtx.createImageData(width, height);
  const mOut = mImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(width, height);
  const rOut = rImg.data;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = width;
  emissiveCanvas.height = height;
  const eCtx = emissiveCanvas.getContext('2d')!;
  const eImg = eCtx.createImageData(width, height);
  const eOut = eImg.data;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = width;
  normalCanvas.height = height;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(width, height);
  const nOut = nImg.data;

  // Deterministic subtle brushed-metal row micro-grain so solid gold shimmers authentically
  const rowGrain = new Float32Array(height);
  let seed = 4207;
  for (let y = 0; y < height; y++) {
    seed = (seed * 16807) % 2147483647;
    rowGrain[y] = ((seed - 1) / 2147483646 - 0.5) * 2.0;
  }

  for (let y = 0; y < height; y++) {
    const vNorm = y / (height - 1); // 0 top .. 1 bottom
    const vSigned = vNorm * 2 - 1; // -1 top .. +1 bottom
    const grain = rowGrain[y];

    // Gentle 3D curved cylindrical pill dome slope in Y (gives real curved solid-gold highlight roll!)
    const domeNy = -vSigned * 0.22;

    for (let x = 0; x < width; x++) {
      const uNorm = x / (width - 1);
      const p = (y * width + x) * 4;

      // Crisp 4K anti-aliased vector ink alpha
      const ink = maskData[p + 3] / 255;
      const goldMask = 1 - ink;

      // Rich authentic 24K solid-gold horizontal & subtle vertical sheen gradient
      const centerGlow = Math.exp(-Math.pow((uNorm - 0.5) * 2.1, 2));
      const vertArch = 1 - 0.08 * vSigned * vSigned;
      const gR = Math.min(255, Math.round((214 + centerGlow * 34 + grain * 3.5) * vertArch));
      const gG = Math.min(255, Math.round((174 + centerGlow * 48 + grain * 3.0) * vertArch));
      const gB = Math.min(255, Math.round((62 + centerGlow * 66 + grain * 1.5) * vertArch));

      // Albedo: pure solid 24K champagne gold vs rich jet-black obsidian enamel (#0E0E0F)
      aOut[p] = Math.round(gR * goldMask + 14 * ink);
      aOut[p + 1] = Math.round(gG * goldMask + 14 * ink);
      aOut[p + 2] = Math.round(gB * goldMask + 15 * ink);
      aOut[p + 3] = 255;

      // Metalness: 0.96 solid metal on gold pill, 0.04 non-metal obsidian inside engraved text
      const metalVal = Math.round(245 * goldMask + 10 * ink);
      mOut[p] = metalVal;
      mOut[p + 1] = metalVal;
      mOut[p + 2] = metalVal;
      mOut[p + 3] = 255;

      // Roughness: gleaming satin brushed gold (~0.17) vs matte obsidian enamel (~0.58)
      const goldRough = 44 + grain * 5;
      const roughVal = Math.max(0, Math.min(255, Math.round(goldRough * goldMask + 148 * ink)));
      rOut[p] = roughVal;
      rOut[p + 1] = roughVal;
      rOut[p + 2] = roughVal;
      rOut[p + 3] = 255;

      // Masked emissive glow: warm luminous gold strictly outside the letters
      eOut[p] = Math.round(gR * goldMask);
      eOut[p + 1] = Math.round(gG * goldMask);
      eOut[p + 2] = Math.round(gB * goldMask);
      eOut[p + 3] = 255;

      // Normal map: combine 3D pill dome curvature + crisp recessed engraved letter edge gradient
      const xm = Math.max(0, x - 2);
      const xp = Math.min(width - 1, x + 2);
      const ym = Math.max(0, y - 2);
      const yp = Math.min(height - 1, y + 2);

      // Recessed letter height = 1.0 on gold surface, 0.0 inside engraved ink
      const hL = 1 - blurData[(y * width + xm) * 4 + 3] / 255;
      const hR = 1 - blurData[(y * width + xp) * 4 + 3] / 255;
      const hT = 1 - blurData[(ym * width + x) * 4 + 3] / 255;
      const hB = 1 - blurData[(yp * width + x) * 4 + 3] / 255;

      const engraveStrength = 1.45;
      const nx = -(hR - hL) * engraveStrength;
      const ny = (hB - hT) * engraveStrength + domeNy * goldMask + grain * 0.014 * goldMask;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      nOut[p] = Math.round(((nx * invLen) * 0.5 + 0.5) * 255);
      nOut[p + 1] = Math.round(((ny * invLen) * 0.5 + 0.5) * 255);
      nOut[p + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      nOut[p + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const metalnessMap = new THREE.CanvasTexture(metalCanvas);
  metalnessMap.anisotropy = maxAnisotropy;
  metalnessMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.anisotropy = maxAnisotropy;
  normalMap.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;
  emissiveMap.needsUpdate = true;

  return { map, metalnessMap, roughnessMap, normalMap, emissiveMap };
}

export interface StackedLockupTracedAssets {
  lionGeometry: THREE.ExtrudeGeometry;
  lionAlbedo: THREE.CanvasTexture;
  lionNormal: THREE.CanvasTexture;
  plaqueMap: THREE.CanvasTexture;
  plaqueMetalness: THREE.CanvasTexture;
  plaqueRoughness: THREE.CanvasTexture;
  plaqueNormal: THREE.CanvasTexture;
  plaqueEmissive: THREE.CanvasTexture;
}

/**
 * Extracts the exact Gold Lion (pivoted cleanly at bottom paws so it sits directly on the gold line),
 * Daikin Split Triangle, Official DAIKIN Wordmark, and exact OFFICIAL GOLD PARTNER typography
 * from /assets/aistudio/image_c09efddf.png with refined, clean architectural bevels.
 */
export async function buildStackedLockupAssets(
  lockupImageUrl: string,
  worldScale: number,
  centerU: number,
  centerV: number,
  maxAnisotropy: number,
): Promise<StackedLockupTracedAssets> {
  const img = await loadImage(lockupImageUrl);

  const traceRegionToExtrusion = (
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    upscale: number,
    pixelScore: (r: number, g: number, b: number) => number,
    extrudeOpts: {
      depth: number;
      bevelThickness: number;
      bevelSize: number;
      bevelSegments: number;
      simplifyEpsilon: number;
      smoothIterations: number;
      cornerPreserveCos: number;
      minArea: number;
    },
    localOriginCenter?: { originU: number; originV: number },
  ): THREE.ExtrudeGeometry => {
    const sx = Math.floor(u0 * img.width);
    const sy = Math.floor(v0 * img.height);
    const sw = Math.ceil((u1 - u0) * img.width);
    const sh = Math.ceil((v1 - v0) * img.height);

    const cw = Math.round(sw * upscale);
    const ch = Math.round(sh * upscale);
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
    const data = ctx.getImageData(0, 0, cw, ch).data;

    const field = new Float32Array(cw * ch);
    for (let i = 0; i < cw * ch; i++) {
      const p = i * 4;
      field[i] = pixelScore(data[p], data[p + 1], data[p + 2]);
    }

    const shapes = traceFieldToShapes(field, cw, ch, {
      threshold: 0.5,
      blurPasses: 2,
      simplifyEpsilon: extrudeOpts.simplifyEpsilon,
      smoothIterations: extrudeOpts.smoothIterations,
      cornerPreserveCos: extrudeOpts.cornerPreserveCos,
      minArea: extrudeOpts.minArea,
    });

    const refU = localOriginCenter ? localOriginCenter.originU : centerU;
    const refV = localOriginCenter ? localOriginCenter.originV : centerV;

    const mapPt = (nx: number, ny: number): [number, number] => {
      const u = u0 + nx * (u1 - u0);
      const v = v0 + (1 - ny) * (v1 - v0);
      return [(u - refU) * worldScale, (refV - v) * worldScale];
    };

    const worldShapes = shapes.map((s) => {
      const out = new THREE.Shape();
      const pts = s.getPoints(1);
      if (pts.length > 0) {
        const [x0, y0] = mapPt(pts[0].x, pts[0].y);
        out.moveTo(x0, y0);
        for (let i = 1; i < pts.length; i++) {
          const [xi, yi] = mapPt(pts[i].x, pts[i].y);
          out.lineTo(xi, yi);
        }
        out.closePath();
      }
      for (const h of s.holes) {
        const hPts = h.getPoints(1);
        if (hPts.length > 0) {
          const hole = new THREE.Path();
          const [hx0, hy0] = mapPt(hPts[0].x, hPts[0].y);
          hole.moveTo(hx0, hy0);
          for (let i = 1; i < hPts.length; i++) {
            const [hxi, hyi] = mapPt(hPts[i].x, hPts[i].y);
            hole.lineTo(hxi, hyi);
          }
          hole.closePath();
          out.holes.push(hole);
        }
      }
      return out;
    });

    const geo = new THREE.ExtrudeGeometry(worldShapes, {
      depth: extrudeOpts.depth,
      bevelEnabled: true,
      bevelThickness: extrudeOpts.bevelThickness,
      bevelSize: extrudeOpts.bevelSize,
      bevelSegments: extrudeOpts.bevelSegments,
      curveSegments: 32,
    });
    geo.translate(0, 0, -extrudeOpts.depth * 0.5);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  };

  // 1. Official Gold Lion pivoted at its seated paw baseline (v = 0.5712 => local y = 0!)
  // Slim, clean architectural bevel so contours stay razor-sharp & refined, never bloated.
  const lionU0 = 0.268;
  const lionV0 = 0.16;
  const lionU1 = 0.652;
  const lionV1 = 0.5712;
  const lionOriginU = 0.459;
  const lionOriginV = 0.5712;

  const lionGeometry = traceRegionToExtrusion(
    lionU0,
    lionV0,
    lionU1,
    lionV1,
    1.8,
    (r, g, b) => {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const warmth = (r - b) / 255;
      return Math.min(1, Math.max(0, (lum - 0.15) / 0.14)) * (warmth > 0.05 ? 1 : 0);
    },
    {
      depth: 0.14,
      bevelThickness: 0.022,
      bevelSize: 0.007,
      bevelSegments: 8,
      simplifyEpsilon: 1.1,
      smoothIterations: 3,
      cornerPreserveCos: -0.05,
      minArea: 55,
    },
    { originU: lionOriginU, originV: lionOriginV },
  );

  // Snap exact bottom of paws to local Y = 0 so the Lion sits flush right on the horizontal gold bar
  lionGeometry.computeBoundingBox();
  const lbb = lionGeometry.boundingBox!;
  lionGeometry.translate(0, -lbb.min.y, 0);

  // Planar UVs mapped accurately back to exact lion crop [lionU0..lionU1, lionV0..lionV1]
  const posAttr = lionGeometry.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i);
    const wy = posAttr.getY(i) + lbb.min.y;
    const uImg = wx / worldScale + lionOriginU;
    const vImg = lionOriginV - wy / worldScale;
    const uNorm = Math.min(0.996, Math.max(0.004, (uImg - lionU0) / (lionU1 - lionU0)));
    const vNorm = Math.min(0.996, Math.max(0.004, 1 - (vImg - lionV0) / (lionV1 - lionV0)));
    uvArr[i * 2] = uNorm;
    uvArr[i * 2 + 1] = vNorm;
  }
  lionGeometry.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

  // Crisp 1024x1024 Lion gold artwork preserving authentic champagne-amber-bronze gold tones
  const artSize = 1024;
  const artCanvas = document.createElement('canvas');
  artCanvas.width = artSize;
  artCanvas.height = artSize;
  const aCtx = artCanvas.getContext('2d', { willReadFrequently: true })!;
  aCtx.imageSmoothingEnabled = true;
  aCtx.imageSmoothingQuality = 'high';
  aCtx.drawImage(
    img,
    Math.floor(lionU0 * img.width),
    Math.floor(lionV0 * img.height),
    Math.ceil((lionU1 - lionU0) * img.width),
    Math.ceil((lionV1 - lionV0) * img.height),
    0,
    0,
    artSize,
    artSize,
  );
  const aData = aCtx.getImageData(0, 0, artSize, artSize);
  const d = aData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (lum < 0.19) {
      // Authentic warm satin gold (#C9A238) edge padding — never bright neon yellow or dark fringe
      d[i] = 201;
      d[i + 1] = 162;
      d[i + 2] = 56;
    }
  }
  aCtx.putImageData(aData, 0, 0);

  const lionAlbedo = new THREE.CanvasTexture(artCanvas);
  lionAlbedo.colorSpace = THREE.SRGBColorSpace;
  lionAlbedo.anisotropy = maxAnisotropy;
  lionAlbedo.needsUpdate = true;

  // Silky smooth subtle Sobel normal map (1.5 strength for refined sculpted sheen)
  const lionNormal = createSobelNormalTexture(artCanvas, 1.5, maxAnisotropy);

  // 2. Ultra-crisp 4K vector PBR textures for the sculpted 3D Official Gold Partner pill
  const {
    map: plaqueMap,
    metalnessMap: plaqueMetalness,
    roughnessMap: plaqueRoughness,
    normalMap: plaqueNormal,
    emissiveMap: plaqueEmissive,
  } = await buildOfficialPartnerPlaqueTextures(maxAnisotropy);

  return {
    lionGeometry,
    lionAlbedo,
    lionNormal,
    plaqueMap,
    plaqueMetalness,
    plaqueRoughness,
    plaqueNormal,
    plaqueEmissive,
  };
}
