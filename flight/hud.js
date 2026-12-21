import { AIRCRAFT, FLAP_DETENTS, M_TO_FT, RAD, computeFlightCoach } from './nasa_physics.js';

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

function formatHdg(headingRad) {
  const raw = Math.round(((headingRad * RAD) % 360 + 360) % 360) % 360;
  return `${raw.toString().padStart(3, '0')}°`;
}

function fillPill(ctx, x, y, w, h, bg = 'rgba(6, 18, 14, 0.78)', stroke = '#3dff8b', r = 6) {
  ctx.save();
  ctx.fillStyle = bg;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  if (stroke) ctx.stroke();
  ctx.restore();
}

/**
 * High-contrast, windshield-clipped CAT-III Synthetic-Vision HUD.
 * Fixes:
 *  - Conformal 3D runway box & centerline clipped strictly above glareshield (y <= 0.60 * height)
 *  - Opaque dark pills behind Airspeed, Altitude, Heading, and all callouts (zero digit bleed!)
 *  - Separate Takeoff HUD (V1/VR/V2) vs Approach HUD (ILS Localizer/Glideslope/PAPI/VREF)
 *  - Zero collision between pitch ladder and alignment text
 *  - Live ICAO/FAA coaching banner (e.g. "ROTATE (VR 138 KT) — PULL UP ↑")
 */
