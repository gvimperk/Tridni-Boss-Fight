import * as THREE from 'three';
import type { BossId } from '../types/game';
import {
  createDragonScaleTexture,
  createKrakenBioTexture,
  createOutlinedMesh,
  createTitanArmorTexture,
  drawTitanVisorCanvas,
  type TitanFaceMood,
} from './toonMaterials';

export type BossAnimMood = 'idle' | 'hurt' | 'attack' | 'defeated';

export interface BossRig {
  root: THREE.Group;
  hitMaterials: THREE.MeshToonMaterial[];
  update: (time: number, dt: number, mood: BossAnimMood) => void;
  dispose: () => void;
}

/**
 * Sestaví vybraného 3D Cartoon Bosse z bohaté vícedílné procedurální geometrie
 * s 4stupňovým cel-shadingem, komiksovými obrysy a vlastními animacemi.
 */
export const buildBossModel = (
  bossId: BossId,
  gradientMap: THREE.DataTexture,
  outlineMaterial: THREE.MeshBasicMaterial,
  maxAnisotropy = 4
): BossRig => {
  if (bossId === 'malware-drak') {
    return buildMalwareDragon(gradientMap, outlineMaterial, maxAnisotropy);
  }
  if (bossId === 'brute-force-titan') {
    return buildBruteForceTitan(gradientMap, outlineMaterial, maxAnisotropy);
  }
  return buildRansomKraken(gradientMap, outlineMaterial, maxAnisotropy);
};

