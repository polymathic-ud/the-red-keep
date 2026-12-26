import * as THREE from 'three';

/**
 * Procedural Red Keep Great Hall Architecture & Iron Throne Builder.
 * 100% offline — synthesizes high-resolution CanvasTextures for veined flagstone,
 * sandstone ashlar masonry, stained-glass rose window, crimson-gold banners,
 * and royal carpet runner. Uses InstancedMesh for 180+ forged Iron Throne swords
 * so rendering stays crisp and silky at 60fps.
 */

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// ---------- Procedural Textures ----------

function createFlagstoneTextures() {
  const size = 512;
  const colCanvas = createCanvas(size, size);
  const bumpCanvas = createCanvas(size, size);
  const ctx = colCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#181310';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, size, size);

  const tiles = 4;
  const step = size / tiles;
  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const dark = (r + c) % 2 === 0;
      const base = dark ? 24 : 38;
      const x = c * step;
      const y = r * step;
      ctx.fillStyle = `rgb(${base + 6}, ${base + 1}, ${base - 4})`;
      ctx.fillRect(x + 3, y + 3, step - 6, step - 6);

      bCtx.fillStyle = dark ? '#9a9a9a' : '#bcbcbc';
      bCtx.fillRect(x + 4, y + 4, step - 8, step - 8);

      // Subtle stone grain & mineral veins
      for (let i = 0; i < 42; i++) {
        const gx = x + 4 + Math.random() * (step - 8);
        const gy = y + 4 + Math.random() * (step - 8);
        const a = 0.03 + Math.random() * 0.06;
        ctx.fillStyle = Math.random() > 0.45 ? `rgba(210,175,130,${a})` : `rgba(0,0,0,${a * 1.6})`;
        ctx.fillRect(gx, gy, 2 + Math.random() * 10, 1 + Math.random() * 3);
      }
      ctx.strokeStyle = 'rgba(200, 155, 90, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + Math.random() * step);
      ctx.lineTo(x + step - 6, y + Math.random() * step);
      ctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 12);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(9, 12);

  return { map, bumpMap };
}

function createRedStoneTextures() {
  const w = 512;
  const h = 512;
  const colCanvas = createCanvas(w, h);
  const bumpCanvas = createCanvas(w, h);
  const ctx = colCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  // Deep Red Keep mortar
  ctx.fillStyle = '#1b110d';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, w, h);

  const rows = 8;
  const cols = 4;
  const rh = h / rows;
  const cw = w / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw / 2;
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset + 3;
      const by = r * rh + 3;
      const shade = Math.floor((Math.random() - 0.5) * 18);
      // Warm weathered dark red-sandstone
      const cr = Math.max(40, Math.min(115, 74 + shade));
      const cg = Math.max(25, Math.min(72, 42 + Math.floor(shade * 0.6)));
      const cb = Math.max(20, Math.min(58, 32 + Math.floor(shade * 0.45)));
      ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
      ctx.fillRect(bx, by, cw - 6, rh - 6);

      // Subtle bevel highlight top-left
      ctx.fillStyle = 'rgba(230, 180, 125, 0.08)';
      ctx.fillRect(bx, by, cw - 6, 3);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(bx, by + rh - 10, cw - 6, 4);

      const bv = 140 + Math.floor(Math.random() * 55);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(bx + 1, by + 1, cw - 8, rh - 8);
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.5, 2.5);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.5, 2.5);

  return { map, bumpMap };
}

