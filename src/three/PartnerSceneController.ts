import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  applyLuxuryGoldShader,
  createDaikinVectorGeometries,
  createGoldPartnerPlaque,
  createHorizontalGoldBar,
  createStackedMaterials,
  type GoldPartnerPlaqueHandle,
  type GoldShaderUniforms,
  type StackedGoldMaterials,
} from './daikinGeometry';
import {
  buildStackedLockupAssets,
  createBrushedGoldTexture,
  createContactShadowTexture,
  createLuxuryGoldEnvironment,
  createPlaqueGlowHaloTexture,
  createStarGlintTexture,
} from './textures';
import type { CameraPreset, SceneState, StageTheme } from '../types/scene';

// Pre-allocated math helpers outside render loop (zero per-frame GC)
const _vecB = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();

const LOCKUP_IMAGE_URL = '/assets/aistudio/image_c09efddf.png';

// Exact world mapping derived from measured pixel coordinates of image_c09efddf.png (1024x1024)
const WORLD_SCALE = 8.4;
const CENTER_U = 0.5;
const CENTER_V = 0.5;

// Exact layout anchors matching image_c09efddf.png
const LION_BASE_X = (0.459 - CENTER_U) * WORLD_SCALE; // -0.344
const HLINE_Y = (CENTER_V - 0.5767) * WORLD_SCALE; // -0.644
const HLINE_H = 0.068;
const HLINE_W = 0.5996 * WORLD_SCALE; // 5.037
// Top flat surface of the horizontal gold bar where the Lion's paws rest flush!
const LION_SEATED_Y = HLINE_Y + HLINE_H * 0.5 + 0.002;
const PLAQUE_Y = (CENTER_V - 0.8008) * WORLD_SCALE; // -2.527
const PLAQUE_W = 0.6006 * WORLD_SCALE; // 5.045
const PLAQUE_H = 0.0625 * WORLD_SCALE; // 0.525

interface GlintSpec {
  sprite: THREE.Sprite;
  baseScale: number;
  speed: number;
  phase: number;
  diagKey: number;
}

interface StagePalette {
  bg: number | null;
  shadowOpacity: number;
  castShadowOpacity: number;
  wordmarkColor: number;
  wordmarkBevelColor: number;
  triLightColor: number;
  ambientRim: number;
}

