import * as THREE from 'three';

/**
 * Procedural Red Keep Great Hall — High-Craft Game-Engine Architecture (Three.js).
 * Inspired by the HBO Red Keep Throne Room & atmospheric mobile adventure halls
 * (warm chiaroscuro lighting, real PMREM metallic reflections, leaded stained glass,
 * sculpted overlapping-blade Iron Throne against the North dais, soft layered flame
 * sprites, diagonal window light pools on worn marble, and 360° enclosed Gothic piers).
 * 100% offline — zero external image/model requests.
 */

function createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// ---------- Procedural Metallic Reflection Environment (fixes black metal!) ----------

export function createHallEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1b120e);

  // Overhead warm clerestory glow
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshBasicMaterial({ color: 0xffd28c, side: THREE.DoubleSide })
  );
  topPanel.position.set(0, 14, 0);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Strong golden-rose window light behind the throne (bright specular steel rim!)
  const northWindow = new THREE.Mesh(
    new THREE.CircleGeometry(10, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe2a4 })
  );
  northWindow.position.set(0, 6, -18);
  envScene.add(northWindow);

  // Side amber lancet light banks
  for (const sx of [-1, 1]) {
    const sideBank = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 9),
      new THREE.MeshBasicMaterial({ color: sx === 1 ? 0xffb86a : 0xc97b4c, side: THREE.DoubleSide })
    );
    sideBank.position.set(sx * 18, 4, 0);
    sideBank.rotation.y = sx === 1 ? -Math.PI / 2 : Math.PI / 2;
    envScene.add(sideBank);
  }

  // Warm crimson hearth floor bounce
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: 0x5c2219, side: THREE.DoubleSide })
  );
  floorBounce.position.set(0, -10, 0);
  floorBounce.rotation.x = -Math.PI / 2;
  envScene.add(floorBounce);

  // Subtle cool twilight fill from the south doors so dark iron blades show razor edges
  const coolFill = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshBasicMaterial({ color: 0x8ea4be, side: THREE.DoubleSide })
  );
  coolFill.position.set(0, 5, 19);
  coolFill.rotation.y = Math.PI;
  envScene.add(coolFill);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt;
}

// ---------- High-Resolution Procedural Textures ----------

function createMarbleFloorTextures() {
  const s = 512;
  const col = createCanvas(s, s);
  const bump = createCanvas(s, s);
  const rough = createCanvas(s, s);
  const cCtx = col.getContext('2d');
  const bCtx = bump.getContext('2d');
  const rCtx = rough.getContext('2d');

  cCtx.fillStyle = '#1d1612';
  cCtx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#1e1e1e';
  bCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#999999';
  rCtx.fillRect(0, 0, s, s);

  const n = 4;
  const step = s / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const dark = (r + c) % 2 === 0;
      const x = c * step;
      const y = r * step;
      const baseR = dark ? 44 : 84;
      const baseG = dark ? 31 : 61;
      const baseB = dark ? 24 : 44;

      const g = cCtx.createLinearGradient(x, y, x + step, y + step);
      g.addColorStop(0, `rgb(${baseR + 8},${baseG + 6},${baseB + 4})`);
      g.addColorStop(1, `rgb(${baseR - 8},${baseG - 6},${baseB - 5})`);
      cCtx.fillStyle = g;
      cCtx.fillRect(x + 2, y + 2, step - 4, step - 4);

      // Marble veining
      for (let v = 0; v < 5; v++) {
        cCtx.strokeStyle = dark ? 'rgba(210,168,118,0.11)' : 'rgba(248,224,186,0.16)';
        cCtx.lineWidth = 0.8 + Math.random() * 1.6;
        cCtx.beginPath();
        let vx = x + 4;
        let vy = y + Math.random() * step;
        cCtx.moveTo(vx, vy);
        for (let k = 0; k < 5; k++) {
          vx += (step - 8) / 5;
          vy += (Math.random() - 0.5) * 26;
          cCtx.lineTo(vx, Math.max(y + 4, Math.min(y + step - 4, vy)));
        }
        cCtx.stroke();
      }

      // Fine bronze grout edge
      cCtx.strokeStyle = 'rgba(182, 138, 78, 0.22)';
      cCtx.lineWidth = 1.5;
      cCtx.strokeRect(x + 2, y + 2, step - 4, step - 4);

      bCtx.fillStyle = '#cfcfcf';
      bCtx.fillRect(x + 3, y + 3, step - 6, step - 6);

      // Polished marble centers reflect warm torchlight
      rCtx.fillStyle = dark ? '#585858' : '#404040';
      rCtx.fillRect(x + 4, y + 4, step - 8, step - 8);
    }
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 12);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 12);

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(8, 12);

  return { map, bumpMap, roughnessMap };
}

