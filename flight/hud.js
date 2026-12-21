import { AIRCRAFT, FLAP_DETENTS, M_TO_FT, RAD } from './nasa_physics.js';

/**
 * Project a 3D world point (x, y, z) through the live Three.js camera into 2D HUD pixels.
 * Returns null if behind the camera.
 */
function projectWorld(camera, width, height, wx, wy, wz) {
  if (!camera) return null;
  const v = camera.position.clone().set(wx, wy, wz);
  v.project(camera);
  if (v.z < -1 || v.z > 1) return null;
  return {
    x: (v.x * 0.5 + 0.5) * width,
    y: (-v.y * 0.5 + 0.5) * height,
  };
}

/**
 * Real CAT-III Synthetic-Vision Head-Up Display (HUD) projected over the windshield.
 * Features:
 *   - Conformal 3D Runway Outline Box, Centerline & Touchdown Aim Zone (projected from live camera)
 *   - Rotating Artificial Horizon & Pitch Ladder (+30° to -30°)
 *   - Top Heading Compass Tape (N/E/S/W + magnetic heading box)
 *   - Bank / Roll Tilt Arc + Moving Pointer
 *   - Left Airspeed Tape (KIAS, Mach, VREF)
 *   - Right Elevation / Altitude Tape (MSL ft, Radio AGL ft, VS fpm)
 *   - Full CAT-III ILS Localizer & Glideslope Dot Scales + Moving Magenta Diamonds
 *   - Flight Director Guidance Bars (fly toward the bars!)
 *   - Plain-English Alignment Status + Live PAPI 4-Light Repeater + Distance to Threshold
 *   - Flight Path Vector ("bird") showing true glide/drift impact point
 */
