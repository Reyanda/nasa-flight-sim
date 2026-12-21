// NASA-Standard 6-DOF Airplane Flight Mechanics & 1976 U.S. Standard Atmosphere
// References:
//   - NASA Glenn Research Center, Beginner's Guide to Aeronautics (Lift, Drag, Thrust, Weight)
//   - U.S. Standard Atmosphere, 1976 (NASA-TM-X-74335)
//   - Standard ICAO/FAA Approach & Takeoff Callouts and Envelope Protection

import { getRustWasm } from './rust_wasm.js';

export const G0 = 9.80665;          // m/s^2 standard gravity
export const R_AIR = 287.05287;     // J/(kg*K) specific gas constant for dry air
export const GAMMA = 1.4;           // ratio of specific heats for air
export const T0 = 288.15;           // K sea-level standard temperature (15 C)
export const P0 = 101325.0;         // Pa sea-level standard pressure
export const RHO0 = 1.225;          // kg/m^3 sea-level standard density
export const LAPSE = 0.0065;        // K/m troposphere temperature lapse rate
export const TROPOPAUSE = 11000.0;  // m

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;
export const MPS_TO_KT = 1.94384449;
export const M_TO_FT = 3.2808399;
export const MPS_TO_FPM = 196.850394;

export function isaAtmosphere(altitudeM, tempOffsetC = 0) {
  const h = Math.max(-500, Math.min(20000, altitudeM));
  let Tstd, P;
  if (h <= TROPOPAUSE) {
    Tstd = T0 - LAPSE * h;
    P = P0 * Math.pow(Tstd / T0, G0 / (R_AIR * LAPSE));
  } else {
    const Ttrop = T0 - LAPSE * TROPOPAUSE;
    const Ptrop = P0 * Math.pow(Ttrop / T0, G0 / (R_AIR * LAPSE));
    Tstd = Ttrop;
    P = Ptrop * Math.exp((-G0 * (h - TROPOPAUSE)) / (R_AIR * Ttrop));
  }
  const T = Math.max(180, Tstd + tempOffsetC);
  const rho = P / (R_AIR * T);
  const a = Math.sqrt(GAMMA * R_AIR * T);
  return { altitudeM: h, T, tempC: T - 273.15, P, pressureHpa: P / 100, rho, a, sigma: rho / RHO0 };
}

export const AIRCRAFT = {
  name: 'NASA Twin-Jet Airliner (FWKI)',
  emptyMass: 41400,         // kg
  maxFuel: 18000,           // kg
  payloadMass: 12000,       // kg
  wingArea: 125.0,          // m^2 (S)
  wingspan: 35.8,           // m (b)
  meanChord: 3.96,          // m
  aspectRatio: 10.25,       // b^2 / S
  oswaldE: 0.81,
  maxThrustSL: 2 * 118000,  // N total static sea-level thrust (2x 118 kN)
  fuelBurnTSFC: 0.000017,   // kg/(N*s)
  CL0: 0.24,
  CLalpha: 5.15,            // per rad
  alphaCritCleanDeg: 14.5,
  CD0: 0.021,
  CDflapMax: 0.042,
  CDgear: 0.018,
  CDspoiler: 0.055,
  mCrit: 0.74,
  maxBankAlertDeg: 35,
  vMO_kt: 340,
  vFE_kt: [340, 250, 215, 185],
  vLO_kt: 270,
  maxG: 2.5,
  minG: -1.0,
  gearHeightM: 3.99,
  runwayElevationM: 1230,   // FWKI Kamuzu Intl elevation MSL (m)
  runwayLengthM: 3540,      // FWKI RWY 14/32 length (m)
  runwayWidthM: 45,         // FWKI RWY width (m)
  glideSlopeDeg: 3.0,
  aimPointZ: -300,
};

export const FLAP_DETENTS = [
  { label: 'UP', deg: 0, dCL: 0.0, dCD: 0.0, dAlphaCrit: 0.0 },
  { label: '10', deg: 10, dCL: 0.34, dCD: 0.012, dAlphaCrit: 0.8 },
  { label: '25', deg: 25, dCL: 0.62, dCD: 0.028, dAlphaCrit: 1.4 },
  { label: 'FULL', deg: 40, dCL: 0.88, dCD: 0.048, dAlphaCrit: 1.8 },
];

