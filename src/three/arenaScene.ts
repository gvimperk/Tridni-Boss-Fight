import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AttackShot, BossId, BossVisualCommand } from '../types/game';
import { buildBossModel, type BossAnimMood, type BossRig } from './bossModels';
import {
  createArenaFloorTexture,
  createContactShadowTexture,
  createOutlineMaterial,
  createOutlinedMesh,
  createToonGradientMap,
} from './toonMaterials';

export interface FloatingDamageEvent {
  id: number;
  xPercent: number;
  yPercent: number;
  text: string;
  subtext?: string;
  color: string;
  isSuper?: boolean;
}

interface ActiveProjectile {
  active: boolean;
  start: THREE.Vector3;
  control: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  duration: number;
  delay: number;
  color: THREE.Color;
  damage: number;
  playerName: string;
  isSuper: boolean;
}

interface PooledParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  color: THREE.Color;
}

// Pre-alokované pracovní objekty mimo render smyčku (zero-GC)
const _vec3 = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _color = new THREE.Color();

/** Detekce softwarového WebGL (SwiftShader/llvmpipe) pro plynulý běh bez zasekávání. */
const detectSoftwareWebGL = (): boolean => {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
};

export interface ArenaController {
  setBoss: (bossId: BossId) => void;
  setDefeated: (defeated: boolean) => void;
  triggerCommand: (cmd: BossVisualCommand) => void;
  dispose: () => void;
}

/**
 * Inicializuje plovoucí 3D Cartoon arénu v zadaném DOM kontejneru.
 * Používá se výhradně na obrazovce učitele (projektor/tabule).
 */
