import * as THREE from 'three';

export interface GoldShaderUniforms {
  uTime: { value: number };
  uManeStrength: { value: number };
  uSheenPos: { value: number };
}

export interface StackedGoldMaterials {
  bevelGold: THREE.MeshPhysicalMaterial;
  satinGold: THREE.MeshPhysicalMaterial;
  daikinWordmarkFace: THREE.MeshPhysicalMaterial;
  daikinWordmarkBevel: THREE.MeshPhysicalMaterial;
  daikinTriLight: THREE.MeshPhysicalMaterial;
  daikinBlue: THREE.MeshPhysicalMaterial;
}

/**
 * Enhances a MeshPhysicalMaterial with a whisper-subtle champagne gold sheen pass
 * (and optional gentle flowing mane & tail wave on the Lion) while preserving full PBR lighting.
 */
export function applyLuxuryGoldShader(
  material: THREE.MeshPhysicalMaterial,
  uniforms: GoldShaderUniforms,
  options: { enableManeWave?: boolean; sheenBoost?: number; respectDarkInk?: boolean } = {},
): void {
  const enableManeWave = options.enableManeWave ?? false;
  const sheenBoost = options.sheenBoost ?? 0.18;
  const respectDarkInk = options.respectDarkInk ?? false;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uManeStrength = uniforms.uManeStrength;
    shader.uniforms.uSheenPos = uniforms.uSheenPos;

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uManeStrength;
      varying vec3 vGoldWorldPos;
      varying vec2 vLionUv;
      varying float vManeMask;
      ` + shader.vertexShader;

    // Note: Lion geometry is pivoted at bottom paws (y: 0..3.454, x: -1.604..+1.621)
    const maneVertexChunk = enableManeWave
      ? `
      #include <begin_vertex>
      vec2 lionUv = clamp((position.xy - vec2(-1.604, 0.0)) / vec2(3.226, 3.454), 0.0, 1.0);
      vLionUv = lionUv;

      // Isolate outer flowing mane locks & curved tail plume while keeping face, eye, and seated paws steady.
      float maneBack = smoothstep(0.24, 0.44, lionUv.x) * (1.0 - smoothstep(0.64, 0.78, lionUv.x))
                     * smoothstep(0.40, 0.58, lionUv.y) * smoothstep(1.02, 0.90, lionUv.y);
      float faceGuard = smoothstep(0.62, 0.72, lionUv.x) * smoothstep(0.60, 0.70, lionUv.y) * (1.0 - smoothstep(0.86, 0.94, lionUv.y));
      float tailPlume = (1.0 - smoothstep(0.18, 0.34, lionUv.x)) * smoothstep(0.18, 0.36, lionUv.y) * (1.0 - smoothstep(0.62, 0.76, lionUv.y));
      float maneMask = clamp((maneBack * (1.0 - faceGuard * 0.95)) + tailPlume * 0.85, 0.0, 1.0);
      vManeMask = maneMask;

      if (uManeStrength > 0.001 && maneMask > 0.001) {
        float wave1 = sin(lionUv.y * 13.0 - uTime * 2.1 + lionUv.x * 6.5);
        float wave2 = cos(lionUv.y * 8.5 - uTime * 1.6 - lionUv.x * 4.0);
        float amp = maneMask * uManeStrength;
        transformed.z += (wave1 * 0.014 + wave2 * 0.007) * amp;
        transformed.x += wave1 * 0.011 * amp;
        transformed.y += wave2 * 0.006 * amp;
      }
      `
      : `
      #include <begin_vertex>
      vLionUv = vec2(0.0);
      vManeMask = 0.0;
      `;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      maneVertexChunk,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vGoldWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `,
    );

    shader.fragmentShader =
      `
      uniform float uTime;
      uniform float uManeStrength;
      uniform float uSheenPos;
      varying vec3 vGoldWorldPos;
      varying vec2 vLionUv;
      varying float vManeMask;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      // Whisper-subtle champagne light sweep across satin gold
      float diag = vGoldWorldPos.x * 0.72 + vGoldWorldPos.y * 0.58;
      float band = exp(-pow((diag - uSheenPos) * 1.15, 2.0));

      float maneRipple = 0.0;
      if (vManeMask > 0.01 && uManeStrength > 0.01) {
        float shimmer = 0.5 + 0.5 * sin(vLionUv.y * 22.0 - uTime * 2.4 + vLionUv.x * 10.0);
        maneRipple = pow(shimmer, 3.0) * vManeMask * uManeStrength * 0.06;
      }

      vec3 champagneSheen = vec3(0.98, 0.89, 0.58);
      float inkMask = ${respectDarkInk ? 'smoothstep(0.05, 0.22, max(diffuseColor.r, diffuseColor.g))' : '1.0'};
      totalEmissiveRadiance += champagneSheen * (band * ${sheenBoost.toFixed(2)} + maneRipple) * inkMask;
      `,
    );
  };

  material.customProgramCacheKey = () =>
    `luxury-gold-v3-${enableManeWave ? 'mane' : 'static'}-${sheenBoost.toFixed(2)}-${respectDarkInk ? 'ink' : 'full'}`;
}