export function drawCockpitHUD(ctx, width, height, s, vSpeeds, visible = true, camera = null) {
  ctx.clearRect(0, 0, width, height);
  if (!visible) return;

  const cx = width * 0.5;
  const cy = height * 0.40;
  const scale = Math.min(width / 1280, height / 800);
  const sCl = Math.max(0.72, Math.min(1.15, scale));
  const pxPerDeg = 5.6 * sCl;
  const windshieldBottom = height * 0.59;

  const hudGreen = '#3dff8b';
  const hudDim = 'rgba(61, 255, 139, 0.62)';
  const hudCyan = '#4be9ff';
  const hudMagenta = '#ff5cff';
  const hudWarn = '#ff453a';
  const hudAmber = '#ffd60a';
  const maskBg = 'rgba(4, 14, 12, 0.84)';

  const isTakeoffRoll = s.phase === 'takeoff' && (s.onGround || s.y * M_TO_FT < 400);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // === 0. CONFORMAL 3D RUNWAY OUTLINE (strictly clipped to windshield!) ===
  if (camera) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, windshieldBottom);
    ctx.clip();

    const hw = AIRCRAFT.runwayWidthM / 2;
    const len = AIRCRAFT.runwayLengthM;
    const pTL = projectWorld(camera, width, height, -hw, 0.2, 0);
    const pTR = projectWorld(camera, width, height, hw, 0.2, 0);
    const pFL = projectWorld(camera, width, height, -hw, 0.2, -len);
    const pFR = projectWorld(camera, width, height, hw, 0.2, -len);
    const pCL0 = projectWorld(camera, width, height, 0, 0.2, 500);
    const pCL1 = projectWorld(camera, width, height, 0, 0.2, 0);
    const pCL2 = projectWorld(camera, width, height, 0, 0.2, -len * 0.5);
    const pAimL = projectWorld(camera, width, height, -hw * 0.65, 0.2, AIRCRAFT.aimPointZ);
    const pAimR = projectWorld(camera, width, height, hw * 0.65, 0.2, AIRCRAFT.aimPointZ);

    if (pTL && pTR && pFL && pFR) {
      ctx.strokeStyle = Math.abs(s.x) <= hw ? 'rgba(75, 233, 255, 0.92)' : 'rgba(255, 214, 10, 0.92)';
      ctx.lineWidth = 2.0 * sCl;
      ctx.beginPath();
      ctx.moveTo(pTL.x, pTL.y);
      ctx.lineTo(pTR.x, pTR.y);
      ctx.lineTo(pFR.x, pFR.y);
      ctx.lineTo(pFL.x, pFL.y);
      ctx.closePath();
      ctx.stroke();

      if (pAimL && pAimR && !isTakeoffRoll) {
        ctx.strokeStyle = hudGreen;
        ctx.lineWidth = 2.2 * sCl;
        ctx.beginPath();
        ctx.moveTo(pAimL.x, pAimL.y);
        ctx.lineTo(pAimR.x, pAimR.y);
        ctx.stroke();
      }
    }

    if (pCL1 && pCL2) {
      ctx.strokeStyle = 'rgba(255, 92, 255, 0.78)';
      ctx.setLineDash([7 * sCl, 6 * sCl]);
      ctx.lineWidth = 1.6 * sCl;
      ctx.beginPath();
      if (pCL0) ctx.moveTo(pCL0.x, pCL0.y);
      else ctx.moveTo(pCL1.x, pCL1.y);
      ctx.lineTo(pCL1.x, pCL1.y);
      ctx.lineTo(pCL2.x, pCL2.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // Dark subtle shadow backing makes green HUD razor-sharp even in fog/daylight!
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 4;
  ctx.strokeStyle = hudGreen;
  ctx.fillStyle = hudGreen;

  const fontSize = Math.max(11, Math.round(13 * sCl));
  const fontBig = Math.max(14, Math.round(16 * sCl));
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;

  // === 1. PITCH LADDER (tightly clipped so it NEVER hits alignment pills!) ===
  const pitchDeg = s.pitch * RAD;
  const rollRad = s.roll;
  const rollDeg = rollRad * RAD;

  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 190 * sCl, cy - 115 * sCl, 380 * sCl, 200 * sCl);
  ctx.clip();

  ctx.translate(cx, cy);
  ctx.rotate(-rollRad);

  const horizonY = pitchDeg * pxPerDeg;
  ctx.lineWidth = 2.0 * sCl;
  ctx.beginPath();
  ctx.moveTo(-165 * sCl, horizonY); ctx.lineTo(-36 * sCl, horizonY);
  ctx.moveTo(36 * sCl, horizonY); ctx.lineTo(165 * sCl, horizonY);
  ctx.stroke();

  ctx.font = `700 ${Math.max(10, Math.round(11 * sCl))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = 'middle';
  for (let deg = -30; deg <= 30; deg += 5) {
    if (deg === 0) continue;
    const py = horizonY - deg * pxPerDeg;
    if (Math.abs(py) > 150 * sCl) continue;
    const isMajor = deg % 10 === 0;
    const half = (isMajor ? 56 : 30) * sCl;
    const gap = 24 * sCl;
    const tick = (deg > 0 ? 6 : -6) * sCl;

    ctx.lineWidth = 1.5 * sCl;
    ctx.setLineDash(deg < 0 ? [5 * sCl, 4 * sCl] : []);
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
      ctx.fillText(lbl, -half - 5 * sCl, py);
      ctx.textAlign = 'left';
      ctx.fillText(lbl, half + 5 * sCl, py);
    }
  }
  ctx.restore();

  // === 2. BORESIGHT RETICLE ===
  ctx.lineWidth = 2.1 * sCl;
  ctx.beginPath();
  ctx.moveTo(cx - 24 * sCl, cy); ctx.lineTo(cx - 8 * sCl, cy);
  ctx.lineTo(cx - 4 * sCl, cy + 5 * sCl); ctx.lineTo(cx, cy);
  ctx.lineTo(cx + 4 * sCl, cy + 5 * sCl); ctx.lineTo(cx + 8 * sCl, cy);
  ctx.lineTo(cx + 24 * sCl, cy);
  ctx.stroke();

  // === 3. FLIGHT DIRECTOR (Approach mode only) ===
  if (!isTakeoffRoll && !s.onGround) {
    const fdX = cx - Math.max(-1, Math.min(1, s.ilsLocDev)) * 48 * sCl;
    const fdY = cy - Math.max(-1, Math.min(1, s.ilsGsDev)) * 38 * sCl;
    ctx.save();
    ctx.strokeStyle = hudMagenta;
    ctx.lineWidth = 1.9 * sCl;
    ctx.beginPath();
    ctx.moveTo(fdX, cy - 26 * sCl); ctx.lineTo(fdX, cy + 26 * sCl);
    ctx.moveTo(cx - 28 * sCl, fdY); ctx.lineTo(cx + 28 * sCl, fdY);
    ctx.stroke();
    ctx.restore();
  }

  // === 4. FLIGHT PATH VECTOR ("BIRD") ===
  if (!s.onGround) {
    const gammaDeg = Math.atan2(s.vy, Math.max(5, Math.hypot(s.vx, s.vz))) * RAD;
    const driftDeg = (Math.atan2(s.vx, Math.max(5, -s.vz)) * RAD) + (s.heading * RAD);
    const fpvX = cx + Math.max(-120, Math.min(120, driftDeg * 4.5)) * sCl;
    const fpvY = cy + Math.max(-85, Math.min(85, (pitchDeg - gammaDeg) * pxPerDeg));
    const rBird = 6.5 * sCl;
    ctx.strokeStyle = hudGreen;
    ctx.beginPath();
    ctx.arc(fpvX, fpvY, rBird, 0, Math.PI * 2);
    ctx.moveTo(fpvX - rBird - 11 * sCl, fpvY); ctx.lineTo(fpvX - rBird, fpvY);
    ctx.moveTo(fpvX + rBird, fpvY); ctx.lineTo(fpvX + rBird + 11 * sCl, fpvY);
    ctx.moveTo(fpvX, fpvY - rBird); ctx.lineTo(fpvX, fpvY - rBird - 7 * sCl);
    ctx.stroke();
  }

  // === 5. BANK / ROLL ARC ===
  const arcR = 122 * sCl;
  ctx.strokeStyle = hudDim;
  ctx.lineWidth = 1.5 * sCl;
  ctx.beginPath();
  ctx.arc(cx, cy, arcR, -Math.PI * 0.72, -Math.PI * 0.28);
  ctx.stroke();
  for (const deg of [-45, -30, -20, -10, 0, 10, 20, 30, 45]) {
    const a = (-90 + deg) * (Math.PI / 180);
    const len = (deg % 30 === 0 || deg === 0) ? 9 * sCl : 5 * sCl;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * arcR, cy + Math.sin(a) * arcR);
    ctx.lineTo(cx + Math.cos(a) * (arcR - len), cy + Math.sin(a) * (arcR - len));
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-rollRad);
  ctx.fillStyle = Math.abs(rollDeg) > AIRCRAFT.maxBankAlertDeg ? hudWarn : hudGreen;
  ctx.beginPath();
  ctx.moveTo(0, -arcR + 2 * sCl);
  ctx.lineTo(-5 * sCl, -arcR + 11 * sCl);
  ctx.lineTo(5 * sCl, -arcR + 11 * sCl);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // === 6. TOP HEADING COMPASS TAPE ===
  const hdg = (((s.heading * RAD) % 360) + 360) % 360;
  const hdgY = Math.max(76, cy - 166 * sCl);
  const hdgW = 280 * sCl;
  fillPill(ctx, cx - hdgW / 2 - 6, hdgY - 22 * sCl, hdgW + 12, 34 * sCl, 'rgba(4,14,12,0.58)', 'rgba(61,255,139,0.35)', 6);

  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - hdgW / 2, hdgY - 22 * sCl, hdgW, 34 * sCl);
  ctx.clip();
  ctx.fillStyle = hudGreen;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const startH = Math.floor((hdg - 35) / 5) * 5;
  for (let d = startH; d <= hdg + 35; d += 5) {
    const x = cx + (d - hdg) * 4.2 * sCl;
    const isMaj = d % 10 === 0;
    ctx.beginPath();
    ctx.moveTo(x, hdgY + 9 * sCl);
    ctx.lineTo(x, hdgY + (isMaj ? 1 : 5) * sCl);
    ctx.stroke();
    if (isMaj) {
      const nd = ((d % 360) + 360) % 360;
      const lbl = nd === 0 ? 'N' : nd === 90 ? 'E' : nd === 180 ? 'S' : nd === 270 ? 'W' : String(nd / 10).padStart(2, '0');
      ctx.fillText(lbl, x, hdgY - 1 * sCl);
    }
  }
  ctx.restore();

  fillPill(ctx, cx - 30 * sCl, hdgY + 12 * sCl, 60 * sCl, 22 * sCl, maskBg, hudGreen, 4);
  ctx.fillStyle = hudGreen;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(formatHdg(s.heading), cx, hdgY + 23 * sCl);

  // === 7. LEFT AIRSPEED TAPE (with solid mask box — ZERO bleed!) ===
  const spdX = cx - 235 * sCl;
  const tapeH = 190 * sCl;
  fillPill(ctx, spdX - 72 * sCl, cy - tapeH / 2 - 4, 74 * sCl, tapeH + 8, 'rgba(4,14,12,0.52)', 'rgba(61,255,139,0.28)', 6);

  ctx.save();
  ctx.beginPath();
  ctx.rect(spdX - 68 * sCl, cy - tapeH / 2, 70 * sCl, tapeH);
  ctx.clip();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = hudGreen;
  ctx.strokeStyle = hudDim;
  const baseSpd = Math.floor((s.iasKt - 60) / 10) * 10;
  for (let spd = Math.max(0, baseSpd); spd <= s.iasKt + 60; spd += 10) {
    const sy = cy - (spd - s.iasKt) * 2.0 * sCl;
    const isMaj = spd % 20 === 0;
    ctx.beginPath();
    ctx.moveTo(spdX, sy);
    ctx.lineTo(spdX - (isMaj ? 9 : 4) * sCl, sy);
    ctx.stroke();
    if (isMaj) ctx.fillText(String(spd), spdX - 12 * sCl, sy);
  }
  ctx.restore();

  fillPill(ctx, spdX - 72 * sCl, cy - 14 * sCl, 66 * sCl, 28 * sCl, maskBg, s.overspeed ? hudWarn : hudGreen, 4);
  ctx.fillStyle = s.overspeed ? hudWarn : hudGreen;
  ctx.textAlign = 'right';
  ctx.font = `700 ${fontBig}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(String(Math.round(s.iasKt)), spdX - 12 * sCl, cy);

  ctx.font = `700 ${Math.max(10, Math.round(11 * sCl))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = hudCyan;
  ctx.textAlign = 'right';
  ctx.fillText(`M ${s.mach.toFixed(2)}`, spdX - 6 * sCl, cy + tapeH / 2 + 16 * sCl);
  ctx.fillText(
    isTakeoffRoll ? `VR ${vSpeeds.vR}` : `VREF ${vSpeeds.vREF}`,
    spdX - 6 * sCl,
    cy - tapeH / 2 - 14 * sCl
  );

  // === 8. RIGHT ELEVATION / ALTITUDE TAPE (solid mask box — ZERO bleed!) ===
  const altX = cx + 235 * sCl;
  const altMslFt = s.altitudeMslFt;
  const aglFt = s.y * M_TO_FT;
  fillPill(ctx, altX - 2, cy - tapeH / 2 - 4, 86 * sCl, tapeH + 8, 'rgba(4,14,12,0.52)', 'rgba(61,255,139,0.28)', 6);

  ctx.save();
  ctx.beginPath();
  ctx.rect(altX, cy - tapeH / 2, 82 * sCl, tapeH);
  ctx.clip();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = hudGreen;
  ctx.strokeStyle = hudDim;
  const baseAlt = Math.floor((altMslFt - 500) / 100) * 100;
  for (let a = baseAlt; a <= altMslFt + 500; a += 100) {
    const ay = cy - (a - altMslFt) * 0.22 * sCl;
    const isMaj = a % 200 === 0;
    ctx.beginPath();
    ctx.moveTo(altX, ay);
    ctx.lineTo(altX + (isMaj ? 9 : 4) * sCl, ay);
    ctx.stroke();
    if (isMaj) ctx.fillText(String(a), altX + 12 * sCl, ay);
  }
  ctx.restore();

  fillPill(ctx, altX + 6 * sCl, cy - 14 * sCl, 76 * sCl, 28 * sCl, maskBg, hudGreen, 4);
  ctx.fillStyle = hudGreen;
  ctx.textAlign = 'left';
  ctx.font = `700 ${fontBig}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(String(Math.round(altMslFt)), altX + 12 * sCl, cy);

  ctx.font = `700 ${Math.max(11, Math.round(12 * sCl))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = aglFt < 200 && !s.onGround ? hudAmber : hudCyan;
  ctx.fillText(`R ${Math.round(aglFt)} FT`, altX + 6 * sCl, cy + tapeH / 2 + 16 * sCl);
  ctx.fillStyle = s.vsFpm < -1200 ? hudWarn : hudGreen;
  ctx.fillText(`${s.vsFpm >= 0 ? '+' : ''}${Math.round(s.vsFpm)} FPM`, altX + 6 * sCl, cy - tapeH / 2 - 14 * sCl);

  // === 9. BOTTOM GUIDANCE STRIP (Separate Takeoff vs Approach!) ===
  const coach = computeFlightCoach(s, vSpeeds);
  const coachColor =
    coach.level === 'warn' ? hudWarn
    : coach.level === 'caution' ? hudAmber
    : coach.level === 'good' ? hudGreen
    : hudCyan;

  const drawDiamond = (x, y, r, color) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  const pillY = cy + 106 * sCl;

  if (!isTakeoffRoll) {
    // Approach ILS Localizer & Glideslope dot scales + diamonds
    const locSpan = 82 * sCl;
    ctx.strokeStyle = hudDim;
    ctx.lineWidth = 1.4 * sCl;
    ctx.beginPath(); ctx.moveTo(cx, pillY - 8 * sCl); ctx.lineTo(cx, pillY + 8 * sCl); ctx.stroke();
    for (const k of [-2, -1, 1, 2]) {
      ctx.beginPath(); ctx.arc(cx + (k / 2) * locSpan, pillY, 3 * sCl, 0, Math.PI * 2); ctx.stroke();
    }
    const locClamped = Math.max(-1, Math.min(1, s.ilsLocDev));
    drawDiamond(cx - locClamped * locSpan, pillY, 6.5 * sCl, Math.abs(s.x) <= 10 ? hudGreen : hudMagenta);

    const gsX = cx + 178 * sCl;
    const gsSpan = 74 * sCl;
    ctx.beginPath(); ctx.moveTo(gsX - 8 * sCl, cy); ctx.lineTo(gsX + 8 * sCl, cy); ctx.stroke();
    for (const k of [-2, -1, 1, 2]) {
      ctx.beginPath(); ctx.arc(gsX, cy + (k / 2) * gsSpan, 3 * sCl, 0, Math.PI * 2); ctx.stroke();
    }
    const gsClamped = Math.max(-1, Math.min(1, s.ilsGsDev));
    drawDiamond(gsX, cy + gsClamped * gsSpan, 6.5 * sCl, Math.abs(s.ilsGsDev) < 0.25 ? hudGreen : hudMagenta);

    // Alignment + Glideslope + PAPI pill cleanly below pitch ladder
    const absX = Math.abs(s.x);
    const alignText = absX <= 6 ? 'ON CENTERLINE' : s.x > 0 ? `◄ ${Math.round(absX)}m LEFT` : `${Math.round(absX)}m RIGHT ►`;
    const distToAim = Math.max(40, s.z - AIRCRAFT.aimPointZ);
    const gsAngleDeg = Math.atan2(Math.max(0, s.y), distToAim) * RAD;
    const gsText = Math.abs(gsAngleDeg - 3.0) <= 0.35 ? 'ON 3° GS' : gsAngleDeg > 3.0 ? 'HIGH' : 'LOW';
    const dmeNm = Math.max(0, s.distToThresholdM / 1852).toFixed(2);
    const infoStr = `${alignText}  ·  ${gsText} (${gsAngleDeg.toFixed(1)}°)  ·  DME ${dmeNm} NM`;
    const infoW = Math.max(300, infoStr.length * 7.6 * sCl);
    fillPill(ctx, cx - infoW / 2, pillY + 14 * sCl, infoW, 24 * sCl, maskBg, Math.abs(s.x) <= 10 ? hudGreen : hudAmber, 6);
    ctx.fillStyle = Math.abs(s.x) <= 10 ? hudGreen : hudAmber;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(11, Math.round(12 * sCl))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(infoStr, cx, pillY + 26 * sCl);
  } else {
    // Takeoff Mode: crisp V-speed checklist pill (NO ILS clutter!)
    const tkStr = `V1 ${vSpeeds.v1} KT  ·  VR ${vSpeeds.vR} KT  ·  V2 ${vSpeeds.v2} KT  ·  FLP ${FLAP_DETENTS[s.flaps].label}`;
    const tkW = Math.max(310, tkStr.length * 7.6 * sCl);
    fillPill(ctx, cx - tkW / 2, pillY + 14 * sCl, tkW, 24 * sCl, maskBg, hudCyan, 6);
    ctx.fillStyle = hudCyan;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(11, Math.round(12 * sCl))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(tkStr, cx, pillY + 26 * sCl);
  }

  // === 10. LIVE AVIATION COACH / CALLOUT BANNER ===
  const coachW = Math.min(width - 28, Math.max(320, coach.text.length * 8.1 * sCl + 24));
  const coachY = Math.min(windshieldBottom - 26, pillY + 46 * sCl);
  fillPill(ctx, cx - coachW / 2, coachY, coachW, 25 * sCl, 'rgba(4, 14, 12, 0.90)', coachColor, 6);
  ctx.fillStyle = coachColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.max(11, Math.round(12.2 * sCl))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(coach.text, cx, coachY + 12.5 * sCl);

  ctx.restore();
}
