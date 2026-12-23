import { getRustWasm } from './rust_wasm.js';
import { AIRCRAFT, M_TO_FT } from './nasa_physics.js';

function wrapAngle(a) {
  let e = a;
  while (e > Math.PI) e -= Math.PI * 2;
  while (e < -Math.PI) e += Math.PI * 2;
  return e;
}

/**
 * 3-Mode Airliner Autopilot / Autothrottle (AP / A/T / APP / HDG / ALT)
 * Uses compiled Rust WASM math exports when loaded, with exact JS parity fallback.
 */
export function createAutopilot() {
  const ap = {
    master: false,
    autoThrottle: false,
    mode: 'APP', // 'APP' | 'HDG' | 'ALT'
    targetHdgRad: 0.0,
    targetAltFt: 1500,
    targetIasKt: 138,
    fmaText: 'MAN / A/THR OFF',
    eng1Ok: true,
    eng2Ok: true,
    apuOn: false,
    antiIce: false,
  };

  function toggleMaster(state, vSpeeds) {
    ap.master = !ap.master;
    if (ap.master) {
      ap.targetHdgRad = state.heading;
      ap.targetAltFt = Math.max(500, Math.round((state.y * M_TO_FT) / 100) * 100);
      ap.targetIasKt = state.phase === 'approach' ? vSpeeds.vREF : Math.max(vSpeeds.v2 + 10, Math.round(state.iasKt));
      ap.autoThrottle = true;
    }
    updateFma();
  }

  function cycleMode(state) {
    const modes = ['APP', 'HDG', 'ALT'];
    ap.mode = modes[(modes.indexOf(ap.mode) + 1) % modes.length];
    if (ap.mode === 'HDG') ap.targetHdgRad = state.heading;
    if (ap.mode === 'ALT') ap.targetAltFt = Math.max(300, Math.round((state.y * M_TO_FT) / 100) * 100);
    updateFma();
  }

  function updateFma() {
    if (!ap.master && !ap.autoThrottle) {
      ap.fmaText = 'MAN · A/T OFF';
      return;
    }
    const lat = ap.master ? (ap.mode === 'APP' ? 'LOC/GS' : 'HDG SEL') : 'MAN';
    const thr = ap.autoThrottle ? `SPD ${ap.targetIasKt}` : 'MAN THR';
    ap.fmaText = `${ap.master ? 'AP1' : 'FD'} · ${lat} · ${thr}`;
  }

  function computeControls(s, vSpeeds, dt) {
    const w = getRustWasm();
    if (ap.autoThrottle && !s.onGround) {
      const targetSpd = ap.mode === 'APP' ? vSpeeds.vREF : ap.targetIasKt;
      const nextThr = w && w.wasm_at_throttle
        ? w.wasm_at_throttle(targetSpd, s.iasKt, s.throttle)
        : Math.max(0.05, Math.min(0.98, s.throttle + (targetSpd - s.iasKt) * 0.012));
      s.throttle += (nextThr - s.throttle) * Math.min(1, dt * 1.4);
    }

    if (!ap.master || s.onGround) {
      updateFma();
      return null;
    }

    // Lateral target heading (APP intercepts RWY 14 localizer x = 0)
    let tgtHdg = ap.targetHdgRad;
    let tgtVs = 0;
    if (ap.mode === 'APP') {
      const interceptRad = Math.max(-0.35, Math.min(0.35, -s.x * 0.0028));
      tgtHdg = interceptRad;
      // 3° glideslope + gentle auto-flare below 50 ft AGL
      const aglFt = s.y * M_TO_FT;
      if (aglFt < 55) {
        tgtVs = -160;
        if (ap.autoThrottle && aglFt < 32) s.throttle = Math.max(0.05, s.throttle - dt * 0.65);
      } else {
        const gsTargetY = Math.tan((AIRCRAFT.glideSlopeDeg * Math.PI) / 180) * Math.max(10, s.z - AIRCRAFT.aimPointZ);
        const gsErrM = gsTargetY - s.y;
        tgtVs = Math.max(-1250, Math.min(-180, -700 + gsErrM * 18));
      }
    } else if (ap.mode === 'ALT') {
      const altErrFt = ap.targetAltFt - s.y * M_TO_FT;
      tgtVs = Math.max(-1200, Math.min(1200, altErrFt * 3.2));
    }

    const aileron = w && w.wasm_ap_roll_cmd
      ? w.wasm_ap_roll_cmd(tgtHdg, s.heading, s.roll)
      : Math.max(-0.7, Math.min(0.7, (Math.max(-0.436, Math.min(0.436, wrapAngle(tgtHdg - s.heading) * 1.45)) - s.roll) * 2.2));
    const elevator = w && w.wasm_ap_pitch_cmd
      ? w.wasm_ap_pitch_cmd(tgtVs, s.vsFpm, s.pitch)
      : Math.max(-0.6, Math.min(0.6, (Math.max(-0.14, Math.min(0.24, 0.068 + (Math.max(-2000, Math.min(2000, tgtVs - s.vsFpm)) / 1800) * 0.14)) - s.pitch) * 2.8));

    // Gentle auto-rudder coordination on engine-out or turn
    const engYaw = (!ap.eng1Ok && ap.eng2Ok) ? 0.35 : (ap.eng1Ok && !ap.eng2Ok) ? -0.35 : 0;
    updateFma();
    return { elevator, aileron, rudder: engYaw };
  }

  function computeCgMacPct(s) {
    const w = getRustWasm();
    if (w && w.wasm_cg_mac_pct) {
      return w.wasm_cg_mac_pct(s.fuelKg, AIRCRAFT.payloadMass, AIRCRAFT.emptyMass);
    }
    const f = Math.max(0, Math.min(22000, s.fuelKg));
    const total = AIRCRAFT.emptyMass + AIRCRAFT.payloadMass + f;
    const fuelMac = 21.5 + (f / 22000) * 7.5;
    return Math.max(14, Math.min(34, (AIRCRAFT.emptyMass * 24.5 + AIRCRAFT.payloadMass * 26.8 + f * fuelMac) / total));
  }

  return { ap, toggleMaster, cycleMode, updateFma, computeControls, computeCgMacPct };
}

/**
 * Subtle tactile camera micro-shake driven by physical flight regimes:
 * runway roll rumble, spoiler drag buffet, stall buffet, and storm turbulence.
 */
export function computeCabinVibration(s, weatherPreset) {
  let amp = 0;
  if (s.onGround && s.gsKt > 12) amp += Math.min(0.012, (s.gsKt / 160) * 0.010);
  if (s.spoiler > 0.2 && s.iasKt > 80) amp += 0.004;
  if (s.stallWarning || s.stalled) amp += 0.016;
  amp += (weatherPreset?.turbulence || 0) * 0.0032;
  const t = s.time || 0;
  return {
    dx: Math.sin(t * 47.0) * amp * 0.7,
    dy: Math.cos(t * 59.0) * amp,
  };
}