export function createStackedMaterials(
  brushedTex: THREE.CanvasTexture,
  uniforms: GoldShaderUniforms,
  isSoftwareGl: boolean,
): StackedGoldMaterials {
  // Authentic rich 24K champagne-gold palette matching #D4AA32 -> #F7E39A -> #8D671B
  const bevelGold = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#E3BB4B'),
    metalness: 0.96,
    roughness: 0.14,
    clearcoat: 0.58,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.48,
  });
  applyLuxuryGoldShader(bevelGold, uniforms, { sheenBoost: 0.18 });

  const satinGold = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#DAB140'),
    metalness: 0.92,
    roughness: 0.21,
    roughnessMap: brushedTex,
    bumpMap: brushedTex,
    bumpScale: 0.0025,
    clearcoat: 0.38,
    clearcoatRoughness: 0.16,
    anisotropy: isSoftwareGl ? 0 : 0.65,
    anisotropyRotation: 0,
    envMapIntensity: 1.35,
  });
  applyLuxuryGoldShader(satinGold, uniforms, { sheenBoost: 0.16 });

  const daikinWordmarkFace = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F8FBFF'),
    metalness: 0.05,
    roughness: 0.14,
    clearcoat: 0.65,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.08,
  });

  const daikinWordmarkBevel = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#CBD5E1'),
    metalness: 0.58,
    roughness: 0.22,
    clearcoat: 0.38,
    envMapIntensity: 1.18,
  });

  const daikinTriLight = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F8FBFF'),
    metalness: 0.06,
    roughness: 0.14,
    clearcoat: 0.68,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.12,
  });

  const daikinBlue = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#009AE4'),
    emissive: new THREE.Color('#00406C'),
    emissiveIntensity: 0.18,
    metalness: 0.18,
    roughness: 0.14,
    clearcoat: 0.76,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.24,
  });

  return {
    bevelGold,
    satinGold,
    daikinWordmarkFace,
    daikinWordmarkBevel,
    daikinTriLight,
    daikinBlue,
  };
}

/**
 * Constructs mathematically exact, CAD-precision 3D vector geometries for the official
 * Daikin split triangle and italic DAIKIN corporate wordmark, calibrated to exact pixel
 * coordinates of image_c09efddf.png (1024x1024) with zero raster-tracing wobble.
 */