export function drawCockpitHUD(ctx, width, height, s, vSpeeds, visible = true, camera = null) {
  ctx.clearRect(0, 0, width, height);
  if (!visible) return;

  const cx = width * 0.5;
  const cy = height * 0.44;
  const scale = Math.min(width / 1280, height / 800);
  const pxPerDeg = 6.2 * Math.max(0.75, scale);

  const hudGreen = '#3dff8b';
  const hudDim = 'rgba(61, 255, 139, 0.5)';
  const hudCyan = '#4be9ff';
  const hudMagenta = '#ff5cff';
  const hudWarn = '#ff453a';
  const hudAmber = '#ffd60a';
  const hudBg = 'rgba(4, 18, 12, 0.42)';

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // === 0. CONFORMAL 3D SYNTHETIC-VISION RUNWAY OUTLINE & CENTERLINE ===
  // Projects real FWKI RWY 14 geometry directly onto the windshield (works in fog/storm/night!)
  if (camera) {
    const hw = AIRCRAFT.runwayWidthM / 2;
    const len = AIRCRAFT.runwayLengthM;
    const pTL = projectWorld(camera, width, height, -hw, 0.2, 0);
    const pTR = projectWorld(camera, width, height, hw, 0.2, 0);
    const pFL = projectWorld(camera, width, height, -hw, 0.2, -len);
    const pFR = projectWorld(camera, width, height, hw, 0.2, -len);
    const pCL0 = projectWorld(camera, width, height, 0, 0.2, 600);
    const pCL1 = projectWorld(camera, width, height, 0, 0.2, 0);
    const pCL2 = projectWorld(camera, width, height, 0, 0.2, -len * 0.5);
    const pAimL = projectWorld(camera, width, height, -hw * 0.65, 0.2, AIRCRAFT.aimPointZ);
    const pAimR = projectWorld(camera, width, height, hw * 0.65, 0.2, AIRCRAFT.aimPointZ);

    if (pTL && pTR && pFL && pFR) {
      ctx.save();
      ctx.strokeStyle = Math.abs(s.x) <= hw ? 'rgba(75, 233, 255, 0.88)' : 'rgba(255, 214, 10, 0.85)';
      ctx.lineWidth = Math.max(1.5, 2.0 * scale);
      ctx.shadowColor = 'rgba(75, 233, 255, 0.5)';
      ctx.shadowBlur = 5;
      // Runway perimeter box
      ctx.beginPath();
      ctx.moveTo(pTL.x, pTL.y);
      ctx.lineTo(pTR.x, pTR.y);
      ctx.lineTo(pFR.x, pFR.y);
      ctx.lineTo(pFL.x, pFL.y);
      ctx.closePath();
      ctx.stroke();

      // Highlighted touchdown aiming line
      if (pAimL && pAimR) {
        ctx.strokeStyle = hudGreen;
        ctx.lineWidth = Math.max(1.6, 2.2 * scale);
        ctx.beginPath();
        ctx.moveTo(pAimL.x, pAimL.y);
        ctx.lineTo(pAimR.x, pAimR.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Extended approach centerline guide
    if (pCL1 && pCL2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 92, 255, 0.65)';
      ctx.setLineDash([7 * scale, 6 * scale]);
      ctx.lineWidth = Math.max(1.2, 1.6 * scale);
      ctx.beginPath();
      if (pCL0) ctx.moveTo(pCL0.x, pCL0.y);
      else ctx.moveTo(pCL1.x, pCL1.y);
      ctx.lineTo(pCL1.x, pCL1.y);
      ctx.lineTo(pCL2.x, pCL2.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  ctx.strokeStyle = hudGreen;
  ctx.fillStyle = hudGreen;
  ctx.lineWidth = Math.max(1.5, 1.9 * scale);
  ctx.shadowColor = 'rgba(30, 255, 120, 0.45)';
  ctx.shadowBlur = 4;

  const fontSize = Math.max(11, Math.round(13 * scale));
  const fontBig = Math.max(13, Math.round(16 * scale));
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;

  // === 1. PITCH LADDER & HORIZON LINE ===
  const pitchDeg = s.pitch * RAD;
  const rollRad = s.roll;
  const rollDeg = rollRad * RAD;

  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 250 * scale, cy - 170 * scale, 500 * scale, 330 * scale);
  ctx.clip();

  ctx.translate(cx, cy);
  ctx.rotate(-rollRad);

  const horizonY = pitchDeg * pxPerDeg;
  ctx.lineWidth = Math.max(1.5, 2.0 * scale);
  ctx.beginPath();
  ctx.moveTo(-200 * scale, horizonY);
  ctx.lineTo(-42 * scale, horizonY);
  ctx.moveTo(42 * scale, horizonY);
  ctx.lineTo(200 * scale, horizonY);
  ctx.stroke();

  ctx.font = `600 ${Math.max(10, Math.round(11 * scale))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = 'middle';
  for (let deg = -30; deg <= 30; deg += 5) {
    if (deg === 0) continue;
    const py = horizonY - deg * pxPerDeg;
    if (Math.abs(py) > 210 * scale) continue;
    const isMajor = deg % 10 === 0;
    const half = (isMajor ? 60 : 32) * scale;
    const gap = 26 * scale;
    const tick = (deg > 0 ? 7 : -7) * scale;

    ctx.lineWidth = Math.max(1.2, 1.5 * scale);
    ctx.setLineDash(deg < 0 ? [6 * scale, 4 * scale] : []);
    ctx.beginPath();
    ctx.moveTo(-half, py); ctx.lineTo(-gap, py);
    ctx.moveTo(-half, py); ctx.lineTo(-half, py + tick);
    ctx.moveTo(gap, py); ctx.lineTo(half, py);
    ctx.moveTo(half, py); ctx.lineTo(half, py + tick);
    ctx.stroke();
    ctx.setLineDash([]);
    if (isMajor || Math.abs(deg) === 5) {
      const lbl = deg > 0 ? `+${deg}` : `${deg}`;
      ctx.textAlign = 'right';
      ctx.fillText(lbl, -half - 6 * scale, py);
      ctx.textAlign = 'left';
      ctx.fillText(lbl, half + 6 * scale, py);
    }
  }
  ctx.restore();

  // === 2. FIXED AIRCRAFT BORESIGHT WATERMARK ===
  ctx.lineWidth = Math.max(1.8, 2.2 * scale);
  ctx.beginPath();
  ctx.moveTo(cx - 26 * scale, cy);
  ctx.lineTo(cx - 9 * scale, cy);
  ctx.lineTo(cx - 4 * scale, cy + 5 * scale);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx + 4 * scale, cy + 5 * scale);
  ctx.lineTo(cx + 9 * scale, cy);
  ctx.lineTo(cx + 26 * scale, cy);
  ctx.stroke();

  // === 3. FLIGHT DIRECTOR GUIDANCE CROSSBARS (fly toward the magenta bars!) ===
  if (!s.onGround && s.distToThresholdM > -200) {
    const fdX = cx - Math.max(-1, Math.min(1, s.ilsLocDev)) * 52 * scale;
    const fdY = cy - Math.max(-1, Math.min(1, s.ilsGsDev)) * 42 * scale;
    ctx.save();
    ctx.strokeStyle = hudMagenta;
    ctx.lineWidth = Math.max(1.4, 1.8 * scale);
    ctx.shadowColor = 'rgba(255, 92, 255, 0.5)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.moveTo(fdX, cy - 30 * scale);
    ctx.lineTo(fdX, cy + 30 * scale);
    ctx.moveTo(cx - 32 * scale, fdY);
    ctx.lineTo(cx + 32 * scale, fdY);
    ctx.stroke();
    ctx.restore();
  }

  // === 4. FLIGHT PATH VECTOR ("BIRD") ===
  const gammaDeg = Math.atan2(s.vy, Math.max(5, Math.hypot(s.vx, s.vz))) * RAD;
  const driftDeg = (Math.atan2(s.vx, Math.max(5, -s.vz)) * RAD) + (s.heading * RAD);
  const fpvX = cx + Math.max(-135, Math.min(135, driftDeg * 4.8)) * scale;
  const fpvY = cy + Math.max(-105, Math.min(105, (pitchDeg - gammaDeg) * pxPerDeg));
  const rBird = 7 * scale;
  ctx.strokeStyle = hudGreen;
  ctx.beginPath();
  ctx.arc(fpvX, fpvY, rBird, 0, Math.PI * 2);
  ctx.moveTo(fpvX - rBird - 12 * scale, fpvY); ctx.lineTo(fpvX - rBird, fpvY);
  ctx.moveTo(fpvX + rBird, fpvY); ctx.lineTo(fpvX + rBird + 12 * scale, fpvY);
  ctx.moveTo(fpvX, fpvY - rBird); ctx.lineTo(fpvX, fpvY - rBird - 8 * scale);
  ctx.stroke();

  // === 5. BANK / ROLL ANGLE SCALE ===
  const arcR = 132 * scale;
  const arcCy = cy + 6 * scale;
  ctx.strokeStyle = hudDim;
  ctx.lineWidth = Math.max(1.2, 1.5 * scale);
  ctx.beginPath();
  ctx.arc(cx, arcCy, arcR, -Math.PI * 0.72, -Math.PI * 0.28);
  ctx.stroke();
  for (const deg of [-45, -30, -20, -10, 0, 10, 20, 30, 45]) {
    const a = (-90 + deg) * (Math.PI / 180);
    const len = (deg % 30 === 0 || deg === 0) ? 10 * scale : 6 * scale;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * arcR, arcCy + Math.sin(a) * arcR);
    ctx.lineTo(cx + Math.cos(a) * (arcR - len), arcCy + Math.sin(a) * (arcR - len));
    ctx.stroke();
  }
  ctx.strokeStyle = hudGreen;
  ctx.beginPath();
  ctx.moveTo(cx, arcCy - arcR - 10 * scale);
  ctx.lineTo(cx - 5 * scale, arcCy - arcR - 18 * scale);
  ctx.lineTo(cx + 5 * scale, arcCy - arcR - 18 * scale);
  ctx.closePath();
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, arcCy);
  ctx.rotate(-rollRad);
  ctx.fillStyle = Math.abs(rollDeg) > AIRCRAFT.maxBankAlertDeg ? hudWarn : hudGreen;
  ctx.beginPath();
  ctx.moveTo(0, -arcR + 2 * scale);
  ctx.lineTo(-6 * scale, -arcR + 12 * scale);
  ctx.lineTo(6 * scale, -arcR + 12 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // === 6. TOP HEADING COMPASS TAPE ===
  const hdg = (((s.heading * RAD) % 360) + 360) % 360;
  const hdgY = Math.max(76, cy - 196 * scale);
  const hdgW = 290 * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - hdgW / 2, hdgY - 22 * scale, hdgW, 38 * scale);
  ctx.clip();
  ctx.strokeStyle = hudDim;
  ctx.lineWidth = Math.max(1.2, 1.5 * scale);
  ctx.beginPath();
  ctx.moveTo(cx - hdgW / 2, hdgY + 10 * scale);
  ctx.lineTo(cx + hdgW / 2, hdgY + 10 * scale);
  ctx.stroke();
  ctx.fillStyle = hudGreen;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const startH = Math.floor((hdg - 35) / 5) * 5;
  for (let d = startH; d <= hdg + 35; d += 5) {
    const x = cx + (d - hdg) * 4.4 * scale;
    const isMaj = d % 10 === 0;
    ctx.beginPath();
    ctx.moveTo(x, hdgY + 10 * scale);
    ctx.lineTo(x, hdgY + (isMaj ? 1 : 5) * scale);
    ctx.stroke();
    if (isMaj) {
      const nd = ((d % 360) + 360) % 360;
      const lbl = nd === 0 ? 'N' : nd === 90 ? 'E' : nd === 180 ? 'S' : nd === 270 ? 'W' : String(nd / 10).padStart(2, '0');
      ctx.fillText(lbl, x, hdgY - 1 * scale);
    }
  }
  ctx.restore();

  ctx.fillStyle = hudBg;
  ctx.strokeStyle = hudGreen;
  ctx.fillRect(cx - 28 * scale, hdgY + 12 * scale, 56 * scale, 22 * scale);
  ctx.strokeRect(cx - 28 * scale, hdgY + 12 * scale, 56 * scale, 22 * scale);
  ctx.fillStyle = hudGreen;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(`${Math.round(hdg).toString().padStart(3, '0')}°`, cx, hdgY + 23 * scale);

  // === 7. BOLD CAT-III ILS LOCALIZER & GLIDESLOPE SCALES + MAGENTA DIAMONDS ===
  const drawDiamond = (x, y, r, color) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  // Bottom Localizer Scale (left/right centerline alignment)
  const locY = cy + 122 * scale;
  const locSpan = 92 * scale;
  ctx.strokeStyle = hudDim;
  ctx.lineWidth = Math.max(1.2, 1.4 * scale);
  ctx.beginPath();
  ctx.moveTo(cx, locY - 10 * scale);
  ctx.lineTo(cx, locY + 10 * scale);
  ctx.stroke();
  for (const k of [-2, -1, 1, 2]) {
    ctx.beginPath();
    ctx.arc(cx + (k / 2) * locSpan, locY, 3.2 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  const locClamped = Math.max(-1, Math.min(1, s.ilsLocDev));
  drawDiamond(cx - locClamped * locSpan, locY, 7.5 * scale, Math.abs(s.x) <= 10 ? hudGreen : hudMagenta);

  // Right Glideslope Scale (3° vertical descent path)
  const gsX = cx + 178 * scale;
  const gsSpan = 82 * scale;
  ctx.strokeStyle = hudDim;
  ctx.beginPath();
  ctx.moveTo(gsX - 10 * scale, cy);
  ctx.lineTo(gsX + 10 * scale, cy);
  ctx.stroke();
  for (const k of [-2, -1, 1, 2]) {
    ctx.beginPath();
    ctx.arc(gsX, cy + (k / 2) * gsSpan, 3.2 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  const gsClamped = Math.max(-1, Math.min(1, s.ilsGsDev));
  drawDiamond(gsX, cy + gsClamped * gsSpan, 7.5 * scale, Math.abs(s.ilsGsDev) < 0.25 ? hudGreen : hudMagenta);

  // === 8. LEFT AIRSPEED TAPE ===
  const spdX = cx - 242 * scale;
  const tapeH = 205 * scale;
  ctx.strokeStyle = hudDim;
  ctx.beginPath();
  ctx.moveTo(spdX, cy - tapeH / 2);
  ctx.lineTo(spdX, cy + tapeH / 2);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(spdX - 70 * scale, cy - tapeH / 2, 74 * scale, tapeH);
  ctx.clip();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = hudGreen;
  const baseSpd = Math.floor((s.iasKt - 60) / 10) * 10;
  for (let spd = Math.max(0, baseSpd); spd <= s.iasKt + 60; spd += 10) {
    const sy = cy - (spd - s.iasKt) * 2.15 * scale;
    const isMaj = spd % 20 === 0;
    ctx.beginPath();
    ctx.moveTo(spdX, sy);
    ctx.lineTo(spdX - (isMaj ? 10 : 5) * scale, sy);
    ctx.stroke();
    if (isMaj) ctx.fillText(String(spd), spdX - 13 * scale, sy);
  }
  ctx.restore();
  ctx.fillStyle = hudBg;
  ctx.strokeStyle = s.overspeed ? hudWarn : hudGreen;
  ctx.fillRect(spdX - 72 * scale, cy - 14 * scale, 64 * scale, 28 * scale);
  ctx.strokeRect(spdX - 72 * scale, cy - 14 * scale, 64 * scale, 28 * scale);
  ctx.fillStyle = s.overspeed ? hudWarn : hudGreen;
  ctx.textAlign = 'right';
  ctx.font = `700 ${fontBig}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(String(Math.round(s.iasKt)), spdX - 13 * scale, cy);
  ctx.font = `600 ${Math.max(10, Math.round(11 * scale))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = hudGreen;
  ctx.fillText(`M ${s.mach.toFixed(2)}`, spdX - 10 * scale, cy + tapeH / 2 + 16 * scale);
  ctx.fillText(`VREF ${vSpeeds.vREF}`, spdX - 10 * scale, cy - tapeH / 2 - 12 * scale);

  // === 9. RIGHT ELEVATION / ALTITUDE TAPE ===
  const altX = cx + 242 * scale;
  const altMslFt = s.altitudeMslFt;
  const aglFt = s.y * M_TO_FT;
  ctx.strokeStyle = hudDim;
  ctx.beginPath();
  ctx.moveTo(altX, cy - tapeH / 2);
  ctx.lineTo(altX, cy + tapeH / 2);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(altX - 4 * scale, cy - tapeH / 2, 92 * scale, tapeH);
  ctx.clip();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = hudGreen;
  const baseAlt = Math.floor((altMslFt - 500) / 100) * 100;
  for (let a = baseAlt; a <= altMslFt + 500; a += 100) {
    const ay = cy - (a - altMslFt) * 0.24 * scale;
    const isMaj = a % 200 === 0;
    ctx.beginPath();
    ctx.moveTo(altX, ay);
    ctx.lineTo(altX + (isMaj ? 10 : 5) * scale, ay);
    ctx.stroke();
    if (isMaj) ctx.fillText(String(a), altX + 13 * scale, ay);
  }
  ctx.restore();
  ctx.fillStyle = hudBg;
  ctx.strokeStyle = hudGreen;
  ctx.fillRect(altX + 8 * scale, cy - 14 * scale, 76 * scale, 28 * scale);
  ctx.strokeRect(altX + 8 * scale, cy - 14 * scale, 76 * scale, 28 * scale);
  ctx.fillStyle = hudGreen;
  ctx.textAlign = 'left';
  ctx.font = `700 ${fontBig}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(String(Math.round(altMslFt)), altX + 14 * scale, cy);
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = aglFt < 200 ? hudAmber : hudGreen;
  ctx.fillText(`R ${Math.round(aglFt)} FT`, altX + 10 * scale, cy + tapeH / 2 + 16 * scale);
  ctx.fillStyle = s.vsFpm < -1200 ? hudWarn : hudGreen;
  ctx.fillText(`${s.vsFpm >= 0 ? '+' : ''}${Math.round(s.vsFpm)} FPM`, altX + 10 * scale, cy - tapeH / 2 - 12 * scale);

  // === 10. PLAIN-ENGLISH ALIGNMENT + LIVE PAPI REPEATER ===
  const absX = Math.abs(s.x);
  const alignText = absX <= 6 ? 'ON CENTERLINE' : s.x > 0 ? `◄ ${Math.round(absX)}m LEFT` : `${Math.round(absX)}m RIGHT ►`;
  const alignColor = absX <= 10 ? hudGreen : absX <= 22 ? hudAmber : hudWarn;

  const distToAim = Math.max(40, s.z - AIRCRAFT.aimPointZ);
  const gsAngleDeg = Math.atan2(Math.max(0, s.y), distToAim) * RAD;
  const gsText = Math.abs(gsAngleDeg - 3.0) <= 0.35 ? 'ON 3° GS' : gsAngleDeg > 3.0 ? 'HIGH · DESCEND' : 'LOW · CLIMB';
  const gsColor = Math.abs(gsAngleDeg - 3.0) <= 0.45 ? hudGreen : hudAmber;

  const pillY = locY + 26 * scale;
  ctx.font = `700 ${Math.max(11, Math.round(12 * scale))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'right';
  ctx.fillStyle = alignColor;
  ctx.fillText(alignText, cx - 10 * scale, pillY);
  ctx.textAlign = 'left';
  ctx.fillStyle = gsColor;
  ctx.fillText(`${gsText} (${gsAngleDeg.toFixed(1)}°)`, cx + 10 * scale, pillY);

  // Live 4-light PAPI repeater dots beside alignment pill
  const papiAngles = [3.5, 3.17, 2.83, 2.5];
  const papiStartX = cx - 32 * scale;
  const papiY = pillY + 20 * scale;
  papiAngles.forEach((ang, i) => {
    const isWhite = gsAngleDeg >= ang;
    ctx.fillStyle = isWhite ? '#ffffff' : '#ff2d20';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(papiStartX + i * 21 * scale, papiY, 5.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Bottom Orientation + Distance strip
  const orientY = papiY + 22 * scale;
  const pitchStr = `${pitchDeg >= 0 ? '+' : ''}${pitchDeg.toFixed(1)}°`;
  const bankSide = Math.abs(rollDeg) < 0.4 ? 'LVL' : rollDeg > 0 ? `R ${rollDeg.toFixed(1)}°` : `L ${Math.abs(rollDeg).toFixed(1)}°`;
  const dmeNm = Math.max(0, s.distToThresholdM / 1852).toFixed(2);
  ctx.textAlign = 'center';
  ctx.font = `600 ${Math.max(10, Math.round(11.5 * scale))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = hudCyan;
  ctx.fillText(
    `PITCH ${pitchStr} · BANK ${bankSide} · ELEV ${Math.round(aglFt)} FT · DME ${dmeNm} NM · AoA ${s.aoaDeg.toFixed(1)}° · ${s.loadFactorG.toFixed(2)}G`,
    cx,
    orientY
  );

  ctx.restore();
}