function createRoseWindowTexture() {
  const s = 512;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const cx = s / 2;
  const cy = s / 2;

  ctx.fillStyle = '#0c0806';
  ctx.fillRect(0, 0, s, s);

  // Warm radiant stained glass core
  const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 240);
  grad.addColorStop(0, '#fff0b8');
  grad.addColorStop(0.28, '#f0b65c');
  grad.addColorStop(0.58, '#c6503a');
  grad.addColorStop(0.84, '#6e1e1a');
  grad.addColorStop(1, '#1a0b09');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 242, 0, Math.PI * 2);
  ctx.fill();

  // Concentric ruby & gold stained-glass rings
  const ringColors = ['#f6cf78', '#b83c30', '#e6a64e', '#84221d'];
  [215, 168, 120, 72].forEach((r, idx) => {
    ctx.strokeStyle = ringColors[idx % ringColors.length];
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#140c09';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 7-pointed / 14-spoke dark iron leaded tracery
  const spokes = 14;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    ctx.strokeStyle = '#140c09';
    ctx.lineWidth = i % 2 === 0 ? 7 : 4.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 246, cy + Math.sin(a) * 246);
    ctx.stroke();

    // Glowing jewel petal inside outer band
    const pa = a + Math.PI / spokes;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 140, 0.85)' : 'rgba(196, 62, 52, 0.85)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(pa) * 190, cy + Math.sin(pa) * 190, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#140c09';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Seven-pointed star medallion center
  ctx.strokeStyle = '#1a100c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let i = 0; i <= 7; i++) {
    const a = (i * 2 / 7) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * 102;
    const y = cy + Math.sin(a) * 102;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture() {
  const w = 256;
  const h = 512;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');

  // Deep woven crimson cloth gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#6e1916');
  grad.addColorStop(0.55, '#8c221d');
  grad.addColorStop(1, '#4c100e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle fabric weave lines
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Ornate antique-gold border trim
  ctx.strokeStyle = '#cfa052';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 16, w - 36, h - 58);
  ctx.strokeStyle = 'rgba(235, 198, 126, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(30, 28, w - 60, h - 82);

  // Stylized sovereign crown & crossed swords emblem
  const cx = w / 2;
  const cy = h * 0.44;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#e0b668';
  ctx.fillStyle = '#c89648';
  ctx.lineWidth = 6;

  // Outer heraldic ring
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();

  // Three-spire flame/crown crest
  ctx.beginPath();
  ctx.moveTo(-40, 22);
  ctx.lineTo(-46, -24);
  ctx.lineTo(-18, -2);
  ctx.lineTo(0, -44);
  ctx.lineTo(18, -2);
  ctx.lineTo(46, -24);
  ctx.lineTo(40, 22);
  ctx.closePath();
  ctx.fill();

  // Base bar
  ctx.fillRect(-44, 28, 88, 10);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCarpetTexture() {
  const w = 256;
  const h = 512;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#5c1714';
  ctx.fillRect(0, 0, w, h);

  // Gold woven runner trim borders
  ctx.fillStyle = '#c89648';
  ctx.fillRect(10, 0, 12, h);
  ctx.fillRect(w - 22, 0, 12, h);
  ctx.fillStyle = '#8b241f';
  ctx.fillRect(28, 0, 6, h);
  ctx.fillRect(w - 34, 0, 6, h);

  // Repeating subtle diamond damask motif down center
  ctx.strokeStyle = 'rgba(218, 172, 92, 0.25)';
  ctx.lineWidth = 3;
  for (let y = -64; y < h + 64; y += 96) {
    ctx.beginPath();
    ctx.moveTo(w / 2, y);
    ctx.lineTo(w / 2 + 52, y + 48);
    ctx.lineTo(w / 2, y + 96);
    ctx.lineTo(w / 2 - 52, y + 48);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGodRayTexture() {
  const w = 128;
  const h = 512;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255, 206, 128, 0.34)');
  g.addColorStop(0.55, 'rgba(235, 168, 86, 0.14)');
  g.addColorStop(1, 'rgba(210, 120, 50, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Soft lateral fade
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, w, 0);
  hGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.32, 'rgba(255,255,255,1)');
  hGrad.addColorStop(0.68, 'rgba(255,255,255,1)');
  hGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- Forged Iron Throne (180+ Instanced Swords) ----------

function buildIronThrone(disposables) {
  const group = new THREE.Group();

  const forgedSteel = new THREE.MeshStandardMaterial({
    color: 0x625a55,
    metalness: 0.88,
    roughness: 0.22,
  });
  const darkIron = new THREE.MeshStandardMaterial({
    color: 0x302926,
    metalness: 0.84,
    roughness: 0.36,
  });
  const goldTrim = new THREE.MeshStandardMaterial({
    color: 0xdca858,
    metalness: 0.85,
    roughness: 0.28,
  });
  disposables.push(forgedSteel, darkIron, goldTrim);

  // Core sculpted iron melted mass (seat, backrest anchor, side bolsters)
  const coreBase = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.95, 1.9), darkIron);
  coreBase.position.set(0, 0.47, -0.05);
  group.add(coreBase);

  const seatBlock = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 1.35), darkIron);
  seatBlock.position.set(0, 1.15, 0.12);
  group.add(seatBlock);

  const backCore = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.55, 3.8, 7), darkIron);
  backCore.scale.set(1.18, 1, 0.48);
  backCore.position.set(0, 2.5, -0.58);
  group.add(backCore);

  // Armrest forged slabs
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.65, 1.5), forgedSteel);
    arm.position.set(side * 0.96, 1.55, 0.22);
    arm.rotation.z = side * -0.14;
    group.add(arm);
  }

  // Sweeping fused-sword crown & body using InstancedMesh (blades + crossguards + pommels)
  const bladeGeo = new THREE.ConeGeometry(0.085, 1.0, 4);
  const guardGeo = new THREE.BoxGeometry(0.32, 0.055, 0.085);
  const hiltGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.36, 6);
  disposables.push(bladeGeo, guardGeo, hiltGeo);

  const swordTransforms = [];
  const seeded = (seed) => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // Layer 1: Towering dramatic jagged fan of backrest swords (96 swords)
  for (let i = 0; i < 96; i++) {
    const u = seeded(i + 1) * 2 - 1; // -1..1
    const v = seeded(i + 101);
    const layer = i % 3;
    const x = u * (1.15 + v * 1.15 + layer * 0.14);
    const crownProfile = 1 - Math.abs(u) * 0.56;
    const height = 2.6 + crownProfile * 3.9 + seeded(i + 201) * 1.35;
    const y = 1.45 + v * 1.65 + height * 0.42;
    const z = -0.78 - layer * 0.22 + Math.abs(u) * 0.34 + (seeded(i + 301) - 0.5) * 0.22;
    swordTransforms.push({
      pos: new THREE.Vector3(x, y, z),
      rot: new THREE.Euler(
        -0.16 + (seeded(i + 401) - 0.5) * 0.28,
        (seeded(i + 501) - 0.5) * 0.65,
        -u * (0.48 + v * 0.25) + (seeded(i + 601) - 0.5) * 0.22
      ),
      scale: new THREE.Vector3(0.95 + seeded(i + 701) * 0.6, height, 0.46 + seeded(i + 801) * 0.35),
      guardOffset: -height * 0.42,
    });
  }

  // Layer 2: Thick wing shoulders & jagged spiked armrests (48 swords)
  for (let i = 0; i < 48; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const t = Math.floor(i / 2) / 24;
    const x = side * (0.88 + t * 0.92 + seeded(i + 901) * 0.28);
    const height = 1.8 + (1 - t) * 2.1 + seeded(i + 1001) * 0.7;
    const y = 1.2 + height * 0.28 + (seeded(i + 1101) - 0.5) * 0.55;
    const z = 0.58 - t * 1.25;
    swordTransforms.push({
      pos: new THREE.Vector3(x, y, z),
      rot: new THREE.Euler(
        0.52 + (seeded(i + 1201) - 0.5) * 0.45,
        side * (0.55 + t * 0.4),
        side * -(0.38 + t * 0.35)
      ),
      scale: new THREE.Vector3(0.9 + seeded(i + 1301) * 0.45, height, 0.45),
      guardOffset: -height * 0.38,
    });
  }

  // Layer 3: Melted sword cascade spilling across the foot & steps of the Throne (44 swords)
  for (let i = 0; i < 44; i++) {
    const u = seeded(i + 1501) * 2 - 1;
    const x = u * 1.95;
    const spreadZ = 0.85 + seeded(i + 1601) * 1.55;
    const height = 1.5 + seeded(i + 1701) * 1.4;
    const y = 0.22 + (1 - spreadZ / 2.6) * 0.72;
    swordTransforms.push({
      pos: new THREE.Vector3(x, y, spreadZ),
      rot: new THREE.Euler(
        1.18 + (seeded(i + 1801) - 0.5) * 0.45,
        (seeded(i + 1901) - 0.5) * 1.1,
        (seeded(i + 2001) - 0.5) * 0.75
      ),
      scale: new THREE.Vector3(0.9 + seeded(i + 2101) * 0.5, height, 0.42),
      guardOffset: -height * 0.35,
    });
  }

  const count = swordTransforms.length;
  const bladesInst = new THREE.InstancedMesh(bladeGeo, forgedSteel, count);
  const guardsInst = new THREE.InstancedMesh(guardGeo, darkIron, count);
  const hiltsInst = new THREE.InstancedMesh(hiltGeo, goldTrim, count);

  const dummy = new THREE.Object3D();
  const guardPos = new THREE.Vector3();
  const q = new THREE.Quaternion();

  swordTransforms.forEach((st, i) => {
    dummy.position.copy(st.pos);
    dummy.rotation.copy(st.rot);
    dummy.scale.copy(st.scale);
    dummy.updateMatrix();
    bladesInst.setMatrixAt(i, dummy.matrix);

    q.setFromEuler(st.rot);
    guardPos.set(0, st.guardOffset, 0).applyQuaternion(q).add(st.pos);
    dummy.position.copy(guardPos);
    dummy.rotation.copy(st.rot);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    guardsInst.setMatrixAt(i, dummy.matrix);

    guardPos.set(0, st.guardOffset - 0.18, 0).applyQuaternion(q).add(st.pos);
    dummy.position.copy(guardPos);
    dummy.updateMatrix();
    hiltsInst.setMatrixAt(i, dummy.matrix);
  });

  bladesInst.instanceMatrix.needsUpdate = true;
  guardsInst.instanceMatrix.needsUpdate = true;
  hiltsInst.instanceMatrix.needsUpdate = true;
  group.add(bladesInst, guardsInst, hiltsInst);

  return group;
}

