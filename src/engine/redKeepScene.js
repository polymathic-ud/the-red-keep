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

// ---------- Forged Heat-Blackened Steel & Mist Halo Textures ----------

function createForgedSteelTextures() {
  const s = 256;
  const col = createCanvas(s, s);
  const bump = createCanvas(s, s);
  const cCtx = col.getContext('2d');
  const bCtx = bump.getContext('2d');

  // Weathered gunmetal base with charred soot & oxidized bronze warmth
  // (Kept mid-bright because Three.js multiplies material.color * map!)
  cCtx.fillStyle = '#8d7d6c';
  cCtx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, s, s);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * s;
    const w = 1 + Math.random() * 5;
    const warm = Math.random() > 0.42;
    const lum = 92 + Math.floor(Math.random() * 88);
    cCtx.fillStyle = warm
      ? `rgba(${lum + 24},${lum + 10},${lum - 8},0.28)`
      : `rgba(${lum},${lum + 2},${lum + 6},0.25)`;
    cCtx.fillRect(x, 0, w, s);

    const b = 96 + Math.floor(Math.random() * 64);
    bCtx.fillStyle = `rgba(${b},${b},${b},0.24)`;
    bCtx.fillRect(x, 0, w, s);
  }

  // Subtle hammered pits / battle nicks
  for (let i = 0; i < 180; i++) {
    const px = Math.random() * s;
    const py = Math.random() * s;
    const r = 1.5 + Math.random() * 4;
    cCtx.fillStyle = Math.random() > 0.5 ? 'rgba(32,26,22,0.38)' : 'rgba(224,206,180,0.28)';
    cCtx.beginPath();
    cCtx.arc(px, py, r, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = 'rgba(40,40,40,0.35)';
    bCtx.beginPath();
    bCtx.arc(px, py, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Crisp metallic blade bevel highlight streaks
  const cg = cCtx.createLinearGradient(0, 0, s, 0);
  cg.addColorStop(0, 'rgba(34,28,22,0.38)');
  cg.addColorStop(0.28, 'rgba(232,216,192,0.34)');
  cg.addColorStop(0.5, 'rgba(62,52,44,0.32)');
  cg.addColorStop(0.72, 'rgba(242,226,200,0.36)');
  cg.addColorStop(1, 'rgba(34,28,22,0.38)');
  cCtx.fillStyle = cg;
  cCtx.fillRect(0, 0, s, s);

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

function createThroneHaloTexture() {
  const s = 512;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  // Smoky cool-silver/warm backlit mist radiating behind the sword crown
  const rg = ctx.createRadialGradient(s / 2, s * 0.52, s * 0.08, s / 2, s * 0.52, s * 0.5);
  rg.addColorStop(0, 'rgba(248, 236, 214, 0.65)');
  rg.addColorStop(0.38, 'rgba(196, 202, 214, 0.36)');
  rg.addColorStop(0.72, 'rgba(116, 120, 130, 0.14)');
  rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, s, s);

  // Soft radiating smoke rays mimicking dramatic throne room haze
  ctx.save();
  ctx.translate(s / 2, s * 0.54);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    const lg = ctx.createLinearGradient(0, 0, 0, -s * 0.48);
    lg.addColorStop(0, 'rgba(255, 244, 224, 0.22)');
    lg.addColorStop(0.55, 'rgba(198, 206, 220, 0.1)');
    lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(-6, -24);
    ctx.lineTo(-28 - (i % 3) * 10, -s * 0.49);
    ctx.lineTo(28 + (i % 3) * 10, -s * 0.49);
    ctx.lineTo(6, -24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- Reference-Exact HBO Iron Throne Sculpt ----------

function buildAuthenticIronThrone(disposables) {
  const group = new THREE.Group();
  const steelTex = createForgedSteelTextures();
  const haloTex = createThroneHaloTexture();
  disposables.push(steelTex.map, steelTex.bumpMap, haloTex);

  const forgedBladeMat = new THREE.MeshStandardMaterial({
    color: 0xcab8a2,
    map: steelTex.map,
    bumpMap: steelTex.bumpMap,
    bumpScale: 0.08,
    metalness: 0.84,
    roughness: 0.36,
    envMapIntensity: 1.8,
  });
  const rimSteelMat = new THREE.MeshStandardMaterial({
    color: 0xe6d8c3,
    map: steelTex.map,
    bumpMap: steelTex.bumpMap,
    bumpScale: 0.05,
    metalness: 0.88,
    roughness: 0.26,
    envMapIntensity: 2.0,
  });
  const hiltIronMat = new THREE.MeshStandardMaterial({
    color: 0x9b8a77,
    bumpMap: steelTex.bumpMap,
    bumpScale: 0.07,
    metalness: 0.8,
    roughness: 0.38,
    envMapIntensity: 1.5,
  });
  const pommelMat = new THREE.MeshStandardMaterial({
    color: 0xd6b47e,
    metalness: 0.9,
    roughness: 0.28,
    envMapIntensity: 1.75,
  });
  const charredCoreMat = new THREE.MeshStandardMaterial({
    color: 0x261e1a,
    metalness: 0.65,
    roughness: 0.62,
    envMapIntensity: 0.8,
  });
  disposables.push(forgedBladeMat, rimSteelMat, hiltIronMat, pommelMat, charredCoreMat);

  // Subtle smoky backlit rim halo directly behind the rounded sword crown
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  disposables.push(haloMat);
  const haloSprite = new THREE.Sprite(haloMat);
  haloSprite.position.set(0, 3.25, -1.35);
  haloSprite.scale.set(8.8, 9.8, 1);
  group.add(haloSprite);

  // 1) Solid fused forged-iron core silhouette (prevents see-through gaps!)
  // Flared trapezoidal pedestal base matching the HBO front silhouette
  const baseShape = new THREE.Shape();
  baseShape.moveTo(-2.12, 0);
  baseShape.lineTo(2.12, 0);
  baseShape.lineTo(1.38, 1.52);
  baseShape.lineTo(-1.38, 1.52);
  baseShape.closePath();
  const baseCoreGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 1.9,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  baseCoreGeo.translate(0, 0, -1.15);
  group.add(new THREE.Mesh(baseCoreGeo, charredCoreMat));

  // Heavy recessed dark rectangular seat slab (no sofa cushion!)
  const seatSlabGeo = new THREE.BoxGeometry(1.75, 0.24, 1.32);
  const seatSlab = new THREE.Mesh(seatSlabGeo, charredCoreMat);
  seatSlab.position.set(0, 1.44, 0.02);
  group.add(seatSlab);

  // Chunky upright iron armrest pillars framing the dark seat recess
  const armPillarGeo = new THREE.BoxGeometry(0.42, 0.92, 1.18);
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(armPillarGeo, charredCoreMat);
    pillar.position.set(side * 1.06, 1.72, 0.04);
    pillar.rotation.z = side * 0.07;
    group.add(pillar);
  }

  // Dense tall gothic-arch backrest core backing plate (zero gaps behind blades!)
  const backShape = new THREE.Shape();
  backShape.moveTo(-1.24, 1.32);
  backShape.quadraticCurveTo(-1.58, 2.95, -1.2, 4.18);
  backShape.quadraticCurveTo(-0.68, 5.18, 0, 5.36);
  backShape.quadraticCurveTo(0.68, 5.18, 1.2, 4.18);
  backShape.quadraticCurveTo(1.58, 2.95, 1.24, 1.32);
  backShape.closePath();
  const backCoreGeo = new THREE.ExtrudeGeometry(backShape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  backCoreGeo.translate(0, 0, -1.16);
  group.add(new THREE.Mesh(backCoreGeo, charredCoreMat));

  // Shared high-detail tapered broadsword blade with bevel & central diamond ridge
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.145, 0);
  bladeShape.lineTo(0.145, 0);
  bladeShape.lineTo(0.102, 0.72);
  bladeShape.lineTo(0, 1.0);
  bladeShape.lineTo(-0.102, 0.72);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.014,
    bevelSegments: 1,
  });
  bladeGeo.center();
  bladeGeo.translate(0, 0.5, 0);

  // Heavy flat bar sword for the woven lattice & front X-crosses
  const barBladeGeo = new THREE.BoxGeometry(0.18, 1.0, 0.075);
  const guardGeo = new THREE.BoxGeometry(0.46, 0.075, 0.12);
  const gripGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.42, 8);
  const pommelGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.065, 10);
  pommelGeo.rotateX(Math.PI / 2);

  disposables.push(
    baseCoreGeo, seatSlabGeo, armPillarGeo, backCoreGeo,
    bladeGeo, barBladeGeo, guardGeo, gripGeo, pommelGeo
  );

  const rand = (seed) => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  const haloBlades = [];
  const latticeBars = [];
  const hilts = [];

  // 2) OUTER RADIAL CROWN HALO — Tall regal Gothic arch matching HBO reference proportions
  for (let ring = 0; ring < 2; ring++) {
    const count = ring === 0 ? 38 : 30;
    for (let i = 0; i < count; i++) {
      const u = (i / (count - 1)) * 2 - 1; // -1 (left lower) .. 0 (crown) .. +1 (right lower)
      const absU = Math.abs(u);
      const angle = u * (ring === 0 ? 1.32 : 1.12);
      const archRx = ring === 0 ? 1.36 : 1.24;
      const archRy = ring === 0 ? 2.75 : 3.05;
      const cx = Math.sin(angle) * archRx;
      const cy = 2.78 + Math.cos(angle) * archRy * 0.62 - absU * 0.28;
      const cz = ring === 0 ? -0.46 : -0.78;

      const bladeLen = (ring === 0 ? 2.15 : 2.45) - absU * (ring === 0 ? 0.68 : 0.58) + rand(i * 7 + ring * 50) * 0.32;
      haloBlades.push({
        pos: new THREE.Vector3(cx, cy, cz),
        rot: new THREE.Euler(
          -0.08 - ring * 0.06 + (rand(i + 13) - 0.5) * 0.06,
          u * 0.14,
          -u * (ring === 0 ? 1.05 : 0.88) + (rand(i + 31) - 0.5) * 0.07
        ),
        scale: new THREE.Vector3(1.02 + rand(i + 71) * 0.22, bladeLen, 1.0),
      });
    }
  }

  // 3) DENSE CRISS-CROSSED WOVEN BACKREST LATTICE (thick overlapping diagonal flat bars)
  for (let i = 0; i < 42; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const t = Math.floor(i / 2) / 20; // 0..1
    const y = 1.68 + t * 2.7;
    const widthScale = Math.sin(t * Math.PI * 0.88 + 0.2) * 1.1 + 0.4;
    const x = (rand(i * 11 + 5) - 0.5) * widthScale * 1.45;
    const z = -0.32 + (i % 3) * 0.06 - rand(i + 99) * 0.08;
    const tilt = dir * (0.26 + rand(i + 201) * 0.38);
    latticeBars.push({
      pos: new THREE.Vector3(x, y, z),
      rot: new THREE.Euler(0.06 + (rand(i + 14) - 0.5) * 0.1, dir * 0.12, tilt),
      scale: new THREE.Vector3(0.92 + rand(i + 45) * 0.5, 1.65 + rand(i + 62) * 1.35, 1.05),
    });
  }

  // 4) FRONT FLARED PEDESTAL SKIRT — vertical forged blades + iconic X-crossed diagonal bars!
  for (let i = 0; i < 16; i++) {
    const u = (i / 15) * 2 - 1;
    const x = u * 1.56;
    const z = 0.72 + (1 - Math.abs(u)) * 0.12 + (rand(i + 300) - 0.5) * 0.08;
    latticeBars.push({
      pos: new THREE.Vector3(x, 0.72, z),
      rot: new THREE.Euler(-0.08, u * 0.16, -u * 0.16 + (rand(i + 320) - 0.5) * 0.08),
      scale: new THREE.Vector3(1.0 + rand(i + 340) * 0.3, 1.55 + rand(i + 360) * 0.42, 1.25),
    });
  }
  // Dramatic thick X-crossed sword bars welded straight across the lower front skirt!
  latticeBars.push(
    { pos: new THREE.Vector3(-0.36, 0.42, 0.9), rot: new THREE.Euler(-0.06, 0, -1.04), scale: new THREE.Vector3(1.38, 2.75, 1.45) },
    { pos: new THREE.Vector3(0.36, 0.42, 0.92), rot: new THREE.Euler(-0.06, 0, 1.04), scale: new THREE.Vector3(1.38, 2.75, 1.45) },
    { pos: new THREE.Vector3(0, 0.24, 0.94), rot: new THREE.Euler(-0.04, 0, 1.48), scale: new THREE.Vector3(1.18, 3.0, 1.35) },
    { pos: new THREE.Vector3(-0.98, 0.95, 0.78), rot: new THREE.Euler(-0.08, 0.12, -0.34), scale: new THREE.Vector3(1.35, 1.95, 1.4) },
    { pos: new THREE.Vector3(0.98, 0.95, 0.78), rot: new THREE.Euler(-0.08, -0.12, 0.34), scale: new THREE.Vector3(1.35, 1.95, 1.4) }
  );
  // Sloping flank reinforcement blades
  for (const side of [-1, 1]) {
    for (let k = 0; k < 8; k++) {
      const t = k / 7;
      latticeBars.push({
        pos: new THREE.Vector3(side * (2.06 - t * 0.78), 0.18 + t * 1.65, 0.56 - t * 0.65),
        rot: new THREE.Euler(0.18, side * 0.45, side * (0.48 - t * 0.12)),
        scale: new THREE.Vector3(1.1, 1.3 + rand(k + 400 + side) * 0.6, 1.2),
      });
    }
  }

  // 5) SIGNATURE HBO CENTRAL HILT / GRIP / CROSSGUARD / POMMEL CLUSTERS
  // Tightly packed downward-angled hilts woven across the upper-middle backrest face
  for (let i = 0; i < 34; i++) {
    const row = Math.floor(i / 7);
    const col = i % 7;
    const u = ((col + (row % 2) * 0.35) / 6.35) * 2 - 1;
    const spread = 1.0 - row * 0.08;
    const x = u * spread * 1.08 + (rand(i + 500) - 0.5) * 0.14;
    const y = 3.92 - row * 0.46 + (rand(i + 520) - 0.5) * 0.16;
    if (Math.abs(x) > 1.18 && y > 3.6) continue;
    const z = -0.12 + (row % 2) * 0.09 + rand(i + 540) * 0.08;
    const rotZ = -u * 0.52 + (rand(i + 560) - 0.5) * 0.34;
    hilts.push({
      pos: new THREE.Vector3(x, y, z),
      rot: new THREE.Euler(0.24 + (rand(i + 580) - 0.5) * 0.25, u * 0.22, rotZ),
      scale: 0.92 + rand(i + 600) * 0.34,
      withShortBlade: true,
    });
  }

  // Protruding knobby pommels & crossguards lining the left & right sloping flanks (exact HBO silhouette!)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const t = i / 17; // bottom of skirt (0) -> top of armrest shoulder (1)
      const x = side * (2.18 - t * 0.88 + (rand(i + 700 + side) - 0.5) * 0.12);
      const y = 0.26 + t * 1.98;
      const z = 0.58 - t * 0.72 + (rand(i + 730 + side) - 0.5) * 0.38;
      hilts.push({
        pos: new THREE.Vector3(x, y, z),
        rot: new THREE.Euler(0.2 + (rand(i + 760) - 0.5) * 0.4, side * 0.55, side * -(0.85 + (rand(i + 790) - 0.5) * 0.45)),
        scale: 0.85 + rand(i + 810) * 0.32,
        withShortBlade: false,
      });
    }
  }

  // Populate InstancedMeshes
  const d = new THREE.Object3D();
  const q = new THREE.Quaternion();
  const tmp = new THREE.Vector3();

  const haloMesh = new THREE.InstancedMesh(bladeGeo, rimSteelMat, haloBlades.length);
  haloBlades.forEach((sw, i) => {
    d.position.copy(sw.pos);
    d.rotation.copy(sw.rot);
    d.scale.copy(sw.scale);
    d.updateMatrix();
    haloMesh.setMatrixAt(i, d.matrix);
  });
  haloMesh.instanceMatrix.needsUpdate = true;
  group.add(haloMesh);

  const latticeMesh = new THREE.InstancedMesh(barBladeGeo, forgedBladeMat, latticeBars.length);
  latticeBars.forEach((b, i) => {
    d.position.copy(b.pos);
    d.rotation.copy(b.rot);
    d.scale.copy(b.scale);
    d.updateMatrix();
    latticeMesh.setMatrixAt(i, d.matrix);
  });
  latticeMesh.instanceMatrix.needsUpdate = true;
  group.add(latticeMesh);

  const guardMesh = new THREE.InstancedMesh(guardGeo, hiltIronMat, hilts.length);
  const gripMesh = new THREE.InstancedMesh(gripGeo, hiltIronMat, hilts.length);
  const pommelMesh = new THREE.InstancedMesh(pommelGeo, pommelMat, hilts.length);
  const hiltBladeList = hilts.filter((h) => h.withShortBlade);
  const hiltBladeMesh = new THREE.InstancedMesh(barBladeGeo, rimSteelMat, hiltBladeList.length);

  hilts.forEach((h, i) => {
    q.setFromEuler(h.rot);
    d.rotation.copy(h.rot);
    d.scale.setScalar(h.scale);

    d.position.copy(h.pos);
    d.updateMatrix();
    guardMesh.setMatrixAt(i, d.matrix);

    tmp.set(0, 0.22 * h.scale, 0).applyQuaternion(q).add(h.pos);
    d.position.copy(tmp);
    d.updateMatrix();
    gripMesh.setMatrixAt(i, d.matrix);

    tmp.set(0, 0.44 * h.scale, 0).applyQuaternion(q).add(h.pos);
    d.position.copy(tmp);
    d.updateMatrix();
    pommelMesh.setMatrixAt(i, d.matrix);
  });

  hiltBladeList.forEach((h, i) => {
    q.setFromEuler(h.rot);
    d.rotation.copy(h.rot);
    d.scale.set(0.95 * h.scale, 1.32 * h.scale, 0.9);
    tmp.set(0, -0.68 * h.scale, 0).applyQuaternion(q).add(h.pos);
    d.position.copy(tmp);
    d.updateMatrix();
    hiltBladeMesh.setMatrixAt(i, d.matrix);
  });

  guardMesh.instanceMatrix.needsUpdate = true;
  gripMesh.instanceMatrix.needsUpdate = true;
  pommelMesh.instanceMatrix.needsUpdate = true;
  hiltBladeMesh.instanceMatrix.needsUpdate = true;
  group.add(guardMesh, gripMesh, pommelMesh, hiltBladeMesh);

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

