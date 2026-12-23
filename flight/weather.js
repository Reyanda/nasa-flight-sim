import * as T from 'three';
import { createSoftCloudTexture } from './procedural_pbr.js';

export const WEATHER_PRESETS = {
  clear: {
    id: 'clear',
    label: 'Clear Daylight',
    metar: 'FWKI 1400Z 09004KT 9999 FEW045 24/11 Q1018',
    windX: 1.5, windZ: -1.0, gustAmp: 0.4, turbulence: 0.12, tempOffsetC: 9,
    wetRunway: false, rainIntensity: 0, lightning: false, fogDensity: 0.00014,
    skyTop: 0x164e96, skyMid: 0x5296d6, skyHorizon: 0xd6e9f8,
    sunColor: 0xfff1d4, sunIntensity: 3.1, sunElevation: 0.46, sunAzimuth: -0.65,
    hemiSky: 0xd8ecff, hemiGround: 0x6b634a, hemiIntensity: 1.15,
    cloudColor: 0xffffff, cloudOpacity: 0.88, cloudCount: 44,
    nightFactor: 0, cockpitLight: 0.25,
  },
  crosswind: {
    id: 'crosswind',
    label: 'Crosswind Gusts',
    metar: 'FWKI 1400Z 26018G28KT 9999 SCT032 21/12 Q1014',
    windX: -9.2, windZ: 2.5, gustAmp: 4.8, turbulence: 0.85, tempOffsetC: 6,
    wetRunway: false, rainIntensity: 0, lightning: false, fogDensity: 0.00028,
    skyTop: 0x264f7c, skyMid: 0x6891ba, skyHorizon: 0xc8d4dd,
    sunColor: 0xffe4b8, sunIntensity: 2.3, sunElevation: 0.32, sunAzimuth: -0.95,
    hemiSky: 0xbdd1e0, hemiGround: 0x5a5440, hemiIntensity: 1.05,
    cloudColor: 0xe6ecf2, cloudOpacity: 0.92, cloudCount: 62,
    nightFactor: 0, cockpitLight: 0.35,
  },
  rain: {
    id: 'rain',
    label: 'Heavy Rain',
    metar: 'FWKI 1400Z 21012G18KT 3200 +RA OVC014 17/16 Q1009',
    windX: 5.8, windZ: 3.0, gustAmp: 2.4, turbulence: 0.65, tempOffsetC: 2,
    wetRunway: true, rainIntensity: 1.0, lightning: false, fogDensity: 0.00095,
    skyTop: 0x22303e, skyMid: 0x3e4f60, skyHorizon: 0x768694,
    sunColor: 0xb4c6d8, sunIntensity: 1.05, sunElevation: 0.55, sunAzimuth: -0.4,
    hemiSky: 0x8ea0b2, hemiGround: 0x3b3f3c, hemiIntensity: 0.95,
    cloudColor: 0x6d7c8a, cloudOpacity: 0.95, cloudCount: 78,
    nightFactor: 0.25, cockpitLight: 0.75,
  },
  storm: {
    id: 'storm',
    label: 'Thunderstorm',
    metar: 'FWKI 1400Z 24022G35KT 1800 +TSRA BKN008CB 16/15 Q1004',
    windX: -11.5, windZ: 4.5, gustAmp: 7.2, turbulence: 1.85, tempOffsetC: 1,
    wetRunway: true, rainIntensity: 1.4, lightning: true, fogDensity: 0.00125,
    skyTop: 0x0e1620, skyMid: 0x1d2a38, skyHorizon: 0x42505e,
    sunColor: 0x8ca2ba, sunIntensity: 0.55, sunElevation: 0.45, sunAzimuth: -0.5,
    hemiSky: 0x5c6e80, hemiGround: 0x222624, hemiIntensity: 0.72,
    cloudColor: 0x394552, cloudOpacity: 0.98, cloudCount: 84,
    nightFactor: 0.55, cockpitLight: 1.2,
  },
  fog: {
    id: 'fog',
    label: 'Dense Fog (IFR)',
    metar: 'FWKI 0530Z 00000KT 0600 FG VV002 12/12 Q1020',
    windX: 0.5, windZ: 0.0, gustAmp: 0.2, turbulence: 0.08, tempOffsetC: -3,
    wetRunway: true, rainIntensity: 0, lightning: false, fogDensity: 0.00225,
    skyTop: 0x7e8f9e, skyMid: 0xa6b4be, skyHorizon: 0xcbd4da,
    sunColor: 0xf4eee0, sunIntensity: 0.85, sunElevation: 0.22, sunAzimuth: 0.45,
    hemiSky: 0xd0d8df, hemiGround: 0x6b706a, hemiIntensity: 1.0,
    cloudColor: 0xd4dce2, cloudOpacity: 0.9, cloudCount: 54,
    nightFactor: 0.3, cockpitLight: 0.85,
  },
  night: {
    id: 'night',
    label: 'Night Clear (IFR)',
    metar: 'FWKI 2100Z 11006KT 9999 FEW060 14/09 Q1019',
    windX: 2.8, windZ: -1.5, gustAmp: 0.7, turbulence: 0.16, tempOffsetC: -1,
    wetRunway: false, rainIntensity: 0, lightning: false, fogDensity: 0.00030,
    skyTop: 0x030712, skyMid: 0x081326, skyHorizon: 0x152842,
    sunColor: 0xa8c2f0, sunIntensity: 0.52, sunElevation: 0.38, sunAzimuth: 0.85,
    hemiSky: 0x2a4068, hemiGround: 0x101318, hemiIntensity: 0.48,
    cloudColor: 0x2a3b58, cloudOpacity: 0.65, cloudCount: 34,
    nightFactor: 1.0, cockpitLight: 1.5,
  },
};