const STAGE_PALETTES: Record<StageTheme, StagePalette> = {
  obsidian: {
    bg: 0x0b0c0f,
    shadowOpacity: 0.68,
    castShadowOpacity: 0.34,
    wordmarkColor: 0xf8fbff,
    wordmarkBevelColor: 0xcbd5e1,
    triLightColor: 0xf8fbff,
    ambientRim: 0xf2d282,
  },
  midnight: {
    bg: 0x061220,
    shadowOpacity: 0.64,
    castShadowOpacity: 0.32,
    wordmarkColor: 0xf8fcff,
    wordmarkBevelColor: 0xbae6fd,
    triLightColor: 0xf8fcff,
    ambientRim: 0x38bdf8,
  },
  alabaster: {
    bg: 0xedf1f6,
    shadowOpacity: 0.28,
    castShadowOpacity: 0.16,
    wordmarkColor: 0x162231,
    wordmarkBevelColor: 0x475569,
    triLightColor: 0x7fd3fa,
    ambientRim: 0xd9b144,
  },
  transparent: {
    bg: null,
    shadowOpacity: 0.62,
    castShadowOpacity: 0.28,
    wordmarkColor: 0xf8fbff,
    wordmarkBevelColor: 0xcbd5e1,
    triLightColor: 0xf8fbff,
    ambientRim: 0xf2d282,
  },
};

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  front: { pos: [0.0, 0.08, 11.1], target: [0.0, -0.05, 0] },
  quarter: { pos: [4.8, 1.25, 9.5], target: [0.0, 0.05, 0] },
  lion: { pos: [0.75, 1.35, 5.4], target: [-0.3, 1.05, 0.05] },
  side: { pos: [7.4, 0.45, 3.8], target: [0.0, 0.08, 0] },
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class PartnerSceneController {
  private container: HTMLElement;
  private state: SceneState;
  private isSoftwareGl: boolean;
  private prefersReducedMotion: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private clock = new THREE.Clock();

  private goldUniforms: GoldShaderUniforms = {
    uTime: { value: 0 },
    uManeStrength: { value: 1 },
    uSheenPos: { value: -5 },
  };
  private materials!: StackedGoldMaterials;

  // Scene hierarchy: rock-solid 3D base + Lion seated directly on top of the gold line
  private emblemRoot = new THREE.Group();
  private lionGroup = new THREE.Group();
  private baseGroup = new THREE.Group();
  private horizontalBar!: THREE.Mesh;
  private daikinGroup = new THREE.Group();
  private plaqueHolder = new THREE.Group();
  private plaqueHandle: GoldPartnerPlaqueHandle | null = null;

  // Transparent floating drop-shadow underneath the emblem (no solid floor surface!)
  private contactShadow!: THREE.Mesh;
  private shadowCatcher: THREE.Mesh | null = null;
  private sheenLight: THREE.RectAreaLight | null = null;
  private rimLight!: THREE.DirectionalLight;

  // Ultra-subtle champagne star glints
  private glints: GlintSpec[] = [];

  // Animation state
  private frameId = 0;
  private disposed = false;
  private elapsed = 0;
  private currentManeStrength = 1;
  private currentGlintStrength = 1;
  private pointerX = 0;
  private pointerY = 0;
  private smoothPointerX = 0;
  private smoothPointerY = 0;
  private cameraGoalPos: THREE.Vector3 | null = null;
  private cameraGoalTarget: THREE.Vector3 | null = null;
  private userIsOrbiting = false;
  private resizeObserver: ResizeObserver | null = null;
  private onContextStatusChange?: (lost: boolean) => void;

  private disposableTextures: THREE.Texture[] = [];
  private envTexture: THREE.Texture | null = null;

  constructor(
    container: HTMLElement,
    initialState: SceneState,
    onContextStatusChange?: (lost: boolean) => void,
  ) {
    this.container = container;
    this.state = { ...initialState };
    this.onContextStatusChange = onContextStatusChange;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 1. Renderer calibrated at natural 1.0 exposure so champagne gold never blows out to yellow
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    // 2. Scene & Calibrated Luxury Champagne-Gold Studio Environment IBL
    this.scene = new THREE.Scene();
    this.envTexture = createLuxuryGoldEnvironment(this.renderer);
    this.scene.environment = this.envTexture;

    // 3. Camera
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 80);
    this.camera.position.set(0.0, 0.2, 12.2);
    this.renderer.setSize(width, height);

    // 4. OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 18.0;
    this.controls.maxPolarAngle = Math.PI * 0.64;
    this.controls.minPolarAngle = Math.PI * 0.22;
    this.controls.target.set(0, -0.05, 0);
    this.controls.addEventListener('start', this.handleControlStart);
    this.controls.addEventListener('end', this.handleControlEnd);

    // 5. Build studio lighting, stacked 3D lockup, transparent floating shadow, and subtle glints
    this.setupLighting();
    this.buildStackedHierarchy();
    this.buildFloatingShadow();
    this.buildSubtleGlints();
    this.applyStageTheme(this.state.stage, true);

    this.flyToPreset(this.state.cameraPreset);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 6. Events
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // 7. Start animation loop
    this.clock.start();
    this.tick();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xfff4d8, 0x2a1f0e, 0.68);
    hemi.position.set(0, 14, 0);
    this.scene.add(hemi);

    // Balanced warm champagne Key Light (authentic satin gold without white blowouts)
    const keyLight = new THREE.DirectionalLight(0xfff5dc, 1.72);
    keyLight.position.set(5.2, 7.6, 8.8);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    const d = 6.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);

    // Gentle warm side fill for the sculpted lion mane & tail
    const leftFill = new THREE.DirectionalLight(0xf2d184, 0.85);
    leftFill.position.set(-7.5, 3.2, 5.8);
    this.scene.add(leftFill);

    // Subtle back rim light for crisp 3D depth separation
    this.rimLight = new THREE.DirectionalLight(0xf2d282, 1.1);
    this.rimLight.position.set(-2.0, 5.0, -8.5);
    this.scene.add(this.rimLight);

    // Subtle slow-gliding champagne studio softbox panel (GPU only)
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.sheenLight = new THREE.RectAreaLight(0xfff4d6, 2.5, 2.4, 7.5);
      this.sheenLight.position.set(-4.5, 2.0, 5.8);
      this.sheenLight.lookAt(0, 0.3, 0);
      this.scene.add(this.sheenLight);
    }
  }

  private buildStackedHierarchy(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const brushedTex = createBrushedGoldTexture(maxAniso);
    this.disposableTextures.push(brushedTex);

    this.materials = createStackedMaterials(
      brushedTex,
      this.goldUniforms,
      this.isSoftwareGl,
    );

    // 1. Gold Lion Group pivoted cleanly at its seated paws directly on top of the horizontal gold bar!
    this.lionGroup.position.set(LION_BASE_X, LION_SEATED_Y, 0.02);
    this.emblemRoot.add(this.lionGroup);

    // 2. Rock-Solid Stationary 3D Base Group (Horizontal Gold Line + CAD-Vector Daikin + Solid 3D Gold Partner Pill)
    this.horizontalBar = createHorizontalGoldBar(this.materials, HLINE_W, HLINE_H);
    this.horizontalBar.position.set(0, HLINE_Y, 0);
    this.baseGroup.add(this.horizontalBar);

    // Mount razor-sharp CAD-precision 3D vector Daikin split triangle + official italic DAIKIN wordmark immediately
    const daikinGeos = createDaikinVectorGeometries(WORLD_SCALE, CENTER_U, CENTER_V);
    const whiteTriMesh = new THREE.Mesh(daikinGeos.whiteTriangleGeo, [
      this.materials.daikinTriLight,
      this.materials.daikinWordmarkBevel,
    ]);
    whiteTriMesh.castShadow = !this.isSoftwareGl;
    whiteTriMesh.receiveShadow = true;
    this.daikinGroup.add(whiteTriMesh);

    const blueWedgeMesh = new THREE.Mesh(daikinGeos.blueWedgeGeo, this.materials.daikinBlue);
    blueWedgeMesh.castShadow = !this.isSoftwareGl;
    blueWedgeMesh.receiveShadow = true;
    this.daikinGroup.add(blueWedgeMesh);

    const wordmarkMesh = new THREE.Mesh(daikinGeos.wordmarkGeo, [
      this.materials.daikinWordmarkFace,
      this.materials.daikinWordmarkBevel,
    ]);
    wordmarkMesh.castShadow = !this.isSoftwareGl;
    wordmarkMesh.receiveShadow = true;
    this.daikinGroup.add(wordmarkMesh);

    this.baseGroup.add(this.daikinGroup);

    this.plaqueHolder.position.set(0, PLAQUE_Y, 0);
    this.baseGroup.add(this.plaqueHolder);

    this.emblemRoot.add(this.baseGroup);

    // Gentle vertical lift so entire stacked emblem sits gracefully above the bottom dock
    this.emblemRoot.position.set(0, 0.32, 0);
    this.scene.add(this.emblemRoot);

    void this.loadTracedStackedMeshes(maxAniso);
  }

  private async loadTracedStackedMeshes(maxAniso: number): Promise<void> {
    try {
      const assets = await buildStackedLockupAssets(
        LOCKUP_IMAGE_URL,
        WORLD_SCALE,
        CENTER_U,
        CENTER_V,
        maxAniso,
      );
      if (this.disposed) return;

      const plaqueHaloTex = createPlaqueGlowHaloTexture();
      this.disposableTextures.push(
        assets.lionAlbedo,
        assets.lionNormal,
        assets.plaqueMap,
        assets.plaqueMetalness,
        assets.plaqueRoughness,
        assets.plaqueNormal,
        assets.plaqueEmissive,
        plaqueHaloTex,
      );

      // Authentic satin-champagne sculpted gold material for the Lion (no blown-out yellow!)
      const lionFaceMat = new THREE.MeshPhysicalMaterial({
        map: assets.lionAlbedo,
        normalMap: assets.lionNormal,
        normalScale: new THREE.Vector2(0.58, 0.58),
        color: new THREE.Color('#F5E6C0'),
        metalness: 0.72,
        roughness: 0.27,
        clearcoat: 0.34,
        clearcoatRoughness: 0.18,
        anisotropy: this.isSoftwareGl ? 0 : 0.4,
        envMapIntensity: 1.08,
      });
      applyLuxuryGoldShader(lionFaceMat, this.goldUniforms, {
        enableManeWave: true,
        sheenBoost: 0.18,
      });

      // Clean satin-gold slim bevel edge matching the Lion artwork seamlessly
      const lionBevelMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#D5AC3F'),
        metalness: 0.88,
        roughness: 0.22,
        clearcoat: 0.38,
        clearcoatRoughness: 0.16,
        envMapIntensity: 1.18,
      });
      applyLuxuryGoldShader(lionBevelMat, this.goldUniforms, {
        enableManeWave: true,
        sheenBoost: 0.18,
      });

      const lionMesh = new THREE.Mesh(assets.lionGeometry, [lionFaceMat, lionBevelMat]);
      lionMesh.castShadow = !this.isSoftwareGl;
      lionMesh.receiveShadow = true;
      this.lionGroup.add(lionMesh);

      // Sculpted solid 24K gold 3D OFFICIAL GOLD PARTNER pill with 4K laser-engraved typography & warm glow
      const plaqueHandle = createGoldPartnerPlaque(
        assets.plaqueMap,
        assets.plaqueMetalness,
        assets.plaqueRoughness,
        assets.plaqueNormal,
        assets.plaqueEmissive,
        plaqueHaloTex,
        this.goldUniforms,
        this.isSoftwareGl,
        PLAQUE_W,
        PLAQUE_H,
      );
      this.plaqueHandle = plaqueHandle;
      this.plaqueHolder.add(plaqueHandle.group);
      this.syncPlaqueGlowBlending(this.state.stage);
    } catch {
      // Fallback handled gracefully by scene/App
    }
  }

  private buildFloatingShadow(): void {
    // No solid floor mesh ("geen ondergrond") — only a soft transparent drop-shadow directly underneath!
    const shadowTex = createContactShadowTexture();
    this.disposableTextures.push(shadowTex);

    const shadowGeo = new THREE.PlaneGeometry(7.6, 2.35);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    // Positioned cleanly right underneath the Official Gold Partner pill (bottom edge at y ≈ -2.47)
    this.contactShadow.position.set(0, -2.86, 0);
    this.scene.add(this.contactShadow);

    // Invisible ShadowMaterial catcher so GPU shadow maps cast authentic 3D shadows onto transparent alpha
    if (!this.isSoftwareGl) {
      const catcherGeo = new THREE.PlaneGeometry(14, 10);
      catcherGeo.rotateX(-Math.PI / 2);
      const catcherMat = new THREE.ShadowMaterial({
        color: 0x000000,
        opacity: 0.28,
        transparent: true,
        depthWrite: false,
      });
      this.shadowCatcher = new THREE.Mesh(catcherGeo, catcherMat);
      this.shadowCatcher.position.set(0, -2.85, 0);
      this.shadowCatcher.receiveShadow = true;
      this.scene.add(this.shadowCatcher);
    }
  }

  private syncPlaqueGlowBlending(stage: StageTheme): void {
    if (!this.plaqueHandle) return;
    const useNormal = stage === 'alabaster' || stage === 'transparent';
    this.plaqueHandle.haloMat.blending = useNormal
      ? THREE.NormalBlending
      : THREE.AdditiveBlending;
    this.plaqueHandle.haloMat.needsUpdate = true;
  }

  private buildSubtleGlints(): void {
    // Only 5 ultra-delicate, whisper-subtle champagne glints — clean and never flashy
    const glintTex = createStarGlintTexture();
    this.disposableTextures.push(glintTex);

    const addGlint = (
      parent: THREE.Object3D,
      x: number,
      y: number,
      z: number,
      baseScale: number,
      speed: number,
      phase: number,
      isLion: boolean,
    ) => {
      const mat = new THREE.SpriteMaterial({
        map: glintTex,
        color: new THREE.Color('#FCF0C8'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(x, y, z);
      parent.add(sprite);
      const worldX = isLion ? x + LION_BASE_X : x;
      const worldY = isLion ? y + LION_SEATED_Y : y;
      this.glints.push({
        sprite,
        baseScale,
        speed,
        phase,
        diagKey: worldX * 0.72 + worldY * 0.58,
      });
    };

    // Lion coordinates are relative to bottom paws (y = 0 at paws, y ≈ 3.4 at crown)
    addGlint(this.lionGroup, 0.42, 3.24, 0.12, 0.28, 0.85, 0.4, true); // Crown ridge
    addGlint(this.lionGroup, 0.52, 2.2, 0.12, 0.26, 0.9, 2.6, true); // Chest mane highlight
    addGlint(this.lionGroup, -1.16, 1.86, 0.12, 0.24, 0.8, 4.5, true); // Tail plume tip

    // Two quiet subtle edge glints on the gold line and solid 3D gold partner pill
    addGlint(this.baseGroup, 1.95, HLINE_Y + 0.015, 0.11, 0.22, 0.75, 1.8, false);
    addGlint(this.baseGroup, -2.12, PLAQUE_Y + 0.19, 0.2, 0.23, 0.7, 3.7, false);
  }

  public updateState(next: Partial<SceneState>): void {
    const prevStage = this.state.stage;
    const prevPreset = this.state.cameraPreset;
    const prevMode = this.state.mode;
    this.state = { ...this.state, ...next };

    if (this.state.stage !== prevStage) {
      this.applyStageTheme(this.state.stage, false);
    }
    if (this.state.cameraPreset !== prevPreset) {
      this.flyToPreset(this.state.cameraPreset);
    }
    if (this.state.mode !== prevMode && this.state.mode === 'seated') {
      this.flyToPreset('front');
    }
  }

  public resetCamera(): void {
    this.state.cameraPreset = 'front';
    this.flyToPreset('front');
  }

  public flyToPreset(preset: CameraPreset): void {
    const cfg = CAMERA_PRESETS[preset];
    this.cameraGoalPos = new THREE.Vector3(...cfg.pos);
    this.cameraGoalTarget = new THREE.Vector3(...cfg.target);
  }

  private applyStageTheme(stage: StageTheme, immediate: boolean): void {
    const palette = STAGE_PALETTES[stage];
    const isTransparent = stage === 'transparent';

    this.scene.fog = null;

    if (isTransparent) {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
    } else {
      const bgCol = new THREE.Color(palette.bg ?? 0x0b0c0f);
      this.scene.background = bgCol;
      this.renderer.setClearColor(bgCol, 1);
    }

    // Floating soft drop shadow stays visible on transparent AND solid themes (zero floor plane!)
    this.contactShadow.visible = true;
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity =
      palette.shadowOpacity;
    if (this.shadowCatcher) {
      this.shadowCatcher.visible = true;
      (this.shadowCatcher.material as THREE.ShadowMaterial).opacity =
        palette.castShadowOpacity;
    }

    const isLight = stage === 'alabaster';
    for (const g of this.glints) {
      g.sprite.material.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    }
    this.syncPlaqueGlowBlending(stage);

    this.rimLight.color.setHex(palette.ambientRim);
    if (immediate) {
      this.materials.daikinWordmarkFace.color.setHex(palette.wordmarkColor);
      this.materials.daikinWordmarkBevel.color.setHex(palette.wordmarkBevelColor);
      this.materials.daikinTriLight.color.setHex(palette.triLightColor);
    }
  }

  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
  };

  private handleControlStart = (): void => {
    this.userIsOrbiting = true;
    this.cameraGoalPos = null;
    this.cameraGoalTarget = null;
  };

  private handleControlEnd = (): void => {
    this.userIsOrbiting = false;
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextStatusChange?.(true);
  };

  private handleContextRestored = (): void => {
    this.onContextStatusChange?.(false);
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const dt = Math.min(rawDelta, 0.05);
    const motionScale = this.prefersReducedMotion ? 0.25 : 1;

    if (this.state.isPlaying) {
      this.elapsed += dt * motionScale;
    }

    // 1. Update luxury gold shader uniforms (gentle mane wave + slow subtle champagne sheen sweep)
    this.goldUniforms.uTime.value = this.elapsed;
    this.currentManeStrength = THREE.MathUtils.damp(
      this.currentManeStrength,
      this.state.maneMotion ? 1.0 : 0.0,
      5.0,
      dt,
    );
    this.goldUniforms.uManeStrength.value = this.currentManeStrength;

    // Slow, unhurried champagne sheen gliding across the gold every ~7.5 seconds
    const cycle = (this.elapsed * 0.135) % 1.0;
    const sheenPos = -5.2 + cycle * 10.6;
    this.goldUniforms.uSheenPos.value = sheenPos;

    // 2. Adapt Daikin wordmark & triangle light facet smoothly for light/dark stage themes
    const activePalette = STAGE_PALETTES[this.state.stage];
    const colorAlpha = 1 - Math.exp(-6 * dt);
    _colorA.setHex(activePalette.wordmarkColor);
    this.materials.daikinWordmarkFace.color.lerp(_colorA, colorAlpha);
    _colorA.setHex(activePalette.wordmarkBevelColor);
    this.materials.daikinWordmarkBevel.color.lerp(_colorA, colorAlpha);
    _colorB.setHex(activePalette.triLightColor);
    this.materials.daikinTriLight.color.lerp(_colorB, colorAlpha);

    // 3. Smooth pointer parallax damping
    this.smoothPointerX = THREE.MathUtils.damp(this.smoothPointerX, this.pointerX, 4.0, dt);
    this.smoothPointerY = THREE.MathUtils.damp(this.smoothPointerY, this.pointerY, 4.0, dt);

    // 4. CORE CHOREOGRAPHY:
    // Default 'seated': Lion sits planted directly on the horizontal gold bar, turning smoothly
    // left-and-right with regal dignity while the base stays 100% steady in 3D!
    // Optional 'lionFloat': Lion gently hovers above the gold line while turning left-and-right.
    const targetLionY =
      this.state.mode === 'lionFloat'
        ? LION_SEATED_Y + 0.16 + Math.sin(this.elapsed * 1.35) * 0.095
        : LION_SEATED_Y;

    this.lionGroup.position.y = THREE.MathUtils.damp(
      this.lionGroup.position.y,
      targetLionY,
      5.2,
      dt,
    );

    const lionTargetRotY =
      Math.sin(this.elapsed * 0.72) * 0.24 +
      (this.userIsOrbiting ? 0 : this.smoothPointerX * 0.12);
    const lionTargetRotX =
      this.state.mode === 'lionFloat'
        ? Math.cos(this.elapsed * 0.62) * 0.035 +
          (this.userIsOrbiting ? 0 : -this.smoothPointerY * 0.05)
        : Math.cos(this.elapsed * 0.55) * 0.02 +
          (this.userIsOrbiting ? 0 : -this.smoothPointerY * 0.035);
    const lionTargetRotZ =
      this.state.mode === 'lionFloat' ? Math.sin(this.elapsed * 0.68) * 0.018 : 0;

    this.lionGroup.rotation.y = THREE.MathUtils.damp(
      this.lionGroup.rotation.y,
      lionTargetRotY,
      4.2,
      dt,
    );
    this.lionGroup.rotation.x = THREE.MathUtils.damp(
      this.lionGroup.rotation.x,
      lionTargetRotX,
      4.2,
      dt,
    );
    this.lionGroup.rotation.z = THREE.MathUtils.damp(
      this.lionGroup.rotation.z,
      lionTargetRotZ,
      4.2,
      dt,
    );

    // Whole emblem rotates ONLY in 360° Showcase mode; remains completely steady otherwise
    if (this.state.mode === 'turntable') {
      if (this.state.isPlaying) {
        this.emblemRoot.rotation.y += dt * 0.48 * motionScale;
      }
      this.emblemRoot.rotation.x = THREE.MathUtils.damp(
        this.emblemRoot.rotation.x,
        0.025,
        4,
        dt,
      );
    } else {
      this.emblemRoot.rotation.y = THREE.MathUtils.damp(
        this.emblemRoot.rotation.y,
        0,
        4.5,
        dt,
      );
      this.emblemRoot.rotation.x = THREE.MathUtils.damp(
        this.emblemRoot.rotation.x,
        0,
        4.5,
        dt,
      );
    }

    // 5. Whisper-subtle glints fading in softly only as the light sweeps past
    this.currentGlintStrength = THREE.MathUtils.damp(
      this.currentGlintStrength,
      this.state.glintsEnabled ? 1.0 : 0.0,
      6.0,
      dt,
    );
    const showGlints = this.currentGlintStrength > 0.01;
    for (const g of this.glints) {
      g.sprite.visible = showGlints;
      if (!showGlints) continue;
      const organic = Math.pow(
        Math.max(0, Math.sin(this.elapsed * g.speed + g.phase)),
        12,
      );
      const sweepBoost = Math.exp(-Math.pow((g.diagKey - sheenPos) * 2.2, 2)) * 0.72;
      const intensity = Math.min(1, organic * 0.45 + sweepBoost) * this.currentGlintStrength;

      g.sprite.material.opacity = intensity * 0.52;
      const scale = g.baseScale * (0.6 + intensity * 0.6);
      g.sprite.scale.set(scale, scale, 1);
      g.sprite.material.rotation = this.elapsed * 0.15 + g.phase;
    }

    // 6. Gentle warm golden glow pulse on the Official Gold Partner pill synced with the sheen sweep
    if (this.plaqueHandle) {
      const breathe = 0.5 + 0.5 * Math.sin(this.elapsed * 1.15);
      // Center of the pill sits around diagKey = 0 * 0.72 + (-2.207) * 0.58 ≈ -1.28
      const sweepPulse = Math.exp(-Math.pow((sheenPos - -1.28) * 0.55, 2));
      const glowFactor = breathe * 0.45 + sweepPulse * 0.55;
      const isLightStage = this.state.stage === 'alabaster';

      this.plaqueHandle.faceMat.emissiveIntensity = 0.17 + glowFactor * 0.16;
      this.plaqueHandle.bevelMat.emissiveIntensity = 0.12 + glowFactor * 0.14;
      this.plaqueHandle.haloMat.opacity = isLightStage
        ? 0.14 + glowFactor * 0.1
        : 0.24 + glowFactor * 0.2;
    }

    // 7. Slow subtle studio softbox reflection glide
    if (this.sheenLight) {
      const sweepX = Math.sin(this.elapsed * 0.36) * 5.2;
      this.sheenLight.position.set(sweepX, 2.0, 5.8);
      this.sheenLight.lookAt(sweepX * 0.14, 0.35, 0);
    }

    // 7. Smooth camera preset transitions
    if (this.cameraGoalPos && this.cameraGoalTarget) {
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.cameraGoalPos.x,
        4.5,
        dt,
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.cameraGoalPos.y,
        4.5,
        dt,
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.cameraGoalPos.z,
        4.5,
        dt,
      );
      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.cameraGoalTarget.x,
        4.5,
        dt,
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.cameraGoalTarget.y,
        4.5,
        dt,
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.cameraGoalTarget.z,
        4.5,
        dt,
      );
      _vecB.copy(this.camera.position).sub(this.cameraGoalPos);
      if (_vecB.lengthSq() < 0.001) {
        this.cameraGoalPos = null;
        this.cameraGoalTarget = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('pointermove', this.handlePointerMove);
    this.controls.removeEventListener('start', this.handleControlStart);
    this.controls.removeEventListener('end', this.handleControlEnd);
    this.controls.dispose();

    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLost,
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );
    this.resizeObserver?.disconnect();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        if ('geometry' in obj && obj.geometry) {
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });

    this.disposableTextures.forEach((t) => t.dispose());
    this.envTexture?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