export function computeCL(alphaRad, flapIndex = 0, aglM = 100) {
  const flap = FLAP_DETENTS[Math.max(0, Math.min(FLAP_DETENTS.length - 1, flapIndex))];
  const alphaDeg = alphaRad * RAD;
  const alphaCrit = AIRCRAFT.alphaCritCleanDeg + flap.dAlphaCrit;
  const alphaCritRad = alphaCrit * DEG;

  // McCormick ground-effect lift boost when AGL < wingspan
  const hOverB = Math.max(0.05, aglM / AIRCRAFT.wingspan);
  const geBoost = aglM < AIRCRAFT.wingspan ? 1 + 0.14 * Math.exp(-3.2 * hOverB) : 1.0;

  const clMax = (AIRCRAFT.CL0 + AIRCRAFT.CLalpha * alphaCritRad + flap.dCL) * geBoost;
  const w = getRustWasm();
  if (w && w.wasm_compute_cl) {
    const CL = w.wasm_compute_cl(alphaRad, flapIndex, aglM);
    return {
      CL,
      stalled: alphaDeg > alphaCrit,
      stallRatio: Math.max(0, Math.min(1.6, alphaDeg / alphaCrit)),
      clMax,
      alphaCritDeg: alphaCrit,
    };
  }
  if (Math.abs(alphaDeg) <= alphaCrit) {
    return {
      CL: (AIRCRAFT.CL0 + AIRCRAFT.CLalpha * alphaRad + flap.dCL) * geBoost,
      stalled: false,
      stallRatio: Math.max(0, alphaDeg / alphaCrit),
      clMax,
      alphaCritDeg: alphaCrit,
    };
  }
  const sign = Math.sign(alphaDeg);
  const excessDeg = Math.abs(alphaDeg) - alphaCrit;
  const decay = Math.exp(-excessDeg / 14.0);
  const deepStall = sign * (0.48 + 0.35 * Math.sin(2 * alphaRad));
  const peak = sign > 0 ? clMax : -clMax * 0.65;
  return {
    CL: peak * decay + deepStall * (1 - decay),
    stalled: alphaDeg > alphaCrit,
    stallRatio: Math.min(1.6, alphaDeg / alphaCrit),
    clMax,
    alphaCritDeg: alphaCrit,
  };
}

export function computeCD(CL, flapIndex, gearDown, spoiler, mach, aglM = 100) {
  const flap = FLAP_DETENTS[Math.max(0, Math.min(FLAP_DETENTS.length - 1, flapIndex))];
  const hOverB = Math.max(0.06, aglM / AIRCRAFT.wingspan);
  const geFactor = aglM < AIRCRAFT.wingspan
    ? Math.pow(16 * hOverB, 2) / (1 + Math.pow(16 * hOverB, 2))
    : 1.0;
  const k = 1 / (Math.PI * AIRCRAFT.oswaldE * AIRCRAFT.aspectRatio);
  const CDi = k * CL * CL * geFactor;
  const CDwave = mach > AIRCRAFT.mCrit ? 20 * Math.pow(mach - AIRCRAFT.mCrit, 4) : 0;
  const w = getRustWasm();
  const CD = w && w.wasm_compute_cd
    ? w.wasm_compute_cd(CL, flapIndex, gearDown ? 1 : 0, spoiler, mach, aglM)
    : AIRCRAFT.CD0 +
      CDi +
      flap.dCD +
      (gearDown ? AIRCRAFT.CDgear : 0) +
      spoiler * AIRCRAFT.CDspoiler +
      CDwave;
  return { CD, CDi, CDwave, geFactor };
}