// ============================================================================
// 1) MALWARE DRAK — Fialovo-tyrkysový kybernetický drak
// ============================================================================
const buildMalwareDragon = (
  gradientMap: THREE.DataTexture,
  outlineMat: THREE.MeshBasicMaterial,
  maxAnisotropy: number
): BossRig => {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const scaleTex = createDragonScaleTexture(maxAnisotropy);
  const disposables: { dispose: () => void }[] = [scaleTex];

  const primaryMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: scaleTex,
    gradientMap,
  });
  const deepPurpleMat = new THREE.MeshToonMaterial({
    color: 0x5b21b6,
    gradientMap,
  });
  const bellyMat = new THREE.MeshToonMaterial({
    color: 0x22d3ee,
    gradientMap,
  });
  const hornMat = new THREE.MeshToonMaterial({
    color: 0xfacc15,
    gradientMap,
  });
  const wingMembraneMat = new THREE.MeshToonMaterial({
    color: 0x06b6d4,
    gradientMap,
    side: THREE.DoubleSide,
  });
  const coreMat = new THREE.MeshToonMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.9,
    gradientMap,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090b14 });

  const hitMaterials = [primaryMat, deepPurpleMat, bellyMat, wingMembraneMat, hornMat];
  disposables.push(
    primaryMat,
    deepPurpleMat,
    bellyMat,
    hornMat,
    wingMembraneMat,
    coreMat,
    eyeMat,
    pupilMat
  );

  // Hrudník a trup
  const torsoGeo = new THREE.DodecahedronGeometry(1.15, 1);
  torsoGeo.scale(0.95, 1.15, 1.05);
  disposables.push(torsoGeo);
  const torso = createOutlinedMesh(torsoGeo, primaryMat, outlineMat, 1.05);
  torso.position.set(0, 2.3, 0);
  bodyPivot.add(torso);

  // Tyrkysové břišní pláty
  const plateGeo = new THREE.BoxGeometry(0.95, 0.3, 0.35);
  disposables.push(plateGeo);
  for (let i = 0; i < 3; i++) {
    const plate = createOutlinedMesh(plateGeo, bellyMat, outlineMat, 1.07);
    plate.position.set(0, 1.7 + i * 0.35, 0.95 - i * 0.06);
    plate.rotation.x = -0.18;
    bodyPivot.add(plate);
  }

  // Zářící energetické jádro na hrudi
  const coreGeo = new THREE.OctahedronGeometry(0.34, 0);
  disposables.push(coreGeo);
  const chestCore = createOutlinedMesh(coreGeo, coreMat, outlineMat, 1.12);
  chestCore.position.set(0, 2.48, 1.12);
  bodyPivot.add(chestCore);

  const coreRingGeo = new THREE.TorusGeometry(0.46, 0.055, 8, 24);
  disposables.push(coreRingGeo);
  const coreRing = new THREE.Mesh(coreRingGeo, hornMat);
  coreRing.position.copy(chestCore.position);
  bodyPivot.add(coreRing);

  // Krk a hlava draka
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 3.8, 0.42);
  bodyPivot.add(headGroup);

  const neckGeo = new THREE.CylinderGeometry(0.4, 0.58, 0.9, 10);
  disposables.push(neckGeo);
  const neck = createOutlinedMesh(neckGeo, deepPurpleMat, outlineMat, 1.07);
  neck.position.set(0, -0.45, -0.15);
  neck.rotation.x = 0.22;
  headGroup.add(neck);

  const skullGeo = new THREE.BoxGeometry(1.16, 0.86, 1.0);
  disposables.push(skullGeo);
  const skull = createOutlinedMesh(skullGeo, primaryMat, outlineMat, 1.06);
  headGroup.add(skull);

  // Tlama a pohyblivá čelist (posazené níže pro perfektní čitelnost očí)
  const snoutGeo = new THREE.BoxGeometry(0.7, 0.34, 0.78);
  disposables.push(snoutGeo);
  const snout = createOutlinedMesh(snoutGeo, deepPurpleMat, outlineMat, 1.06);
  snout.position.set(0, -0.16, 0.74);
  headGroup.add(snout);

  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.38, 0.22);
  headGroup.add(jawGroup);
  const jawGeo = new THREE.BoxGeometry(0.62, 0.2, 0.75);
  disposables.push(jawGeo);
  const jaw = createOutlinedMesh(jawGeo, bellyMat, outlineMat, 1.08);
  jaw.position.set(0, 0, 0.44);
  jawGroup.add(jaw);

  // Komiksové tesáky
  const fangGeo = new THREE.ConeGeometry(0.075, 0.22, 6);
  disposables.push(fangGeo);
  [-0.22, 0.22].forEach((x) => {
    const fang = new THREE.Mesh(fangGeo, eyeMat);
    fang.position.set(x, -0.3, 1.02);
    fang.rotation.x = Math.PI;
    headGroup.add(fang);
  });

  // Rohy draka
  const hornGeo = new THREE.ConeGeometry(0.17, 1.05, 7);
  disposables.push(hornGeo);
  [-0.44, 0.44].forEach((x, idx) => {
    const horn = createOutlinedMesh(hornGeo, hornMat, outlineMat, 1.1);
    horn.position.set(x, 0.68, -0.2);
    horn.rotation.z = idx === 0 ? 0.36 : -0.36;
    horn.rotation.x = -0.4;
    headGroup.add(horn);
  });

  // Svítící výrazné oči, obočí a mrkající víčka
  const eyeGeo = new THREE.SphereGeometry(0.21, 10, 10);
  const pupilGeo = new THREE.SphereGeometry(0.1, 8, 8);
  const lidGeo = new THREE.BoxGeometry(0.46, 0.22, 0.26);
  const browGeo = new THREE.BoxGeometry(0.46, 0.11, 0.16);
  disposables.push(eyeGeo, pupilGeo, lidGeo, browGeo);

  const eyelids: THREE.Mesh[] = [];
  [-0.4, 0.4].forEach((x, idx) => {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(x, 0.22, 0.5);
    headGroup.add(eye);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(x, 0.22, 0.68);
    headGroup.add(pupil);

    const brow = createOutlinedMesh(browGeo, hornMat, outlineMat, 1.12);
    brow.position.set(x, 0.42, 0.56);
    brow.rotation.z = idx === 0 ? -0.22 : 0.22;
    headGroup.add(brow);

    const lid = new THREE.Mesh(lidGeo, deepPurpleMat);
    lid.position.set(x, 0.34, 0.55);
    lid.scale.y = 0.2;
    headGroup.add(lid);
    eyelids.push(lid);
  });

  // Mávající vícedílná křídla (levé a pravé)
  const wingStrutGeo = new THREE.BoxGeometry(1.75, 0.18, 0.18);
  const wingOuterGeo = new THREE.BoxGeometry(1.45, 0.14, 0.15);
  const wingMemShape = new THREE.Shape();
  wingMemShape.moveTo(0, 0);
  wingMemShape.lineTo(1.7, 0.45);
  wingMemShape.lineTo(2.75, -0.15);
  wingMemShape.lineTo(1.9, -1.25);
  wingMemShape.lineTo(0.85, -0.9);
  wingMemShape.lineTo(0, -1.25);
  wingMemShape.closePath();
  const wingMemGeo = new THREE.ExtrudeGeometry(wingMemShape, {
    depth: 0.06,
    bevelEnabled: false,
  });
  disposables.push(wingStrutGeo, wingOuterGeo, wingMemGeo);

  const createWing = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.95, 2.8, -0.2);

    const strut = createOutlinedMesh(wingStrutGeo, deepPurpleMat, outlineMat, 1.1);
    strut.position.set(side * 0.85, 0.22, 0);
    strut.rotation.z = side * 0.26;
    pivot.add(strut);

    const outer = createOutlinedMesh(wingOuterGeo, hornMat, outlineMat, 1.12);
    outer.position.set(side * 2.15, 0.16, 0);
    outer.rotation.z = side * -0.22;
    pivot.add(outer);

    const membrane = createOutlinedMesh(wingMemGeo, wingMembraneMat, outlineMat, 1.03);
    membrane.scale.x = side;
    membrane.position.set(0, 0, -0.03);
    pivot.add(membrane);

    return pivot;
  };

  const leftWing = createWing(-1);
  const rightWing = createWing(1);
  bodyPivot.add(leftWing, rightWing);

  // Šupinatý ocas ze 6 článků s tyrkysovými ostny
  const tailSegments: THREE.Group[] = [];
  const tailFinGeo = new THREE.ConeGeometry(0.12, 0.42, 5);
  disposables.push(tailFinGeo);

  for (let i = 0; i < 6; i++) {
    const segGroup = new THREE.Group();
    const radius = 0.46 - i * 0.055;
    const segGeo = new THREE.SphereGeometry(radius, 9, 8);
    disposables.push(segGeo);
    const segMesh = createOutlinedMesh(
      segGeo,
      i % 2 === 0 ? primaryMat : deepPurpleMat,
      outlineMat,
      1.08
    );
    segGroup.add(segMesh);

    const fin = createOutlinedMesh(tailFinGeo, bellyMat, outlineMat, 1.12);
    fin.position.set(0, radius + 0.12, 0);
    fin.rotation.x = -0.35;
    segGroup.add(fin);

    segGroup.position.set(0, 1.4 - i * 0.14, -0.95 - i * 0.56);
    bodyPivot.add(segGroup);
    tailSegments.push(segGroup);
  }

  // Pařáty
  const clawGeo = new THREE.ConeGeometry(0.18, 0.52, 6);
  disposables.push(clawGeo);
  [-0.75, 0.75].forEach((x) => {
    const arm = createOutlinedMesh(clawGeo, deepPurpleMat, outlineMat, 1.1);
    arm.position.set(x, 1.75, 0.78);
    arm.rotation.x = 1.25;
    bodyPivot.add(arm);
  });

  let blinkTimer = 2.6;

  return {
    root,
    hitMaterials,
    update: (time, dt, mood) => {
      // Levitace a dýchání
      const bobSpeed = mood === 'attack' ? 6.5 : 2.3;
      const bobAmp = mood === 'defeated' ? 0.04 : 0.22;
      bodyPivot.position.y = Math.sin(time * bobSpeed) * bobAmp;
      bodyPivot.rotation.y = Math.sin(time * 0.9) * 0.12;

      // Mávání křídly
      const flapSpeed = mood === 'attack' ? 9.0 : mood === 'hurt' ? 12.0 : 3.2;
      const flapAngle = Math.sin(time * flapSpeed) * (mood === 'defeated' ? 0.1 : 0.44);
      leftWing.rotation.y = -0.28 + flapAngle;
      leftWing.rotation.z = flapAngle * 0.4;
      rightWing.rotation.y = 0.28 - flapAngle;
      rightWing.rotation.z = -flapAngle * 0.4;

      // Rotace a pulzace hrudního jádra
      chestCore.rotation.y = time * 2.2;
      chestCore.rotation.x = time * 1.4;
      coreRing.rotation.z = -time * 1.8;
      const pulse = 1 + Math.sin(time * 5.2) * 0.1;
      chestCore.scale.setScalar(pulse);

      // Pohyb hlavy a tlamy
      headGroup.rotation.x = mood === 'attack' ? -0.22 : Math.sin(time * 2.3) * 0.08;
      jawGroup.rotation.x =
        mood === 'attack'
          ? 0.48 + Math.sin(time * 14) * 0.1
          : mood === 'hurt'
            ? 0.42
            : 0.08 + Math.max(0, Math.sin(time * 2.3)) * 0.08;

      // Mrkání víček
      blinkTimer -= dt;
      if (blinkTimer <= 0) blinkTimer = 3.1 + (time % 1.4);
      const isBlinking = blinkTimer < 0.14 || mood === 'hurt' || mood === 'defeated';
      const targetLidScale = isBlinking ? 1.15 : 0.18;
      eyelids.forEach((lid) => {
        lid.scale.y += (targetLidScale - lid.scale.y) * Math.min(1, dt * 18);
      });

      // Vlnění ocasu
      tailSegments.forEach((seg, idx) => {
        seg.position.x = Math.sin(time * 3.1 - idx * 0.65) * (0.14 + idx * 0.09);
      });

      if (mood === 'defeated') {
        bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, 0.55, 3, dt);
        bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, -1.1, 2.5, dt);
      } else {
        bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, 0, 6, dt);
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
};