export function createDaikinVectorGeometries(
  worldScale: number,
  centerU: number,
  centerV: number,
): {
  whiteTriangleGeo: THREE.ExtrudeGeometry;
  blueWedgeGeo: THREE.ExtrudeGeometry;
  wordmarkGeo: THREE.ExtrudeGeometry;
} {
  const toWorld = (px: number, py: number): [number, number] => [
    (px / 1024 - centerU) * worldScale,
    (centerV - py / 1024) * worldScale,
  ];

  // Official Daikin wordmark baseline yBot = 732, capHeight = 73, exact 1:4 italic slant (0.25)
  const SHEAR = 0.25;
  const Y_BOT = 732;
  const letterPt = (ux: number, uy: number): [number, number] =>
    toWorld(ux + SHEAR * uy, Y_BOT - uy);

  // 1. Official Daikin upper-left White Triangle (razor-sharp right triangle)
  const whiteShape = new THREE.Shape();
  const [wt0x, wt0y] = toWorld(205, 631);
  const [wt1x, wt1y] = toWorld(205, 693.2);
  const [wt2x, wt2y] = toWorld(270.2, 631);
  whiteShape.moveTo(wt0x, wt0y);
  whiteShape.lineTo(wt1x, wt1y);
  whiteShape.lineTo(wt2x, wt2y);
  whiteShape.closePath();

  const whiteTriangleGeo = new THREE.ExtrudeGeometry(whiteShape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.0045,
    bevelSegments: 5,
    curveSegments: 24,
  });
  whiteTriangleGeo.translate(0, 0, -0.065);
  whiteTriangleGeo.computeVertexNormals();

  // 2. Official Daikin diagonal Sky-Blue Wedge (razor-sharp quadrilateral)
  const blueShape = new THREE.Shape();
  const [bw0x, bw0y] = toWorld(272.0, 631);
  const [bw1x, bw1y] = toWorld(205, 695.0);
  const [bw2x, bw2y] = toWorld(205, 759);
  const [bw3x, bw3y] = toWorld(342, 631);
  blueShape.moveTo(bw0x, bw0y);
  blueShape.lineTo(bw1x, bw1y);
  blueShape.lineTo(bw2x, bw2y);
  blueShape.lineTo(bw3x, bw3y);
  blueShape.closePath();

  const blueWedgeGeo = new THREE.ExtrudeGeometry(blueShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.013,
    bevelSize: 0.005,
    bevelSegments: 5,
    curveSegments: 24,
  });
  blueWedgeGeo.translate(0, 0, -0.07);
  blueWedgeGeo.computeVertexNormals();

  // 3. Official Corporate Italic DAIKIN Wordmark (6 razor-clean vector shapes)
  const makePolygonShape = (pts: [number, number][]): THREE.Shape => {
    const s = new THREE.Shape();
    const [x0, y0] = letterPt(pts[0][0], pts[0][1]);
    s.moveTo(x0, y0);
    for (let i = 1; i < pts.length; i++) {
      const [xi, yi] = letterPt(pts[i][0], pts[i][1]);
      s.lineTo(xi, yi);
    }
    s.closePath();
    return s;
  };

  // Letter D (smooth analytical cubic bezier outer & inner elliptical bowl)
  const shapeD = new THREE.Shape();
  const [d0x, d0y] = letterPt(326, 0);
  const [d1x, d1y] = letterPt(373, 0);
  const [dc1x, dc1y] = letterPt(402, 0);
  const [dc2x, dc2y] = letterPt(415, 13.5);
  const [dMidX, dMidY] = letterPt(415, 36.5);
  const [dc3x, dc3y] = letterPt(415, 59.5);
  const [dc4x, dc4y] = letterPt(402, 73);
  const [d2x, d2y] = letterPt(373, 73);
  const [d3x, d3y] = letterPt(326, 73);
  shapeD.moveTo(d0x, d0y);
  shapeD.lineTo(d1x, d1y);
  shapeD.bezierCurveTo(dc1x, dc1y, dc2x, dc2y, dMidX, dMidY);
  shapeD.bezierCurveTo(dc3x, dc3y, dc4x, dc4y, d2x, d2y);
  shapeD.lineTo(d3x, d3y);
  shapeD.closePath();

  const holeD = new THREE.Path();
  const [dh0x, dh0y] = letterPt(355, 14.5);
  const [dh1x, dh1y] = letterPt(355, 58.5);
  const [dh2x, dh2y] = letterPt(368, 58.5);
  const [dhc1x, dhc1y] = letterPt(379.5, 58.5);
  const [dhc2x, dhc2y] = letterPt(385.5, 49.5);
  const [dhMidX, dhMidY] = letterPt(385.5, 36.5);
  const [dhc3x, dhc3y] = letterPt(385.5, 23.5);
  const [dhc4x, dhc4y] = letterPt(379.5, 14.5);
  const [dh3x, dh3y] = letterPt(368, 14.5);
  holeD.moveTo(dh0x, dh0y);
  holeD.lineTo(dh1x, dh1y);
  holeD.lineTo(dh2x, dh2y);
  holeD.bezierCurveTo(dhc1x, dhc1y, dhc2x, dhc2y, dhMidX, dhMidY);
  holeD.bezierCurveTo(dhc3x, dhc3y, dhc4x, dhc4y, dh3x, dh3y);
  holeD.closePath();
  shapeD.holes.push(holeD);

  // Letter A (bold right stroke + crisp triangular counter)
  const shapeA = makePolygonShape([
    [421, 0],
    [442, 0],
    [446, 13],
    [474, 13],
    [478, 0],
    [510, 0],
    [480, 73],
    [443, 73],
  ]);
  const holeA = new THREE.Path();
  const [ah0x, ah0y] = letterPt(448.8, 21.5);
  const [ah1x, ah1y] = letterPt(459.8, 56.5);
  const [ah2x, ah2y] = letterPt(471.2, 21.5);
  holeA.moveTo(ah0x, ah0y);
  holeA.lineTo(ah1x, ah1y);
  holeA.lineTo(ah2x, ah2y);
  holeA.closePath();
  shapeA.holes.push(holeA);

  // First I
  const shapeI1 = makePolygonShape([
    [522, 0],
    [553, 0],
    [553, 73],
    [522, 73],
  ]);

  // Letter K
  const shapeK = makePolygonShape([
    [569, 0],
    [599, 0],
    [599, 28],
    [620, 0],
    [656, 0],
    [623, 37],
    [652, 73],
    [620, 73],
    [599, 44],
    [599, 73],
    [569, 73],
  ]);

  // Second I
  const shapeI2 = makePolygonShape([
    [669, 0],
    [701, 0],
    [701, 73],
    [669, 73],
  ]);

  // Letter N
  const shapeN = makePolygonShape([
    [718, 0],
    [739, 0],
    [739, 44],
    [764, 0],
    [800, 0],
    [800, 73],
    [779, 73],
    [779, 29],
    [753, 73],
    [718, 73],
  ]);

  const wordmarkGeo = new THREE.ExtrudeGeometry(
    [shapeD, shapeA, shapeI1, shapeK, shapeI2, shapeN],
    {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.0045,
      bevelSegments: 5,
      curveSegments: 48,
    },
  );
  wordmarkGeo.translate(0, 0, -0.065);
  wordmarkGeo.computeVertexNormals();

  return { whiteTriangleGeo, blueWedgeGeo, wordmarkGeo };
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw, hh);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.absarc(hw - rad, -hh + rad, rad, -Math.PI / 2, 0, false);
  s.lineTo(hw, hh - rad);
  s.absarc(hw - rad, hh - rad, rad, 0, Math.PI / 2, false);
  s.lineTo(-hw + rad, hh);
  s.absarc(-hw + rad, hh - rad, rad, Math.PI / 2, Math.PI, false);
  s.lineTo(-hw, -hh + rad);
  s.absarc(-hw + rad, -hh + rad, rad, Math.PI, Math.PI * 1.5, false);
  return s;
}