export function createFlightState(mode = 'approach') {
  const base = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    pitch: 0,
    roll: 0,
    heading: 0,
    pitchRate: 0,
    rollRate: 0,
    yawRate: 0,
    elevator: 0,
    aileron: 0,
    rudder: 0,
    throttle: 0.34,
    n1: 0.34,
    trim: 0.0,
    flaps: 2,
    gearDown: true,
    gearPos: 1.0,
    spoiler: 0.0,
    brakes: 0.0,
    reverseThrust: false,
    parkingBrake: false,
    fuelKg: 9500,
    massKg: AIRCRAFT.emptyMass + AIRCRAFT.payloadMass + 9500,
    tasMps: 74,
    iasMps: 70,
    iasKt: 136,
    gsKt: 136,
    mach: 0.22,
    aoaDeg: 2.5,
    sideslipDeg: 0,
    loadFactorG: 1.0,
    vsFpm: -700,
    liftN: 0,
    dragN: 0,
    thrustN: 0,
    weightN: 0,
    CL: 0,
    CD: 0,
    ldRatio: 0,
    altitudeMslM: AIRCRAFT.runwayElevationM,
    altitudeMslFt: AIRCRAFT.runwayElevationM * M_TO_FT,
    windX: 0,
    windZ: 0,
    turbulenceY: 0,
    densityKgM3: RHO0,
    pressureHpa: 1013.25,
    tempC: 15,
    onGround: false,
    stalled: false,
    stallWarning: false,
    overspeed: false,
    bankWarning: false,
    sinkRateWarning: false,
    pullUpWarning: false,
    gearWarning: false,
    tailstrikeWarning: false,
    ilsLocDev: 0,
    ilsGsDev: 0,
    distToAimM: 0,
    distToThresholdM: 0,
    phase: mode,       // 'approach' | 'takeoff'
    surface: 'ASPHALT',
    gearCompressionM: 0,
    time: 0,
    touchdown: null,
    crashed: null,
  };

  if (mode === 'takeoff') {
    base.x = 0;
    base.y = 0;
    base.z = -120;
    base.vx = 0;
    base.vy = 0;
    base.vz = 0;
    base.throttle = 0.0;
    base.n1 = 0.20;
    base.flaps = 1;
    base.gearDown = true;
    base.gearPos = 1.0;
    base.onGround = true;
    base.pitch = 0.0;
    base.tasMps = 0;
    base.iasMps = 0;
    base.iasKt = 0;
    base.gsKt = 0;
    base.vsFpm = 0;
    base.loadFactorG = 1.0;
  } else {
    // Stabilized Final Approach: centered on localizer (x=0), trimmed on exact 3° glideslope!
    base.x = 0;
    base.z = 2100;
    const distToAim = base.z - AIRCRAFT.aimPointZ;
    base.y = Math.tan(AIRCRAFT.glideSlopeDeg * DEG) * distToAim; // 125.8 m AGL
    const approachSpeedMps = 74.5; // ~136 kt IAS at 1230 m MSL
    base.vx = 0;
    base.vy = -approachSpeedMps * Math.sin(AIRCRAFT.glideSlopeDeg * DEG);
    base.vz = -approachSpeedMps * Math.cos(AIRCRAFT.glideSlopeDeg * DEG);
    base.pitch = 4.1 * DEG;
    base.throttle = 0.39;
    base.n1 = 0.39;
    base.flaps = 2; // Flaps 25
    base.gearDown = true;
    base.gearPos = 1.0;
    base.trim = 0.0;
    base.loadFactorG = 1.0;
  }
  return base;
}