// ---------- Ornate Column + Capital ----------

function buildColumn(x, z, height, stoneMat, darkMat, goldMat, baseGeo, shaftGeo, capGeo, ringGeo) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const base = new THREE.Mesh(baseGeo, darkMat);
  base.position.y = 0.65;
  g.add(base);

  const shaft = new THREE.Mesh(shaftGeo, stoneMat);
  shaft.position.y = height / 2 + 0.3;
  g.add(shaft);

  const collar = new THREE.Mesh(ringGeo, goldMat);
  collar.position.y = height - 0.7;
  g.add(collar);

  const cap = new THREE.Mesh(capGeo, darkMat);
  cap.position.y = height + 0.1;
  g.add(cap);

  return g;
}

// ---------- Cast-Iron Tripod Brazier with Flame ----------

function buildBrazier(x, y, z, ironMat, flameMat, coreMat, disposables) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Pedestal base
  const pedGeo = new THREE.CylinderGeometry(0.28, 0.52, 1.45, 6);
  const bowlGeo = new THREE.CylinderGeometry(0.62, 0.32, 0.42, 8);
  const emberGeo = new THREE.CylinderGeometry(0.5, 0.4, 0.14, 8);
  const flameOuterGeo = new THREE.ConeGeometry(0.42, 1.15, 7);
  const flameCoreGeo = new THREE.ConeGeometry(0.24, 0.75, 6);
  disposables.push(pedGeo, bowlGeo, emberGeo, flameOuterGeo, flameCoreGeo);

  const ped = new THREE.Mesh(pedGeo, ironMat);
  ped.position.y = 0.72;
  g.add(ped);

  const bowl = new THREE.Mesh(bowlGeo, ironMat);
  bowl.position.y = 1.56;
  g.add(bowl);

  const embers = new THREE.Mesh(emberGeo, new THREE.MeshBasicMaterial({ color: 0xff6e2a }));
  embers.position.y = 1.76;
  g.add(embers);

  const flameOuter = new THREE.Mesh(flameOuterGeo, flameMat);
  flameOuter.position.y = 2.3;
  g.add(flameOuter);

  const flameCore = new THREE.Mesh(flameCoreGeo, coreMat);
  flameCore.position.y = 2.15;
  g.add(flameCore);

  return { group: g, flameOuter, flameCore, basePos: new THREE.Vector3(x, y + 2.35, z) };
}

