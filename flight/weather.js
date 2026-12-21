import * as T from 'three';

export const WEATHER_PRESETS = {
  clear: {
    id: 'clear',
    label: 'Clear Daylight',
    metar: 'FWKI 1400Z 09004KT 9999 FEW045 24/11 Q1018',
    windX: 1.5,
    windZ: -1.0,
    gustAmp: 0.4,
    turbulence: 0.12,
    tempOffsetC: 9,
    wetRunway: false,
    rainIntensity: 0,
    lightning: false,
    fogDensity: 0.00018,
    skyTop: 0x1b5fa8,
    skyMid: 0x5ea3dc,
    skyHorizon: 0xd4e8f7,
    sunColor: 0xfff0d0,
    sunIntensity: 2.8,
    sunElevation: 0.48,
    sunAzimuth: -0.65,
    hemiSky: 0xd8ecff,
    hemiGround: 0x6f684e,
    hemiIntensity: 1.25,
    cloudColor: 0xffffff,
    cloudOpacity: 0.72,
    cloudCount: 38,
    nightFactor: 0,
    cockpitLight: 0.25,
  },
  crosswind: {
    id: 'crosswind',
    label: 'Crosswind Gusts',
    metar: 'FWKI 1400Z 26018G28KT 9999 SCT032 21/12 Q1014',
    windX: -9.2,
    windZ: 2.5,
    gustAmp: 4.8,
    turbulence: 0.85,
    tempOffsetC: 6,
    wetRunway: false,
    rainIntensity: 0,
    lightning: false,
    fogDensity: 0.00032,
    skyTop: 0x2e5b88,
    skyMid: 0x769ec4,
    skyHorizon: 0xcbd5dc,
    sunColor: 0xffe4b8,
    sunIntensity: 2.1,
    sunElevation: 0.34,
    sunAzimuth: -0.95,
    hemiSky: 0xbdd1e0,
    hemiGround: 0x5d5742,
    hemiIntensity: 1.15,
    cloudColor: 0xe6eaf0,
    cloudOpacity: 0.82,
    cloudCount: 54,
    nightFactor: 0,
    cockpitLight: 0.35,
  },
  rain: {
    id: 'rain',
    label: 'Heavy Rain',
    metar: 'FWKI 1400Z 21012G18KT 3200 +RA OVC014 17/16 Q1009',
    windX: 5.8,
    windZ: 3.0,
    gustAmp: 2.4,
    turbulence: 0.65,
    tempOffsetC: 2,
    wetRunway: true,
    rainIntensity: 1.0,
    lightning: false,
    fogDensity: 0.00105,
    skyTop: 0x283645,
    skyMid: 0x455666,
    skyHorizon: 0x7a8a98,
    sunColor: 0xb8c8d8,
    sunIntensity: 0.95,
    sunElevation: 0.55,
    sunAzimuth: -0.4,
    hemiSky: 0x8ea0b2,
    hemiGround: 0x3b3f3c,
    hemiIntensity: 0.95,
    cloudColor: 0x62707d,
    cloudOpacity: 0.92,
    cloudCount: 72,
    nightFactor: 0.25,
    cockpitLight: 0.75,
  },
  storm: {
    id: 'storm',
    label: 'Thunderstorm',
    metar: 'FWKI 1400Z 24022G35KT 1800 +TSRA BKN008CB 16/15 Q1004',
    windX: -11.5,
    windZ: 4.5,
    gustAmp: 7.2,
    turbulence: 1.85,
    tempOffsetC: 1,
    wetRunway: true,
    rainIntensity: 1.4,
    lightning: true,
    fogDensity: 0.00135,
    skyTop: 0x111a24,
    skyMid: 0x22303f,
    skyHorizon: 0x495866,
    sunColor: 0x8fa3b8,
    sunIntensity: 0.55,
    sunElevation: 0.45,
    sunAzimuth: -0.5,
    hemiSky: 0x5c6e80,
    hemiGround: 0x252826,
    hemiIntensity: 0.7,
    cloudColor: 0x2f3a46,
    cloudOpacity: 0.96,
    cloudCount: 82,
    nightFactor: 0.55,
    cockpitLight: 1.15,
  },
  fog: {
    id: 'fog',
    label: 'Dense Fog (IFR)',
    metar: 'FWKI 0530Z 00000KT 0600 FG VV002 12/12 Q1020',
    windX: 0.5,
    windZ: 0.0,
    gustAmp: 0.2,
    turbulence: 0.08,
    tempOffsetC: -3,
    wetRunway: true,
    rainIntensity: 0,
    lightning: false,
    fogDensity: 0.00245,
    skyTop: 0x8899a8,
    skyMid: 0xaab8c2,
    skyHorizon: 0xcbd4da,
    sunColor: 0xf4eee0,
    sunIntensity: 0.75,
    sunElevation: 0.22,
    sunAzimuth: 0.45,
    hemiSky: 0xd0d8df,
    hemiGround: 0x6b706a,
    hemiIntensity: 1.05,
    cloudColor: 0xd4dce2,
    cloudOpacity: 0.88,
    cloudCount: 50,
    nightFactor: 0.3,
    cockpitLight: 0.85,
  },
  night: {
    id: 'night',
    label: 'Night Clear (IFR)',
    metar: 'FWKI 2100Z 11006KT 9999 FEW060 14/09 Q1019',
    windX: 2.8,
    windZ: -1.5,
    gustAmp: 0.7,
    turbulence: 0.16,
    tempOffsetC: -1,
    wetRunway: false,
    rainIntensity: 0,
    lightning: false,
    fogDensity: 0.00034,
    skyTop: 0x040914,
    skyMid: 0x09162a,
    skyHorizon: 0x162944,
    sunColor: 0x9fb8e8,
    sunIntensity: 0.48,
    sunElevation: 0.38,
    sunAzimuth: 0.85,
    hemiSky: 0x2a4068,
    hemiGround: 0x101318,
    hemiIntensity: 0.5,
    cloudColor: 0x23314a,
    cloudOpacity: 0.55,
    cloudCount: 30,
    nightFactor: 1.0,
    cockpitLight: 1.45,
  },
};