export function stepFlightPhysics(s, input, weather, dt) {
  if (s.touchdown || s.crashed) return s;
  const h = Math.min(0.05, Math.max(0.001, dt));
  s.time += h;

  s.elevator = input.elevator ?? s.elevator;
  s.aileron = input.aileron ?? s.aileron;
  s.rudder = input.rudder ?? s.rudder;
  s.brakes = input.brakes ?? 0;

  // Gear transit animation (~5.5s)
  const gearTarget = s.gearDown ? 1 : 0;
  s.gearPos += Math.sign(gearTarget - s.gearPos) * Math.min(Math.abs(gearTarget - s.gearPos), h / 5.5);

  // Turbine N1 spool dynamics
  const n1Target = s.reverseThrust && s.onGround ? Math.max(0.55, s.throttle) : Math.max(0.2, s.throttle);
  const spoolTau = n1Target > s.n1 ? 1.8 : 2.3;
  s.n1 += (n1Target - s.n1) * (1 - Math.exp(-h / spoolTau));

  // ISA Atmosphere
  const atm = isaAtmosphere(AIRCRAFT.runwayElevationM + s.y, weather.tempOffsetC || 0);
  s.altitudeMslM = atm.altitudeM;
  s.altitudeMslFt = atm.altitudeM * M_TO_FT;
  s.densityKgM3 = atm.rho;
  s.pressureHpa = atm.pressureHpa;
  s.tempC = atm.tempC;

  // Dryden-inspired gusts & turbulence
  const gustT = s.time;
  const gAmp = weather.gustAmp || 0;
  const turb = weather.turbulence || 0;
  const windGustX = gAmp * (0.55 * Math.sin(gustT * 0.7) + 0.3 * Math.sin(gustT * 1.9 + 1.1) + 0.15 * Math.cos(gustT * 3.7));
  const windGustZ = gAmp * 0.6 * (0.5 * Math.cos(gustT * 0.6) + 0.5 * Math.sin(gustT * 1.5));
  s.windX = (weather.windX || 0) + windGustX;
  s.windZ = (weather.windZ || 0) + windGustZ;
  s.turbulenceY = turb * (0.6 * Math.sin(gustT * 2.3) + 0.4 * Math.cos(gustT * 5.1));

  // Air-relative velocity (TAS)
  const vax = s.vx - s.windX;
  const vay = s.vy - (s.onGround ? 0 : s.turbulenceY);
  const vaz = s.vz - s.windZ;
  const tas = Math.max(0.1, Math.hypot(vax, vay, vaz));
  s.tasMps = tas;
  s.mach = tas / atm.a;
  s.iasMps = tas * Math.sqrt(atm.sigma);
  s.iasKt = s.iasMps * MPS_TO_KT;
  s.gsKt = Math.hypot(s.vx, s.vz) * MPS_TO_KT;

  const sinH = Math.sin(s.heading);
  const cosH = Math.cos(s.heading);
  const fwdHoriz = Math.max(0.5, -vax * sinH - vaz * cosH);
  const sideAir = vax * cosH - vaz * sinH;

  // Flight path angle & Angle of Attack
  const gamma = Math.atan2(vay, fwdHoriz);
  const alphaRad = s.onGround ? Math.max(0, s.pitch) : s.pitch - gamma;
  s.aoaDeg = alphaRad * RAD;
  s.sideslipDeg = Math.atan2(sideAir, Math.max(2, tas)) * RAD;

  // Dynamic pressure & NASA Lift/Drag
  const q = 0.5 * atm.rho * tas * tas;
  const liftRes = computeCL(alphaRad, s.flaps, s.y);
  const dragRes = computeCD(liftRes.CL, s.flaps, s.gearPos > 0.5, s.spoiler, s.mach, s.y);
  s.CL = liftRes.CL;
  s.CD = dragRes.CD;
  s.ldRatio = dragRes.CD > 0.001 ? Math.abs(liftRes.CL / dragRes.CD) : 0;

  const liftN = q * AIRCRAFT.wingArea * liftRes.CL;
  const dragN = q * AIRCRAFT.wingArea * dragRes.CD;
  s.liftN = liftN;
  s.dragN = dragN;

  // Turbofan thrust with air-density lapse
  const thrustAvail = AIRCRAFT.maxThrustSL * Math.pow(atm.sigma, 0.7);
  const thrustMag = s.reverseThrust && s.onGround
    ? -0.45 * thrustAvail * Math.max(0.2, s.n1)
    : thrustAvail * Math.pow(Math.max(0, s.n1), 1.15);
  s.thrustN = thrustMag;

  // Mass & Weight
  const fuelBurn = Math.abs(thrustMag) * AIRCRAFT.fuelBurnTSFC * h;
  s.fuelKg = Math.max(0, s.fuelKg - fuelBurn);
  s.massKg = AIRCRAFT.emptyMass + AIRCRAFT.payloadMass + s.fuelKg;
  const weightN = s.massKg * G0;
  s.weightN = weightN;

  // Total normal load factor (1.00G when sitting on ground or in steady level flight!)
  s.loadFactorG = s.onGround ? 1.0 : Math.max(-2.0, Math.min(3.8, (liftN * Math.cos(s.roll)) / weightN));

  // === Rotational Dynamics (Airliner-tuned stability & damping) ===
  const dynAuthority = Math.min(1.0, Math.pow(s.iasKt / 100, 1.4));
  // Mild dihedral self-leveling + strong roll damping
  const rollTargetRate = s.aileron * 0.52 * dynAuthority - s.roll * 0.36;
  s.rollRate += (rollTargetRate - s.rollRate) * (1 - Math.exp(-6.5 * h));
  if (!s.onGround && turb > 0) s.rollRate += Math.sin(s.time * 3.7) * turb * 0.03 * h;

  const stallNoseDown = liftRes.stalled ? -0.28 : 0;
  // On approach flaps, target +4.1° pitch for stabilized hands-off 3° glidepath trim
  const trimPitchTarget = s.onGround ? 0 : (s.phase === 'approach' ? 0.072 : 0.055);
  const turnBackpressure = !s.onGround ? Math.min(0.06, Math.abs(Math.sin(s.roll)) * 0.05) : 0;
  const groundPitchScale = s.onGround ? (s.iasKt > 115 ? 0.72 : 0.0) : 1.0;

  const desiredPitchRate =
    (s.elevator + s.trim) * 0.24 * dynAuthority * groundPitchScale +
    stallNoseDown +
    0.55 * (trimPitchTarget + turnBackpressure - s.pitch) -
    1.15 * s.pitchRate;
  s.pitchRate += desiredPitchRate * (1 - Math.exp(-5.0 * h));

  if (!s.onGround) {
    s.roll = Math.max(-0.92, Math.min(0.92, s.roll + s.rollRate * h));
    s.pitch = Math.max(-0.35, Math.min(0.32, s.pitch + s.pitchRate * h));
    const coordYaw = (G0 * Math.tan(s.roll)) / Math.max(35, tas);
    s.yawRate = coordYaw + s.rudder * 0.16 * dynAuthority;
    s.heading += s.yawRate * h;
  } else {
    s.roll *= Math.exp(-8 * h);
    s.rollRate = 0;
    const maxGroundPitch = s.iasKt > 115 ? 0.24 : 0.0;
    s.pitch = Math.max(0.0, Math.min(maxGroundPitch, s.pitch + s.pitchRate * h));
    if (s.elevator <= 0.02 && s.iasKt < 130) s.pitch *= Math.exp(-5 * h);
    const steerRate = (s.rudder * 0.38 + s.aileron * 0.22) * Math.min(1, s.gsKt / 20) * (1 - 0.55 * Math.min(1, s.gsKt / 130));
    s.heading += steerRate * h;
  }

  // === Linear Forces ===
  const sinH2 = Math.sin(s.heading);
  const cosH2 = Math.cos(s.heading);
  const fx = sinH2 * Math.cos(s.pitch);
  const fy = Math.sin(s.pitch);
  const fz = -cosH2 * Math.cos(s.pitch);

  const ux = vax / tas;
  const uy = vay / tas;
  const uz = vaz / tas;

  const cosR = Math.cos(s.roll);
  const sinR = Math.sin(s.roll);
  const lx = cosH2 * sinR;
  const ly = cosR;
  const lz = sinH2 * sinR;

  let Fx = thrustMag * fx - dragN * ux + liftN * lx;
  let Fy = thrustMag * fy - dragN * uy + liftN * ly - weightN;
  let Fz = thrustMag * fz - dragN * uz + liftN * lz;

  // Ground normal, friction & realistic rotation-gated liftoff
  if (s.onGround) {
    const muRoll = weather.wetRunway ? 0.028 : 0.022;
    const muBrake = weather.wetRunway ? 0.26 : 0.52;
    const onRunway = Math.abs(s.x) <= AIRCRAFT.runwayWidthM / 2 + 2 && s.z <= 20 && s.z >= -AIRCRAFT.runwayLengthM - 20;
    s.surface = onRunway ? (weather.wetRunway ? 'WET ASPHALT' : 'ASPHALT') : 'GRASS';
    const muExtra = onRunway ? 0 : 0.12;
    const normalForce = Math.max(0, weightN - liftN * cosR);
    // Simplified spring-damper oleo landing gear strut compression (0..0.35 m)
    const targetComp = Math.min(0.35, (normalForce / (s.massKg * G0)) * 0.22);
    s.gearCompressionM += (targetComp - s.gearCompressionM) * (1 - Math.exp(-14 * h));
    const speedHoriz = Math.hypot(s.vx, s.vz);
    if (speedHoriz > 0.2) {
      const friction = normalForce * (muRoll + muExtra + (s.brakes || (s.parkingBrake ? 1 : 0)) * muBrake);
      Fx -= (s.vx / speedHoriz) * friction;
      Fz -= (s.vz / speedHoriz) * friction;
    } else if (Math.abs(thrustMag) < weightN * 0.05 && (s.parkingBrake || s.brakes > 0.2)) {
      s.vx = 0; s.vz = 0; Fx = 0; Fz = 0;
    }
    // Liftoff strictly requires positive nose rotation (pitch > 2.6°) AND lift > weight!
    if (liftN * cosR > weightN * 1.02 && s.pitch > 0.045 && s.iasKt > 115) {
      s.onGround = false;
      s.surface = 'AIR';
      s.gearCompressionM = 0;
      Fy = Math.max(12000, Fy);
      s.reverseThrust = false;
    } else {
      Fy = 0; // wheels remain firmly on runway until rotated!
    }
  } else {
    s.surface = 'AIR';
    s.gearCompressionM *= Math.exp(-10 * h);
  }

  // Anti-explosion angular-rate & linear velocity clamps
  s.pitchRate = Math.max(-1.2, Math.min(1.2, s.pitchRate));
  s.rollRate = Math.max(-1.8, Math.min(1.8, s.rollRate));
  s.yawRate = Math.max(-1.2, Math.min(1.2, s.yawRate));

  s.vx += (Fx / s.massKg) * h;
  s.vy += (Fy / s.massKg) * h;
  s.vz += (Fz / s.massKg) * h;
  const maxSpd = 320;
  const vMag = Math.hypot(s.vx, s.vy, s.vz);
  if (vMag > maxSpd) {
    const k = maxSpd / vMag;
    s.vx *= k; s.vy *= k; s.vz *= k;
  }
  s.x += s.vx * h;
  s.y += s.vy * h;
  s.z += s.vz * h;

  // Hard World Boundary, Altitude Ceiling & Kill-Plane / NaN Failsafe
  if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z)) {
    s.x = 0; s.y = 120; s.z = 1200; s.vx = 0; s.vy = -3.8; s.vz = -72;
  }
  s.x = Math.max(-18000, Math.min(18000, s.x));
  s.z = Math.max(-18000, Math.min(18000, s.z));
  s.y = Math.min(15000, s.y);
  if (s.y < -5) { s.y = 0; s.vy = 0; s.onGround = true; }

  if (s.onGround) {
    s.y = 0;
    s.vy = 0;
  }

  s.vsFpm = s.vy * MPS_TO_FPM;

  // ILS Localizer & Glideslope
  s.distToThresholdM = Math.max(-4000, s.z);
  s.distToAimM = Math.hypot(s.x, s.z - AIRCRAFT.aimPointZ);
  const locAngleDeg = Math.atan2(s.x, Math.max(120, s.z - AIRCRAFT.aimPointZ)) * RAD;
  s.ilsLocDev = Math.max(-1.2, Math.min(1.2, locAngleDeg / 2.5));
  const gsAngleDeg = Math.atan2(Math.max(0, s.y), Math.max(120, s.z - AIRCRAFT.aimPointZ)) * RAD;
  s.ilsGsDev = Math.max(-1.2, Math.min(1.2, (gsAngleDeg - AIRCRAFT.glideSlopeDeg) / 0.7));

  // Warnings & Envelope Protection
  s.stalled = !s.onGround && liftRes.stalled;
  s.stallWarning = !s.onGround && liftRes.stallRatio > 0.82 && s.iasKt > 40;
  const vfe = AIRCRAFT.vFE_kt[s.flaps] || AIRCRAFT.vMO_kt;
  s.overspeed = s.iasKt > Math.min(AIRCRAFT.vMO_kt, vfe) || s.mach > 0.84;
  s.bankWarning = !s.onGround && Math.abs(s.roll * RAD) > AIRCRAFT.maxBankAlertDeg;
  s.sinkRateWarning = !s.onGround && s.y < 300 && s.vsFpm < -1600;
  s.pullUpWarning = !s.onGround && s.y < 140 && s.vsFpm < -1200;
  s.gearWarning = !s.onGround && s.y < 160 && !s.gearDown;
  s.tailstrikeWarning = s.onGround && s.pitch * RAD > 11.5;

  // === Touchdown Detection with Precise Failure Reason ===
  if (!s.onGround && s.y <= 0 && s.time > 0.5) {
    s.y = 0;
    const vsTouchFpm = s.vsFpm;
    const bankDeg = Math.abs(s.roll * RAD);
    const shortOfRwy = s.z > 25;
    const pastRwy = s.z < -AIRCRAFT.runwayLengthM;
    const offLateral = Math.abs(s.x) > AIRCRAFT.runwayWidthM / 2;
    const onRunway = !shortOfRwy && !pastRwy && !offLateral;
    const hardCrash = !s.gearDown || vsTouchFpm < -1100 || bankDeg > 14 || !onRunway;

    if (hardCrash && s.phase === 'approach') {
      s.crashed = !s.gearDown
        ? 'Belly landing — landing gear was retracted.'
        : shortOfRwy
        ? `Undershoot — touched down ${Math.round(s.z)} m short of RWY 14 threshold.`
        : pastRwy
        ? `Overshoot — ran ${Math.round(-s.z - AIRCRAFT.runwayLengthM)} m past the end of RWY 14.`
        : offLateral
        ? `Off runway — ${Math.round(Math.abs(s.x))} m ${s.x > 0 ? 'right' : 'left'} of centerline.`
        : bankDeg > 14
        ? `Wing strike — excessive bank angle (${bankDeg.toFixed(1)}°).`
        : `Hard landing — vertical speed ${Math.round(vsTouchFpm)} fpm exceeded structural limit.`;
    } else {
      s.onGround = true;
      s.vy = 0;
      if (s.phase === 'approach' && onRunway) {
        const quality =
          Math.abs(vsTouchFpm) < 180 ? 'BUTTER SMOOTH'
          : Math.abs(vsTouchFpm) < 350 ? 'GOOD LANDING'
          : Math.abs(vsTouchFpm) < 600 ? 'FIRM TOUCHDOWN'
          : 'HARD LANDING';
        const score = Math.max(
          10,
          Math.min(
            100,
            Math.round(
              100 -
                Math.abs(s.x) * 1.8 -
                Math.abs(s.z - AIRCRAFT.aimPointZ) * 0.035 -
                Math.max(0, Math.abs(vsTouchFpm) - 120) * 0.06 -
                bankDeg * 2.5
            )
          )
        );
        s.touchdown = {
          quality,
          score,
          vsFpm: Math.round(vsTouchFpm),
          centerOffsetM: Math.round(Math.abs(s.x) * 10) / 10,
          distancePastThresholdM: Math.round(-s.z),
          bankDeg: Math.round(bankDeg * 10) / 10,
          iasKt: Math.round(s.iasKt),
        };
        s.spoiler = 1.0;
      }
    }
  }
  return s;
}

