import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { AIRCRAFT, RAD } from './nasa_physics.js';
import { createInteriorGlassTexture, createProceduralTerrainMaps, fbm2D } from './procedural_pbr.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function createRunwayPBR(lengthM, widthM) {
  const w = 512;
  const h = 2048;
  const cAlb = document.createElement('canvas');
  const cRgh = document.createElement('canvas');
  cAlb.width = cRgh.width = w;
  cAlb.height = cRgh.height = h;
  const ctx = cAlb.getContext('2d');
  const rCtx = cRgh.getContext('2d');

  ctx.fillStyle = '#2d3136';
  ctx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#c8c8c8'; // ~0.78 dry asphalt roughness
  rCtx.fillRect(0, 0, w, h);

  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Multi-scale asphalt aggregate grain + subtle longitudinal wear
  for (let i = 0; i < 9500; i++) {
    const shade = 34 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 4},0.26)`;
    const rx = rand() * w;
    const ry = rand() * h;
    ctx.fillRect(rx, ry, 1.5 + rand() * 3, 2 + rand() * 18);
  }
  // Wet puddle roughness patches (smooth dark mirrors in rain!)
  for (let i = 0; i < 42; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const pr = 18 + rand() * 55;
    const g = rCtx.createRadialGradient(px, py, 2, px, py, pr);
    g.addColorStop(0, 'rgba(18,18,18,0.85)');
    g.addColorStop(1, 'rgba(200,200,200,0)');
    rCtx.fillStyle = g;
    rCtx.beginPath(); rCtx.arc(px, py, pr, 0, Math.PI * 2); rCtx.fill();
  }

  // Heavy touchdown rubber skid marks
  const grad = ctx.createLinearGradient(0, h * 0.72, 0, h * 0.96);
  grad.addColorStop(0, 'rgba(12,14,16,0)');
  grad.addColorStop(0.5, 'rgba(12,14,16,0.62)');
  grad.addColorStop(1, 'rgba(12,14,16,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(w * 0.22, h * 0.72, w * 0.56, h * 0.24);

  const pxPerM_Y = h / lengthM;
  const pxPerM_X = w / widthM;
  const yFromThresh = (m) => h - m * pxPerM_Y;

  ctx.fillStyle = '#f2f0e6';
  ctx.fillRect(14, 0, 10, h);
  ctx.fillRect(w - 24, 0, 10, h);

  for (const fromStart of [true, false]) {
    for (let i = 1; i <= 6; i++) {
      const xOff = i * 3.1 * pxPerM_X;
      const bw = 1.65 * pxPerM_X;
      const bh = 32 * pxPerM_Y;
      const y = fromStart ? h - bh - 12 : 12;
      ctx.fillRect(w / 2 - xOff - bw / 2, y, bw, bh);
      ctx.fillRect(w / 2 + xOff - bw / 2, y, bw, bh);
    }
  }
  ctx.save();
  ctx.fillStyle = '#f2f0e6';
  ctx.font = 'bold 78px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('14', w / 2, yFromThresh(110));
  ctx.restore();

  const aimY = yFromThresh(300);
  const aimH = 48 * pxPerM_Y;
  ctx.fillRect(w * 0.20, aimY - aimH / 2, w * 0.16, aimH);
  ctx.fillRect(w * 0.64, aimY - aimH / 2, w * 0.16, aimH);
  for (let m = 180; m < lengthM - 180; m += 55) {
    ctx.fillRect(w / 2 - 4, yFromThresh(m + 28), 8, 28 * pxPerM_Y);
  }

  const map = new T.CanvasTexture(cAlb);
  map.anisotropy = 8;
  map.colorSpace = T.SRGBColorSpace;
  const roughnessMap = new T.CanvasTexture(cRgh);
  roughnessMap.anisotropy = 8;
  return { map, roughnessMap };
}

/**
 * Displaced multi-octave fBM highland mountain ring with slope-based triplanar rock & elevation splatting
 * (replaces primitive cones with true continuous mountain ridges!).
 */
function buildDisplacedMountainRing(scene) {
  const segs = 128;
  const rings = 18;
  const geo = new T.PlaneGeometry(1, 1, segs, rings);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cForest = new T.Color(0x3a523e);
  const cScrub = new T.Color(0x55644a);
  const cRock = new T.Color(0x5d6266);
  const tmp = new T.Color();

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5;          // 0..1 around ring
    const v = pos.getY(i) + 0.5;          // 0..1 inner..outer radius
    const angle = u * Math.PI * 2;
    const radius = 3200 + v * 3200;
    const wx = Math.sin(angle) * radius;
    const wz = Math.cos(angle) * radius - 900;

    const ridge = Math.sin(v * Math.PI);  // rises smoothly from valley floor & descends behind
    const n1 = fbm2D(wx * 0.00045 + 3.1, wz * 0.00045 + 1.9, 5);
    const n2 = fbm2D(wx * 0.0018, wz * 0.0018, 3);
    const height = Math.max(0, ridge * (180 + Math.pow(n1, 1.5) * 980 + n2 * 140) - 25);
    pos.setXYZ(i, wx, height - 15, wz);

    // Elevation + noise texture splatting (forest -> highland scrub -> exposed granite rock)
    if (height < 260) {
      tmp.copy(cForest).lerp(cScrub, Math.max(0, (height - 80) / 180));
    } else {
      tmp.copy(cScrub).lerp(cRock, Math.min(1, (height - 260) / 360));
    }
    tmp.multiplyScalar(0.84 + n2 * 0.32);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    side: T.DoubleSide,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);

  // Outer distant atmospheric ridge ring (6.4 km – 12.2 km) for deep, layered horizon silhouettes
  const farGeo = new T.PlaneGeometry(1, 1, 128, 12);
  const fPos = farGeo.attributes.position;
  const fColors = new Float32Array(fPos.count * 3);
  const cFarLow = new T.Color(0x6e8599);
  const cFarHigh = new T.Color(0x889fb4);
  for (let i = 0; i < fPos.count; i++) {
    const u = fPos.getX(i) + 0.5;
    const v = fPos.getY(i) + 0.5;
    const angle = u * Math.PI * 2;
    const radius = 6400 + v * 5800;
    const wx = Math.sin(angle) * radius;
    const wz = Math.cos(angle) * radius - 900;
    const ridge = Math.sin(v * Math.PI);
    const fn = fbm2D(wx * 0.00024 + 8.3, wz * 0.00024 + 4.1, 4);
    const height = Math.max(0, ridge * (320 + Math.pow(fn, 1.35) * 1450));
    fPos.setXYZ(i, wx, height - 40, wz);
    tmp.copy(cFarLow).lerp(cFarHigh, Math.min(1, height / 1100));
    fColors[i * 3] = tmp.r;
    fColors[i * 3 + 1] = tmp.g;
    fColors[i * 3 + 2] = tmp.b;
  }
  farGeo.setAttribute('color', new T.BufferAttribute(fColors, 3));
  farGeo.computeVertexNormals();
  const farMesh = new T.Mesh(farGeo, new T.MeshStandardMaterial({
    vertexColors: true, roughness: 0.98, metalness: 0.0, side: T.DoubleSide,
  }));
  scene.add(farMesh);

  return mesh;
}

/**
 * Custom GLSL Water Shader: Flow-map animated normals + Beer-Lambert depth absorption
 * + Fresnel sky reflection + Sun specular glints + Chromatic animated Caustics!
 */
function buildRealisticLake(scene) {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new T.Vector3(-0.6, 0.5, -0.5).normalize() },
    uSkyColor: { value: new T.Color(0x9bc7ea) },
    uSunColor: { value: new T.Color(0xfff1d4) },
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        // Gentle Gerstner-like surface ripples
        wp.y += sin(wp.x * 0.03 + uTime * 1.1) * 0.14 + cos(wp.z * 0.04 - uTime * 0.85) * 0.11;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), u.x),
                   mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
      }

      void main() {
        vec2 p = vWorldPos.xz * 0.025;
        // Phase-shifted flow-map style dual normal waves
        float n1 = noise(p * 1.4 + vec2(uTime * 0.18, uTime * 0.09));
        float n2 = noise(p * 2.7 - vec2(uTime * 0.13, -uTime * 0.16));
        vec3 N = normalize(vec3((n1 - 0.5) * 0.35 + (n2 - 0.5) * 0.25, 1.0, (n1 - 0.5) * 0.22 - (n2 - 0.5) * 0.3));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Beer-Lambert depth absorption from shore (vUv radius) to deep center
        float shoreDist = max(0.0, 1.0 - length(vUv - 0.5) * 2.0);
        float depth = shoreDist * 14.0;
        vec3 absorption = vec3(0.42, 0.10, 0.045);
        vec3 transmittance = exp(-depth * absorption);
        vec3 shallowBed = vec3(0.28, 0.30, 0.22);
        vec3 deepWater = vec3(0.02, 0.09, 0.16);
        vec3 waterCol = mix(deepWater, shallowBed, transmittance.g);

        // Chromatic animated shallow water caustics
        float cR = noise(p * 4.5 + vec2(uTime * 0.3, 0.02));
        float cG = noise(p * 4.5 + vec2(uTime * 0.3, 0.0));
        float cB = noise(p * 4.5 + vec2(uTime * 0.3, -0.02));
        vec3 caustic = pow(vec3(cR, cG, cB), vec3(4.0)) * 0.65 * transmittance;
        waterCol += caustic * uSunColor;

        // Schlick Fresnel sky reflection (F0 = 0.02 for water)
        float ndv = max(dot(N, V), 0.0);
        float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        vec3 col = mix(waterCol, uSkyColor, clamp(F * 1.15, 0.0, 0.92));

        // GGX-like tight sun specular glint
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 180.0) * 2.8;
        col += uSunColor * spec;

        gl_FragColor = vec4(col, 0.72);
      }
    `,
  });
  // Half-resolution Planar Reflection Mirror beneath translucent water surface!
  const reflector = new Reflector(new T.CircleGeometry(720, 48), {
    clipBias: 0.003,
    textureWidth: 512,
    textureHeight: 512,
    color: 0x7c97aa,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.scale.set(1.4, 0.72, 1);
  reflector.position.set(-1450, -0.18, -1650);
  scene.add(reflector);

  const lake = new T.Mesh(new T.CircleGeometry(720, 48), mat);
  lake.rotation.x = -Math.PI / 2;
  lake.scale.set(1.4, 0.72, 1);
  lake.position.set(-1450, -0.08, -1650);
  scene.add(lake);
  return uniforms;
}

/**
 * Dual-layer Peeling Paint procedural texture (weathered painted plaster over darker concrete/rust lip).
 */
function createPeelingPaintTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wear = fbm2D(x * 0.035 + 2.1, y * 0.035 + 5.7, 4);
      const streak = fbm2D(x * 0.06, y * 0.015, 3);
      const mask = Math.max(0, Math.min(1, (wear + (1 - y / size) * 0.14 - 0.56) * 14));
      const lip = Math.exp(-Math.pow((wear - 0.56) * 28, 2)) * 0.35;
      // Paint coat (#d9cbb4) over exposed dark weathered concrete/rust (#6e5e4e)
      const r = (217 * (1 - mask) + 112 * mask) * (1 - lip) * (0.86 + streak * 0.24);
      const g = (203 * (1 - mask) + 96 * mask) * (1 - lip) * (0.86 + streak * 0.24);
      const b = (180 * (1 - mask) + 82 * mask) * (1 - lip) * (0.86 + streak * 0.24);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, r);
      img.data[idx + 1] = Math.min(255, g);
      img.data[idx + 2] = Math.min(255, b);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * Decal projection helper: soft oil stains, wet puddles & tire skid marks flush on runway/apron.
 */