// ============================================================================
// 2) BRUTE-FORCE TITAN — Oranžovo-ocelový obří robotický golem
// ============================================================================
const buildBruteForceTitan = (
  gradientMap: THREE.DataTexture,
  outlineMat: THREE.MeshBasicMaterial,
  maxAnisotropy: number
): BossRig => {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const armorTex = createTitanArmorTexture(maxAnisotropy);
  const visorCanvas = document.createElement('canvas');
  visorCanvas.width = 256;
  visorCanvas.height = 128;
  drawTitanVisorCanvas(visorCanvas, 'idle');
  const visorTex = new THREE.CanvasTexture(visorCanvas);
  visorTex.colorSpace = THREE.SRGBColorSpace;
  visorTex.anisotropy = maxAnisotropy;

  const disposables: { dispose: () => void }[] = [armorTex, visorTex];

  const orangeArmorMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: armorTex,
    gradientMap,
  });
  const steelMat = new THREE.MeshToonMaterial({
    color: 0x64748b,
    gradientMap,
  });
  const darkSteelMat = new THREE.MeshToonMaterial({
    color: 0x334155,
    gradientMap,
  });
  const reactorMat = new THREE.MeshToonMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.95,
    gradientMap,
  });
  const visorMat = new THREE.MeshBasicMaterial({ map: visorTex });

  const hitMaterials = [orangeArmorMat, steelMat, darkSteelMat];
  disposables.push(orangeArmorMat, steelMat, darkSteelMat, reactorMat, visorMat);

  // Mohutný hrudní trup
  const chestGeo = new THREE.BoxGeometry(2.1, 1.85, 1.35);
  disposables.push(chestGeo);
  const chest = createOutlinedMesh(chestGeo, orangeArmorMat, outlineMat, 1.045);
  chest.position.set(0, 2.55, 0);
  bodyPivot.add(chest);

  // Pas a nohy (ukotvené nad platformou v silovém poli)
  const pelvisGeo = new THREE.CylinderGeometry(0.78, 0.52, 0.72, 8);
  disposables.push(pelvisGeo);
  const pelvis = createOutlinedMesh(pelvisGeo, darkSteelMat, outlineMat, 1.06);
  pelvis.position.set(0, 1.25, 0);
  bodyPivot.add(pelvis);

  const thrusterGeo = new THREE.ConeGeometry(0.45, 0.65, 10);
  disposables.push(thrusterGeo);
  const thruster = new THREE.Mesh(thrusterGeo, reactorMat);
  thruster.position.set(0, 0.72, 0);
  thruster.rotation.x = Math.PI;
  bodyPivot.add(thruster);

  // Rotující reaktor na hrudi
  const reactorGroup = new THREE.Group();
  reactorGroup.position.set(0, 2.55, 0.72);
  bodyPivot.add(reactorGroup);

  const reactorCoreGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 16);
  reactorCoreGeo.rotateX(Math.PI / 2);
  const reactorRingGeo = new THREE.TorusGeometry(0.56, 0.09, 8, 24);
  const cogGeo = new THREE.BoxGeometry(0.18, 0.24, 0.14);
  disposables.push(reactorCoreGeo, reactorRingGeo, cogGeo);

  const reactorCore = createOutlinedMesh(reactorCoreGeo, reactorMat, outlineMat, 1.09);
  reactorGroup.add(reactorCore);

  const reactorGear = new THREE.Group();
  const ring = createOutlinedMesh(reactorRingGeo, steelMat, outlineMat, 1.08);
  reactorGear.add(ring);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const cog = createOutlinedMesh(cogGeo, darkSteelMat, outlineMat, 1.1);
    cog.position.set(Math.cos(angle) * 0.64, Math.sin(angle) * 0.64, 0);
    cog.rotation.z = angle;
    reactorGear.add(cog);
  }
  reactorGroup.add(reactorGear);

  // Masivní obrněná ramena
  const shoulderGeo = new THREE.BoxGeometry(1.15, 1.05, 1.28);
  const ventGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.55, 8);
  disposables.push(shoulderGeo, ventGeo);

  [-1.6, 1.6].forEach((x) => {
    const shoulder = createOutlinedMesh(shoulderGeo, steelMat, outlineMat, 1.055);
    shoulder.position.set(x, 3.25, 0);
    shoulder.rotation.z = x < 0 ? 0.14 : -0.14;
    bodyPivot.add(shoulder);

    const vent = createOutlinedMesh(ventGeo, darkSteelMat, outlineMat, 1.1);
    vent.position.set(x * 0.95, 3.92, -0.15);
    bodyPivot.add(vent);
  });

  // Hlava s LED hledím
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 3.95, 0.08);
  bodyPivot.add(headGroup);

  const helmetGeo = new THREE.BoxGeometry(1.38, 0.92, 1.1);
  const visorPlaneGeo = new THREE.PlaneGeometry(1.16, 0.56);
  const antennaGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.55, 6);
  const bulbGeo = new THREE.SphereGeometry(0.11, 8, 8);
  disposables.push(helmetGeo, visorPlaneGeo, antennaGeo, bulbGeo);

  const helmet = createOutlinedMesh(helmetGeo, darkSteelMat, outlineMat, 1.06);
  headGroup.add(helmet);

  const visorPlane = new THREE.Mesh(visorPlaneGeo, visorMat);
  visorPlane.position.set(0, 0.02, 0.58);
  headGroup.add(visorPlane);

  const antenna = createOutlinedMesh(antennaGeo, steelMat, outlineMat, 1.18);
  antenna.position.set(0.45, 0.68, 0);
  headGroup.add(antenna);

  const antennaBulb = new THREE.Mesh(bulbGeo, reactorMat);
  antennaBulb.position.set(0.45, 0.96, 0);
  headGroup.add(antennaBulb);

  // Vznášející se masivní robotické pěsti
  const fistBaseGeo = new THREE.BoxGeometry(0.92, 0.92, 0.95);
  const knuckleGeo = new THREE.BoxGeometry(0.98, 0.24, 0.26);
  disposables.push(fistBaseGeo, knuckleGeo);

  const buildFist = (side: -1 | 1): THREE.Group => {
    const fist = new THREE.Group();
    fist.position.set(side * 2.35, 1.9, 0.72);
    const block = createOutlinedMesh(fistBaseGeo, orangeArmorMat, outlineMat, 1.06);
    fist.add(block);
    const knuckle = createOutlinedMesh(knuckleGeo, reactorMat, outlineMat, 1.09);
    knuckle.position.set(0, -0.05, 0.46);
    fist.add(knuckle);
    return fist;
  };

  const leftFist = buildFist(-1);
  const rightFist = buildFist(1);
  bodyPivot.add(leftFist, rightFist);

  let currentVisorMood: TitanFaceMood = 'idle';
  let blinkTimer = 3.2;

  const setVisorMood = (nextMood: TitanFaceMood) => {
    if (nextMood === currentVisorMood) return;
    currentVisorMood = nextMood;
    drawTitanVisorCanvas(visorCanvas, nextMood);
    visorTex.needsUpdate = true;
  };

  return {
    root,
    hitMaterials,
    update: (time, dt, mood) => {
      // Těžkopádné robotické vznášení
      bodyPivot.position.y = Math.sin(time * 2.0) * 0.16;
      bodyPivot.rotation.y = Math.sin(time * 0.75) * 0.1;

      // Rotující reaktor
      reactorGear.rotation.z = time * (mood === 'attack' ? 6.5 : 1.9);
      thruster.scale.y = 0.85 + Math.sin(time * 16) * 0.2;

      // LED výraz očí
      blinkTimer -= dt;
      if (blinkTimer <= 0) blinkTimer = 3.4 + (time % 1.2);
      if (mood === 'idle') {
        setVisorMood(blinkTimer < 0.14 ? 'blink' : 'idle');
      } else {
        setVisorMood(mood);
      }

      // Levitující pěsti (při protiútoku prudký úder vpřed)
      const punchZ = mood === 'attack' ? 2.15 : 0.72;
      const fistWave = Math.sin(time * 2.8) * 0.24;
      leftFist.position.y = 1.9 + fistWave;
      rightFist.position.y = 1.9 - fistWave;
      leftFist.position.z = THREE.MathUtils.damp(
        leftFist.position.z,
        punchZ + (mood === 'attack' ? Math.sin(time * 14) * 0.35 : 0),
        9,
        dt
      );
      rightFist.position.z = THREE.MathUtils.damp(
        rightFist.position.z,
        punchZ - (mood === 'attack' ? Math.sin(time * 14) * 0.35 : 0),
        9,
        dt
      );
      leftFist.rotation.x = mood === 'attack' ? -0.35 : Math.sin(time * 2.2) * 0.12;
      rightFist.rotation.x = mood === 'attack' ? -0.35 : -Math.sin(time * 2.2) * 0.12;

      if (mood === 'defeated') {
        bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, 0.45, 3, dt);
        bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, -0.95, 2.5, dt);
      } else {
        bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, 0, 6, dt);
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
};