export function buildRedKeepHall(scene, domains, domainFilter, options = {}) {
  const outerR = Math.max(96, options.outerRadius || 96);
  const domeR = Math.max(210, outerR * 2.15);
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

  // ===== Cosmic Sky Dome & Galactic Nebula Band Texture (Outer-Space Atmosphere) =====
  const createCosmicSkyTexture = () => {
    const cw = 1024;
    const ch = 512;
    const c = createCanvas(cw, ch);
    const ctx = c.getContext('2d');

    // Deep obsidian-midnight gradient with subtle warm hearth horizon beneath the Throne
    const bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, '#02040a');
    bg.addColorStop(0.32, '#060a18');
    bg.addColorStop(0.56, '#0d1020');
    bg.addColorStop(0.76, '#15101a');
    bg.addColorStop(1, '#0b0709');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    // Subtle sweeping Milky-Way dust band in muted indigo, silver-slate & faint bronze
    ctx.save();
    ctx.translate(cw * 0.5, ch * 0.44);
    ctx.rotate(-0.22);
    const band = ctx.createLinearGradient(0, -140, 0, 140);
    band.addColorStop(0, 'rgba(30, 48, 86, 0)');
    band.addColorStop(0.3, 'rgba(66, 86, 134, 0.14)');
    band.addColorStop(0.5, 'rgba(138, 128, 168, 0.22)');
    band.addColorStop(0.7, 'rgba(128, 92, 78, 0.12)');
    band.addColorStop(1, 'rgba(20, 26, 48, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(-cw, -140, cw * 2, 280);
    ctx.restore();

    // Soft atmospheric nebula blooms for galactic depth
    const nebulae = [
      [cw * 0.22, ch * 0.34, 190, 'rgba(68, 102, 162, 0.16)'],
      [cw * 0.78, ch * 0.42, 210, 'rgba(154, 88, 76, 0.13)'],
      [cw * 0.5, ch * 0.28, 220, 'rgba(116, 104, 164, 0.14)'],
      [cw * 0.5, ch * 0.62, 260, 'rgba(196, 132, 72, 0.08)'],
    ];
    for (const [nx, ny, nr, col] of nebulae) {
      const ng = ctx.createRadialGradient(nx, ny, 8, nx, ny, nr);
      ng.addColorStop(0, col);
      ng.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ng;
      ctx.fillRect(0, 0, cw, ch);
    }

    // Crisp painted micro-stars for seamless backdrop depth
    for (let i = 0; i < 900; i++) {
      const sx = Math.random() * cw;
      const sy = Math.random() * ch;
      const sr = 0.4 + Math.random() * 1.1;
      const alpha = 0.2 + Math.random() * 0.6;
      ctx.fillStyle = i % 5 === 0
        ? `rgba(255, 222, 174, ${alpha})`
        : i % 3 === 0
          ? `rgba(190, 214, 255, ${alpha})`
          : `rgba(240, 244, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const skyTex = createCosmicSkyTexture();
  textures.push(skyTex);

  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  disposables.push(skyMat);
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(domeR, 48, 32), skyMat);
  scene.add(skyDome);

  // ===== 0. Vast 3D Outer-Space Starfield (4,200 twinkling stars) =====
  const starCount = 4200;
  const starPos = new Float32Array(starCount * 3);
  const starCols = new Float32Array(starCount * 3);
  const palette = [
    new THREE.Color(0xdce8ff),
    new THREE.Color(0xfff4df),
    new THREE.Color(0xaec8ff),
    new THREE.Color(0xffd7a4),
    new THREE.Color(0xffffff),
  ];
  for (let i = 0; i < starCount; i++) {
    const r = outerR * 1.08 + Math.random() * (domeR - outerR * 1.15);
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi) + 6;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const sc = palette[i % palette.length];
    const bright = 0.55 + Math.random() * 0.45;
    starCols[i * 3] = sc.r * bright;
    starCols[i * 3 + 1] = sc.g * bright;
    starCols[i * 3 + 2] = sc.b * bright;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
  // Crisp radial circular star sprite (zero square corners!)
  const createStarSpriteTexture = () => {
    const sc = createCanvas(64, 64);
    const sCtx = sc.getContext('2d');
    const sg = sCtx.createRadialGradient(32, 32, 0, 32, 32, 30);
    sg.addColorStop(0, 'rgba(255,255,255,1)');
    sg.addColorStop(0.22, 'rgba(255,255,255,0.92)');
    sg.addColorStop(0.55, 'rgba(255,255,255,0.28)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    sCtx.fillStyle = sg;
    sCtx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(sc);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const starSpriteTex = createStarSpriteTexture();
  textures.push(starSpriteTex);

  const starMat = new THREE.PointsMaterial({
    size: 1.35,
    map: starSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    alphaTest: 0.02,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  disposables.push(starGeo, starMat);
  const starField = new THREE.Points(starGeo, starMat);
  scene.add(starField);

  // ===== 1. Monumental Circular Sanctum Platform Floating Inside the Cosmos =====
  const sanctumR = 23.0;
  floorTex.map.repeat.set(8, 8);
  floorTex.bumpMap.repeat.set(8, 8);
  floorTex.roughnessMap.repeat.set(8, 8);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(sanctumR, 72), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.02, -2.5);
  scene.add(floor);

  // Sculpted stone pedestal apron beneath the floating sanctum disk
  const diskGeo = new THREE.CylinderGeometry(sanctumR, sanctumR * 0.82, 2.8, 72);
  const diskMat = new THREE.MeshStandardMaterial({ color: 0x1a1314, roughness: 0.88, metalness: 0.25 });
  disposables.push(diskGeo, diskMat);
  const disk = new THREE.Mesh(diskGeo, diskMat);
  disk.position.set(0, -1.46, -2.5);
  scene.add(disk);

  // Outer carved gold balustrade rim circling the Sanctuary Platform
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(sanctumR, 0.36, 10, 96), goldMat);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.set(0, 0.08, -2.5);
  scene.add(rimRing);

  // Sweeping crimson carpet runway leading straight up to the Throne dais
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 26), carpetMat);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.02, 6.2);
  scene.add(carpet);

  // Inner astrolabe rings inlaid on the marble sanctum floor
  for (const [r, op] of [[6.8, 0.36], [12.5, 0.22], [18.5, 0.16]]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.045, r + 0.045, 96),
      new THREE.MeshBasicMaterial({ color: 0xd09e54, transparent: true, opacity: op, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.03, -2.5);
    scene.add(ring);
  }

  // ===== 2. Faithful North-Centered Raised Dais, Grand Staircase & HBO Iron Throne =====
  const throneZ = -11.5;
  const daisGroup = new THREE.Group();
  daisGroup.position.set(0, 0, throneZ);

  const basePlat = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.85, 9.8), daisMat);
  basePlat.position.set(0, 0.42, 0.4);
  daisGroup.add(basePlat);
  const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(15.9, 0.14, 10.1), goldMat);
  baseTrim.position.set(0, 0.84, 0.4);
  daisGroup.add(baseTrim);

  const upperPlat = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.35, 6.2), daisMat);
  upperPlat.position.set(0, 1.52, -0.8);
  daisGroup.add(upperPlat);
  const upperTrim = new THREE.Mesh(new THREE.BoxGeometry(9.3, 0.12, 6.45), goldMat);
  upperTrim.position.set(0, 2.2, -0.8);
  daisGroup.add(upperTrim);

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

  // Reference-Exact HBO Iron Throne at the cosmic heart!
  const throne = buildAuthenticIronThrone(disposables);
  throne.position.set(0, 2.24, throneZ - 1.25);
  scene.add(throne);

  // Exact spatial anchor hovering right through/above the Iron Throne crown for active threads
  const throneAnchor = new THREE.Vector3(0, 6.0, throneZ - 0.6);

  // Floating open-air Stained-Glass Rose Window Portal directly behind the Throne against the stars!
  const roseZ = throneZ - 6.8;
  const roseMat = new THREE.MeshBasicMaterial({ map: roseTex, transparent: true, opacity: 0.9 });
  disposables.push(roseMat);
  const rose = new THREE.Mesh(new THREE.CircleGeometry(6.8, 56), roseMat);
  rose.position.set(0, 10.6, roseZ);
  scene.add(rose);
  const roseRim = new THREE.Mesh(new THREE.TorusGeometry(6.95, 0.45, 12, 56), darkStoneMat);
  roseRim.position.set(0, 10.6, roseZ + 0.15);
  scene.add(roseRim);
  const roseGold = new THREE.Mesh(new THREE.TorusGeometry(6.58, 0.12, 8, 56), goldMat);
  roseGold.position.set(0, 10.6, roseZ + 0.28);
  scene.add(roseGold);

  // Majestic twin Gothic apse framing towers flanking the Rose Portal (open sky all around!)
  const banners = [];
  for (const side of [-1, 1]) {
    const tower = new THREE.Group();
    tower.position.set(side * 9.8, 0, roseZ + 0.6);
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 3.2), darkStoneMat);
    tBase.position.y = 0.9;
    tower.add(tBase);
    const tShaft = new THREE.Mesh(new THREE.BoxGeometry(2.1, 21.0, 2.1), pierMat);
    tShaft.position.y = 11.4;
    tower.add(tShaft);
    const tCollar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.35, 2.8), goldMat);
    tCollar.position.y = 20.5;
    tower.add(tCollar);
    const tSpire = new THREE.Mesh(new THREE.ConeGeometry(1.75, 4.2, 4), darkStoneMat);
    tSpire.rotation.y = Math.PI / 4;
    tSpire.position.y = 24.0;
    tower.add(tSpire);
    scene.add(tower);

    // Tall royal crimson banners flanking the Throne Portal
    const bh = new THREE.Group();
    bh.position.set(side * 9.8, 14.8, roseZ + 2.2);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8), goldMat);
    bar.rotation.z = Math.PI / 2;
    bh.add(bar);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 9.8), bannerMat);
    cloth.position.y = -4.9;
    bh.add(cloth);
    scene.add(bh);
    banners.push({ group: cloth, phase: side === 1 ? 2.2 : 0.8 });
  }

  // ===== 3. Grand Open-Sky Gothic Colonnade Ring (Amphitheater Framing the Cosmos) =====
  const colRadius = 21.6;
  const colCount = 10;
  for (let i = 0; i < colCount; i++) {
    const a = (i / colCount) * Math.PI * 2;
    const cx = Math.sin(a) * colRadius;
    const cz = Math.cos(a) * colRadius - 2.5;
    // Leave wide unobstructed North apse opening behind the rose portal AND South royal entrance sightline!
    if (cz < roseZ + 2.5) continue;
    if (Math.abs(cx) < 6.5 && cz > 10) continue;

    const pier = new THREE.Group();
    pier.position.set(cx, 0, cz);
    pier.lookAt(0, 0, -2.5);

    const pBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.2, 2.1), darkStoneMat);
    pBase.position.y = 0.6;
    pier.add(pBase);

    const pShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 13.8, 10), pierMat);
    pShaft.position.y = 8.0;
    pier.add(pShaft);

    const pCollar = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.12, 8, 16), goldMat);
    pCollar.rotation.x = Math.PI / 2;
    pCollar.position.y = 14.5;
    pier.add(pCollar);

    const pCap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 2.2), darkStoneMat);
    pCap.position.y = 15.2;
    pier.add(pCap);

    // Subtle soaring flame finial crowning each colonnade pillar overlooking the stars
    const flame = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flameTex,
        color: 0xffc668,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    flame.position.y = 16.4;
    flame.scale.set(1.2, 1.8, 1);
    pier.add(flame);

    scene.add(pier);
  }

  // ===== 4. Sweeping Outer-Space Orbital Rings & Clean Sectoral Divisions (for 1000s of sources!) =====
  const cosmicCenterZ = -2.5;
  const orbitRadii = [
    [29, 0.24, 0xc89b5a],
    [outerR * 0.45, 0.18, 0x8da0be],
    [outerR * 0.63, 0.14, 0xc89b5a],
    [outerR * 0.81, 0.11, 0x7b97ab],
    [outerR, 0.09, 0xc89b5a],
  ];
  for (const [r, op, col] of orbitRadii) {
    const oRing = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.12, r + 0.12, 160),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, fog: false })
    );
    oRing.rotation.x = -Math.PI / 2;
    oRing.position.set(0, -0.1, cosmicCenterZ);
    scene.add(oRing);
  }

  // Elevated thin celestial equatorial halo sweeping far above the sector rings
  const eqRing = new THREE.Mesh(
    new THREE.TorusGeometry(outerR * 0.64, 0.09, 8, 160),
    new THREE.MeshBasicMaterial({ color: 0x9ab0d4, transparent: true, opacity: 0.14, fog: false })
  );
  eqRing.rotation.x = Math.PI / 2 + 0.18;
  eqRing.position.set(0, 12.0, cosmicCenterZ);
  scene.add(eqRing);

  const domCount = Math.max(1, domains.length);
  const sectorStep = (Math.PI * 2) / domCount;
  const domainLabelAnchors = [];

  domains.forEach((dom, i) => {
    const centerAngle = (i / domCount) * Math.PI * 2 - Math.PI / 2;
    const edgeAngle = centerAngle - sectorStep / 2;
    const domColor = new THREE.Color(dom.color || '#c89b5a');

    // Luminous radial spoke dividing outer-space sectors from r=23.5 out to outerR
    const p1 = new THREE.Vector3(Math.cos(edgeAngle) * 23.5, -0.05, Math.sin(edgeAngle) * 23.5 + cosmicCenterZ);
    const p2 = new THREE.Vector3(Math.cos(edgeAngle) * outerR, -0.05, Math.sin(edgeAngle) * outerR + cosmicCenterZ);
    const spokeGeo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const spokeMat = new THREE.LineBasicMaterial({ color: 0x9ea8bc, transparent: true, opacity: 0.24, fog: false });
    disposables.push(spokeGeo, spokeMat);
    scene.add(new THREE.Line(spokeGeo, spokeMat));

    // Faint translucent wedge ribbon tinting the outer rim of each Sector
    const wedgeGeo = new THREE.RingGeometry(24.0, outerR - 2, 24, 1, -centerAngle - sectorStep * 0.46, sectorStep * 0.92);
    const wedgeMat = new THREE.MeshBasicMaterial({
      color: domColor,
      transparent: true,
      opacity: domainFilter && domainFilter !== dom.id ? 0.01 : 0.042,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    disposables.push(wedgeGeo, wedgeMat);
    const wedge = new THREE.Mesh(wedgeGeo, wedgeMat);
    wedge.rotation.x = -Math.PI / 2;
    wedge.position.set(0, -0.18, cosmicCenterZ);
    scene.add(wedge);

    // Floating Sector Beacon Pylon marking the sector's midpoint in space
    const beaconR = Math.max(44.0, outerR * 0.48);
    const bx = Math.cos(centerAngle) * beaconR;
    const bz = Math.sin(centerAngle) * beaconR + cosmicCenterZ;
    const isBehindThrone = Math.sin(centerAngle) < -0.65;
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshBasicMaterial({ color: domColor, transparent: true, opacity: domainFilter && domainFilter !== dom.id ? 0.25 : 0.85, fog: false })
    );
    beacon.position.set(bx, isBehindThrone ? 19.5 : 1.4, bz);
    scene.add(beacon);

    domainLabelAnchors.push({
      id: `dom_${dom.id}`,
      text: dom.name.toUpperCase(),
      color: dom.color,
      isDomain: true,
      pos: new THREE.Vector3(bx, isBehindThrone ? 22.8 : 3.8, bz),
      dimmed: Boolean(domainFilter && domainFilter !== dom.id),
    });
  });

  // ===== 5. Six Forged-Iron Braziers Lining the Sanctum Staircase & Approach =====
  const braziers = [];
  const brazierCoords = [
    [-6.2, 0.85, throneZ + 4.4, true],
    [6.2, 0.85, throneZ + 4.4, true],
    [-4.9, 0.0, -1.8, true],
    [4.9, 0.0, -1.8, true],
    [-5.4, 0.0, 8.2, false],
    [5.4, 0.0, 8.2, false],
  ];
  brazierCoords.forEach(([bx, by, bz, hasLight], i) => {
    const b = buildIronBrazier(bx, by, bz, ironMat, goldMat, flameTex, disposables);
    scene.add(b.group);
    let light = null;
    if (hasLight) {
      light = new THREE.PointLight(0xff9a44, 3.8, 26, 1.4);
      light.position.copy(b.basePos);
      scene.add(light);
    }
    braziers.push({ ...b, light, phase: i * 1.6 + Math.random() });
  });

  // Suspended celestial brass astrolabe halo above the Throne Sanctum (subtle architectural focal accent)
  const chandeliers = [];
  const cg = new THREE.Group();
  cg.position.set(0, 17.8, -2.5);
  const cRingOuter = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.08, 8, 64), goldMat);
  cRingOuter.rotation.x = Math.PI / 2;
  cg.add(cRingOuter);
  const cRingInner = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.06, 8, 48), ironMat);
  cRingInner.rotation.x = Math.PI / 2 + 0.35;
  cg.add(cRingInner);
  const cLight = new THREE.PointLight(0xffd088, 2.4, 38, 1.4);
  cg.add(cLight);
  scene.add(cg);
  chandeliers.push({ light: cLight, phase: 0.4, group: cg });

  // ===== 6. Warm Golden Dust Motes Floating in the Inner Sanctum =====
  const moteCount = 340;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const r = Math.random() * 22;
    const a = Math.random() * Math.PI * 2;
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = 0.6 + Math.random() * 20;
    motePos[i * 3 + 2] = Math.sin(a) * r - 2.5;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xffd88c,
    size: 0.34,
    map: starSpriteTex,
    transparent: true,
    opacity: 0.65,
    alphaTest: 0.02,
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
    starField,
    domainLabelAnchors,
    flameTex,
    throneAnchor,
    cosmicCenterZ,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}