function createRedKeepStoneTextures() {
  const s = 512;
  const col = createCanvas(s, s);
  const bump = createCanvas(s, s);
  const ctx = col.getContext('2d');
  const bCtx = bump.getContext('2d');

  ctx.fillStyle = '#1b0f0c';
  ctx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#141414';
  bCtx.fillRect(0, 0, s, s);

  const rows = 10;
  const cols = 4;
  const rh = s / rows;
  const cw = s / cols;

  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : cw / 2;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + off + 2.5;
      const y = r * rh + 2.5;
      const jitter = Math.floor((Math.random() - 0.5) * 20);
      // Iconic King's Landing Red Keep warm terracotta-sandstone
      const cr = Math.max(66, Math.min(138, 108 + jitter));
      const cg = Math.max(36, Math.min(82, 58 + Math.floor(jitter * 0.6)));
      const cb = Math.max(28, Math.min(64, 42 + Math.floor(jitter * 0.45)));

      const bg = ctx.createLinearGradient(x, y, x, y + rh - 5);
      bg.addColorStop(0, `rgb(${cr + 10},${cg + 6},${cb + 4})`);
      bg.addColorStop(1, `rgb(${cr - 14},${cg - 10},${cb - 8})`);
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, cw - 5, rh - 5);

      // Subtle weathered pitting
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,215,170,0.06)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(x + Math.random() * (cw - 8), y + Math.random() * (rh - 8), 4 + Math.random() * 14, 2 + Math.random() * 4);
      }

      const bv = 148 + Math.floor(Math.random() * 55);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x + 1, y + 1, cw - 7, rh - 7);
    }
  }

  const map = new THREE.CanvasTexture(col);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);

  return { map, bumpMap };
}