// ============================================================================
// 3) RANSOM-KRAKEN — Limetkovo-purpurový zmutovaný megavirus
// ============================================================================
const buildRansomKraken = (
  gradientMap: THREE.DataTexture,
  outlineMat: THREE.MeshBasicMaterial,
  maxAnisotropy: number
): BossRig => {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bioTex = createKrakenBioTexture(maxAnisotropy);
  const disposables: { dispose: () => void }[] = [bioTex];

  const limeMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: bioTex,
    gradientMap,
  });
  const purpleMat = new THREE.MeshToonMaterial({
    color: 0xc026d3,
    gradientMap,
  });
  const goldLockMat = new THREE.MeshToonMaterial({
    color: 0xfacc15,
    gradientMap,
  });
  const shackleMat = new THREE.MeshToonMaterial({
    color: 0xe2e8f0,
    gradientMap,
  });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090b14 });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0xd946ef });

  const hitMaterials = [limeMat, purpleMat, goldLockMat];
  disposables.push(
    limeMat,
    purpleMat,
    goldLockMat,
    shackleMat,
    eyeWhiteMat,
    pupilMat,
    irisMat
  );

  // Hlavní zmutované tělo megaviru
  const coreSphereGeo = new THREE.IcosahedronGeometry(1.38, 2);
  disposables.push(coreSphereGeo);
  const coreBody = createOutlinedMesh(coreSphereGeo, limeMat, outlineMat, 1.05);
  coreBody.position.set(0, 2.75, 0);
  bodyPivot.add(coreBody);

  // Pulzující virové ostny po obvodu
  const spikeGeo = new THREE.ConeGeometry(0.22, 0.72, 7);
  disposables.push(spikeGeo);
  const spikes: THREE.Group[] = [];
  const spikeDirs: [number, number, number][] = [
    [0, 1, 0],
    [0.85, 0.55, 0.2],
    [-0.85, 0.55, 0.2],
    [0.6, 0.7, -0.5],
    [-0.6, 0.7, -0.5],
    [0.95, -0.15, -0.3],
    [-0.95, -0.15, -0.3],
    [0, 0.45, -0.95],
  ];
  spikeDirs.forEach(([dx, dy, dz]) => {
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const spike = createOutlinedMesh(spikeGeo, purpleMat, outlineMat, 1.1);
    spike.position.copy(dir).multiplyScalar(1.42).add(new THREE.Vector3(0, 2.75, 0));
    spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    bodyPivot.add(spike);
    spikes.push(spike);
  });

  // Tři výrazné komiksové oči s pohyblivými zorničkami
  const eyeConfigs = [
    { pos: [0, 3.3, 1.24], r: 0.36 },
    { pos: [-0.62, 2.7, 1.18], r: 0.29 },
    { pos: [0.62, 2.7, 1.18], r: 0.29 },
  ];
  const pupils: THREE.Mesh[] = [];
  const eyeBalls: THREE.Group[] = [];
  eyeConfigs.forEach((cfg) => {
    const eg = new THREE.Group();
    eg.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);

    const whiteGeo = new THREE.SphereGeometry(cfg.r, 12, 12);
    const irisGeo = new THREE.SphereGeometry(cfg.r * 0.56, 10, 10);
    const pupGeo = new THREE.SphereGeometry(cfg.r * 0.34, 8, 8);
    disposables.push(whiteGeo, irisGeo, pupGeo);

    const whiteMesh = createOutlinedMesh(whiteGeo, eyeWhiteMat, outlineMat, 1.09);
    eg.add(whiteMesh);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(0, 0, cfg.r * 0.65);
    eg.add(iris);

    const pupil = new THREE.Mesh(pupGeo, pupilMat);
    pupil.position.set(0, 0, cfg.r * 0.88);
    eg.add(pupil);
    pupils.push(pupil);

    bodyPivot.add(eg);
    eyeBalls.push(eg);
  });

  // Rotující prstence se 3D šifrovacími zámky (padlocks)
  const lockRingA = new THREE.Group();
  lockRingA.position.set(0, 2.75, 0);
  const lockRingB = new THREE.Group();
  lockRingB.position.set(0, 2.75, 0);
  bodyPivot.add(lockRingA, lockRingB);

  const ringTorusGeo = new THREE.TorusGeometry(2.15, 0.06, 8, 36);
  const lockBodyGeo = new THREE.BoxGeometry(0.42, 0.38, 0.22);
  const lockShackleGeo = new THREE.TorusGeometry(0.14, 0.045, 6, 14, Math.PI);
  disposables.push(ringTorusGeo, lockBodyGeo, lockShackleGeo);

  const ringMeshA = new THREE.Mesh(ringTorusGeo, purpleMat);
  ringMeshA.rotation.x = Math.PI * 0.44;
  lockRingA.add(ringMeshA);

  const ringMeshB = new THREE.Mesh(ringTorusGeo, goldLockMat);
  ringMeshB.rotation.x = -Math.PI * 0.38;
  ringMeshB.rotation.y = 0.5;
  lockRingB.add(ringMeshB);

  // Zámky připevněné kolem rotujícího prstence A
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const padlock = new THREE.Group();
    const body = createOutlinedMesh(lockBodyGeo, goldLockMat, outlineMat, 1.12);
    const shackle = createOutlinedMesh(lockShackleGeo, shackleMat, outlineMat, 1.18);
    shackle.position.y = 0.2;
    padlock.add(body, shackle);
    padlock.position.set(Math.cos(angle) * 2.15, Math.sin(angle) * 0.35, Math.sin(angle) * 2.15);
    padlock.lookAt(0, 0, 0);
    lockRingA.add(padlock);
  }

  // 6 vlnících se vícedílných 3D chapadel
  interface TentacleChain {
    angle: number;
    segments: THREE.Group[];
  }
  const tentacles: TentacleChain[] = [];
  const tentacleCount = 6;
  for (let t = 0; t < tentacleCount; t++) {
    const angle = (t / tentacleCount) * Math.PI * 2 + 0.35;
    const segments: THREE.Group[] = [];
    for (let s = 0; s < 5; s++) {
      const r = 0.28 - s * 0.04;
      const segGeo = new THREE.SphereGeometry(r, 9, 8);
      disposables.push(segGeo);
      const seg = createOutlinedMesh(
        segGeo,
        s % 2 === 0 ? purpleMat : limeMat,
        outlineMat,
        1.1
      );
      bodyPivot.add(seg);
      segments.push(seg);
    }
    tentacles.push({ angle, segments });
  }

  let blinkTimer = 2.8;

  return {
    root,
    hitMaterials,
    update: (time, dt, mood) => {
      // Levitace a pulzace
      bodyPivot.position.y = Math.sin(time * 2.5) * 0.22;
      const breathe = 1 + Math.sin(time * 3.8) * 0.05;
      coreBody.scale.set(breathe, 1 / Math.sqrt(breathe), breathe);

      // Rotace prstenců se zámky
      const spinMult = mood === 'attack' ? 3.2 : 1;
      lockRingA.rotation.y = time * 0.9 * spinMult;
      lockRingB.rotation.y = -time * 1.15 * spinMult;
      lockRingB.rotation.z = Math.sin(time * 1.2) * 0.3;

      // Pulzace ostnů
      spikes.forEach((sp, i) => {
        const s = 1 + Math.sin(time * 5.2 + i) * 0.14;
        sp.scale.set(1, s, 1);
      });

      // Mrkání a pohyb 3 očí
      blinkTimer -= dt;
      if (blinkTimer <= 0) blinkTimer = 3.0 + (time % 1.3);
      const squint = blinkTimer < 0.13 || mood === 'hurt' ? 0.15 : 1;
      eyeBalls.forEach((eb) => {
        eb.scale.y += (squint - eb.scale.y) * Math.min(1, dt * 18);
      });
      pupils.forEach((p, idx) => {
        p.position.x = Math.sin(time * 1.7 + idx) * 0.07;
        p.position.y = Math.cos(time * 1.3 + idx) * 0.05;
      });

      // Plynulé vlnění 6 chapadel
      const waveSpeed = mood === 'attack' ? 7.5 : 3.2;
      tentacles.forEach(({ angle, segments }, tIdx) => {
        segments.forEach((seg, sIdx) => {
          const dist = 0.85 + sIdx * 0.38;
          const wave = Math.sin(time * waveSpeed - sIdx * 0.75 + tIdx) * (0.18 + sIdx * 0.06);
          const x = Math.cos(angle) * (dist + wave);
          const z = Math.sin(angle) * (dist + wave);
          const y = 1.72 - sIdx * 0.34 + Math.cos(time * waveSpeed - sIdx * 0.6 + tIdx) * 0.12;
          seg.position.set(x, y, z);
        });
      });

      if (mood === 'defeated') {
        bodyPivot.rotation.y += dt * 4.5;
        bodyPivot.scale.setScalar(THREE.MathUtils.damp(bodyPivot.scale.x, 0.35, 2.5, dt));
      } else {
        bodyPivot.scale.setScalar(THREE.MathUtils.damp(bodyPivot.scale.x, 1, 5, dt));
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
};