/**
 * Builds the sleek, solid 3D horizontal 24K gold bar directly underneath the seated Gold Lion.
 */
export function createHorizontalGoldBar(
  mats: StackedGoldMaterials,
  width = 5.04,
  height = 0.068,
): THREE.Mesh {
  const bevelSize = 0.009;
  const innerW = width - bevelSize * 2;
  const innerH = Math.max(0.02, height - bevelSize * 2);
  const shape = createRoundedRectShape(innerW, innerH, innerH * 0.48);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize,
    bevelSegments: 8,
    curveSegments: 32,
  });
  geo.translate(0, 0, -0.065);
  const mesh = new THREE.Mesh(geo, [mats.satinGold, mats.bevelGold]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export interface GoldPartnerPlaqueHandle {
  group: THREE.Group;
  faceMat: THREE.MeshPhysicalMaterial;
  bevelMat: THREE.MeshPhysicalMaterial;
  haloMat: THREE.MeshBasicMaterial;
}

/**
 * Builds a heavy, sculpted, deeply beveled solid 24K gold 3D pill ingot for "OFFICIAL GOLD PARTNER"
 * with planar-mapped 4K engraved PBR face maps directly onto the solid 3D extrusion (zero flat stickers),
 * gleaming 16-segment curved mirror-gold bevel rims, and a warm champagne outer glow halo.
 */
export function createGoldPartnerPlaque(
  plaqueMap: THREE.CanvasTexture,
  plaqueMetalness: THREE.CanvasTexture,
  plaqueRoughness: THREE.CanvasTexture,
  plaqueNormal: THREE.CanvasTexture,
  plaqueEmissive: THREE.CanvasTexture,
  plaqueHaloTex: THREE.CanvasTexture,
  uniforms: GoldShaderUniforms,
  isSoftwareGl: boolean,
  width = 5.04,
  height = 0.525,
): GoldPartnerPlaqueHandle {
  const group = new THREE.Group();

  // Substantial true 3D gold ingot bevel so curved top, bottom, and rounded end-caps catch real specular highlights
  const bevelSize = 0.044;
  const bevelThickness = 0.056;
  const depth = 0.22;
  const innerW = width - bevelSize * 2;
  const innerH = height - bevelSize * 2;
  const radius = innerH * 0.49;

  const barShape = createRoundedRectShape(innerW, innerH, radius);
  const barGeo = new THREE.ExtrudeGeometry(barShape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 16,
    curveSegments: 64,
  });
  barGeo.translate(0, 0, -depth * 0.5);
  barGeo.computeVertexNormals();

  // Map clean planar 0..1 UVs directly onto the front & back sculpted caps of the 3D gold pill
  const posAttr = barGeo.attributes.position;
  const normAttr = barGeo.attributes.normal;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const nz = normAttr.getZ(i);
    let u = (x + innerW * 0.5) / innerW;
    const v = (y + innerH * 0.5) / innerH;
    // Flip horizontal UV on the back cap so "OFFICIAL GOLD PARTNER" reads cleanly in 360° mode
    if (nz < -0.5) {
      u = 1 - u;
    }
    uvArr[i * 2] = Math.min(0.999, Math.max(0.001, u));
    uvArr[i * 2 + 1] = Math.min(0.999, Math.max(0.001, v));
  }
  barGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

  // Material Group 0: Solid 24K domed satin-gold cap with 4K recessed obsidian-enamel lettering
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: plaqueMap,
    metalnessMap: plaqueMetalness,
    roughnessMap: plaqueRoughness,
    normalMap: plaqueNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: new THREE.Color('#EAC254'),
    emissiveMap: plaqueEmissive,
    emissiveIntensity: 0.2,
    metalness: 1.0,
    roughness: 1.0,
    clearcoat: 0.45,
    clearcoatRoughness: 0.14,
    anisotropy: isSoftwareGl ? 0 : 0.6,
    envMapIntensity: 1.45,
  });
  applyLuxuryGoldShader(faceMat, uniforms, {
    sheenBoost: 0.24,
    respectDarkInk: true,
  });

  // Material Group 1: Mirror-polished 24K solid-gold curved 16-segment bevel rim & thick metallic side wall
  const bevelMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#E6BF4F'),
    emissive: new THREE.Color('#E3B745'),
    emissiveIntensity: 0.16,
    metalness: 0.97,
    roughness: 0.12,
    clearcoat: 0.68,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.6,
  });
  applyLuxuryGoldShader(bevelMat, uniforms, { sheenBoost: 0.26 });

  const barMesh = new THREE.Mesh(barGeo, [faceMat, bevelMat]);
  barMesh.castShadow = true;
  barMesh.receiveShadow = true;
  group.add(barMesh);

  // Subtle warm golden aura softly glowing behind the 3D gold pill
  const haloGeo = new THREE.PlaneGeometry(width * 1.24, height * 2.9);
  const haloMat = new THREE.MeshBasicMaterial({
    map: plaqueHaloTex,
    color: new THREE.Color('#F7D87A'),
    transparent: true,
    opacity: 0.3,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.position.z = -(depth * 0.5 + bevelThickness + 0.03);
  haloMesh.renderOrder = -1;
  group.add(haloMesh);

  return { group, faceMat, bevelMat, haloMat };
}