// ---------- Main Exported Great Hall Builder ----------

export function buildRedKeepHall(scene, domains, domainFilter) {
  const disposables = [];
  const textures = [];

  const floorTex = createFlagstoneTextures();
  const wallTex = createRedStoneTextures();
  const roseTex = createRoseWindowTexture();
  const bannerTex = createBannerTexture();
  const carpetTex = createCarpetTexture();
  const rayTex = createGodRayTexture();
  textures.push(floorTex.map, floorTex.bumpMap, wallTex.map, wallTex.bumpMap, roseTex, bannerTex, carpetTex, rayTex);

  // Materials
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.56,
    metalness: 0.22,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.88,
    metalness: 0.08,
  });
  const daisMat = new THREE.MeshStandardMaterial({
    color: 0x3b2722,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.1,
    roughness: 0.72,
    metalness: 0.2,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x241916,
    roughness: 0.84,
    metalness: 0.18,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xc89a54,
    metalness: 0.82,
    roughness: 0.34,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e1918,
    metalness: 0.82,
    roughness: 0.45,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.86,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const carpetMat = new THREE.MeshStandardMaterial({
    map: carpetTex,
    roughness: 0.92,
    metalness: 0.04,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff8c36,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffe49a,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const lancetMat = new THREE.MeshBasicMaterial({
    color: 0xf4bd6e,
    transparent: true,
    opacity: 0.62,
  });
  const rayMat = new THREE.MeshBasicMaterial({
    map: rayTex,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(floorMat, wallMat, daisMat, darkStoneMat, goldMat, ironMat, bannerMat, carpetMat, flameMat, flameCoreMat, lancetMat, rayMat);

  // ===== 1. Grand Flagstone Floor & Royal Crimson Carpet Runner =====
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(48, 66), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.02, 0);
  scene.add(floor);

  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 26), carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.025, 16.5);
  scene.add(carpet);

  // Subtle antique-bronze concentric sanctum rings around the Iron Throne
  for (const [r, op] of [[5.2, 0.38], [8.8, 0.22], [12.6, 0.14]]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.04, r + 0.04, 96),
      new THREE.MeshBasicMaterial({ color: 0xc89b5a, transparent: true, opacity: op, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    scene.add(ring);
  }

  // ===== 2. Sweeping Multi-Tier Red Keep Dais & Iron Throne =====
  const daisGroup = new THREE.Group();
  const tierData = [
    { rTop: 4.5, rBot: 4.95, h: 0.42, y: 0.21 },
    { rTop: 3.45, rBot: 3.85, h: 0.46, y: 0.65 },
    { rTop: 2.5, rBot: 2.85, h: 0.48, y: 1.12 },
  ];
  tierData.forEach((td) => {
    const step = new THREE.Mesh(new THREE.CylinderGeometry(td.rTop, td.rBot, td.h, 8), daisMat);
    step.position.y = td.y;
    step.rotation.y = Math.PI / 8;
    daisGroup.add(step);

    // Gilded bronze trim band encircling each tier
    const trim = new THREE.Mesh(new THREE.TorusGeometry(td.rTop + 0.02, 0.045, 6, 8), goldMat);
    trim.rotation.x = Math.PI / 2;
    trim.rotation.z = Math.PI / 8;
    trim.position.y = td.y + td.h / 2 - 0.02;
    daisGroup.add(trim);
  });

  // Grand front stone staircase leading up the royal carpet to the Iron Throne
  for (let i = 0; i < 6; i++) {
    const sw = 3.4 - i * 0.14;
    const stair = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.22, 0.65), daisMat);
    stair.position.set(0, 0.11 + i * 0.21, 5.25 - i * 0.52);
    daisGroup.add(stair);
  }
  const carpetStair = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.6), carpetMat);
  carpetStair.rotation.x = -Math.PI / 2 + 0.37;
  carpetStair.position.set(0, 0.72, 3.9);
  daisGroup.add(carpetStair);

  scene.add(daisGroup);

  const throne = buildIronThrone(disposables);
  throne.position.set(0, 1.36, -0.35);
  scene.add(throne);

  // ===== 3. Towering Nave Columns, Pointed Gothic Arches & Upper Galleries =====
  const colZ = [-18, -10.5, -3, 4.5, 12, 19.5];
  const colX = 16.2;
  const colH = 14.5;

  const baseGeo = new THREE.CylinderGeometry(1.05, 1.3, 1.3, 8);
  const shaftGeo = new THREE.CylinderGeometry(0.76, 0.9, colH, 12);
  const capGeo = new THREE.CylinderGeometry(1.32, 0.85, 0.9, 8);
  const ringGeo = new THREE.TorusGeometry(0.86, 0.09, 6, 16);
  ringGeo.rotateX(Math.PI / 2);
  disposables.push(baseGeo, shaftGeo, capGeo, ringGeo);

  const banners = [];
  colZ.forEach((z, idx) => {
    for (const side of [-1, 1]) {
      const col = buildColumn(side * colX, z, colH, wallMat, darkStoneMat, goldMat, baseGeo, shaftGeo, capGeo, ringGeo);
      scene.add(col);
    }

    // Pointed Gothic Transverse Ribbed Vault Arch spanning overhead
    for (const side of [-1, 1]) {
      const archCurve = new THREE.CubicBezierCurve3(
        new THREE.Vector3(side * colX, colH + 0.2, z),
        new THREE.Vector3(side * colX * 0.85, colH + 6.4, z),
        new THREE.Vector3(side * 2.8, colH + 8.6, z),
        new THREE.Vector3(0, colH + 9.2, z)
      );
      const archGeo = new THREE.TubeGeometry(archCurve, 22, 0.42, 8, false);
      disposables.push(archGeo);
      scene.add(new THREE.Mesh(archGeo, darkStoneMat));
    }

    // Gilded keystone boss at the apex of each Gothic vault arch
    const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), goldMat);
    boss.position.set(0, colH + 9.1, z);
    scene.add(boss);

    // Tall hanging Crimson & Gold Banners between pairs of columns (subtle sway)
    if (idx < colZ.length - 1) {
      const bz = (z + colZ[idx + 1]) / 2;
      for (const side of [-1, 1]) {
        const bGroup = new THREE.Group();
        bGroup.position.set(side * (colX - 0.5), 11.4, bz);
        bGroup.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;

        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8), goldMat);
        bar.rotation.z = Math.PI / 2;
        bGroup.add(bar);

        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 6.2), bannerMat);
        cloth.position.y = -3.15;
        bGroup.add(cloth);

        scene.add(bGroup);
        banners.push({ group: cloth, phase: idx * 1.1 + (side === 1 ? 0.7 : 0) });

        // Tall arched stained-glass lancet window behind the colonnade
        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 9.2), lancetMat);
        win.position.set(side * (colX + 3.2), 7.8, bz);
        win.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(win);

        const winTop = new THREE.Mesh(new THREE.CircleGeometry(1.4, 16, 0, Math.PI), lancetMat);
        winTop.position.set(side * (colX + 3.2), 12.4, bz);
        winTop.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(winTop);

        // Angled Volumetric Golden God-Rays streaming from side lancet windows!
        if (idx >= 1 && idx <= 3) {
          const ray = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 19), rayMat);
          ray.position.set(side * 9.8, 5.8, bz);
          ray.rotation.z = side * -0.58;
          ray.rotation.y = side * 0.14;
          scene.add(ray);
        }
      }
    }
  });

  // Side recessed sandstone curtain walls & upper gallery balustrades (sealed to ceiling)
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 26, 54), wallMat);
    wall.position.set(side * (colX + 4.0), 13.0, 0);
    scene.add(wall);

    const gallery = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 50), darkStoneMat);
    gallery.position.set(side * (colX + 1.8), 10.6, 0);
    scene.add(gallery);
  }

  // Subtle dark cathedral timber-and-stone ceiling slab enclosing the vault overhead
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x160f0c, roughness: 0.94, metalness: 0.08 });
  disposables.push(ceilingMat);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(44, 54), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 24.4, 0);
  scene.add(ceiling);

  // Corner stone buttresses sealing all 4 wall intersections
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(3.2, 26, 3.2), darkStoneMat);
      corner.position.set(sx * (colX + 3.2), 13.0, sz * 23.8);
      scene.add(corner);
    }
  }

  // ===== 4. Commanding Back Apse Wall & Giant Stained-Glass Rose Window =====
  const apseWall = new THREE.Mesh(new THREE.BoxGeometry(44, 26, 2.2), wallMat);
  apseWall.position.set(0, 12.5, -24.6);
  scene.add(apseWall);

  // Monumental South Entrance Wall with Oak & Iron Great Hall Double Doors (encloses 360° view!)
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(44, 26, 2.2), wallMat);
  southWall.position.set(0, 12.5, 25.0);
  scene.add(southWall);

  const doorOakMat = new THREE.MeshStandardMaterial({ color: 0x2c1b13, roughness: 0.86, metalness: 0.12 });
  disposables.push(doorOakMat);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(7.2, 10.6, 1.4), darkStoneMat);
  doorFrame.position.set(0, 5.3, 23.7);
  scene.add(doorFrame);

  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.85, 9.2, 0.45), doorOakMat);
    leaf.position.set(side * 1.48, 4.6, 23.3);
    scene.add(leaf);

    // Forged iron strap hinges across the Great Doors
    for (const hy of [2.1, 4.8, 7.5]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.12), ironMat);
      strap.position.set(side * 1.48, hy, 23.02);
      scene.add(strap);
    }

    // Bronze ring knocker
    const knocker = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 6, 16), goldMat);
    knocker.position.set(side * 0.55, 4.1, 22.95);
    scene.add(knocker);

    // Flanking stone pilasters & banners on the south entrance wall
    const sp = new THREE.Mesh(new THREE.BoxGeometry(2.0, 24, 2.4), darkStoneMat);
    sp.position.set(side * 7.8, 12.0, 23.6);
    scene.add(sp);
  }

  // Upper South Rose Window so spinning 180° looks equally regal
  const southRose = new THREE.Mesh(
    new THREE.CircleGeometry(3.8, 36),
    new THREE.MeshBasicMaterial({ map: roseTex })
  );
  southRose.position.set(0, 15.8, 23.6);
  southRose.rotation.y = Math.PI;
  scene.add(southRose);
  const southRoseRim = new THREE.Mesh(new THREE.TorusGeometry(3.9, 0.28, 8, 36), darkStoneMat);
  southRoseRim.position.set(0, 15.8, 23.45);
  scene.add(southRoseRim);

  // Two monumental buttress pilasters framing the north rose window
  for (const side of [-1, 1]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(2.4, 25, 2.8), darkStoneMat);
    pil.position.set(side * 7.8, 12.5, -23.4);
    scene.add(pil);

    // Tall royal banners flanking the Iron Throne apse
    const bGroup = new THREE.Group();
    bGroup.position.set(side * 7.8, 13.8, -21.7);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8), goldMat);
    bar.rotation.z = Math.PI / 2;
    bGroup.add(bar);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 9.5), bannerMat);
    cloth.position.y = -4.8;
    bGroup.add(cloth);
    scene.add(bGroup);
    banners.push({ group: cloth, phase: side === 1 ? 2.4 : 0.9 });

    // Flanking narrow stained-glass lancets behind the apse wings
    const apseLancet = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 11.5), lancetMat);
    apseLancet.position.set(side * 12.6, 9.5, -23.4);
    scene.add(apseLancet);
  }

  // Giant glowing Stained-Glass Rose Window
  const roseMesh = new THREE.Mesh(
    new THREE.CircleGeometry(5.6, 48),
    new THREE.MeshBasicMaterial({ map: roseTex })
  );
  roseMesh.position.set(0, 11.2, -23.4);
  scene.add(roseMesh);

  const roseRim = new THREE.Mesh(new THREE.TorusGeometry(5.72, 0.36, 10, 48), darkStoneMat);
  roseRim.position.set(0, 11.2, -23.25);
  scene.add(roseRim);

  const roseGoldRing = new THREE.Mesh(new THREE.TorusGeometry(5.45, 0.09, 8, 48), goldMat);
  roseGoldRing.position.set(0, 11.2, -23.15);
  scene.add(roseGoldRing);

  // Monumental slanted golden sunlight beam descending from the Rose Window right onto the Iron Throne!
  const throneBeam = new THREE.Mesh(new THREE.ConeGeometry(8.6, 26, 28, 1, true), rayMat);
  throneBeam.position.set(0, 6.8, -11.6);
  throneBeam.rotation.x = 1.04;
  scene.add(throneBeam);

  // ===== 5. Eight Tall Forged-Iron Braziers & Flickering Flames =====
  const braziers = [];
  const brazierCoords = [
    [-4.8, 0.0, -3.5, true],
    [4.8, 0.0, -3.5, true],
    [-4.4, 0.0, 4.4, true],
    [4.4, 0.0, 4.4, true],
    [-5.8, 0.0, 11.2, false],
    [5.8, 0.0, 11.2, false],
    [-5.8, 0.0, 18.0, false],
    [5.8, 0.0, 18.0, false],
  ];
  brazierCoords.forEach(([bx, by, bz, hasLight], i) => {
    const b = buildBrazier(bx, by, bz, ironMat, flameMat, flameCoreMat, disposables);
    scene.add(b.group);
    let light = null;
    if (hasLight) {
      light = new THREE.PointLight(0xf0923e, 3.0, 20, 1.5);
      light.position.copy(b.basePos);
      scene.add(light);
    }
    braziers.push({ ...b, light, phase: i * 1.7 + Math.random() });
  });

  // ===== 6. Hanging Iron Chandeliers along the Nave Vault =====
  const chandeliers = [];
  for (const cz of [-6.5, 8.5]) {
    const cg = new THREE.Group();
    cg.position.set(0, 13.6, cz);

    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 9.2, 6), ironMat);
    chain.position.y = 4.6;
    cg.add(chain);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.09, 6, 24), ironMat);
    ring.rotation.x = Math.PI / 2;
    cg.add(ring);

    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const candle = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xffd584 })
      );
      candle.position.set(Math.cos(a) * 2.2, 0.16, Math.sin(a) * 2.2);
      cg.add(candle);
    }
    const cLight = new THREE.PointLight(0xf0b164, 1.6, 22, 1.6);
    cg.add(cLight);
    scene.add(cg);
    chandeliers.push({ light: cLight, phase: cz * 0.4 });
  }

  // ===== 7. Radial Chamber Plinth Beacons & Anchors =====
  const domCount = Math.max(1, domains.length);
  const domainLabelAnchors = [];
  domains.forEach((dom, i) => {
    const angle = (i / domCount) * Math.PI * 2 - Math.PI / 2;
    const sx = Math.cos(angle) * 14.0;
    const sz = Math.sin(angle) * 14.0;
    const spokeGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(Math.cos(angle) * 5.0, 0.04, Math.sin(angle) * 5.0),
      new THREE.Vector3(sx, 0.04, sz),
    ]);
    disposables.push(spokeGeo);
    const spoke = new THREE.Line(
      spokeGeo,
      new THREE.LineBasicMaterial({ color: new THREE.Color(dom.color || '#c89b5a'), transparent: true, opacity: 0.28 })
    );
    scene.add(spoke);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.38, 0.34, 8),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(dom.color || '#c89b5a'),
        emissive: new THREE.Color(dom.color || '#c89b5a'),
        emissiveIntensity: 0.72,
        roughness: 0.38,
      })
    );
    beacon.position.set(Math.cos(angle) * 12.6, 0.17, Math.sin(angle) * 12.6);
    scene.add(beacon);

    domainLabelAnchors.push({
      id: `dom_${dom.id}`,
      text: dom.name.toUpperCase(),
      color: dom.color,
      isDomain: true,
      pos: new THREE.Vector3(Math.cos(angle) * 13.2, 0.75, Math.sin(angle) * 13.2),
      dimmed: Boolean(domainFilter && domainFilter !== dom.id),
    });
  });

  // ===== 8. Swirling Golden Dust Motes & Rising Brazier Embers =====
  const moteCount = 320;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 32;
    motePos[i * 3 + 1] = 0.5 + Math.random() * 16;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 38;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xf2c87d,
    size: 0.13,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  disposables.push(moteGeo, moteMat);
  scene.add(new THREE.Points(moteGeo, moteMat));

  return {
    braziers,
    chandeliers,
    banners,
    moteGeo,
    moteCount,
    domainLabelAnchors,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}
