import * as T from 'three';

function createSoftPuffTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(245, 248, 252, 0.78)');
  g.addColorStop(0.42, 'rgba(220, 228, 236, 0.42)');
  g.addColorStop(1.0, 'rgba(210, 220, 230, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * Soft Particle VFX System:
 *  - Touchdown tire smoke puffs on dry runway contact
 *  - Continuous wet runway mist spray when rolling in rain/storm/fog
 *  - Ambient drifting valley mist ribbons above the highland lake
 */
export function createVFXSystem(scene) {
  const puffTex = createSoftPuffTexture(128);
  const poolSize = 110;
  const particles = [];

  for (let i = 0; i < poolSize; i++) {
    const mat = new T.SpriteMaterial({
      map: puffTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new T.Sprite(mat);
    sp.visible = false;
    scene.add(sp);
    particles.push({ sp, mat, active: false, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, startScale: 1, grow: 1 });
  }

  let cursor = 0;
  function spawn(x, y, z, vx, vy, vz, startScale, grow, maxLife, colorHex = 0xeff3f7, alpha = 0.45) {
    const p = particles[cursor];
    cursor = (cursor + 1) % poolSize;
    p.active = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.startScale = startScale;
    p.grow = grow;
    p.baseAlpha = alpha;
    p.mat.color.setHex(colorHex);
    p.sp.position.set(x, y, z);
    p.sp.scale.setScalar(startScale);
    p.sp.visible = true;
  }

  // Ambient low valley mist drifting over the lake & highland floor
  const mistSprites = [];
  for (let i = 0; i < 16; i++) {
    const m = new T.Sprite(new T.SpriteMaterial({
      map: puffTex, color: 0xdce8f2, transparent: true, opacity: 0.14, depthWrite: false,
    }));
    m.position.set(-1450 + (Math.random() - 0.5) * 1400, 18 + Math.random() * 28, -1650 + (Math.random() - 0.5) * 1200);
    m.scale.set(220 + Math.random() * 180, 48 + Math.random() * 28, 1);
    scene.add(m);
    mistSprites.push({ m, baseX: m.position.x, speed: 4 + Math.random() * 5 });
  }

  let wasOnGround = true;
  let sprayTimer = 0;

  function update(dt, state, weatherPreset) {
    // Detect touchdown burst (main gear smoke!)
    if (state.onGround && !wasOnGround && state.gsKt > 35) {
      for (let side of [-3.5, 3.5]) {
        for (let k = 0; k < 7; k++) {
          spawn(
            state.x + side + (Math.random() - 0.5) * 1.4,
            0.9 + Math.random() * 0.6,
            state.z + 1.8 + (Math.random() - 0.5) * 1.8,
            (Math.random() - 0.5) * 4.5,
            1.4 + Math.random() * 2.2,
            state.vz * 0.25 + (Math.random() - 0.5) * 3,
            2.4,
            7.5,
            1.6 + Math.random() * 0.8,
            0xf0f4f8,
            0.55
          );
        }
      }
    }
    wasOnGround = state.onGround;

    // Continuous wet runway tire spray when rolling fast in rain/storm/fog
    if (state.onGround && weatherPreset.wetRunway && state.gsKt > 28) {
      sprayTimer -= dt;
      if (sprayTimer <= 0) {
        sprayTimer = 0.045;
        for (const side of [-3.5, 3.5]) {
          spawn(
            state.x + side,
            0.65,
            state.z + 2.4,
            (Math.random() - 0.5) * 2.2 + state.windX * 0.3,
            1.1 + Math.random() * 1.6,
            state.vz * 0.2,
            1.8,
            5.2,
            0.95 + Math.random() * 0.4,
            0xd8e6f2,
            0.38
          );
        }
      }
    }

    // Step active particles
    for (const p of particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.sp.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.sp.position.x += p.vx * dt;
      p.sp.position.y += p.vy * dt;
      p.sp.position.z += p.vz * dt;
      p.sp.scale.setScalar(p.startScale + t * p.grow);
      // Soft fade-in + long fade-out (never pops!)
      const env = t < 0.12 ? t / 0.12 : Math.pow(1 - t, 1.35);
      p.mat.opacity = env * p.baseAlpha;
    }

    // Valley mist intensity scales with fog/rain weather
    const mistTarget = weatherPreset.id === 'fog' ? 0.32 : weatherPreset.rainIntensity > 0 ? 0.24 : 0.10;
    for (const ms of mistSprites) {
      ms.m.position.x += ms.speed * dt;
      if (ms.m.position.x > -400) ms.m.position.x = -2500;
      ms.m.material.opacity = mistTarget;
    }
  }

  return { update };
}
