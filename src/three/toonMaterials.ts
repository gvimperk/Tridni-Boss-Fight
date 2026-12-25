import * as THREE from 'three';

/**
 * Vytvoří 4stupňovou procedurální gradientní mapu pro cel-shaded (komiksový) MeshToonMaterial.
 * NearestFilter zajistí ostré komiksové přechody stínů bez rozmazání.
 */
export const createToonGradientMap = (): THREE.DataTexture => {
  const steps = new Uint8Array([55, 130, 205, 255]);
  const tex = new THREE.DataTexture(steps, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
};

/**
 * Vytvoří základní černý obrysový materiál pro Inverted-Hull Outline (BackSide).
 */
export const createOutlineMaterial = (color = 0x090b14): THREE.MeshBasicMaterial => {
  return new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
  });
};

/**
 * Obalí geometrii do komiksového páru (hlavní MeshToonMaterial + Inverted-Hull obrys).
 */
export const createOutlinedMesh = (
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  outlineMaterial: THREE.Material,
  outlineScale = 1.055
): THREE.Group => {
  const group = new THREE.Group();
  const mainMesh = new THREE.Mesh(geometry, material);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);

  const outlineMesh = new THREE.Mesh(geometry, outlineMaterial);
  outlineMesh.scale.setScalar(outlineScale);
  outlineMesh.castShadow = false;
  outlineMesh.receiveShadow = false;
  group.add(outlineMesh);

  return group;
};

/** Procedurální textura dračích kyber-šupin (CanvasTexture). */
export const createDragonScaleTexture = (maxAnisotropy = 4): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#7c3aed';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 8;
  const w = 256 / cols;
  const h = 256 / rows;

  for (let r = 0; r <= rows; r++) {
    for (let c = -1; c <= cols; c++) {
      const ox = c * w + (r % 2 === 0 ? 0 : w * 0.5);
      const oy = r * h;

      ctx.beginPath();
      ctx.arc(ox + w * 0.5, oy, w * 0.52, 0, Math.PI, false);
      ctx.fillStyle = (r + c) % 3 === 0 ? '#6d28d9' : '#8b5cf6';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#1e103d';
      ctx.stroke();

      // Tyrkysový kybernetický záblesk na šupině
      if ((r * 3 + c) % 4 === 0) {
        ctx.beginPath();
        ctx.arc(ox + w * 0.5, oy + h * 0.16, w * 0.14, 0, Math.PI * 2);
        ctx.fillStyle = '#22d3ee';
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
};

/** Procedurální textura ocelového pancíře s výstražnými pruhy a nýty pro Brute-Force Titana. */
export const createTitanArmorTexture = (maxAnisotropy = 4): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 256, 256);

  // Komiksové pancéřové spáry
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 240);
  ctx.beginPath();
  ctx.moveTo(8, 128);
  ctx.lineTo(248, 128);
  ctx.moveTo(128, 8);
  ctx.lineTo(128, 128);
  ctx.stroke();

  // Výstražný pruh dole
  ctx.save();
  ctx.beginPath();
  ctx.rect(12, 198, 232, 42);
  ctx.clip();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(12, 198, 232, 42);
  ctx.fillStyle = '#111827';
  for (let x = -40; x < 280; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 198);
    ctx.lineTo(x + 16, 198);
    ctx.lineTo(x - 6, 240);
    ctx.lineTo(x - 22, 240);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Kovové nýty
  const rivets = [
    [24, 24],
    [110, 24],
    [146, 24],
    [232, 24],
    [24, 110],
    [232, 110],
  ];
  rivets.forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
};

/** Dynamický LED displej (CanvasTexture) pro obličej Brute-Force Titana — mění výraz očí podle stavu. */
export type TitanFaceMood = 'idle' | 'blink' | 'hurt' | 'attack' | 'defeated';

export const drawTitanVisorCanvas = (
  canvas: HTMLCanvasElement,
  mood: TitanFaceMood
): void => {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, 0, w, h);

  // Jemná LED mřížka
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mood === 'idle') {
    // Odhodlané tyrkysové LED oči
    ctx.fillStyle = '#38bdf8';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.roundRect(42, 38, 66, 46, 12);
    ctx.roundRect(148, 38, 66, 46, 12);
    ctx.fill();
    // Bílé odlesky
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(54, 46, 18, 12);
    ctx.fillRect(160, 46, 18, 12);
  } else if (mood === 'blink') {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(42, 58, 66, 10);
    ctx.fillRect(148, 58, 66, 10);
  } else if (mood === 'hurt') {
    // Šokované > < oči při zásahu
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(46, 36);
    ctx.lineTo(96, 62);
    ctx.lineTo(46, 88);
    ctx.moveTo(210, 36);
    ctx.lineTo(160, 62);
    ctx.lineTo(210, 88);
    ctx.stroke();
  } else if (mood === 'attack') {
    // Rozzuřené rudé šikmé oči při protiútoku
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(38, 34);
    ctx.lineTo(112, 54);
    ctx.lineTo(104, 86);
    ctx.lineTo(42, 74);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(218, 34);
    ctx.lineTo(144, 54);
    ctx.lineTo(152, 86);
    ctx.lineTo(214, 74);
    ctx.closePath();
    ctx.fill();
  } else {
    // Poražený X X výraz
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 11;
    const drawX = (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 24, cy - 24);
      ctx.lineTo(cx + 24, cy + 24);
      ctx.moveTo(cx + 24, cy - 24);
      ctx.lineTo(cx - 24, cy + 24);
      ctx.stroke();
    };
    drawX(75, 62);
    drawX(181, 62);
  }
};

/** Procedurální textura bio-šestiúhelníků pro Ransom-Krakena. */
export const createKrakenBioTexture = (maxAnisotropy = 4): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#65a30d';
  ctx.fillRect(0, 0, 256, 256);

  const spots = [
    [40, 46, 24, '#a21caf'],
    [136, 36, 18, '#d946ef'],
    [214, 80, 26, '#86198f'],
    [82, 128, 30, '#4d7c0f'],
    [180, 158, 22, '#c026d3'],
    [44, 206, 20, '#bef264'],
    [130, 218, 26, '#a21caf'],
    [224, 224, 16, '#bef264'],
  ] as const;

  spots.forEach(([x, y, r, color]) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1a2e05';
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
};

/** Zářící mřížková podlaha plovoucí 3D arény (CanvasTexture). */
export const createArenaFloorTexture = (maxAnisotropy = 4): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Hluboký modrofialový základ arény
  const rad = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  rad.addColorStop(0, '#2e2559');
  rad.addColorStop(0.65, '#1b1d3d');
  rad.addColorStop(1, '#10132a');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 512, 512);

  // Čtvercová neon-komiksová mřížka
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 42.66) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Soustředné bojové kruhy uprostřed arény
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(256, 256, 210, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 130, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
};

/** Měkký kontaktní stín pod Bossem pro ukotvení v prostoru. */
export const createContactShadowTexture = (): THREE.CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(5, 7, 16, 0.72)');
  grad.addColorStop(0.55, 'rgba(5, 7, 16, 0.32)');
  grad.addColorStop(1, 'rgba(5, 7, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};