export function computeVSpeeds(massKg, flapIndex = 1) {
  const wScale = Math.sqrt(massKg / 62900);
  return {
    vS0: Math.round(108 * wScale),
    vS1: Math.round(122 * wScale),
    v1: Math.round(132 * wScale),
    vR: Math.round(138 * wScale),
    v2: Math.round(146 * wScale),
    vREF: Math.round((flapIndex >= 3 ? 128 : flapIndex === 2 ? 134 : 144) * wScale),
    vMO: AIRCRAFT.vMO_kt,
  };
}

/**
 * Live Real-Aviation Coaching Callouts & Procedure Hints (ICAO/FAA Style)
 * Returns { text, level: 'info' | 'good' | 'caution' | 'warn' }
 */
export function computeFlightCoach(s, vSpeeds) {
  if (s.stalled) return { text: 'STALL — NOSE DOWN ↓ & FULL THROTTLE (R)', level: 'warn' };
  if (s.pullUpWarning) return { text: 'PULL UP — ADD FULL POWER (R) & PITCH UP ↑', level: 'warn' };
  if (s.tailstrikeWarning) return { text: 'TAILSTRIKE RISK — LOWER NOSE BELOW 11°', level: 'warn' };
  if (s.gearWarning) return { text: 'LANDING GEAR UP — PRESS (G) TO EXTEND', level: 'warn' };
  if (s.overspeed) return { text: 'OVERSPEED — REDUCE THROTTLE (F) / SPEEDBRAKE', level: 'caution' };

  if (s.phase === 'takeoff') {
    if (s.onGround) {
      if (s.throttle < 0.75) return { text: 'SET TOGA THRUST — HOLD (R) TO 100% N1', level: 'info' };
      if (s.iasKt < 75) return { text: `ACCELERATING (${Math.round(s.iasKt)} KT) · HOLD CENTERLINE`, level: 'info' };
      if (s.iasKt < vSpeeds.v1) return { text: `80 KT ALIVE — APPROACHING V1 (${vSpeeds.v1} KT)`, level: 'good' };
      if (s.iasKt < vSpeeds.vR) return { text: `V1 (${vSpeeds.v1} KT) — GO · ROTATE AT VR ${vSpeeds.vR} KT`, level: 'good' };
      return { text: `ROTATE (VR ${vSpeeds.vR} KT) — PULL UP ↑ TO 10°–12°`, level: 'caution' };
    }
    if (s.gearDown && s.vsFpm > 200) return { text: 'POSITIVE RATE — GEAR UP (G)', level: 'good' };
    if (s.flaps > 0 && s.iasKt > vSpeeds.v2 + 12) return { text: `V2+10 (${vSpeeds.v2 + 10} KT) — RETRACT FLAPS (K)`, level: 'good' };
    return { text: `CLIMB AT V2+15 (${vSpeeds.v2 + 15} KT) · HOLD 10°–14° PITCH`, level: 'info' };
  }

  // Final Approach & Landing Rollout
  if (s.onGround) return { text: 'TOUCHDOWN — SPOILERS · REV THRUST (X) · BRAKES (B)', level: 'good' };
  const aglFt = s.y * M_TO_FT;
  if (aglFt < 55) return { text: `${Math.max(10, Math.round(aglFt / 10) * 10)} FT — FLARE (+3° TO +5°) & IDLE THROTTLE (F)`, level: 'caution' };
  if (s.iasKt < vSpeeds.vREF - 8) return { text: `SLOW (${Math.round(s.iasKt)} KT) — ADD POWER FOR VREF ${vSpeeds.vREF} KT`, level: 'caution' };
  if (s.iasKt > vSpeeds.vREF + 16) return { text: `FAST (${Math.round(s.iasKt)} KT) — REDUCE POWER TO VREF ${vSpeeds.vREF} KT`, level: 'caution' };
  if (Math.abs(s.x) > 14) return { text: `BANK ${s.x > 0 ? 'LEFT ←' : 'RIGHT →'} TO ALIGN ON LOCALIZER`, level: 'caution' };
  if (s.ilsGsDev < -0.45) return { text: 'LOW ON GLIDESLOPE — ADD POWER (R) / REDUCE SINK', level: 'caution' };
  if (s.ilsGsDev > 0.45) return { text: 'HIGH ON GLIDESLOPE — REDUCE POWER (F) / PITCH DOWN', level: 'caution' };
  return { text: `STABILIZED ON ILS · HOLD VREF ${vSpeeds.vREF} KT & 3° PATH`, level: 'good' };
}