export function createWeatherSystem(scene) {
  // === Atmospheric Sky Dome with Rayleigh/Mie scattering gradient ===
  const skyUniforms = {
    uTopColor: { value: new T.Color(WEATHER_PRESETS.clear.skyTop) },
    uMidColor: { value: new T.Color(WEATHER_PRESETS.clear.skyMid) },
    uHorizonColor: { value: new T.Color(WEATHER_PRESETS.clear.skyHorizon) },
    uSunDir: { value: new T.Vector3(-0.6, 0.5, -0.5).normalize() },
    uSunColor: { value: new T.Color(0xfff0d0) },
    uNight: { value: 0.0 },
  };
  const skyGeo = new T.SphereGeometry(7800, 32, 20);
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNight;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
        // Sun / Moon disc & Mie scattering glow
        float sunAmt = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
        float glow = pow(sunAmt, mix(14.0, 48.0, uNight)) * mix(0.65, 0.35, uNight);
        float disc = smoothstep(0.9985, 0.9994, sunAmt);
        col += uSunColor * (glow * 0.55 + disc * mix(2.2, 1.1, uNight));
        // Horizon haze band
        float haze = exp(-abs(vWorldDir.y) * 14.0) * 0.22;
        col = mix(col, uHorizonColor, haze);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new T.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // === Stars (visible at night) ===
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  let seed = 1337;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(0.08 + rand() * 0.92);
    const r = 6800;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new T.BufferGeometry();
  starGeo.setAttribute('position', new T.BufferAttribute(starPos, 3));
  const starMat = new T.PointsMaterial({ color: 0xe6f0ff, size: 14, sizeAttenuation: true, transparent: true, opacity: 0 });
  const stars = new T.Points(starGeo, starMat);
  scene.add(stars);

  // === Lights ===
  const hemi = new T.HemisphereLight(0xd8ecff, 0x6f684e, 1.25);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff0d0, 2.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 3500;
  const sDim = 420;
  sun.shadow.camera.left = -sDim;
  sun.shadow.camera.right = sDim;
  sun.shadow.camera.top = sDim;
  sun.shadow.camera.bottom = -sDim;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const lightningLight = new T.DirectionalLight(0xdbeeff, 0);
  lightningLight.position.set(120, 400, -180);
  scene.add(lightningLight);

  // === Fog ===
  scene.fog = new T.FogExp2(WEATHER_PRESETS.clear.skyHorizon, WEATHER_PRESETS.clear.fogDensity);

  // === Volumetric-style Cloud Deck ===
  const cloudGroup = new T.Group();
  scene.add(cloudGroup);
  const cloudMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.75,
  });
  const clouds = [];
  const puffGeo = new T.IcosahedronGeometry(1, 2);
  for (let i = 0; i < 84; i++) {
    const cluster = new T.Group();
    const puffs = 3 + Math.floor(rand() * 4);
    const baseScale = 75 + rand() * 140;
    for (let p = 0; p < puffs; p++) {
      const m = new T.Mesh(puffGeo, cloudMat);
      m.position.set((rand() - 0.5) * baseScale * 1.4, (rand() - 0.3) * baseScale * 0.35, (rand() - 0.5) * baseScale * 1.1);
      m.scale.set(baseScale * (0.55 + rand() * 0.6), baseScale * (0.24 + rand() * 0.22), baseScale * (0.5 + rand() * 0.5));
      cluster.add(m);
    }
    const spreadX = (rand() - 0.5) * 6500;
    const spreadZ = (rand() - 0.5) * 8500 - 400;
    const alt = 320 + rand() * 680;
    cluster.position.set(spreadX, alt, spreadZ);
    cluster.userData = { baseX: spreadX, baseZ: spreadZ, alt, speed: 0.4 + rand() * 0.7 };
    cloudGroup.add(cluster);
    clouds.push(cluster);
  }

  // === 3D Rain Streak Particle System ===
  const rainCount = 1600;
  const rainPositions = new Float32Array(rainCount * 6); // line segments (2 vertices per drop)
  const rainSeeds = [];
  for (let i = 0; i < rainCount; i++) {
    const rx = (rand() - 0.5) * 140;
    const ry = (rand() - 0.5) * 70;
    const rz = (rand() - 0.5) * 140;
    rainSeeds.push({ x: rx, y: ry, z: rz, speed: 22 + rand() * 16 });
  }
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(rainPositions, 3));
  const rainMat = new T.LineBasicMaterial({ color: 0xcfe4f8, transparent: true, opacity: 0.0, depthWrite: false });
  const rainLines = new T.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  let current = WEATHER_PRESETS.clear;
  let flashTimer = 0;
  let lightningIntensity = 0;

  function applyPreset(id) {
    current = WEATHER_PRESETS[id] || WEATHER_PRESETS.clear;
    skyUniforms.uTopColor.value.setHex(current.skyTop);
    skyUniforms.uMidColor.value.setHex(current.skyMid);
    skyUniforms.uHorizonColor.value.setHex(current.skyHorizon);
    skyUniforms.uSunColor.value.setHex(current.sunColor);
    skyUniforms.uNight.value = current.nightFactor;

    const elev = current.sunElevation;
    const azim = current.sunAzimuth;
    const sunDir = new T.Vector3(Math.cos(elev) * Math.sin(azim), Math.sin(elev), Math.cos(elev) * Math.cos(azim)).normalize();
    skyUniforms.uSunDir.value.copy(sunDir);
    sun.position.copy(sunDir).multiplyScalar(1400);
    sun.color.setHex(current.sunColor);
    sun.intensity = current.sunIntensity;

    hemi.color.setHex(current.hemiSky);
    hemi.groundColor.setHex(current.hemiGround);
    hemi.intensity = current.hemiIntensity;

    scene.fog.color.setHex(current.skyHorizon);
    scene.fog.density = current.fogDensity;
    scene.background = new T.Color(current.skyHorizon);

    cloudMat.color.setHex(current.cloudColor);
    cloudMat.opacity = current.cloudOpacity;
    clouds.forEach((c, idx) => {
      c.visible = idx < current.cloudCount;
      // Lower overcast ceiling in rain/storm/fog
      const ceilingScale = current.id === 'fog' ? 0.55 : current.id === 'storm' ? 0.65 : current.id === 'rain' ? 0.72 : 1.0;
      c.position.y = c.userData.alt * ceilingScale;
    });

    starMat.opacity = Math.max(0, current.nightFactor * 0.9 - (current.rainIntensity > 0 ? 0.7 : 0));
    rainMat.opacity = current.rainIntensity > 0 ? Math.min(0.65, 0.35 + current.rainIntensity * 0.25) : 0;
    rainLines.visible = current.rainIntensity > 0;
    return current;
  }

  function update(dt, focusPos, windX, windZ) {
    // Keep sky dome & stars centered on camera/aircraft
    skyDome.position.copy(focusPos);
    stars.position.copy(focusPos);
    // Sun shadow follows focus smoothly
    sun.target.position.set(focusPos.x, 0, focusPos.z);
    sun.target.updateMatrixWorld();

    // Drift clouds gently with wind
    const wx = windX || current.windX;
    const wz = windZ || current.windZ;
    for (const c of clouds) {
      if (!c.visible) continue;
      c.position.x += wx * c.userData.speed * dt * 1.6;
      c.position.z += wz * c.userData.speed * dt * 1.6;
      if (c.position.x > 3500) c.position.x = -3500;
      if (c.position.x < -3500) c.position.x = 3500;
      if (c.position.z > 4500) c.position.z = -4500;
      if (c.position.z < -4500) c.position.z = 4500;
    }

    // Update 3D rain streaks around camera/aircraft
    if (rainLines.visible) {
      const posAttr = rainGeo.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < rainCount; i++) {
        const drop = rainSeeds[i];
        drop.y -= drop.speed * dt * (0.9 + current.rainIntensity * 0.5);
        drop.x += wx * dt * 1.4;
        drop.z += (wz + 35) * dt * 0.6; // apparent streak slant in flight
        if (drop.y < -35) drop.y += 70;
        if (drop.x > 70) drop.x -= 140;
        if (drop.x < -70) drop.x += 140;
        if (drop.z > 70) drop.z -= 140;
        if (drop.z < -70) drop.z += 140;

        const base = i * 6;
        const x0 = focusPos.x + drop.x;
        const y0 = focusPos.y + drop.y;
        const z0 = focusPos.z + drop.z;
        arr[base] = x0;
        arr[base + 1] = y0;
        arr[base + 2] = z0;
        arr[base + 3] = x0 - wx * 0.08;
        arr[base + 4] = y0 + 2.4;
        arr[base + 5] = z0 - 0.8;
      }
      posAttr.needsUpdate = true;
    }

    // Lightning flashes during thunderstorms
    let lightningFlash = false;
    if (current.lightning) {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        lightningIntensity = 3.2 + Math.random() * 2.5;
        flashTimer = 3.5 + Math.random() * 7.5;
        lightningFlash = true;
      }
      if (lightningIntensity > 0) {
        lightningIntensity = Math.max(0, lightningIntensity - dt * 14);
      }
      lightningLight.intensity = lightningIntensity;
    } else {
      lightningLight.intensity = 0;
    }
    return { lightningFlash };
  }

  applyPreset('clear');
  return {
    applyPreset,
    update,
    getPreset: () => current,
    presets: WEATHER_PRESETS,
  };
}
