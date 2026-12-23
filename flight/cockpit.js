import * as T from 'three';
import { AIRCRAFT, FLAP_DETENTS, M_TO_FT, RAD } from './nasa_physics.js';
import { createCockpitPanelMaps } from './procedural_pbr.js';

function makeDisplay(w = 512, h = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.minFilter = T.LinearFilter;
  tex.magFilter = T.LinearFilter;
  const mat = new T.MeshBasicMaterial({ map: tex });
  return { canvas, ctx, tex, mat };
}

/**
 * High-detail 3D Glass Cockpit interior aligned to airliner.js nose (-Z forward).
 * Cockpit local origin sits at (0, 0.0, -15.4) relative to aircraft root.
 */
export function createCockpit(aircraftGroup) {
  const root = new T.Group();
  root.position.set(0, -0.05, -15.45);
  aircraftGroup.add(root);

  const panelMaps = createCockpitPanelMaps(256);
  const darkShell = new T.MeshStandardMaterial({
    map: panelMaps.map, roughnessMap: panelMaps.roughnessMap, color: 0x313a45, roughness: 0.68, metalness: 0.28,
  });
  const panelMat = new T.MeshStandardMaterial({
    map: panelMaps.map, roughnessMap: panelMaps.roughnessMap, color: 0x485362, roughness: 0.56, metalness: 0.34,
  });
  const trimMat = new T.MeshStandardMaterial({ color: 0x5c6878, roughness: 0.36, metalness: 0.62 });
  const seatMat = new T.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.85, metalness: 0.05 });
  const cushionMat = new T.MeshStandardMaterial({ color: 0x3a424d, roughness: 0.9 });
  const chromeMat = new T.MeshStandardMaterial({ color: 0xd0d8e0, roughness: 0.22, metalness: 0.88 });
  const yokeMat = new T.MeshStandardMaterial({ color: 0x16191e, roughness: 0.48, metalness: 0.32 });
  const windowGlassMat = new T.MeshPhysicalMaterial({
    color: 0xaad4ff, transparent: true, opacity: 0.14, roughness: 0.06, metalness: 0.1,
    ior: 1.5, reflectivity: 0.9, side: T.DoubleSide, depthWrite: false,
  });

  const box = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = root) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  // === Floor, Rear Bulkhead & Side Consoles ===
  box(3.3, 0.1, 2.85, darkShell, 0, -0.58, 0.2);
  box(3.35, 2.1, 0.12, darkShell, 0, 0.45, 1.55); // cockpit door bulkhead
  // Cockpit door detail
  box(0.72, 1.72, 0.05, trimMat, 0, 0.32, 1.48);
  // Sidewalls
  box(0.14, 1.0, 2.6, panelMat, -1.56, 0.0, 0.2);
  box(0.14, 1.0, 2.6, panelMat, 1.56, 0.0, 0.2);
  // Side armrests / ledges
  box(0.32, 0.12, 1.65, trimMat, -1.36, 0.16, 0.22);
  box(0.32, 0.12, 1.65, trimMat, 1.36, 0.16, 0.22);

  // === Windshield Frame Mullions (Panoramic unobstructed view forward) ===
  // Nose coaming / bottom sill (slimmed so full PFD/ND/EICAS sit cleanly below windshield)
  box(2.9, 0.06, 0.34, darkShell, 0, 0.54, -0.96);
  // Roof brow / overhead header
  box(2.8, 0.12, 0.62, darkShell, 0, 1.44, -0.58);
  // Overhead panel housing
  box(1.18, 0.1, 1.35, panelMat, 0, 1.42, 0.28, 0.14, 0, 0);
  // Illuminated overhead annunciator strips
  const ovhGlow = new T.MeshBasicMaterial({ color: 0x35d07f });
  for (let i = -2; i <= 2; i++) {
    box(0.11, 0.02, 0.05, i === 0 ? new T.MeshBasicMaterial({ color: 0xffd166 }) : ovhGlow, i * 0.18, 1.36, 0.05);
  }
  // Slim center windshield post with beveled metallic inner gasket strip
  box(0.036, 1.08, 0.056, darkShell, 0, 1.0, -1.16, -0.52, 0, 0);
  box(0.018, 1.08, 0.016, trimMat, 0, 1.0, -1.132, -0.52, 0, 0);
  // Left & Right front/side pillars (beveled trim strips catch sky rim light cleanly)
  for (const s of [-1, 1]) {
    box(0.044, 1.08, 0.058, darkShell, s * 1.02, 1.0, -1.02, -0.48, s * 0.32, -s * 0.14);
    box(0.018, 1.08, 0.016, trimMat, s * 1.002, 1.0, -0.992, -0.48, s * 0.32, -s * 0.14);
    box(0.056, 1.05, 0.068, darkShell, s * 1.46, 0.98, -0.28, -0.1, s * 0.18, -s * 0.24);
    box(0.018, 1.05, 0.016, trimMat, s * 1.435, 0.98, -0.26, -0.1, s * 0.18, -s * 0.24);
    // Subtle translucent windshield glass
    box(1.04, 0.96, 0.01, windowGlassMat, s * 0.52, 0.98, -1.08, -0.50, s * 0.16, 0);
    box(0.9, 0.88, 0.01, windowGlassMat, s * 1.48, 0.95, 0.35, 0, s * Math.PI / 2, -s * 0.18);
  }

  // === Main Instrument Panel & Glareshield ===
  box(2.78, 0.66, 0.44, panelMat, 0, 0.24, -0.96);
  box(2.86, 0.07, 0.52, darkShell, 0, 0.56, -0.88); // glareshield visor

  // Warning annunciators on glareshield
  const masterWarnMat = new T.MeshBasicMaterial({ color: 0x3b1210 });
  const masterCautionMat = new T.MeshBasicMaterial({ color: 0x3b2c0a });
  box(0.08, 0.038, 0.02, masterWarnMat, -0.28, 0.54, -0.61);
  box(0.08, 0.038, 0.02, masterCautionMat, -0.17, 0.54, -0.61);
  box(0.08, 0.038, 0.02, masterWarnMat, 0.28, 0.54, -0.61);
  box(0.08, 0.038, 0.02, masterCautionMat, 0.17, 0.54, -0.61);

  // Live Canvas-Textured Glass Cockpit Displays (raised cleanly right beneath glareshield)
  const pfd = makeDisplay(512, 512);
  const nd = makeDisplay(384, 384);
  const eicas = makeDisplay(384, 384);

  const pfdMesh = new T.Mesh(new T.PlaneGeometry(0.42, 0.38), pfd.mat);
  pfdMesh.position.set(-0.56, 0.31, -0.73);
  root.add(pfdMesh);

  // Copilot PFD mirrors captain PFD
  const pfdFo = new T.Mesh(new T.PlaneGeometry(0.40, 0.38), pfd.mat);
  pfdFo.position.set(0.62, 0.31, -0.73);
  root.add(pfdFo);

  const ndMesh = new T.Mesh(new T.PlaneGeometry(0.32, 0.32), nd.mat);
  ndMesh.position.set(-0.18, 0.31, -0.73);
  root.add(ndMesh);

  const eicasMesh = new T.Mesh(new T.PlaneGeometry(0.32, 0.32), eicas.mat);
  eicasMesh.position.set(0.18, 0.31, -0.73);
  root.add(eicasMesh);

  // === Center Pedestal (Throttles, Flaps, Speedbrake, Gear) ===
  box(0.46, 0.54, 1.38, panelMat, 0, -0.25, -0.18);
  box(0.48, 0.05, 1.4, darkShell, 0, 0.03, -0.18);

  // Animated Dual Throttle Quadrant
  const throttlePivot = new T.Group();
  throttlePivot.position.set(0, 0.04, -0.34);
  root.add(throttlePivot);
  for (const s of [-0.055, 0.055]) {
    box(0.025, 0.24, 0.03, chromeMat, s, 0.12, 0, 0, 0, 0, throttlePivot);
    box(0.068, 0.045, 0.06, yokeMat, s, 0.24, 0, 0, 0, 0, throttlePivot);
  }
  // Flap lever
  const flapPivot = new T.Group();
  flapPivot.position.set(0.16, 0.04, -0.30);
  root.add(flapPivot);
  box(0.018, 0.18, 0.022, chromeMat, 0, 0.09, 0, 0, 0, 0, flapPivot);
  box(0.05, 0.03, 0.04, new T.MeshStandardMaterial({ color: 0xf5f5f5 }), 0, 0.18, 0, 0, 0, 0, flapPivot);

  // Speedbrake lever
  const spdPivot = new T.Group();
  spdPivot.position.set(-0.16, 0.04, -0.30);
  root.add(spdPivot);
  box(0.018, 0.18, 0.022, chromeMat, 0, 0.09, 0, 0, 0, 0, spdPivot);
  box(0.045, 0.035, 0.045, new T.MeshStandardMaterial({ color: 0x20252b }), 0, 0.18, 0, 0, 0, 0, spdPivot);

  // Landing Gear Lever on right of center panel
  const gearLeverPivot = new T.Group();
  gearLeverPivot.position.set(0.38, 0.36, -0.71);
  root.add(gearLeverPivot);
  box(0.02, 0.02, 0.12, chromeMat, 0, 0, 0.06, 0, 0, 0, gearLeverPivot);
  const gearKnob = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.028, 12), new T.MeshStandardMaterial({ color: 0xefefef }));
  gearKnob.rotation.z = Math.PI / 2;
  gearKnob.position.set(0, 0, 0.12);
  gearLeverPivot.add(gearKnob);

  // === Dual Pilot Seats (Captain left = -0.58, First Officer right = +0.58) ===
  function buildSeat(sx) {
    const g = new T.Group();
    g.position.set(sx, -0.52, 0.24);
    box(0.42, 0.32, 0.42, darkShell, 0, 0.16, 0, 0, 0, 0, g);          // pedestal
    box(0.56, 0.12, 0.56, cushionMat, 0, 0.36, 0, 0, 0, 0, g);         // seat pan
    box(0.54, 0.74, 0.12, seatMat, 0, 0.78, 0.24, -0.1, 0, 0, g);      // backrest
    box(0.32, 0.24, 0.11, cushionMat, 0, 1.24, 0.26, -0.05, 0, 0, g);  // headrest
    // Armrests
    box(0.07, 0.06, 0.38, darkShell, -0.29, 0.58, 0.04, 0, 0, 0, g);
    box(0.07, 0.06, 0.38, darkShell, 0.29, 0.58, 0.04, 0, 0, 0, g);
    root.add(g);
    return g;
  }
  buildSeat(-0.58);
  buildSeat(0.58);

  // === Rudder Pedals ===
  for (const sx of [-0.58, 0.58]) {
    for (const side of [-0.12, 0.12]) {
      box(0.11, 0.16, 0.03, trimMat, sx + side, -0.36, -0.78, 0.35, 0, 0);
    }
  }

  // === Dual Animated Control Yokes ===
  function buildYoke(sx) {
    const colPivot = new T.Group();
    colPivot.position.set(sx, -0.46, -0.54);
    root.add(colPivot);
    // Steering column
    box(0.065, 0.68, 0.065, darkShell, 0, 0.34, 0, 0, 0, 0, colPivot);
    // Yoke wheel pivot at top of column
    const wheelPivot = new T.Group();
    wheelPivot.position.set(0, 0.68, 0.04);
    colPivot.add(wheelPivot);
    // Horizontal crossbar
    box(0.36, 0.045, 0.045, yokeMat, 0, -0.04, 0, 0, 0, 0, wheelPivot);
    // Left & Right horns
    box(0.046, 0.20, 0.046, yokeMat, -0.175, 0.05, 0, 0, 0, 0.12, wheelPivot);
    box(0.046, 0.20, 0.046, yokeMat, 0.175, 0.05, 0, 0, 0, -0.12, wheelPivot);
    // Top horn caps
    box(0.055, 0.035, 0.055, trimMat, -0.19, 0.145, 0, 0, 0, 0, wheelPivot);
    box(0.055, 0.035, 0.055, trimMat, 0.19, 0.145, 0, 0, 0, 0, wheelPivot);
    // Grip marker objects for exact hand IK tracking!
    const leftGrip = new T.Object3D();
    leftGrip.position.set(-0.18, 0.06, 0.015);
    wheelPivot.add(leftGrip);
    const rightGrip = new T.Object3D();
    rightGrip.position.set(0.18, 0.06, 0.015);
    wheelPivot.add(rightGrip);
    return { colPivot, wheelPivot, leftGrip, rightGrip };
  }
  const captainYoke = buildYoke(-0.58);
  const foYoke = buildYoke(0.58);

  // === Cockpit Dome / Flood Light ===
  const domeLight = new T.PointLight(0xffdca8, 0.35, 5.5);
  domeLight.position.set(0, 1.25, 0.05);
  root.add(domeLight);
  const panelWash = new T.PointLight(0x88bfff, 0.25, 4.0);
  panelWash.position.set(-0.4, 0.55, -0.2);
  root.add(panelWash);

  // === PFD Renderer ===
  function drawPFD(s, vSpeeds) {
    const { ctx, canvas, tex } = pfd;
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, W, H);

    // Artificial Horizon (center box)
    const cx = W * 0.48, cy = H * 0.48, hw = 152, hh = 152;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - hw, cy - hh, hw * 2, hh * 2, 16);
    ctx.clip();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-s.roll);
    const pitchPx = (s.pitch * RAD) * 5.2;
    ctx.translate(0, pitchPx);

    // Sky & Ground
    ctx.fillStyle = '#1b6fc2';
    ctx.fillRect(-400, -500, 800, 500);
    ctx.fillStyle = '#6c4928';
    ctx.fillRect(-400, 0, 800, 500);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-400, 0); ctx.lineTo(400, 0); ctx.stroke();

    // Pitch ladder lines every 5 deg
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    for (let deg = -20; deg <= 25; deg += 5) {
      if (deg === 0) continue;
      const py = -deg * 5.2;
      const len = deg % 10 === 0 ? 48 : 24;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-len, py); ctx.lineTo(len, py); ctx.stroke();
      if (deg % 10 === 0) {
        ctx.fillText(String(Math.abs(deg)), len + 5, py + 5);
        ctx.fillText(String(Math.abs(deg)), -len - 26, py + 5);
      }
    }
    ctx.restore();

    // Bank arc indicator
    ctx.strokeStyle = '#e5eef8';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 130, -Math.PI * 0.72, -Math.PI * 0.28); ctx.stroke();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-s.roll);
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.moveTo(0, -128); ctx.lineTo(-8, -114); ctx.lineTo(8, -114); ctx.closePath(); ctx.fill();
    ctx.restore();

    // Fixed yellow aircraft wings reticle
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 58, cy); ctx.lineTo(cx - 16, cy); ctx.lineTo(cx - 16, cy + 12);
    ctx.moveTo(cx + 58, cy); ctx.lineTo(cx + 16, cy); ctx.lineTo(cx + 16, cy + 12);
    ctx.stroke();
    ctx.fillStyle = '#ffd60a';
    ctx.fillRect(cx - 4, cy - 4, 8, 8);

    // ILS Localizer & Glideslope deviation diamonds
    const locX = cx + Math.max(-1, Math.min(1, s.ilsLocDev)) * 90;
    const gsY = cy + Math.max(-1, Math.min(1, s.ilsGsDev)) * 90;
    ctx.fillStyle = '#e85aff';
    ctx.beginPath(); ctx.moveTo(locX, cy + hh - 22); ctx.lineTo(locX + 9, cy + hh - 13); ctx.lineTo(locX, cy + hh - 4); ctx.lineTo(locX - 9, cy + hh - 13); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + hw - 22, gsY); ctx.lineTo(cx + hw - 13, gsY - 9); ctx.lineTo(cx + hw - 4, gsY); ctx.lineTo(cx + hw - 13, gsY + 9); ctx.closePath(); ctx.fill();
    ctx.restore();

    // Airspeed Tape (left) with authentic ASI color arcs (White flap, Green normal, Yellow caution, Red VMO)
    ctx.fillStyle = 'rgba(20,26,34,0.92)';
    ctx.fillRect(10, 74, 72, 340);
    ctx.strokeStyle = '#7e90a6';
    ctx.strokeRect(10, 74, 72, 340);
    ctx.fillStyle = '#ff453a'; ctx.fillRect(77, 74, 4, 48);      // Redline VMO
    ctx.fillStyle = '#ffd60a'; ctx.fillRect(77, 122, 4, 62);     // Yellow caution arc
    ctx.fillStyle = '#30d158'; ctx.fillRect(77, 184, 4, 138);    // Green normal operating
    ctx.fillStyle = '#f2f6fa'; ctx.fillRect(75, 290, 6, 124);    // White flap operating arc
    ctx.fillStyle = '#30d158';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(Math.round(s.iasKt).toString(), 72, 252);
    ctx.fillStyle = '#9db4cc';
    ctx.font = '14px monospace';
    ctx.fillText(`M.${Math.round(s.mach * 100)}`, 74, 434);
    ctx.fillText(`VREF ${vSpeeds.vREF}`, 78, 66);

    // Slip / Skid Coordinator Ball ("step on the ball")
    ctx.fillStyle = 'rgba(10,16,24,0.9)';
    ctx.fillRect(cx - 42, cy + hh - 40, 84, 12);
    ctx.strokeStyle = '#cfd8e3';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 42, cy + hh - 40, 84, 12);
    ctx.beginPath(); ctx.moveTo(cx - 8, cy + hh - 40); ctx.lineTo(cx - 8, cy + hh - 28);
    ctx.moveTo(cx + 8, cy + hh - 40); ctx.lineTo(cx + 8, cy + hh - 28); ctx.stroke();
    const ballX = cx + Math.max(-32, Math.min(32, s.sideslipDeg * 2.2));
    ctx.fillStyle = Math.abs(s.sideslipDeg) < 3 ? '#30d158' : '#ffd60a';
    ctx.beginPath(); ctx.arc(ballX, cy + hh - 34, 5, 0, Math.PI * 2); ctx.fill();

    // Altitude Tape (right)
    ctx.fillStyle = 'rgba(20,26,34,0.9)';
    ctx.fillRect(W - 102, 74, 92, 340);
    ctx.strokeStyle = '#7e90a6';
    ctx.strokeRect(W - 102, 74, 92, 340);
    ctx.fillStyle = '#30d158';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(Math.round(s.altitudeMslFt).toString(), W - 18, 252);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`AGL ${Math.round(s.y * M_TO_FT)}`, W - 16, 436);
    ctx.fillStyle = '#d0e2f2';
    ctx.font = '15px monospace';
    ctx.fillText(`${Math.round(s.vsFpm)} FPM`, W - 14, 66);

    // Heading tape (bottom)
    const hdg = ((s.heading * RAD) % 360 + 360) % 360;
    ctx.fillStyle = '#141c24';
    ctx.fillRect(100, H - 56, 290, 40);
    ctx.fillStyle = '#e5f0fa';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`HDG ${Math.round(hdg).toString().padStart(3, '0')}°   AoA ${s.aoaDeg.toFixed(1)}°`, cx, H - 28);

    // Warning Banner / Flight Mode Annunciator (FMA)
    const warn = s.pullUpWarning ? 'PULL UP' : s.stalled ? 'STALL' : s.stallWarning ? 'STALL WARN' : s.sinkRateWarning ? 'SINK RATE' : s.overspeed ? 'OVERSPEED' : s.gearWarning ? 'GEAR' : '';
    if (warn) {
      ctx.fillStyle = '#ff2d20';
      ctx.fillRect(cx - 108, 12, 216, 36);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(warn, cx, 38);
    } else {
      ctx.fillStyle = s.fmaText && s.fmaText.includes('AP1') ? '#30d158' : '#7ad7ff';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(s.fmaText || (s.onGround ? 'GROUND' : 'ILS APPR'), cx, 34);
    }
    tex.needsUpdate = true;
  }

  // === ND Renderer (Moving Map + Runway + Wind) ===
  function drawND(s) {
    const { ctx, canvas, tex } = nd;
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#06090e';
    ctx.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H * 0.68;

    // Range rings
    ctx.strokeStyle = 'rgba(130,175,210,0.35)';
    ctx.lineWidth = 1.5;
    for (const r of [70, 140, 210]) {
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, Math.PI * 2); ctx.stroke();
    }

    // Transform runway relative to aircraft
    const scale = 0.068;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-s.heading);
    const rx = -s.x * scale;
    const rz = (0 - s.z) * scale;
    // Extended ILS centerline
    ctx.strokeStyle = '#ff4dff';
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(rx, rz); ctx.lineTo(rx, rz + 320); ctx.stroke();
    ctx.setLineDash([]);
    // Runway strip
    ctx.fillStyle = '#cfd8e3';
    ctx.fillRect(rx - 4, rz - AIRCRAFT.runwayLengthM * scale, 8, AIRCRAFT.runwayLengthM * scale);
    ctx.fillStyle = '#30d158';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('FWKI 14', rx + 10, rz + 4);
    ctx.restore();

    // Aircraft chevron
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy + 12);
    ctx.moveTo(cx - 12, cy); ctx.lineTo(cx + 12, cy);
    ctx.stroke();

    // Wind & Distance telemetry
    const windSpd = Math.round(Math.hypot(s.windX, s.windZ) * 1.94384);
    ctx.fillStyle = '#7ad7ff';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`GS ${Math.round(s.gsKt)} KT`, 16, 30);
    ctx.fillText(`WND ${windSpd} KT`, 16, 54);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e5f0fa';
    ctx.fillText(`${Math.max(0, s.distToThresholdM / 1852).toFixed(2)} NM`, W - 16, 30);
    tex.needsUpdate = true;
  }

  // === EICAS / NASA Engine & Aerodynamics Display ===
  function drawEICAS(s) {
    const { ctx, canvas, tex } = eicas;
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#070a0f';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    const n1Pct = Math.round(s.n1 * 100);
    // Dual N1 arc gauges
    for (const [label, gx] of [['ENG 1 N1', 105], ['ENG 2 N1', 279]]) {
      ctx.strokeStyle = '#33404f';
      ctx.lineWidth = 14;
      ctx.beginPath(); ctx.arc(gx, 108, 62, Math.PI * 0.75, Math.PI * 2.15); ctx.stroke();
      ctx.strokeStyle = n1Pct > 94 ? '#ff9f0a' : '#30d158';
      ctx.beginPath(); ctx.arc(gx, 108, 62, Math.PI * 0.75, Math.PI * (0.75 + 1.4 * s.n1)); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px monospace';
      ctx.fillText(`${n1Pct}%`, gx, 118);
      ctx.fillStyle = '#9db4cc';
      ctx.font = '14px monospace';
      ctx.fillText(label, gx, 165);
    }

    // Flap / Gear / Spoiler / Brakes
    ctx.textAlign = 'left';
    ctx.font = 'bold 19px monospace';
    ctx.fillStyle = '#9db4cc';
    ctx.fillText(`FLAPS: ${FLAP_DETENTS[s.flaps].label} (${FLAP_DETENTS[s.flaps].deg}°)`, 24, 215);
    ctx.fillStyle = s.gearPos > 0.98 ? '#30d158' : s.gearPos < 0.02 ? '#8e9aa8' : '#ff9f0a';
    ctx.fillText(`GEAR:  ${s.gearPos > 0.98 ? 'DN (3 GREEN)' : s.gearPos < 0.02 ? 'UP' : 'TRANSIT'}`, 24, 245);
    ctx.fillStyle = s.spoiler > 0.1 ? '#ffd60a' : '#8e9aa8';
    ctx.fillText(`SPD BRK: ${s.spoiler > 0.1 ? 'DEPLOYED' : 'RETRACT'}`, 24, 275);
    ctx.fillStyle = s.parkingBrake ? '#ff453a' : '#8e9aa8';
    ctx.fillText(`FUEL:  ${Math.round(s.fuelKg)} KG`, 24, 305);

    // Live NASA Aero coefficients + CG % MAC
    ctx.fillStyle = '#7ad7ff';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`CL ${s.CL.toFixed(2)}  CD ${s.CD.toFixed(3)}  L/D ${s.ldRatio.toFixed(1)}`, 24, 338);
    const cgStr = Number.isFinite(s.cgMacPct) ? `CG ${s.cgMacPct.toFixed(1)}%` : 'CG 24.8%';
    ctx.fillText(`G ${s.loadFactorG.toFixed(2)}  ${cgStr}  RHO ${s.densityKgM3.toFixed(2)}`, 24, 363);
    tex.needsUpdate = true;
  }

  let lastDisplayDrawMs = -1000;
  function update(s, vSpeeds, weatherPreset, forceRedraw = false) {
    // Animate yoke column (pitch) & wheel (roll)
    captainYoke.colPivot.rotation.x = -s.elevator * 0.24;
    captainYoke.wheelPivot.rotation.z = -s.aileron * 0.68;
    foYoke.colPivot.rotation.x = -s.elevator * 0.24;
    foYoke.wheelPivot.rotation.z = -s.aileron * 0.68;

    // Animate throttles, flaps, speedbrake, gear lever
    throttlePivot.rotation.x = -(s.throttle * 1.15 - 0.55);
    flapPivot.rotation.x = (s.flaps / 3) * 0.95 - 0.4;
    spdPivot.rotation.x = s.spoiler * 0.85 - 0.35;
    gearLeverPivot.rotation.x = s.gearDown ? 0.32 : -0.35;

    // Cockpit lighting adapts to night/storm
    const cl = weatherPreset.cockpitLight || 0.35;
    domeLight.intensity = cl * 0.65;
    panelWash.intensity = cl * 0.85;

    // Warning lights
    const warnLit = s.pullUpWarning || s.stalled || s.stallWarning || s.overspeed;
    const cautLit = s.sinkRateWarning || s.bankWarning || s.gearWarning;
    masterWarnMat.color.setHex(warnLit ? 0xff2d20 : 0x3b1210);
    masterCautionMat.color.setHex(cautLit ? 0xffd60a : 0x3b2c0a);

    // Throttle 3x CanvasTexture uploads to ~15 Hz to keep WebGL UI/inputs ultra-responsive
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    if (forceRedraw || nowMs - lastDisplayDrawMs >= 66) {
      lastDisplayDrawMs = nowMs;
      drawPFD(s, vSpeeds);
      drawND(s);
      drawEICAS(s);
    }
  }

  return {
    root,
    captainYoke,
    update,
  };
}
