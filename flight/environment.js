import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { AIRCRAFT, RAD } from './nasa_physics.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function createRunwayTexture(lengthM, widthM) {
  const w = 512;
  const h = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#31363b';
  ctx.fillRect(0, 0, w, h);

  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 6500; i++) {
    const shade = 38 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 4},0.22)`;
    ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 14);
  }
  const grad = ctx.createLinearGradient(0, h * 0.72, 0, h * 0.96);
  grad.addColorStop(0, 'rgba(18,20,22,0)');
  grad.addColorStop(0.5, 'rgba(18,20,22,0.52)');
  grad.addColorStop(1, 'rgba(18,20,22,0.1)');
  ctx.fillStyle = grad;
  ctx.fillRect(w * 0.24, h * 0.72, w * 0.52, h * 0.24);

  const pxPerM_Y = h / lengthM;
  const pxPerM_X = w / widthM;
  const yFromThresh = (m) => h - m * pxPerM_Y;

  ctx.fillStyle = '#f4f2ea';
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
  ctx.fillStyle = '#f4f2ea';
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

  const tex = new T.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function createEnvironment(scene, terminalUrl = './assets/kia-terminal.glb') {
  const length = AIRCRAFT.runwayLengthM;
  const width = AIRCRAFT.runwayWidthM;
  let seed = 355;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // Broad Terrain Base
  const groundMat = new T.MeshStandardMaterial({ color: 0x6f7f48, roughness: 0.96 });
  const ground = new T.Mesh(new T.PlaneGeometry(16000, 16000), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.35;
  ground.receiveShadow = true;
  scene.add(ground);

  // Patchwork Agricultural Fields
  const fieldColors = [0x6e7d41, 0x9b864f, 0x896e46, 0x778946, 0x5c6f3a, 0xa8925a];
  const fieldGeo = new T.BoxGeometry(1, 0.22, 1);
  const fields = new T.InstancedMesh(fieldGeo, new T.MeshStandardMaterial({ roughness: 0.95 }), 380);
  fields.receiveShadow = true;
  const dummy = new T.Object3D();
  let fIdx = 0;
  for (let i = -10; i <= 10 && fIdx < 380; i++) {
    for (let j = -10; j <= 8 && fIdx < 380; j++) {
      if (Math.abs(i) <= 1 && j <= 1 && j >= -10) continue;
      dummy.position.set(i * 340 + (rand() - 0.5) * 40, -0.26, j * 380 + (rand() - 0.5) * 40);
      dummy.rotation.set(0, (rand() - 0.5) * 0.08, 0);
      dummy.scale.set(310 + rand() * 30, 1, 340 + rand() * 30);
      dummy.updateMatrix();
      fields.setMatrixAt(fIdx, dummy.matrix);
      fields.setColorAt(fIdx, new T.Color(fieldColors[Math.floor(rand() * fieldColors.length)]));
      fIdx++;
    }
  }
  fields.count = fIdx;
  scene.add(fields);

  // Surrounding Highland Mountains
  const hillMat = new T.MeshStandardMaterial({ color: 0x4f6860, roughness: 0.98 });
  for (let i = 0; i < 52; i++) {
    const angle = (i / 52) * Math.PI * 2 + rand() * 0.1;
    const dist = 4200 + rand() * 1900;
    const r = 750 + rand() * 980;
    const h = 320 + rand() * 880;
    const hill = new T.Mesh(new T.ConeGeometry(r, h, 8), hillMat);
    hill.position.set(Math.sin(angle) * dist, h * 0.32 - 40, Math.cos(angle) * dist - 900);
    hill.rotation.y = rand() * Math.PI;
    scene.add(hill);
  }

  // Shimmering Highland Reservoir
  const lakeMat = new T.MeshStandardMaterial({ color: 0x265c7e, roughness: 0.18, metalness: 0.35 });
  const lake = new T.Mesh(new T.CircleGeometry(720, 32), lakeMat);
  lake.rotation.x = -Math.PI / 2;
  lake.scale.set(1.4, 0.72, 1);
  lake.position.set(-1450, -0.15, -1650);
  scene.add(lake);

  // Main Asphalt Runway (FWKI RWY 14/32)
  const rwyTex = createRunwayTexture(length, width);
  const rwyMat = new T.MeshStandardMaterial({ map: rwyTex, roughness: 0.72, metalness: 0.05 });
  const runway = new T.Mesh(new T.PlaneGeometry(width, length), rwyMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, 0.04, -length / 2);
  runway.receiveShadow = true;
  scene.add(runway);

  // Runway paved shoulders (cleanly below runway plane)
  const shoulderMat = new T.MeshStandardMaterial({ color: 0x3b3f44, roughness: 0.88 });
  const shoulder = new T.Mesh(new T.PlaneGeometry(width + 14, length + 80), shoulderMat);
  shoulder.rotation.x = -Math.PI / 2;
  shoulder.position.set(0, 0.0, -length / 2);
  shoulder.receiveShadow = true;
  scene.add(shoulder);

  // Apron & Taxiways (starting CLEANLY at runway edge x = width/2 + 7 — ZERO overlap on runway!)
  const taxiMat = new T.MeshStandardMaterial({ color: 0x454b52, roughness: 0.85 });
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

  // === Real Modelled Kamuzu International Airport Terminal (kia-terminal.glb) ===
  const wallMat = new T.MeshStandardMaterial({ color: 0xd9cbb4, roughness: 0.82 });
  const roofMat = new T.MeshStandardMaterial({ color: 0x4f5c66, roughness: 0.65, metalness: 0.2 });
  const glassMat = new T.MeshStandardMaterial({ color: 0x1e405d, roughness: 0.15, metalness: 0.65 });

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
  }).catch(() => {
    // Keep clean fallback terminal if GLB unavailable
  });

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

  // Runway Edge, Threshold & Approach Lighting System (ALS)
  const edgeMat = new T.MeshBasicMaterial({ color: 0xffeeb5 });
  const threshGreenMat = new T.MeshBasicMaterial({ color: 0x30d158 });
  const endRedMat = new T.MeshBasicMaterial({ color: 0xff3b30 });
  const alsWhiteMat = new T.MeshBasicMaterial({ color: 0xffffff });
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
    const isCrossbar = i === 5 || i === 10;
    const span = isCrossbar ? 18 : 6;
    for (let x = -span; x <= span; x += 4.5) {
      const m = new T.Mesh(new T.SphereGeometry(0.85, 8, 6), alsWhiteMat);
      m.position.set(x, 1.1, z);
      scene.add(m);
    }
    const strobe = new T.Mesh(new T.SphereGeometry(1.3, 8, 6), new T.MeshBasicMaterial({ color: 0xe6f7ff }));
    strobe.position.set(0, 1.8, z);
    scene.add(strobe);
    rabbitMeshes.push(strobe);
  }

  // Real 4-Light PAPI (3.0° Glideslope)
  const papiAnglesDeg = [3.5, 3.17, 2.83, 2.5];
  const papiLights = papiAnglesDeg.map((angle, idx) => {
    const mat = new T.MeshBasicMaterial({ color: 0xffffff });
    const housing = new T.Mesh(new T.BoxGeometry(2.2, 1.2, 1.4), new T.MeshStandardMaterial({ color: 0x1e2226 }));
    housing.position.set(-width / 2 - 14 - idx * 6.5, 1.2, AIRCRAFT.aimPointZ);
    scene.add(housing);
    const bulb = new T.Mesh(new T.SphereGeometry(0.85, 12, 8), mat);
    bulb.position.set(-width / 2 - 14 - idx * 6.5, 1.35, AIRCRAFT.aimPointZ + 0.8);
    scene.add(bulb);
    return { angle, mat, bulb };
  });

  // Instanced Trees
  const treeCount = 1200;
  const treeGeo = new T.ConeGeometry(1, 2.4, 7);
  const treeMat = new T.MeshStandardMaterial({ roughness: 0.92 });
  const trees = new T.InstancedMesh(treeGeo, treeMat, treeCount);
  trees.receiveShadow = true;
  let tIdx = 0;
  for (let i = 0; i < treeCount; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (72 + rand() * 1850);
    const z = rand() * 4400 - 3800;
    if (x > 110 && x < 390 && z < -250 && z > -1500) continue;
    const s = 4 + rand() * 8.5;
    dummy.position.set(x, s * 1.05, z);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(s * 0.72, s, s * 0.72);
    dummy.updateMatrix();
    trees.setMatrixAt(tIdx, dummy.matrix);
    trees.setColorAt(tIdx, new T.Color().setHSL(0.24 + rand() * 0.08, 0.36, 0.19 + rand() * 0.11));
    tIdx++;
  }
  trees.count = tIdx;
  scene.add(trees);

  // Aircraft Ground Shadow
  const shadowMat = new T.MeshBasicMaterial({ color: 0x161b20, transparent: true, opacity: 0.42, depthWrite: false });
  const shadow = new T.Mesh(new T.CircleGeometry(1, 32), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(16, 7.5, 1);
  shadow.position.y = 0.08;
  scene.add(shadow);

  let animTime = 0;
  function update(dt, state, weatherPreset) {
    animTime += dt;
    shadow.position.set(state.x, 0.08, state.z);
    shadow.rotation.z = -state.heading;
    const nightDim = 1 - weatherPreset.nightFactor * 0.7;
    shadowMat.opacity = 0.42 * nightDim * Math.exp(-Math.max(0, state.y) / 36);

    const distToAim = Math.max(40, state.z - AIRCRAFT.aimPointZ);
    const gsDeg = Math.atan2(Math.max(0, state.y), distToAim) * RAD;
    for (const p of papiLights) {
      p.mat.color.setHex(gsDeg >= p.angle ? 0xfff8ee : 0xff2d20);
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
    rwyMat.roughness = weatherPreset.wetRunway ? 0.22 : 0.74;
    rwyMat.metalness = weatherPreset.wetRunway ? 0.35 : 0.05;
  }

  return { update };
}