function createLancetWindowTexture() {
  const w = 256;
  const h = 512;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');

  ctx.clearRect(0, 0, w, h);

  // Pointed Gothic lancet clipping path
  ctx.beginPath();
  ctx.moveTo(14, h - 8);
  ctx.lineTo(14, 178);
  ctx.quadraticCurveTo(14, 58, w / 2, 12);
  ctx.quadraticCurveTo(w - 14, 58, w - 14, 178);
  ctx.lineTo(w - 14, h - 8);
  ctx.closePath();
  ctx.save();
  ctx.clip();

  // Warm backlit stained-glass golden-to-crimson gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#fff2c2');
  grad.addColorStop(0.28, '#f6be62');
  grad.addColorStop(0.66, '#d97a42');
  grad.addColorStop(1, '#6e281d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle stained-glass diamond leaded lattice
  ctx.strokeStyle = 'rgba(24, 14, 10, 0.72)';
  ctx.lineWidth = 3;
  for (let y = -w; y < h + w; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + w);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w, y);
    ctx.lineTo(0, y + w);
    ctx.stroke();
  }

  // Twin vertical stone mullions + central trefoil medallion
  ctx.strokeStyle = '#1b110d';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(w / 2, 10);
  ctx.lineTo(w / 2, h);
  ctx.stroke();

  ctx.fillStyle = '#d43f35';
  ctx.beginPath();
  ctx.arc(w / 2, 146, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1b110d';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffe59c';
  ctx.beginPath();
  ctx.arc(w / 2, 146, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Heavy arched iron outer frame
  ctx.strokeStyle = '#241712';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(14, h - 8);
  ctx.lineTo(14, 178);
  ctx.quadraticCurveTo(14, 58, w / 2, 12);
  ctx.quadraticCurveTo(w - 14, 58, w - 14, 178);
  ctx.lineTo(w - 14, h - 8);
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoseWindowTexture() {
  const s = 512;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const cx = s / 2;
  const cy = s / 2;

  ctx.fillStyle = '#0e0806';
  ctx.fillRect(0, 0, s, s);

  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 246);
  grad.addColorStop(0, '#fff7d4');
  grad.addColorStop(0.28, '#ffca6b');
  grad.addColorStop(0.56, '#d95f3c');
  grad.addColorStop(0.84, '#7d211b');
  grad.addColorStop(1, '#1c0b08');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 246, 0, Math.PI * 2);
  ctx.fill();

  const rings = [220, 174, 124, 72];
  const cols = ['#f8d47c', '#c83e32', '#f0af52', '#8f221b'];
  rings.forEach((r, idx) => {
    ctx.strokeStyle = cols[idx];
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#180d09';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  });

  const spokes = 14;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    ctx.strokeStyle = '#160c09';
    ctx.lineWidth = i % 2 === 0 ? 7.5 : 4.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 246, cy + Math.sin(a) * 246);
    ctx.stroke();

    const pa = a + Math.PI / spokes;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,232,152,0.9)' : 'rgba(206,62,48,0.88)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(pa) * 194, cy + Math.sin(pa) * 194, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#180d09';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Seven-pointed star medallion
  ctx.strokeStyle = '#1c100b';
  ctx.lineWidth = 6.5;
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

  // Swallowtail royal banner silhouette
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#781b16');
  grad.addColorStop(0.55, '#99241e');
  grad.addColorStop(1, '#54110e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven silk vertical sheen
  const sheen = ctx.createLinearGradient(0, 0, w, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.22)');
  sheen.addColorStop(0.35, 'rgba(255,210,160,0.08)');
  sheen.addColorStop(0.65, 'rgba(0,0,0,0.1)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.26)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Antique-gold embroidered frame
  ctx.strokeStyle = '#d9a752';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 16, w - 36, h - 54);
  ctx.strokeStyle = 'rgba(246, 208, 132, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(30, 28, w - 60, h - 78);

  // Seven-pointed crown & flame medallion
  const cx = w / 2;
  const cy = h * 0.43;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#e8bd6d';
  ctx.fillStyle = '#cf9c4a';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-40, 24);
  ctx.lineTo(-48, -22);
  ctx.lineTo(-18, -2);
  ctx.lineTo(0, -46);
  ctx.lineTo(18, -2);
  ctx.lineTo(48, -22);
  ctx.lineTo(40, 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-44, 30, 88, 9);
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

  ctx.fillStyle = '#681915';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d4a04e';
  ctx.fillRect(10, 0, 12, h);
  ctx.fillRect(w - 22, 0, 12, h);
  ctx.fillStyle = '#992720';
  ctx.fillRect(28, 0, 6, h);
  ctx.fillRect(w - 34, 0, 6, h);

  ctx.strokeStyle = 'rgba(232, 184, 102, 0.28)';
  ctx.lineWidth = 3;
  for (let y = -64; y < h + 64; y += 96) {
    ctx.beginPath();
    ctx.moveTo(w / 2, y);
    ctx.lineTo(w / 2 + 54, y + 48);
    ctx.lineTo(w / 2, y + 96);
    ctx.lineTo(w / 2 - 54, y + 48);
    ctx.closePath();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFlameSpriteTexture() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');

  // Soft teardrop radial flame (no hard plastic cone edges!)
  const g = ctx.createRadialGradient(s / 2, s * 0.66, 4, s / 2, s * 0.56, 56);
  g.addColorStop(0, 'rgba(255, 252, 214, 1)');
  g.addColorStop(0.28, 'rgba(255, 198, 72, 0.94)');
  g.addColorStop(0.58, 'rgba(232, 92, 26, 0.55)');
  g.addColorStop(0.84, 'rgba(130, 26, 12, 0.16)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLightPoolTexture() {
  const s = 256;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, 122);
  g.addColorStop(0, 'rgba(255, 206, 118, 0.42)');
  g.addColorStop(0.52, 'rgba(235, 160, 74, 0.18)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGodRayTexture() {
  const w = 128;
  const h = 512;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255, 214, 138, 0.30)');
  g.addColorStop(0.55, 'rgba(238, 174, 86, 0.12)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  const hg = ctx.createLinearGradient(0, 0, w, 0);
  hg.addColorStop(0, 'rgba(255,255,255,0)');
  hg.addColorStop(0.35, 'rgba(255,255,255,1)');
  hg.addColorStop(0.65, 'rgba(255,255,255,1)');
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- Sculpted HBO-Accurate Iron Throne (Curved Blade Shell, NO Black Box!) ----------

function buildAuthenticIronThrone(disposables) {
  const group = new THREE.Group();

  const polishedSteel = new THREE.MeshStandardMaterial({
    color: 0x7c746e,
    metalness: 0.92,
    roughness: 0.24,
    envMapIntensity: 1.55,
  });
  const smokedSteel = new THREE.MeshStandardMaterial({
    color: 0x4b433e,
    metalness: 0.88,
    roughness: 0.36,
    envMapIntensity: 1.25,
  });
  const bronzeHilt = new THREE.MeshStandardMaterial({
    color: 0xc9964e,
    metalness: 0.88,
    roughness: 0.3,
    envMapIntensity: 1.4,
  });
  const seatVelvet = new THREE.MeshStandardMaterial({
    color: 0x3b2a25,
    metalness: 0.72,
    roughness: 0.52,
  });
  disposables.push(polishedSteel, smokedSteel, bronzeHilt, seatVelvet);

  // Curved sculpted seat & apron (no harsh cube!)
  const seatGeo = new THREE.CylinderGeometry(1.05, 1.28, 0.78, 10);
  seatGeo.scale(1.12, 1, 0.9);
  const seat = new THREE.Mesh(seatGeo, seatVelvet);
  seat.position.set(0, 0.52, 0.16);
  group.add(seat);

  const cushionGeo = new THREE.CylinderGeometry(0.95, 1.0, 0.2, 10);
  cushionGeo.scale(1.06, 1, 0.82);
  const cushion = new THREE.Mesh(cushionGeo, smokedSteel);
  cushion.position.set(0, 0.94, 0.12);
  group.add(cushion);

  // Sweeping concave curved armrest bolsters wrapping around the sides
  for (const side of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 1.12, 1.55, -0.58),
      new THREE.Vector3(side * 1.28, 1.48, 0.12),
      new THREE.Vector3(side * 1.12, 1.32, 0.72),
      new THREE.Vector3(side * 0.96, 0.88, 0.95),
    ]);
    const armGeo = new THREE.TubeGeometry(armCurve, 18, 0.24, 8, false);
    disposables.push(armGeo);
    group.add(new THREE.Mesh(armGeo, smokedSteel));
  }

  // Tapered double-edged broadsword geometry (flat diamond blade, NOT a toothpick!)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.11, 0);
  bladeShape.lineTo(0.11, 0);
  bladeShape.lineTo(0.06, 0.78);
  bladeShape.lineTo(0, 1.0);
  bladeShape.lineTo(-0.06, 0.78);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  bladeGeo.center();
  bladeGeo.translate(0, 0.5, 0);

  const guardGeo = new THREE.BoxGeometry(0.42, 0.055, 0.085);
  const gripGeo = new THREE.CylinderGeometry(0.035, 0.042, 0.36, 7);
  const pommelGeo = new THREE.SphereGeometry(0.058, 8, 8);
  disposables.push(bladeGeo, guardGeo, gripGeo, pommelGeo);

  const swords = [];
  const rand = (seed) => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // Layer 1: Iconic dense concave overlapping FAN of forged swords forming the solid curved backrest (72 broad blades)
  for (let i = 0; i < 72; i++) {
    const ring = i < 38 ? 0 : 1;
    const idx = ring === 0 ? i : i - 38;
    const total = ring === 0 ? 38 : 34;
    const u = (idx / (total - 1)) * 2 - 1; // -1 .. +1
    const absU = Math.abs(u);

    // Concave crescent wrapping cleanly behind the sitter
    const angle = u * 1.18;
    const r = ring === 0 ? 1.18 : 1.38;
    const x = Math.sin(angle) * r * 1.18;
    const z = -Math.cos(angle) * r * 0.68 - 0.12;

    // Dramatic soaring asymmetrical crown silhouette matching HBO Red Keep Throne
    const height = (ring === 0 ? 3.9 : 4.6) * (1 - absU * 0.48) + 0.9 + rand(i + 10) * 0.85;
    swords.push({
      pos: new THREE.Vector3(x, 0.55 + absU * 0.15, z),
      rot: new THREE.Euler(
        -0.16 - ring * 0.08 + (rand(i + 20) - 0.5) * 0.08,
        angle * 0.85,
        -u * (0.48 + ring * 0.14) + (rand(i + 30) - 0.5) * 0.1
      ),
      scale: new THREE.Vector3(1.12 + rand(i + 40) * 0.45, height, 1.0),
      hiltPos: 0.0,
    });
  }

  // Layer 2: Swept forward molten blade shoulders & razor armrests (44 blades)
  for (let i = 0; i < 44; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const t = Math.floor(i / 2) / 22;
    const x = side * (1.06 + t * 0.62 + (rand(i + 100) - 0.5) * 0.18);
    const z = 0.88 - t * 1.55;
    const h = 1.9 + t * 1.45 + rand(i + 110) * 0.55;
    swords.push({
      pos: new THREE.Vector3(x, 0.58 + t * 0.4, z),
      rot: new THREE.Euler(
        0.72 - t * 0.52 + (rand(i + 120) - 0.5) * 0.18,
        side * (0.55 - t * 0.35),
        side * -(0.35 + t * 0.25)
      ),
      scale: new THREE.Vector3(0.95 + rand(i + 130) * 0.35, h, 0.95),
      hiltPos: 0.0,
    });
  }

  // Layer 3: Sculpted horizontal forged sword hilt band across the molten seat base (36 blades)
  for (let i = 0; i < 36; i++) {
    const u = (i / 35) * 2 - 1;
    const angle = u * 1.1;
    const x = Math.sin(angle) * 1.55;
    const z = Math.cos(angle) * 0.95 + 0.3;
    const h = 1.2 + rand(i + 200) * 0.9;
    swords.push({
      pos: new THREE.Vector3(x, 0.18, z),
      rot: new THREE.Euler(1.18 + (rand(i + 210) - 0.5) * 0.22, angle, (rand(i + 220) - 0.5) * 0.3),
      scale: new THREE.Vector3(0.95, h, 0.95),
      hiltPos: 0.0,
    });
  }

  const count = swords.length;
  const blades = new THREE.InstancedMesh(bladeGeo, polishedSteel, count);
  const guards = new THREE.InstancedMesh(guardGeo, smokedSteel, count);
  const grips = new THREE.InstancedMesh(gripGeo, smokedSteel, count);
  const pommels = new THREE.InstancedMesh(pommelGeo, bronzeHilt, count);

  const d = new THREE.Object3D();
  const q = new THREE.Quaternion();
  const tmp = new THREE.Vector3();

  swords.forEach((sw, i) => {
    d.position.copy(sw.pos);
    d.rotation.copy(sw.rot);
    d.scale.copy(sw.scale);
    d.updateMatrix();
    blades.setMatrixAt(i, d.matrix);

    q.setFromEuler(sw.rot);
    d.scale.set(1, 1, 1);

    tmp.set(0, -0.02, 0).applyQuaternion(q).add(sw.pos);
    d.position.copy(tmp);
    d.rotation.copy(sw.rot);
    d.updateMatrix();
    guards.setMatrixAt(i, d.matrix);

    tmp.set(0, -0.21, 0).applyQuaternion(q).add(sw.pos);
    d.position.copy(tmp);
    d.updateMatrix();
    grips.setMatrixAt(i, d.matrix);

    tmp.set(0, -0.4, 0).applyQuaternion(q).add(sw.pos);
    d.position.copy(tmp);
    d.updateMatrix();
    pommels.setMatrixAt(i, d.matrix);
  });

  blades.instanceMatrix.needsUpdate = true;
  guards.instanceMatrix.needsUpdate = true;
  grips.instanceMatrix.needsUpdate = true;
  pommels.instanceMatrix.needsUpdate = true;
  group.add(blades, guards, grips, pommels);

  return group;
}