function createSkyMaterial(uniforms) {
  return new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform float uCoverage;
      uniform float uTime;
      uniform float uNight;
      varying vec3 vWorldDir;

      // Henyey-Greenstein Mie forward scattering phase function
      float hgPhase(float cosTheta, float g) {
        float g2 = g * g;
        return (1.0 - g2) / (4.0 * 3.14159265 * pow(1.0 + g2 - 2.0 * g * cosTheta, 1.5));
      }

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 5; i++) {
          v += a * noise2(p);
          p = rot * p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunD = normalize(uSunDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Rayleigh vertical zenith gradient
        vec3 skyCol = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        skyCol = mix(skyCol, uTopColor, smoothstep(0.20, 0.82, h));

        // Subtle warm/cool horizon airglow & Mie forward scattering halo
        float cosTheta = max(dot(dir, sunD), 0.0);
        float mie = hgPhase(cosTheta, mix(0.76, 0.88, uNight));
        float disc = smoothstep(0.9989, 0.9995, cosTheta);
        skyCol += uSunColor * (mie * mix(0.34, 0.14, uNight) + disc * mix(4.6, 1.8, uNight));

        // Aerial perspective horizon scatter band
        float horizonBand = exp(-abs(dir.y) * 14.0);
        vec3 warmScatter = mix(uHorizonColor, uSunColor * 0.94, (1.0 - uNight) * 0.30 * pow(cosTheta, 2.0));
        skyCol = mix(skyCol, warmScatter, horizonBand * 0.62);

        // === Dual-Layer Procedural Volumetric-Look Horizon Clouds ===
        if (dir.y > 0.004) {
          // Project ray onto curved atmospheric shell so clouds recede smoothly to the horizon
          float invY = 1.0 / (dir.y + 0.11);
          vec2 wind = vec2(uTime * 0.0085, -uTime * 0.0042);

          // Layer 1: Low/mid billowing cumulus deck with Beer-Powder self-shadowing
          vec2 cuv = dir.xz * invY * 0.58 + wind;
          float n = fbm(cuv);
          float detail = fbm(cuv * 2.3 - wind * 1.4);
          float raw = n * 0.78 + detail * 0.22;
          float thresh = mix(0.68, 0.28, clamp(uCoverage, 0.0, 1.0));
          float density = smoothstep(thresh, thresh + 0.22, raw);

          // Sample offset slightly toward the sun for directional self-shadow & silver lining
          vec2 sunOff = sunD.xz * 0.075;
          float nLit = fbm(cuv + sunOff);
          float shadow = smoothstep(thresh - 0.06, thresh + 0.24, nLit);
          float lightTerm = mix(0.38, 1.18, clamp(1.0 - shadow * 0.85, 0.0, 1.0));
          float silver = pow(cosTheta, 6.0) * (1.0 - density * 0.5) * mix(0.85, 0.15, uNight);

          vec3 cloudShadowCol = mix(uMidColor * 0.62, uCloudColor * 0.55, 0.45);
          vec3 cloudLitCol = uCloudColor * mix(1.05, 0.75, uNight) + uSunColor * silver * 0.65;
          vec3 cumulusCol = mix(cloudShadowCol, cloudLitCol, clamp(lightTerm, 0.0, 1.0));

          // Soft aerial perspective fade right along the horizon line
          float horFade = smoothstep(0.006, 0.14, dir.y);
          skyCol = mix(skyCol, cumulusCol, density * horFade * mix(0.92, 0.58, uNight));

          // Layer 2: High altitude wispy cirrus streaks
          vec2 ciUv = dir.xz * (1.0 / (dir.y + 0.20)) * 0.34 + wind * 0.45;
          float cirrus = smoothstep(0.58, 0.88, fbm(vec2(ciUv.x * 2.2, ciUv.y * 0.7)));
          vec3 cirrusCol = mix(uCloudColor, uSunColor, 0.22 * (1.0 - uNight));
          skyCol = mix(skyCol, cirrusCol, cirrus * horFade * mix(0.30, 0.12, uNight));
        } else {
          // Seamless atmospheric nadir matching misty ground horizon (zero hard edge below terrain!)
          vec3 nadir = mix(uHorizonColor, uHorizonColor * 0.78, smoothstep(0.0, -0.35, dir.y));
          skyCol = mix(skyCol, nadir, smoothstep(0.01, -0.08, dir.y));
        }

        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });
}