function addSurfaceDecals(scene) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(10, 12, 15, 0.72)');
  g.addColorStop(0.55, 'rgba(14, 16, 20, 0.35)');
  g.addColorStop(1.0, 'rgba(14, 16, 20, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const decalTex = new T.CanvasTexture(c);
  const puddleMat = new T.MeshStandardMaterial({
    map: decalTex, transparent: true, opacity: 0.7, roughness: 0.06, metalness: 0.55, depthWrite: false,
  });
  const oilMat = new T.MeshStandardMaterial({
    map: decalTex, transparent: true, opacity: 0.55, roughness: 0.25, metalness: 0.15, depthWrite: false,
  });
  const decalGeo = new T.PlaneGeometry(1, 1);
  // Runway wet puddles / touchdown rubber decals
  for (let i = 0; i < 18; i++) {
    const isPuddle = i % 2 === 0;
    const m = new T.Mesh(decalGeo, isPuddle ? puddleMat : oilMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(((i * 37) % 28) - 14, 0.055, -180 - i * 165);
    m.scale.set(isPuddle ? 10 + (i % 5) * 3 : 6, isPuddle ? 18 + (i % 4) * 5 : 22, 1);
    scene.add(m);
  }
  // Apron oil stains
  for (let i = 0; i < 8; i++) {
    const m = new T.Mesh(decalGeo, oilMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(170 + (i % 3) * 36, 0.025, -720 - i * 80);
    m.scale.set(12, 16, 1);
    scene.add(m);
  }
}

export function createEnvironment(scene, terminalUrl = './assets/kia-terminal.glb') {
  const length = AIRCRAFT.runwayLengthM;
  const width = AIRCRAFT.runwayWidthM;
  let seed = 355;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // === Procedural PBR Terrain (Albedo + Roughness + Normal — zero flat green planes!) ===
  const terrainMaps = createProceduralTerrainMaps(512);
  const groundMat = new T.MeshStandardMaterial({
    map: terrainMaps.map,
    roughnessMap: terrainMaps.roughnessMap,
    normalMap: terrainMaps.normalMap,
    normalScale: new T.Vector2(1.4, 1.4),
    roughness: 1.0,
    metalness: 0.0,
  });
  const ground = new T.Mesh(new T.PlaneGeometry(36000, 36000), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.35;
  ground.receiveShadow = true;
  scene.add(ground);

  // Subtle macro agricultural patches (blended softly with terrain roughness/normal)
  const fieldColors = [0x5d6d37, 0x8b7644, 0x7b633c, 0x67793d, 0x4f6132];
  const fieldGeo = new T.PlaneGeometry(1, 1);
  const fields = new T.InstancedMesh(fieldGeo, new T.MeshStandardMaterial({
    roughness: 0.94, transparent: true, opacity: 0.42,
  }), 260);
  fields.receiveShadow = true;
  const dummy = new T.Object3D();
  let fIdx = 0;
  for (let i = -9; i <= 9 && fIdx < 260; i++) {
    for (let j = -9; j <= 7 && fIdx < 260; j++) {
      if (Math.abs(i) <= 1 && j <= 1 && j >= -10) continue;
      dummy.position.set(i * 380 + (rand() - 0.5) * 60, -0.28, j * 410 + (rand() - 0.5) * 60);
      dummy.rotation.set(-Math.PI / 2, 0, (rand() - 0.5) * 0.14);
      dummy.scale.set(320 + rand() * 80, 340 + rand() * 90, 1);
      dummy.updateMatrix();
      fields.setMatrixAt(fIdx, dummy.matrix);
      fields.setColorAt(fIdx, new T.Color(fieldColors[Math.floor(rand() * fieldColors.length)]));
      fIdx++;
    }
  }
  fields.count = fIdx;
  scene.add(fields);

  // Displaced fBM Highland Mountains, Planar-Reflected Lake & Surface Decals
  buildDisplacedMountainRing(scene);
  const waterUniforms = buildRealisticLake(scene);
  addSurfaceDecals(scene);

  // === Weathered PBR Runway ===
  const rwyPBR = createRunwayPBR(length, width);
  const rwyMat = new T.MeshStandardMaterial({
    map: rwyPBR.map,
    roughnessMap: rwyPBR.roughnessMap,
    roughness: 0.82,
    metalness: 0.08,
  });
  const runway = new T.Mesh(new T.PlaneGeometry(width, length), rwyMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, 0.04, -length / 2);
  runway.receiveShadow = true;
  scene.add(runway);

  const shoulder = new T.Mesh(
    new T.PlaneGeometry(width + 14, length + 80),
    new T.MeshStandardMaterial({ color: 0x35393e, roughness: 0.9 })
  );
  shoulder.rotation.x = -Math.PI / 2;
  shoulder.position.set(0, 0.0, -length / 2);
  shoulder.receiveShadow = true;
  scene.add(shoulder);

  // Apron & Taxiways (strictly outside runway edge)
  const taxiMat = new T.MeshStandardMaterial({ color: 0x41474e, roughness: 0.86 });
  const apron = new T.Mesh(new T.PlaneGeometry(240, 820), taxiMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(220, 0.01, -980);
  apron.receiveShadow = true;
  scene.add(apron);
  const twStart = width / 2 + 7;
  const twLen = 100 - twStart + 120;
  for (const tz of [-380, -1080, -2050, -3200]) {
    const tw = new T.Mesh(new T.PlaneGeometry(twLen, 24), taxiMat);
    tw.rotation.x = -Math.PI / 2;
    tw.position.set(twStart + twLen / 2, 0.015, tz);
    tw.receiveShadow = true;
    scene.add(tw);
  }

  // === Real Modelled Kamuzu International Airport Terminal + Peeling Paint Facades + Interior Glass ===
  const peelingTex = createPeelingPaintTexture(256);
  const wallMat = new T.MeshStandardMaterial({ map: peelingTex, roughness: 0.84, metalness: 0.04 });
  const roofMat = new T.MeshStandardMaterial({ color: 0x4f5c66, roughness: 0.55, metalness: 0.35 });
  const interiorGlassTex = createInteriorGlassTexture(256);
  const glassMat = new T.MeshStandardMaterial({
    map: interiorGlassTex,
    emissiveMap: interiorGlassTex,
    emissive: new T.Color(0xffe0a8),
    emissiveIntensity: 0.25,
    roughness: 0.08,
    metalness: 0.72,
  });

  const fallbackTerminal = new T.Group();
  const term = new T.Mesh(new T.BoxGeometry(88, 16, 260), wallMat);
  term.position.set(300, 8, -980);
  fallbackTerminal.add(term);
  const termRoof = new T.Mesh(new T.BoxGeometry(96, 2.5, 270), roofMat);
  termRoof.position.set(300, 17, -980);
  fallbackTerminal.add(termRoof);
  const termGlass = new T.Mesh(new T.BoxGeometry(2, 9, 240), glassMat);
  termGlass.position.set(256, 9, -980);
  fallbackTerminal.add(termGlass);
  scene.add(fallbackTerminal);

  loader.loadAsync(terminalUrl).then((gltf) => {
    const model = gltf.scene;
    model.traverse((n) => {
      if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; }
    });
    const box = new T.Box3().setFromObject(model);
    const size = box.getSize(new T.Vector3());
    const maxHoriz = Math.max(size.x, size.z, 1);
    const scale = 210 / maxHoriz;
    model.scale.setScalar(scale);
    model.position.set(295, -box.min.y * scale, -980);
    model.rotation.y = Math.PI / 2;
    scene.remove(fallbackTerminal);
    scene.add(model);
  }).catch(() => {});

  // Hangars
  for (let i = 0; i < 4; i++) {
    const h = new T.Mesh(new T.BoxGeometry(58, 14, 48), wallMat);
    h.position.set(260, 7, -420 - i * 82);
    h.castShadow = true;
    scene.add(h);
    const hr = new T.Mesh(new T.BoxGeometry(62, 2.2, 52), roofMat);
    hr.position.set(260, 15, -420 - i * 82);
    scene.add(hr);
  }

  // ATC Control Tower
  const towerBase = new T.Mesh(new T.BoxGeometry(14, 44, 14), wallMat);
  towerBase.position.set(175, 22, -740);
  towerBase.castShadow = true;
  scene.add(towerBase);
  const towerCab = new T.Mesh(new T.CylinderGeometry(12, 9, 9, 8), glassMat);
  towerCab.position.set(175, 48, -740);
  scene.add(towerCab);
  const towerRoof = new T.Mesh(new T.CylinderGeometry(14, 14, 2, 8), roofMat);
  towerRoof.position.set(175, 53.5, -740);
  scene.add(towerRoof);
  const beaconMat = new T.MeshBasicMaterial({ color: 0xff3b30 });
  const beacon = new T.Mesh(new T.SphereGeometry(1.4, 12, 8), beaconMat);
  beacon.position.set(175, 56, -740);
  scene.add(beacon);

  // Runway Edge, Threshold & ALS Lights (HDR emissive boost triggers subtle bloom at night!)
  const edgeMat = new T.MeshBasicMaterial({ color: new T.Color(2.2, 1.9, 1.1) });
  const threshGreenMat = new T.MeshBasicMaterial({ color: new T.Color(0.3, 2.4, 0.8) });
  const endRedMat = new T.MeshBasicMaterial({ color: new T.Color(2.6, 0.25, 0.2) });
  const alsWhiteMat = new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.4, 2.5) });
  const lampGeo = new T.SphereGeometry(0.65, 8, 6);
  for (let z = 0; z >= -length; z -= 65) {
    for (const side of [-1, 1]) {
      const m = new T.Mesh(lampGeo, z > -10 ? threshGreenMat : z < -length + 10 ? endRedMat : edgeMat);
      m.position.set(side * (width / 2 + 2.2), 0.7, z);
      scene.add(m);
    }
  }
  for (let x = -width / 2; x <= width / 2; x += 4.5) {
    const m = new T.Mesh(lampGeo, threshGreenMat);
    m.position.set(x, 0.7, 2);
    scene.add(m);
  }
  const rabbitMeshes = [];
  for (let i = 1; i <= 14; i++) {
    const z = i * 52;
    const span = i === 5 || i === 10 ? 18 : 6;
    for (let x = -span; x <= span; x += 4.5) {
      const m = new T.Mesh(new T.SphereGeometry(0.85, 8, 6), alsWhiteMat);
      m.position.set(x, 1.1, z);
      scene.add(m);
    }
    const strobe = new T.Mesh(new T.SphereGeometry(1.3, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(2.8, 3.0, 3.2) }));
    strobe.position.set(0, 1.8, z);
    scene.add(strobe);
    rabbitMeshes.push(strobe);
  }

  // Real 4-Light PAPI (3.0° Glideslope)
  const papiAnglesDeg = [3.5, 3.17, 2.83, 2.5];
  const papiLights = papiAnglesDeg.map((angle, idx) => {
    const mat = new T.MeshBasicMaterial({ color: new T.Color(2.6, 2.5, 2.3) });
    const housing = new T.Mesh(new T.BoxGeometry(2.2, 1.2, 1.4), new T.MeshStandardMaterial({ color: 0x1e2226 }));
    housing.position.set(-width / 2 - 14 - idx * 6.5, 1.2, AIRCRAFT.aimPointZ);
    scene.add(housing);
    const bulb = new T.Mesh(new T.SphereGeometry(0.85, 12, 8), mat);
    bulb.position.set(-width / 2 - 14 - idx * 6.5, 1.35, AIRCRAFT.aimPointZ + 0.8);
    scene.add(bulb);
    return { angle, mat, bulb };
  });

  // === Real Modelled Instanced Trees (assets/tree.glb — bark + alpha-masked leaf cards!) ===
  const treeCount = 720;
  const treePlacements = [];
  for (let i = 0; i < treeCount; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (78 + rand() * 1900);
    const z = rand() * 4400 - 3800;
    if (x > 110 && x < 395 && z < -250 && z > -1500) continue;
    treePlacements.push({ x, z, h: 7.5 + rand() * 11.5, yaw: rand() * Math.PI * 2, shade: 0.84 + rand() * 0.30 });
  }

  loader.loadAsync('./assets/tree.glb').then(({ scene: treeScene }) => {
    treeScene.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(treeScene);
    const baseHeight = Math.max(0.5, bounds.max.y - bounds.min.y);
    const minY = bounds.min.y;

    treeScene.traverse((n) => {
      if (!n.isMesh) return;
      const mat = n.material.clone();
      if (/leaf|leaves|foliage|canopy/i.test(n.name + ' ' + mat.name) || mat.transparent || mat.map) {
        if (mat.transparent) {
          mat.transparent = false;
          mat.alphaTest = 0.42;
        }
        mat.side = T.DoubleSide;
      }
      mat.needsUpdate = true;

      const inst = new T.InstancedMesh(n.geometry, mat, treePlacements.length);
      inst.receiveShadow = true;
      inst.castShadow = false;
      const matBase = n.matrixWorld.clone();
      const m = new T.Matrix4();
      const q = new T.Quaternion();
      const sc = new T.Vector3();
      const p = new T.Vector3();
      const yAxis = new T.Vector3(0, 1, 0);

      treePlacements.forEach((tp, idx) => {
        const k = tp.h / baseHeight;
        q.setFromAxisAngle(yAxis, tp.yaw);
        sc.set(k, k, k);
        p.set(tp.x, -minY * k - 0.35, tp.z);
        m.compose(p, q, sc).multiply(matBase);
        inst.setMatrixAt(idx, m);
      });
      inst.instanceMatrix.needsUpdate = true;
      scene.add(inst);
    });
  }).catch(() => {});

  // Aircraft Ground Shadow
  const shadowMat = new T.MeshBasicMaterial({ color: 0x101418, transparent: true, opacity: 0.45, depthWrite: false });
  const shadow = new T.Mesh(new T.CircleGeometry(1, 32), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(16, 7.5, 1);
  shadow.position.y = 0.08;
  scene.add(shadow);

  let animTime = 0;
  function update(dt, state, weatherPreset, sunDir = null) {
    animTime += dt;
    waterUniforms.uTime.value = animTime;
    waterUniforms.uSkyColor.value.setHex(weatherPreset.skyHorizon);
    waterUniforms.uSunColor.value.setHex(weatherPreset.sunColor);
    if (sunDir) waterUniforms.uSunDir.value.copy(sunDir);

    // Night interior glass glow ramps up smoothly after dusk!
    glassMat.emissiveIntensity = 0.18 + weatherPreset.nightFactor * 1.45;

    shadow.position.set(state.x, 0.08, state.z);
    shadow.rotation.z = -state.heading;
    const nightDim = 1 - weatherPreset.nightFactor * 0.72;
    shadowMat.opacity = 0.45 * nightDim * Math.exp(-Math.max(0, state.y) / 36);

    const distToAim = Math.max(40, state.z - AIRCRAFT.aimPointZ);
    const gsDeg = Math.atan2(Math.max(0, state.y), distToAim) * RAD;
    for (const p of papiLights) {
      if (gsDeg >= p.angle) p.mat.color.setRGB(2.6, 2.5, 2.2);
      else p.mat.color.setRGB(2.8, 0.22, 0.18);
      p.bulb.scale.setScalar(1 + (weatherPreset.nightFactor + (weatherPreset.fogDensity > 0.0008 ? 0.8 : 0)) * 0.6);
    }

    const activeRabbit = Math.floor(animTime * 22) % rabbitMeshes.length;
    rabbitMeshes.forEach((m, idx) => {
      const revIdx = rabbitMeshes.length - 1 - idx;
      const lit = revIdx === activeRabbit;
      m.visible = lit || weatherPreset.nightFactor > 0.25 || weatherPreset.fogDensity > 0.0008;
      m.scale.setScalar(lit ? 1.85 : 0.7);
    });

    beaconMat.color.setHex(Math.sin(animTime * 4) > 0.2 ? 0xff3b30 : 0x55120e);
    rwyMat.roughness = weatherPreset.wetRunway ? 0.18 : 0.82;
    rwyMat.metalness = weatherPreset.wetRunway ? 0.45 : 0.08;
  }

  return { update };
}