// ---------- Ornate Open-Cage Brazier with Soft Layered Flame Sprites ----------

function buildIronBrazier(x, y, z, ironMat, bronzeMat, flameTex, disposables) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Heavy octagonal plinth + fluted pedestal + ribbed iron fire basket
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.28, 8), ironMat);
  plinth.position.y = 0.14;
  g.add(plinth);

  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 1.35, 8), ironMat);
  leg.position.y = 0.94;
  g.add(leg);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 6, 12), bronzeMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.62;
  g.add(collar);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.32, 0.42, 8), ironMat);
  bowl.position.y = 1.8;
  g.add(bowl);

  // Glowing ember bed
  const coalMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
  disposables.push(coalMat);
  const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.4, 0.12, 8), coalMat);
  coals.position.y = 2.02;
  g.add(coals);

  // Soft additive flame billboard sprites (replaces ugly orange cones!)
  const sprites = [];
  for (let i = 0; i < 3; i++) {
    const sMat = new THREE.SpriteMaterial({
      map: flameTex,
      color: i === 0 ? 0xffe49c : i === 1 ? 0xff9834 : 0xe84d1a,
      transparent: true,
      opacity: i === 0 ? 0.95 : 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(sMat);
    const sp = new THREE.Sprite(sMat);
    sp.position.set((i - 1) * 0.1, 2.52 + i * 0.18, (i === 1 ? 0.05 : -0.04));
    const baseS = i === 0 ? 1.05 : i === 1 ? 1.5 : 1.75;
    sp.scale.set(baseS * 0.85, baseS * 1.35, 1);
    g.add(sp);
    sprites.push({ sprite: sp, baseS, offset: i * 1.3 });
  }

  return { group: g, sprites, basePos: new THREE.Vector3(x, y + 2.75, z) };
}

// ---------- Main Exported Red Keep Great Hall ----------

export function buildRedKeepHall(scene, domains, domainFilter) {
  const disposables = [];
  const textures = [];

  const floorTex = createMarbleFloorTextures();
  const wallTex = createRedKeepStoneTextures();
  const lancetTex = createLancetWindowTexture();
  const roseTex = createRoseWindowTexture();
  const bannerTex = createBannerTexture();
  const carpetTex = createCarpetTexture();
  const flameTex = createFlameSpriteTexture();
  const lightPoolTex = createLightPoolTexture();
  const rayTex = createGodRayTexture();
  textures.push(
    floorTex.map, floorTex.bumpMap, floorTex.roughnessMap,
    wallTex.map, wallTex.bumpMap,
    lancetTex, roseTex, bannerTex, carpetTex,
    flameTex, lightPoolTex, rayTex
  );

  // Materials
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.06,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.72,
    metalness: 0.18,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.16,
    roughness: 0.88,
    metalness: 0.06,
  });
  const pierMat = new THREE.MeshStandardMaterial({
    color: 0x5c362a,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.82,
    metalness: 0.12,
  });
  const daisMat = new THREE.MeshStandardMaterial({
    color: 0x3d251d,
    bumpMap: wallTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.82,
    metalness: 0.08,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x2d1c16,
    roughness: 0.85,
    metalness: 0.14,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd6a250,
    metalness: 0.88,
    roughness: 0.28,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x26201e,
    metalness: 0.86,
    roughness: 0.36,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.84,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const carpetMat = new THREE.MeshStandardMaterial({
    map: carpetTex,
    roughness: 0.9,
    metalness: 0.04,
  });
  const lancetMat = new THREE.MeshBasicMaterial({
    map: lancetTex,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const rayMat = new THREE.MeshBasicMaterial({
    map: rayTex,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const poolMat = new THREE.MeshBasicMaterial({
    map: lightPoolTex,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(floorMat, wallMat, pierMat, daisMat, darkStoneMat, goldMat, ironMat, bannerMat, carpetMat, lancetMat, rayMat, poolMat);

  // ===== 1. Grand Checkered Marble Floor & Full-Length Crimson Carpet Runner =====
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 56), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.02, 0);
  scene.add(floor);

  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 34), carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.02, 7.6);
  scene.add(carpet);

  // Subtle bronze sanctum rings etched into the floor in front of the Throne
  for (const [r, op] of [[5.6, 0.3], [9.2, 0.16], [12.8, 0.1]]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.035, r + 0.035, 96),
      new THREE.MeshBasicMaterial({ color: 0xd09e54, transparent: true, opacity: op, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.03, -1.5);
    scene.add(ring);
  }

  // ===== 2. Faithful North-End Raised Red Keep Dais & Broad Staircase =====
  const throneZ = -15.4;
  const daisGroup = new THREE.Group();
  daisGroup.position.set(0, 0, throneZ);

  // Sweeping wide lower Red Keep platform against the North apse
  const basePlat = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.85, 9.6), daisMat);
  basePlat.position.set(0, 0.42, 0.4);
  daisGroup.add(basePlat);
  const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.14, 9.9), goldMat);
  baseTrim.position.set(0, 0.84, 0.4);
  daisGroup.add(baseTrim);

  // Upper sovereign dais
  const upperPlat = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.35, 6.2), daisMat);
  upperPlat.position.set(0, 1.52, -0.8);
  daisGroup.add(upperPlat);
  const upperTrim = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.12, 6.45), goldMat);
  upperTrim.position.set(0, 2.2, -0.8);
  daisGroup.add(upperTrim);

  // Monumental 10-step central sandstone staircase rising from the crimson carpet
  for (let i = 0; i < 10; i++) {
    const sw = i < 4 ? 5.8 : 4.6;
    const stair = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.24, 0.65), daisMat);
    stair.position.set(0, 0.12 + i * 0.22, 6.4 - i * 0.56);
    daisGroup.add(stair);
  }
  const carpetStair = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 6.4), carpetMat);
  carpetStair.rotation.x = -Math.PI / 2 + 0.37;
  carpetStair.position.set(0, 1.15, 3.8);
  daisGroup.add(carpetStair);

  // Flanking carved stone staircase balustrades
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.5, 5.8), pierMat);
    rail.position.set(side * 2.95, 1.18, 3.9);
    rail.rotation.x = 0.32;
    daisGroup.add(rail);

    const newel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.4, 1.15), pierMat);
    newel.position.set(side * 3.15, 1.2, 6.8);
    daisGroup.add(newel);
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), goldMat);
    finial.position.set(side * 3.15, 2.65, 6.8);
    daisGroup.add(finial);
  }

  scene.add(daisGroup);

  // Authentic Sculpted Overlapping-Blade Iron Throne at the apex!
  const throne = buildAuthenticIronThrone(disposables);
  throne.position.set(0, 2.24, throneZ - 1.25);
  scene.add(throne);

  // ===== 3. Towering Clustered Gothic Piers, Vault Ribs, Windows & Light Pools =====
  const colZ = [-18.5, -10.5, -2.5, 5.5, 13.5, 20.5];
  const colX = 15.8;
  const colH = 15.0;
  const banners = [];

  colZ.forEach((z, idx) => {
    for (const side of [-1, 1]) {
      const pier = new THREE.Group();
      pier.position.set(side * colX, 0, z);

      // Massive square plinth + clustered shaft + carved capital
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.6), darkStoneMat);
      base.position.y = 0.7;
      pier.add(base);

      const core = new THREE.Mesh(new THREE.BoxGeometry(1.75, colH, 1.75), pierMat);
      core.position.y = colH / 2 + 0.5;
      pier.add(core);

      // 4 attached colonnettes giving authentic cathedral depth
      for (const [ox, oz] of [[-0.85, 0], [0.85, 0], [0, -0.85], [0, 0.85]]) {
        const sub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, colH, 10), darkStoneMat);
        sub.position.set(ox, colH / 2 + 0.5, oz);
        pier.add(sub);
      }

      const collar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 2.3), goldMat);
      collar.position.y = colH - 0.5;
      pier.add(collar);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.0, 2.8), darkStoneMat);
      cap.position.y = colH + 0.3;
      pier.add(cap);

      scene.add(pier);

      // Hanging crimson-and-gold royal banner mounted high on every inner pier!
      if (idx >= 1 && idx <= 4) {
        const bHolder = new THREE.Group();
        bHolder.position.set(side * (colX - 1.3), 12.2, z);
        bHolder.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;

        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8), goldMat);
        bar.rotation.z = Math.PI / 2;
        bHolder.add(bar);

        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 7.2), bannerMat);
        cloth.position.y = -3.65;
        bHolder.add(cloth);
        scene.add(bHolder);
        banners.push({ group: cloth, phase: idx * 1.15 + (side === 1 ? 0.6 : 0) });
      }
    }

    // Pointed Gothic Transverse Ribbed Vault Arch spanning overhead
    for (const side of [-1, 1]) {
      const archCurve = new THREE.CubicBezierCurve3(
        new THREE.Vector3(side * colX, colH + 0.6, z),
        new THREE.Vector3(side * colX * 0.82, colH + 6.6, z),
        new THREE.Vector3(side * 2.5, colH + 8.6, z),
        new THREE.Vector3(0, colH + 9.2, z)
      );
      const archGeo = new THREE.TubeGeometry(archCurve, 22, 0.46, 8, false);
      disposables.push(archGeo);
      scene.add(new THREE.Mesh(archGeo, darkStoneMat));
    }

    const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), goldMat);
    boss.position.set(0, colH + 9.1, z);
    scene.add(boss);

    // Tall Pointed Stained-Glass Lancet Windows + Golden God-Rays + Floor Light Pools!
    if (idx < colZ.length - 1) {
      const wz = (z + colZ[idx + 1]) / 2;
      for (const side of [-1, 1]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 11.2), lancetMat);
        win.position.set(side * (colX + 3.05), 8.2, wz);
        win.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(win);

        // Diagonal golden sunlight beams & warm floor light pools (right side stronger like King's Landing morning sun!)
        if (side === 1 && idx <= 3) {
          const ray = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 22), rayMat);
          ray.position.set(8.6, 6.2, wz);
          ray.rotation.z = -0.78;
          scene.add(ray);

          const pool = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 6.0), poolMat);
          pool.rotation.x = -Math.PI / 2;
          pool.position.set(3.5, 0.035, wz);
          scene.add(pool);
        }
      }
    }
  });

  // Side Red-Sandstone Curtain Walls & Upper Gallery Ledges
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 26, 54), wallMat);
    wall.position.set(side * (colX + 3.9), 13.0, 0);
    scene.add(wall);

    const gallery = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.85, 50), darkStoneMat);
    gallery.position.set(side * (colX + 1.8), 10.6, 0);
    scene.add(gallery);
  }

  // Enclosed Cathedral Vault Ceiling
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x1b120e, roughness: 0.94, metalness: 0.08 });
  disposables.push(ceilingMat);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(44, 54), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 24.4, 0);
  scene.add(ceiling);

  // Corner Stone Buttresses
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(3.4, 26, 3.4), darkStoneMat);
      c.position.set(sx * (colX + 3.0), 13.0, sz * 23.6);
      scene.add(c);
    }
  }

  // ===== 4. Grand North Apse Wall Behind the Iron Throne & Stained-Glass Rose Window =====
  const apseWall = new THREE.Mesh(new THREE.BoxGeometry(44, 26, 2.2), wallMat);
  apseWall.position.set(0, 12.5, -24.4);
  scene.add(apseWall);

  for (const side of [-1, 1]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(2.6, 25, 3.0), darkStoneMat);
    pil.position.set(side * 8.0, 12.5, -23.1);
    scene.add(pil);

    const apseWin = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 12.4), lancetMat);
    apseWin.position.set(side * 12.2, 9.6, -23.1);
    scene.add(apseWin);

    // Tall royal crimson banners flanking the Throne Apse
    const bh = new THREE.Group();
    bh.position.set(side * 8.0, 14.2, -21.3);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.8, 8), goldMat);
    bar.rotation.z = Math.PI / 2;
    bh.add(bar);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 10.4), bannerMat);
    cloth.position.y = -5.25;
    bh.add(cloth);
    scene.add(bh);
    banners.push({ group: cloth, phase: side === 1 ? 2.2 : 0.8 });
  }

  // Towering Glowing Stained-Glass Rose Window framing the Iron Throne!
  const rose = new THREE.Mesh(
    new THREE.CircleGeometry(6.0, 48),
    new THREE.MeshBasicMaterial({ map: roseTex })
  );
  rose.position.set(0, 11.4, -23.1);
  scene.add(rose);
  const roseRim = new THREE.Mesh(new THREE.TorusGeometry(6.14, 0.42, 10, 48), darkStoneMat);
  roseRim.position.set(0, 11.4, -22.9);
  scene.add(roseRim);
  const roseGold = new THREE.Mesh(new THREE.TorusGeometry(5.82, 0.1, 8, 48), goldMat);
  roseGold.position.set(0, 11.4, -22.8);
  scene.add(roseGold);

  // Subtle Monumental South Entrance Wall with Oak & Iron Great Doors (360° enclosure)
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(44, 26, 2.2), wallMat);
  southWall.position.set(0, 12.5, 25.0);
  scene.add(southWall);

  const doorOak = new THREE.MeshStandardMaterial({ color: 0x331f16, roughness: 0.84, metalness: 0.12 });
  disposables.push(doorOak);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(7.6, 11.0, 1.4), darkStoneMat);
  frame.position.set(0, 5.5, 23.6);
  scene.add(frame);
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.95, 9.6, 0.45), doorOak);
    leaf.position.set(side * 1.52, 4.8, 23.2);
    scene.add(leaf);
    for (const hy of [2.2, 4.9, 7.6]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.22, 0.12), ironMat);
      strap.position.set(side * 1.52, hy, 22.92);
      scene.add(strap);
    }
    const knocker = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 6, 16), goldMat);
    knocker.position.set(side * 0.56, 4.2, 22.86);
    scene.add(knocker);
  }
  const southRose = new THREE.Mesh(
    new THREE.CircleGeometry(3.8, 36),
    new THREE.MeshBasicMaterial({ map: roseTex })
  );
  southRose.position.set(0, 15.8, 23.5);
  southRose.rotation.y = Math.PI;
  scene.add(southRose);
  const southRoseRim = new THREE.Mesh(new THREE.TorusGeometry(3.92, 0.3, 8, 36), darkStoneMat);
  southRoseRim.position.set(0, 15.8, 23.38);
  scene.add(southRoseRim);

  // ===== 5. Eight Forged-Iron Braziers with Soft Flickering Flame Sprites =====
  const braziers = [];
  const brazierCoords = [
    [-5.8, 0.85, throneZ + 4.4, true],
    [5.8, 0.85, throneZ + 4.4, true],
    [-4.8, 0.0, -5.0, true],
    [4.8, 0.0, -5.0, true],
    [-5.6, 0.0, 4.0, false],
    [5.6, 0.0, 4.0, false],
    [-5.6, 0.0, 13.0, false],
    [5.6, 0.0, 13.0, false],
  ];
  brazierCoords.forEach(([bx, by, bz, hasLight], i) => {
    const b = buildIronBrazier(bx, by, bz, ironMat, goldMat, flameTex, disposables);
    scene.add(b.group);
    let light = null;
    if (hasLight) {
      light = new THREE.PointLight(0xff9438, 3.6, 22, 1.45);
      light.position.copy(b.basePos);
      scene.add(light);
    }
    braziers.push({ ...b, light, phase: i * 1.6 + Math.random() });
  });

  // ===== 6. Hanging Iron Ring Chandeliers =====
  const chandeliers = [];
  for (const cz of [-6.0, 8.0]) {
    const cg = new THREE.Group();
    cg.position.set(0, 14.8, cz);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 9.6, 6), ironMat);
    chain.position.y = 4.8;
    cg.add(chain);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.1, 6, 24), ironMat);
    ring.rotation.x = Math.PI / 2;
    cg.add(ring);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const flame = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: flameTex,
          color: 0xffd278,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      flame.position.set(Math.cos(a) * 2.4, 0.25, Math.sin(a) * 2.4);
      flame.scale.set(0.45, 0.65, 1);
      cg.add(flame);
    }
    const cLight = new THREE.PointLight(0xffb866, 2.2, 24, 1.5);
    cg.add(cLight);
    scene.add(cg);
    chandeliers.push({ light: cLight, phase: cz * 0.4 });
  }

  // ===== 7. Radial Room Beacons (grounded gently in front of the Throne) =====
  const domCount = Math.max(1, domains.length);
  const domainLabelAnchors = [];
  domains.forEach((dom, i) => {
    const angle = (i / domCount) * Math.PI * 2 - Math.PI / 2;
    const rx = Math.cos(angle) * 10.6;
    const rz = Math.sin(angle) * 8.2 - 1.0;

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.26, 0.24, 8),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(dom.color || '#c89b5a'),
        emissive: new THREE.Color(dom.color || '#c89b5a'),
        emissiveIntensity: 0.72,
        roughness: 0.35,
      })
    );
    beacon.position.set(rx, 0.12, rz);
    scene.add(beacon);

    domainLabelAnchors.push({
      id: `dom_${dom.id}`,
      text: dom.name.toUpperCase(),
      color: dom.color,
      isDomain: true,
      pos: new THREE.Vector3(rx, 0.65, rz),
      dimmed: Boolean(domainFilter && domainFilter !== dom.id),
    });
  });

  // ===== 8. Warm Golden Dust Motes =====
  const moteCount = 300;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 30;
    motePos[i * 3 + 1] = 0.6 + Math.random() * 17;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 38;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xffd584,
    size: 0.24,
    map: lightPoolTex,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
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
    flameTex,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}
