import * as T from 'three';

/**
 * Deterministic fast value noise for procedural PBR textures & terrain displacement.
 */
function hash2(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function noise2D(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2D(x, y, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    val += amp * noise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

/**
 * Generate a tileable procedural PBR set (albedo + roughness + normal canvas textures)
 * for ground terrain, asphalt, brushed metal/panel, and peeling paint micro-detail.
 */
export function createProceduralTerrainMaps(size = 512) {
  const cAlb = document.createElement('canvas');
  const cRgh = document.createElement('canvas');
  const cNrm = document.createElement('canvas');
  cAlb.width = cRgh.width = cNrm.width = size;
  cAlb.height = cRgh.height = cNrm.height = size;
  const aCtx = cAlb.getContext('2d');
  const rCtx = cRgh.getContext('2d');
  const nCtx = cNrm.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Seamless periodic sampling using wrapped frequency
      const u = x / size;
      const v = y / size;
      const n1 = fbm2D(Math.cos(u * Math.PI * 2) * 3.0 + 10, Math.sin(v * Math.PI * 2) * 3.0 + 10, 4);
      const n2 = noise2D(x * 0.12, y * 0.12);
      const n3 = noise2D(x * 0.35 + 41, y * 0.35 + 17);
      const h = n1 * 0.55 + n2 * 0.30 + n3 * 0.15;
      heightField[y * size + x] = h;

      // Splat savanna grass / golden dry grass / red-ochre Malawi earth
      const earthMask = Math.max(0, Math.min(1, (n1 - 0.50) * 4.5));
      const dryMask = Math.max(0, Math.min(1, (n2 - 0.45) * 3.0));
      let r = 74 + dryMask * 52;
      let g = 98 + dryMask * 26;
      let b = 46 + dryMask * 12;
      r = r * (1 - earthMask) + 128 * earthMask;
      g = g * (1 - earthMask) + 92 * earthMask;
      b = b * (1 - earthMask) + 60 * earthMask;

      const micro = 0.84 + n3 * 0.32;
      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.min(255, r * micro);
      aImg.data[idx + 1] = Math.min(255, g * micro);
      aImg.data[idx + 2] = Math.min(255, b * micro);
      aImg.data[idx + 3] = 255;

      const rough = Math.round(Math.min(255, Math.max(150, (0.72 + n2 * 0.24 - earthMask * 0.06) * 255)));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  // Sobel normal map from heightfield
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (heightField[y * size + xp] - heightField[y * size + xm]) * 3.2;
      const dy = (heightField[yp * size + x] - heightField[ym * size + x]) * 3.2;
      const nz = 1.0;
      const inv = 1.0 / Math.hypot(dx, dy, nz);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const setup = (c, isColor) => {
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(36, 36);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = T.SRGBColorSpace;
    return tex;
  };
  return {
    map: setup(cAlb, true),
    roughnessMap: setup(cRgh, false),
    normalMap: setup(cNrm, false),
  };
}

/**
 * Procedural Cockpit Brushed Composite / Panel Micro-Texture with edge wear.
 */
export function createCockpitPanelMaps(size = 256) {
  const cAlb = document.createElement('canvas');
  const cRgh = document.createElement('canvas');
  cAlb.width = cRgh.width = size;
  cAlb.height = cRgh.height = size;
  const aCtx = cAlb.getContext('2d');
  const rCtx = cRgh.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fine = noise2D(x * 0.7, y * 0.7);
      const streak = noise2D(x * 0.05, y * 0.6);
      const wear = fbm2D(x * 0.04, y * 0.04, 3);
      // Subtle chipped/worn paint flecks around edges
      const edgeWear = wear > 0.74 ? (wear - 0.74) * 3.8 : 0;
      const base = 36 + fine * 10 + streak * 8 + edgeWear * 38;
      const idx = (y * size + x) * 4;
      aImg.data[idx] = Math.min(255, base);
      aImg.data[idx + 1] = Math.min(255, base + 4);
      aImg.data[idx + 2] = Math.min(255, base + 9);
      aImg.data[idx + 3] = 255;

      const rough = Math.round(Math.min(255, Math.max(60, (0.58 + fine * 0.22 - edgeWear * 0.32) * 255)));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const map = new T.CanvasTexture(cAlb);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(3, 3);
  map.colorSpace = T.SRGBColorSpace;
  const roughnessMap = new T.CanvasTexture(cRgh);
  roughnessMap.wrapS = roughnessMap.wrapT = T.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  return { map, roughnessMap };
}

/**
 * Soft procedural cloud puff sprite texture (no hard geometric blob edges!).
 */
export function createSoftCloudTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.hypot(dx * 0.92, dy * 1.15);
      const n = fbm2D(x * 0.025 + 4.1, y * 0.025 + 7.3, 4);
      const falloff = Math.max(0, 1 - dist * dist);
      const alpha = Math.max(0, Math.min(1, falloff * (0.45 + n * 0.95) - 0.14));
      // Subtle top-lit sunlight vs shadowed cloud base
      const shade = Math.max(0.56, Math.min(1.0, 0.96 - (y / size) * 0.36 + (n - 0.5) * 0.18));
      const v = Math.round(shade * 255);
      const idx = (y * size + x) * 4;
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = Math.min(255, Math.round(v * 1.01));
      img.data[idx + 3] = Math.round(alpha * alpha * 230);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * Interior-mapped skyscraper / terminal glass window texture (parallax-like fake lit rooms!).
 */
export function createInteriorGlassTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0d1a26';
  ctx.fillRect(0, 0, size, size);
  const cols = 8;
  const rows = 4;
  const cw = size / cols;
  const ch = size / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = hash2(col * 17 + 3, r * 31 + 7);
      const x = col * cw + 2;
      const y = r * ch + 2;
      const g = ctx.createLinearGradient(x, y, x, y + ch - 4);
      if (lit > 0.45) {
        const warm = lit > 0.75;
        g.addColorStop(0, warm ? '#ffe5ad' : '#9ed4ff');
        g.addColorStop(0.55, warm ? '#a67d47' : '#3a6280');
        g.addColorStop(1, '#12202d');
      } else {
        g.addColorStop(0, '#1e3346');
        g.addColorStop(1, '#0c1620');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cw - 4, ch - 4);
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