export function createWeatherSystem(scene, renderer = null) {
  const skyUniforms = {
    uTopColor: { value: new T.Color(WEATHER_PRESETS.clear.skyTop) },
    uMidColor: { value: new T.Color(WEATHER_PRESETS.clear.skyMid) },
    uHorizonColor: { value: new T.Color(WEATHER_PRESETS.clear.skyHorizon) },
    uSunDir: { value: new T.Vector3(-0.6, 0.5, -0.5).normalize() },
    uSunColor: { value: new T.Color(0xfff1d4) },
    uCloudColor: { value: new T.Color(0xffffff) },
    uCoverage: { value: 0.42 },
    uTime: { value: 0.0 },
    uNight: { value: 0.0 },
  };
  const skyMat = createSkyMaterial(skyUniforms);
  const skyDome = new T.Mesh(new T.SphereGeometry(18000, 48, 28), skyMat);
  scene.add(skyDome);

  // Separate miniature sky scene for PMREM Image-Based Lighting (IBL)
  const pmrem = renderer ? new T.PMREMGenerator(renderer) : null;
  if (pmrem) pmrem.compileEquirectangularShader();
  const iblScene = new T.Scene();
  iblScene.add(new T.Mesh(new T.SphereGeometry(10, 24, 16), skyMat));
  let currentEnvRT = null;

  function bakeIBL() {
    if (!pmrem) return;
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = pmrem.fromScene(iblScene, 0.02);
    scene.environment = currentEnvRT.texture;
    scene.environmentIntensity = 0.72;
  }

  // Stars
  const starCount = 1100;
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

  // Lights (Physical sun-to-ambient contrast ratio!)
  const hemi = new T.HemisphereLight(0xd8ecff, 0x6b634a, 1.15);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff1d4, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 3500;
  const sDim = 420;
  sun.shadow.camera.left = -sDim;
  sun.shadow.camera.right = sDim;
  sun.shadow.camera.top = sDim;
  sun.shadow.camera.bottom = -sDim;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.35;
  scene.add(sun);

  const lightningLight = new T.DirectionalLight(0xdbeeff, 0);
  lightningLight.position.set(120, 400, -180);
  scene.add(lightningLight);

  scene.fog = new T.FogExp2(WEATHER_PRESETS.clear.skyHorizon, WEATHER_PRESETS.clear.fogDensity);

  // === Soft Billowing Volumetric-Style Cloud Deck (Sprites — zero hard blob polygons!) ===
  const cloudTex = createSoftCloudTexture(256);
  const cloudGroup = new T.Group();
  scene.add(cloudGroup);
  const cloudMat = new T.SpriteMaterial({
    map: cloudTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const clouds = [];
  for (let i = 0; i < 84; i++) {
    const cluster = new T.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    const baseScale = 280 + rand() * 420;
    for (let p = 0; p < puffs; p++) {
      const sp = new T.Sprite(cloudMat);
      sp.position.set((rand() - 0.5) * baseScale * 0.8, (rand() - 0.3) * baseScale * 0.14, (rand() - 0.5) * baseScale * 0.6);
      sp.scale.set(baseScale * (0.85 + rand() * 0.55), baseScale * (0.34 + rand() * 0.22), 1);
      cluster.add(sp);
    }
    const spreadX = (rand() - 0.5) * 6800;
    const spreadZ = (rand() - 0.5) * 8600 - 500;
    const alt = 360 + rand() * 720;
    cluster.position.set(spreadX, alt, spreadZ);
    cluster.userData = { alt, speed: 0.4 + rand() * 0.7 };
    cloudGroup.add(cluster);
    clouds.push(cluster);
  }

  // === 3D Rain Streak Particle System ===
  const rainCount = 1600;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainSeeds = [];
  for (let i = 0; i < rainCount; i++) {
    rainSeeds.push({ x: (rand() - 0.5) * 140, y: (rand() - 0.5) * 70, z: (rand() - 0.5) * 140, speed: 24 + rand() * 16 });
  }
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(rainPositions, 3));
  const rainMat = new T.LineBasicMaterial({ color: 0xd4e8fc, transparent: true, opacity: 0.0, depthWrite: false });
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
    skyUniforms.uCloudColor.value.setHex(current.cloudColor);
    const covMap = { clear: 0.44, crosswind: 0.60, rain: 0.84, storm: 0.94, fog: 0.78, night: 0.36 };
    skyUniforms.uCoverage.value = covMap[current.id] ?? 0.44;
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
      const ceilingScale = current.id === 'fog' ? 0.55 : current.id === 'storm' ? 0.65 : current.id === 'rain' ? 0.72 : 1.0;
      c.position.y = c.userData.alt * ceilingScale;
    });

    starMat.opacity = Math.max(0, current.nightFactor * 0.9 - (current.rainIntensity > 0 ? 0.7 : 0));
    rainMat.opacity = current.rainIntensity > 0 ? Math.min(0.68, 0.35 + current.rainIntensity * 0.25) : 0;
    rainLines.visible = current.rainIntensity > 0;
    bakeIBL();
    return current;
  }

  function update(dt, focusPos, windX, windZ) {
    skyUniforms.uTime.value += dt;
    skyDome.position.copy(focusPos);
    stars.position.copy(focusPos);
    sun.target.position.set(focusPos.x, 0, focusPos.z);
    sun.target.updateMatrixWorld();

    const wx = windX || current.windX;
    const wz = windZ || current.windZ;
    for (const c of clouds) {
      if (!c.visible) continue;
      c.position.x += wx * c.userData.speed * dt * 1.4;
      c.position.z += wz * c.userData.speed * dt * 1.4;
      if (c.position.x > 3600) c.position.x = -3600;
      if (c.position.x < -3600) c.position.x = 3600;
      if (c.position.z > 4600) c.position.z = -4600;
      if (c.position.z < -4600) c.position.z = 4600;
    }

    if (rainLines.visible) {
      const posAttr = rainGeo.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < rainCount; i++) {
        const drop = rainSeeds[i];
        drop.y -= drop.speed * dt * (0.9 + current.rainIntensity * 0.5);
        drop.x += wx * dt * 1.4;
        drop.z += (wz + 35) * dt * 0.6;
        if (drop.y < -35) drop.y += 70;
        if (drop.x > 70) drop.x -= 140;
        if (drop.x < -70) drop.x += 140;
        if (drop.z > 70) drop.z -= 140;
        if (drop.z < -70) drop.z += 140;

        const base = i * 6;
        const x0 = focusPos.x + drop.x;
        const y0 = focusPos.y + drop.y;
        const z0 = focusPos.z + drop.z;
        arr[base] = x0; arr[base + 1] = y0; arr[base + 2] = z0;
        arr[base + 3] = x0 - wx * 0.08; arr[base + 4] = y0 + 2.4; arr[base + 5] = z0 - 0.8;
      }
      posAttr.needsUpdate = true;
    }

    let lightningFlash = false;
    if (current.lightning) {
      flashTimer -= dt;
      if (flashTimer <= 0) {
        lightningIntensity = 3.6 + Math.random() * 2.8;
        flashTimer = 3.5 + Math.random() * 7.5;
        lightningFlash = true;
      }
      if (lightningIntensity > 0) lightningIntensity = Math.max(0, lightningIntensity - dt * 14);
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
    sunDirection: skyUniforms.uSunDir.value,
  };
}