export const createArenaScene = (params: {
  container: HTMLElement;
  initialBossId: BossId;
  onFloatingDamage?: (ev: FloatingDamageEvent) => void;
  onBossHitAudio?: (heavy: boolean) => void;
  onWebGLFailed?: () => void;
}): ArenaController => {
  const { container, initialBossId, onFloatingDamage, onBossHitAudio, onWebGLFailed } = params;
  const isSoftwareGl = detectSoftwareWebGL();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    onWebGLFailed?.();
    return {
      setBoss: () => {},
      setDefeated: () => {},
      triggerCommand: () => {},
      dispose: () => {},
    };
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x131730);
  scene.fog = new THREE.FogExp2(0x131730, 0.026);

  // Studio environment pro odlesky na brnění a prstencích
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTexture;
  pmrem.dispose();

  const width = Math.max(320, container.clientWidth);
  const height = Math.max(240, container.clientHeight);
  const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
  const baseCameraPos = new THREE.Vector3(0, 4.15, 11.2);
  const baseLookAt = new THREE.Vector3(0, 2.55, 0);
  camera.position.copy(baseCameraPos);
  camera.lookAt(baseLookAt);
  renderer.setSize(width, height, false);

  // 3-bodové osvětlení (teplé klíčové + chladná hemisféra + výrazný komiksový rim-light)
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.1);
  keyLight.position.set(6, 11, 8);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.camera.left = -8;
  keyLight.shadow.camera.right = 8;
  keyLight.shadow.camera.top = 8;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x22d3ee, 1.65);
  rimLight.position.set(-7, 6, -8);
  scene.add(rimLight);

  const accentRimLight = new THREE.PointLight(0xd946ef, 3.2, 22);
  accentRimLight.position.set(5.5, 4.2, -4.5);
  scene.add(accentRimLight);

  // Sdílené cel-shaded materiály
  const gradientMap = createToonGradientMap();
  const outlineMat = createOutlineMaterial(0x090b14);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const floorTex = createArenaFloorTexture(maxAniso);
  const shadowTex = createContactShadowTexture();

  // Plovoucí 3D aréna (osmiúhelníková plošina se zkosenou skálou zespodu)
  const arenaGroup = new THREE.Group();
  scene.add(arenaGroup);

  const topDeckGeo = new THREE.CylinderGeometry(5.6, 5.9, 0.55, 8);
  const topDeckMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: floorTex,
    gradientMap,
  });
  const topDeck = createOutlinedMesh(topDeckGeo, topDeckMat, outlineMat, 1.022);
  topDeck.position.y = -0.28;
  arenaGroup.add(topDeck);

  // Zářící okrajový prstenec arény
  const rimTorusGeo = new THREE.TorusGeometry(5.72, 0.1, 8, 8);
  rimTorusGeo.rotateX(Math.PI / 2);
  rimTorusGeo.rotateY(Math.PI / 8);
  const rimRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const rimRing = new THREE.Mesh(rimTorusGeo, rimRingMat);
  rimRing.position.y = 0.03;
  arenaGroup.add(rimRing);

  // Zkosené krystalické podloží plovoucího ostrova
  const underRockGeo = new THREE.ConeGeometry(5.45, 3.2, 8);
  underRockGeo.rotateX(Math.PI);
  const underRockMat = new THREE.MeshToonMaterial({
    color: 0x1e293b,
    gradientMap,
  });
  const underRock = createOutlinedMesh(underRockGeo, underRockMat, outlineMat, 1.03);
  underRock.position.y = -2.15;
  arenaGroup.add(underRock);

  // Kontaktní stín pod Bossem
  const contactShadowGeo = new THREE.CircleGeometry(2.3, 24);
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.75,
  });
  const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadow.position.y = 0.025;
  arenaGroup.add(contactShadow);

  // Plovoucí energetické krystaly rozmístěné po zadním a bočním obvodu arény (nikdy nebrání výhledu zepředu)
  const crystalGeo = new THREE.OctahedronGeometry(0.52, 0);
  crystalGeo.scale(0.6, 1.5, 0.6);
  const crystalMat = new THREE.MeshToonMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.55,
    gradientMap,
  });
  const crystals: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
  const crystalPlacements: [number, number, number, number][] = [
    [-7.4, 2.2, -1.2, 0.95],
    [-5.8, 3.3, -4.6, 1.1],
    [-2.4, 4.1, -6.2, 0.85],
    [2.4, 4.0, -6.2, 0.9],
    [5.8, 3.2, -4.6, 1.1],
    [7.4, 2.1, -1.2, 0.95],
  ];
  crystalPlacements.forEach(([cx, cy, cz, sc], i) => {
    const crystal = createOutlinedMesh(crystalGeo, crystalMat, outlineMat, 1.09);
    crystal.position.set(cx, cy, cz);
    crystal.scale.setScalar(sc);
    arenaGroup.add(crystal);
    crystals.push({ mesh: crystal, baseY: cy, phase: i * 1.15 });
  });

  // Komiksové hvězdy / plovoucí datové bloky v pozadí (InstancedMesh)
  const bgStarCount = 48;
  const bgStarGeo = new THREE.OctahedronGeometry(0.14, 0);
  const bgStarMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bgStars = new THREE.InstancedMesh(bgStarGeo, bgStarMat, bgStarCount);
  bgStars.frustumCulled = false;
  const starPalette = [0x38bdf8, 0xfacc15, 0xd946ef, 0x86efac];
  for (let i = 0; i < bgStarCount; i++) {
    const a = (i / bgStarCount) * Math.PI * 2;
    const r = 13 + (i % 7) * 2.4;
    const y = -2 + ((i * 7) % 14);
    _mat4.makeTranslation(Math.cos(a) * r, y, -7 - (i % 6) * 2.8);
    bgStars.setMatrixAt(i, _mat4);
    bgStars.setColorAt(i, _color.setHex(starPalette[i % starPalette.length]));
  }
  bgStars.instanceMatrix.needsUpdate = true;
  if (bgStars.instanceColor) bgStars.instanceColor.needsUpdate = true;
  scene.add(bgStars);

  // Zlatý paprsek pro „SUPERÚTOK TŘÍDY!“
  const beamGeo = new THREE.CylinderGeometry(0.55, 0.95, 11.5, 14, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const superBeam = new THREE.Mesh(beamGeo, beamMat);
  superBeam.position.set(0, 2.2, 5.2);
  superBeam.visible = false;
  scene.add(superBeam);

  // Energetická rázová vlna protiútoku Bosse
  const counterRingGeo = new THREE.TorusGeometry(1.2, 0.16, 10, 24);
  const counterRingMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0,
  });
  const counterWave = new THREE.Mesh(counterRingGeo, counterRingMat);
  counterWave.position.set(0, 2.5, 1.2);
  counterWave.visible = false;
  scene.add(counterWave);

  // Pool projektilů žáků (InstancedMesh)
  const MAX_PROJECTILES = 36;
  const projGeo = new THREE.IcosahedronGeometry(0.26, 1);
  const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const projMesh = new THREE.InstancedMesh(projGeo, projMat, MAX_PROJECTILES);
  projMesh.frustumCulled = false;
  scene.add(projMesh);

  const projectiles: ActiveProjectile[] = Array.from({ length: MAX_PROJECTILES }, () => ({
    active: false,
    start: new THREE.Vector3(),
    control: new THREE.Vector3(),
    end: new THREE.Vector3(),
    progress: 0,
    duration: 0.65,
    delay: 0,
    color: new THREE.Color(0x38bdf8),
    damage: 100,
    playerName: '',
    isSuper: false,
  }));

  // Pool jisker a 3D konfet (InstancedMesh)
  const MAX_PARTICLES = 180;
  const partGeo = new THREE.BoxGeometry(0.22, 0.22, 0.08);
  const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const partMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
  partMesh.frustumCulled = false;
  scene.add(partMesh);

  const particles: PooledParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    rot: new THREE.Euler(),
    rotVel: new THREE.Vector3(),
    life: 0,
    maxLife: 1,
    scale: 1,
    gravity: 6,
    color: new THREE.Color(0xffffff),
  }));
  let nextParticleCursor = 0;

  const spawnBurst = (
    origin: THREE.Vector3,
    count: number,
    palette: number[],
    isConfetti = false
  ) => {
    for (let i = 0; i < count; i++) {
      const p = particles[nextParticleCursor];
      nextParticleCursor = (nextParticleCursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.pos.copy(origin);
      const speed = isConfetti ? 4.5 + Math.random() * 6.5 : 3.2 + Math.random() * 5.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = isConfetti ? Math.random() * 1.15 : Math.random() * Math.PI;
      p.vel.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        (isConfetti ? 3.5 : 1.0) + Math.cos(phi) * speed,
        Math.sin(phi) * Math.sin(theta) * speed
      );
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.rotVel.set(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12
      );
      p.life = 0;
      p.maxLife = isConfetti ? 2.6 + Math.random() * 1.4 : 0.55 + Math.random() * 0.4;
      p.scale = isConfetti ? 0.9 + Math.random() * 0.9 : 0.7 + Math.random() * 0.7;
      p.gravity = isConfetti ? 5.2 : 9.5;
      p.color.setHex(palette[i % palette.length]);
    }
  };

  // Aktuální Boss v aréně
  const bossContainer = new THREE.Group();
  scene.add(bossContainer);

  let currentBossId: BossId = initialBossId;
  let bossRig: BossRig = buildBossModel(currentBossId, gradientMap, outlineMat, maxAniso);
  bossContainer.add(bossRig.root);

  const applyBossThemeLights = (id: BossId) => {
    if (id === 'malware-drak') {
      crystalMat.color.setHex(0x22d3ee);
      crystalMat.emissive.setHex(0x0891b2);
      rimRingMat.color.setHex(0x22d3ee);
      accentRimLight.color.setHex(0xd946ef);
    } else if (id === 'brute-force-titan') {
      crystalMat.color.setHex(0xf97316);
      crystalMat.emissive.setHex(0xc2410c);
      rimRingMat.color.setHex(0xf97316);
      accentRimLight.color.setHex(0x38bdf8);
    } else {
      crystalMat.color.setHex(0x84cc16);
      crystalMat.emissive.setHex(0x4d7c0f);
      rimRingMat.color.setHex(0xa3e635);
      accentRimLight.color.setHex(0xd946ef);
    }
  };
  applyBossThemeLights(currentBossId);

  // Herní vizuální časovače a stav
  let defeated = false;
  let hitFlashTimer = 0;
  let hitstopTimer = 0;
  let hurtMoodTimer = 0;
  let attackMoodTimer = 0;
  let superBeamTimer = 0;
  let counterWaveTimer = 0;
  let recoilZ = 0;
  let cameraTrauma = 0;
  let floatEventId = 1;

  const projectBossHitToScreen = (worldOffsetX: number, worldOffsetY: number) => {
    _projVec.set(worldOffsetX, 2.75 + worldOffsetY, 0.8);
    _projVec.project(camera);
    if (_projVec.z < -1 || _projVec.z > 1) {
      return { xPercent: 50, yPercent: 38 };
    }
    return {
      xPercent: Math.max(15, Math.min(85, (_projVec.x * 0.5 + 0.5) * 100)),
      yPercent: Math.max(16, Math.min(68, (-_projVec.y * 0.5 + 0.5) * 100)),
    };
  };

  const triggerHitFeedback = (
    damage: number,
    playerName: string,
    colorHex: string,
    isSuper: boolean
  ) => {
    hitFlashTimer = 0.085;
    hitstopTimer = isSuper ? 0.06 : 0.03;
    hurtMoodTimer = 0.55;
    recoilZ = Math.min(1.4, recoilZ + (isSuper ? 0.7 : 0.35));
    cameraTrauma = Math.min(1, cameraTrauma + (isSuper ? 0.55 : 0.28));
    onBossHitAudio?.(isSuper);

    _vec3.set((Math.random() - 0.5) * 1.4, 2.5 + (Math.random() - 0.5) * 0.9, 0.8);
    spawnBurst(
      _vec3,
      isSuper ? 26 : 12,
      isSuper ? [0xfacc15, 0xfde047, 0xffffff, 0xf97316] : [0x38bdf8, 0xfacc15, 0xffffff]
    );

    if (onFloatingDamage) {
      const coords = projectBossHitToScreen(
        (Math.random() - 0.5) * 2.2,
        (Math.random() - 0.5) * 1.1
      );
      onFloatingDamage({
        id: floatEventId++,
        xPercent: coords.xPercent,
        yPercent: coords.yPercent,
        text: `-${damage}`,
        subtext: playerName,
        color: isSuper ? '#facc15' : colorHex,
        isSuper,
      });
    }
  };

  const launchShots = (shots: AttackShot[], isSuper: boolean) => {
    const capped = shots.slice(0, MAX_PROJECTILES);
    capped.forEach((shot, i) => {
      const slot = projectiles[i];
      const spreadX = capped.length <= 1 ? 0 : ((i / (capped.length - 1)) - 0.5) * 8.6;
      slot.active = true;
      slot.start.set(spreadX, -0.4, 8.8);
      slot.control.set(spreadX * 0.55, 2.2 + (i % 3) * 0.75, 4.2);
      slot.end.set((Math.random() - 0.5) * 1.2, 2.55 + (Math.random() - 0.5) * 0.9, 0.5);
      slot.progress = 0;
      slot.duration = 0.52;
      slot.delay = i * 0.08;
      slot.color.set(isSuper ? '#facc15' : shot.color);
      slot.damage = shot.damage;
      slot.playerName = shot.playerName;
      slot.isSuper = isSuper;
    });

    if (isSuper) {
      superBeamTimer = 1.45;
      cameraTrauma = 0.85;
    }
  };

  // Pre-warm shaderů na GPU (přeskakujeme na softwarovém WebGL)
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let disposed = false;
  let frameId = 0;
  let lastTimestamp = performance.now();
  let elapsed = 0;

  const afterDraw = (cb: () => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    } else {
      frameId = window.setTimeout(cb, 90);
    }
  };

  const renderLoop = () => {
    if (disposed) return;

    const now = performance.now();
    const rawDt = (now - lastTimestamp) / 1000;
    lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // Hitstop pozastaví simulaci Bosse na 30-60 ms pro úderný pocit ze zásahu
    let simDt = dt;
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      simDt = 0;
    } else {
      elapsed += dt;
    }

    // Krystaly kolem arény
    crystals.forEach((c) => {
      c.mesh.position.y = c.baseY + Math.sin(elapsed * 1.9 + c.phase) * 0.25;
      c.mesh.rotation.y = elapsed * 0.6 + c.phase;
    });

    // Stav nálady Bosse
    if (hurtMoodTimer > 0) hurtMoodTimer = Math.max(0, hurtMoodTimer - dt);
    if (attackMoodTimer > 0) attackMoodTimer = Math.max(0, attackMoodTimer - dt);

    let mood: BossAnimMood = 'idle';
    if (defeated) mood = 'defeated';
    else if (hurtMoodTimer > 0) mood = 'hurt';
    else if (attackMoodTimer > 0) mood = 'attack';

    // Bílý záblesk při zásahu Bosse
    if (hitFlashTimer > 0) {
      hitFlashTimer = Math.max(0, hitFlashTimer - dt);
      bossRig.hitMaterials.forEach((m) => {
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = 0.85;
      });
    } else {
      bossRig.hitMaterials.forEach((m) => {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      });
    }

    // Zpětný ráz Bosse při zásahu
    recoilZ = THREE.MathUtils.damp(recoilZ, 0, 8, dt);
    bossContainer.position.z = -recoilZ;
    bossRig.update(elapsed, simDt, mood);

    // Zlatý paprsek SUPERÚTOKU
    if (superBeamTimer > 0) {
      superBeamTimer = Math.max(0, superBeamTimer - dt);
      superBeam.visible = true;
      const intensity = Math.sin((superBeamTimer / 1.45) * Math.PI);
      beamMat.opacity = Math.min(0.88, intensity * 1.1);
      const pulseScale = 0.85 + Math.sin(elapsed * 32) * 0.22;
      superBeam.scale.set(pulseScale, pulseScale, 1);
      superBeam.rotation.z = elapsed * 6;
    } else {
      superBeam.visible = false;
    }

    // Protiútok Bosse na Štít třídy
    if (counterWaveTimer > 0) {
      counterWaveTimer = Math.max(0, counterWaveTimer - dt);
      counterWave.visible = true;
      const p = 1 - counterWaveTimer / 0.85;
      counterWave.position.z = 1.2 + p * 9.5;
      const sc = 0.8 + p * 3.4;
      counterWave.scale.setScalar(sc);
      counterRingMat.opacity = (1 - p) * 0.9;
    } else {
      counterWave.visible = false;
    }

    // Aktualizace letících projektilů žáků (kvadratická Bézierova křivka)
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = projectiles[i];
      if (!p.active) {
        _mat4.makeScale(0, 0, 0);
        projMesh.setMatrixAt(i, _mat4);
        continue;
      }
      if (p.delay > 0) {
        p.delay -= dt;
        _mat4.makeScale(0, 0, 0);
        projMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.progress += dt / p.duration;
      if (p.progress >= 1) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        projMesh.setMatrixAt(i, _mat4);
        triggerHitFeedback(p.damage, p.playerName, `#${p.color.getHexString()}`, p.isSuper);
        continue;
      }
      const t = p.progress;
      const omt = 1 - t;
      _vec3.set(
        omt * omt * p.start.x + 2 * omt * t * p.control.x + t * t * p.end.x,
        omt * omt * p.start.y + 2 * omt * t * p.control.y + t * t * p.end.y,
        omt * omt * p.start.z + 2 * omt * t * p.control.z + t * t * p.end.z
      );
      const sc = p.isSuper ? 1.45 : 1.05;
      _quat.setFromEuler(new THREE.Euler(elapsed * 8 + i, elapsed * 6, 0));
      _scaleVec.set(sc, sc, sc);
      _mat4.compose(_vec3, _quat, _scaleVec);
      projMesh.setMatrixAt(i, _mat4);
      projMesh.setColorAt(i, p.color);
    }
    projMesh.instanceMatrix.needsUpdate = true;
    if (projMesh.instanceColor) projMesh.instanceColor.needsUpdate = true;

    // Aktualizace jisker a 3D konfet
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const pt = particles[i];
      if (!pt.active) {
        _mat4.makeScale(0, 0, 0);
        partMesh.setMatrixAt(i, _mat4);
        continue;
      }
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        pt.active = false;
        _mat4.makeScale(0, 0, 0);
        partMesh.setMatrixAt(i, _mat4);
        continue;
      }
      pt.vel.y -= pt.gravity * dt;
      pt.pos.addScaledVector(pt.vel, dt);
      pt.rot.x += pt.rotVel.x * dt;
      pt.rot.y += pt.rotVel.y * dt;
      pt.rot.z += pt.rotVel.z * dt;
      const fade = 1 - pt.life / pt.maxLife;
      const s = pt.scale * fade;
      _quat.setFromEuler(pt.rot);
      _scaleVec.set(s, s, s);
      _mat4.compose(pt.pos, _quat, _scaleVec);
      partMesh.setMatrixAt(i, _mat4);
      partMesh.setColorAt(i, pt.color);
    }
    partMesh.instanceMatrix.needsUpdate = true;
    if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;

    // Třes kamery (decaying trauma * trauma) + jemné filmové pohupování
    cameraTrauma = Math.max(0, cameraTrauma - dt * 1.9);
    const shake = cameraTrauma * cameraTrauma;
    camera.position.set(
      baseCameraPos.x + Math.sin(elapsed * 0.45) * 0.45 + (Math.random() - 0.5) * 0.7 * shake,
      baseCameraPos.y + Math.cos(elapsed * 0.35) * 0.14 + (Math.random() - 0.5) * 0.5 * shake,
      baseCameraPos.z
    );
    camera.lookAt(baseLookAt);

    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(renderLoop);
    } else {
      frameId = requestAnimationFrame(renderLoop);
    }
  };

  renderLoop();

  // ResizeObserver pro plynulé přizpůsobení projektoru a oknu
  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const w = Math.max(320, container.clientWidth);
    const h = Math.max(240, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });
  resizeObserver.observe(container);

  const handleContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

  return {
    setBoss: (bossId: BossId) => {
      if (bossId === currentBossId) return;
      currentBossId = bossId;
      bossContainer.remove(bossRig.root);
      bossRig.dispose();
      bossRig = buildBossModel(bossId, gradientMap, outlineMat, maxAniso);
      bossContainer.add(bossRig.root);
      applyBossThemeLights(bossId);
    },
    setDefeated: (isDefeated: boolean) => {
      defeated = isDefeated;
    },
    triggerCommand: (cmd: BossVisualCommand) => {
      if (cmd.type === 'shots' || cmd.type === 'super-attack') {
        launchShots(cmd.shots ?? [], cmd.type === 'super-attack');
      } else if (cmd.type === 'counter-attack') {
        attackMoodTimer = 0.95;
        counterWaveTimer = 0.85;
        cameraTrauma = Math.min(1, cameraTrauma + 0.5);
      } else if (cmd.type === 'victory') {
        defeated = true;
        cameraTrauma = 0.9;
        _vec3.set(0, 2.8, 0);
        spawnBurst(
          _vec3,
          140,
          [0xfacc15, 0x38bdf8, 0xec4899, 0x22c55e, 0xf97316, 0xa855f7],
          true
        );
      }
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      bossRig.dispose();
      gradientMap.dispose();
      outlineMat.dispose();
      floorTex.dispose();
      shadowTex.dispose();
      envTexture.dispose();
      topDeckGeo.dispose();
      topDeckMat.dispose();
      rimTorusGeo.dispose();
      rimRingMat.dispose();
      underRockGeo.dispose();
      underRockMat.dispose();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      crystalGeo.dispose();
      crystalMat.dispose();
      bgStarGeo.dispose();
      bgStarMat.dispose();
      beamGeo.dispose();
      beamMat.dispose();
      counterRingGeo.dispose();
      counterRingMat.dispose();
      projGeo.dispose();
      projMat.dispose();
      partGeo.dispose();
      partMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
};
