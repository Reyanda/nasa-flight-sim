// NASA-Standard 6-DOF Airplane Flight Mechanics & 1976 U.S. Standard Atmosphere
// References:
//   - NASA Glenn Research Center, Beginner's Guide to Aeronautics (Lift, Drag, Thrust, Weight)
//   - U.S. Standard Atmosphere, 1976 (NASA-TM-X-74335)
//   - Roskam / Nelson / Stevens & Lewis linearized stability derivatives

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

/**
 * 1976 U.S. Standard Atmosphere (troposphere + lower stratosphere)
 * @param {number} altitudeM geometric altitude MSL in meters
 * @param {number} tempOffsetC ISA temperature deviation in Celsius
 */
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
  const a = Math.sqrt(GAMMA * R_AIR * T); // speed of sound (m/s)
  return { altitudeM: h, T, tempC: T - 273.15, P, pressureHpa: P / 100, rho, a, sigma: rho / RHO0 };
}

/**
 * Mid-size twin-jet airliner parameters (matching the ~36m span, ~38m length airliner.js geometry)
 */
export const AIRCRAFT = {
  name: 'NASA Twin-Jet Airliner (FWKI)',
  emptyMass: 41400,         // kg
  maxFuel: 18000,           // kg
  payloadMass: 12000,       // kg
  wingArea: 125.0,          // m^2 (S)
  wingspan: 35.8,           // m (b)
  meanChord: 3.96,          // m (c_bar)
  aspectRatio: 10.25,       // b^2 / S
  oswaldE: 0.81,            // Oswald span efficiency factor
  maxThrustSL: 2 * 118000,  // N total static sea-level thrust (2x 118 kN)
  fuelBurnTSFC: 0.000017,   // kg/(N*s) thrust specific fuel consumption
  // Lift curve coefficients
  CL0: 0.24,
  CLalpha: 5.15,            // per rad (~0.09 / deg)
  alphaCritCleanDeg: 14.5,  // deg clean critical AoA
  // Drag polar coefficients
  CD0: 0.021,               // zero-lift parasitic drag
  CDflapMax: 0.042,         // additional drag at full flaps
  CDgear: 0.018,            // landing gear drag
  CDspoiler: 0.055,         // speedbrake / ground spoiler drag
  mCrit: 0.74,              // critical Mach for wave drag rise
  // Control & envelope limits
  maxBankAlertDeg: 35,
  vMO_kt: 340,
  vFE_kt: [340, 250, 215, 185], // flap placard speeds for detents 0,1,2,3
  vLO_kt: 270,
  maxG: 2.5,
  minG: -1.0,
  // Ground geometry
  gearHeightM: 3.99,        // distance from aircraft origin to wheels
  runwayElevationM: 1230,   // FWKI Kamuzu Intl elevation MSL (m) ~4,035 ft
  runwayLengthM: 3540,      // FWKI RWY 14/32 length (m)
  runwayWidthM: 45,         // FWKI RWY width (m)
  // Glide slope target (3.0 deg ICAO ILS)
  glideSlopeDeg: 3.0,
  aimPointZ: -300,          // touchdown aim point past threshold (z = 0)
};

export const FLAP_DETENTS = [
  { label: 'UP', deg: 0, dCL: 0.0, dCD: 0.0, dAlphaCrit: 0.0 },
  { label: '10', deg: 10, dCL: 0.34, dCD: 0.012, dAlphaCrit: 0.8 },
  { label: '25', deg: 25, dCL: 0.62, dCD: 0.028, dAlphaCrit: 1.4 },
  { label: 'FULL', deg: 40, dCL: 0.88, dCD: 0.048, dAlphaCrit: 1.8 },
];

/**
 * NASA Lift coefficient C_L(alpha, flapDetent, aglM) with smooth post-stall drop
 * and McCormick ground-effect augmentation.
 */
export function computeCL(alphaRad, flapIndex = 0, aglM = 100) {
  const flap = FLAP_DETENTS[Math.max(0, Math.min(FLAP_DETENTS.length - 1, flapIndex))];
  const alphaDeg = alphaRad * RAD;
  const alphaCrit = AIRCRAFT.alphaCritCleanDeg + flap.dAlphaCrit;
  const alphaCritRad = alphaCrit * DEG;

  // Ground effect (McCormick): increases lift slope near runway
  const hOverB = Math.max(0.05, aglM / AIRCRAFT.wingspan);
  const geBoost = aglM < AIRCRAFT.wingspan ? 1 + 0.14 * Math.exp(-3.2 * hOverB) : 1.0;

  const clMax = (AIRCRAFT.CL0 + AIRCRAFT.CLalpha * alphaCritRad + flap.dCL) * geBoost;

  if (Math.abs(alphaDeg) <= alphaCrit) {
    return {
      CL: (AIRCRAFT.CL0 + AIRCRAFT.CLalpha * alphaRad + flap.dCL) * geBoost,
      stalled: false,
      stallRatio: Math.max(0, alphaDeg / alphaCrit),
      clMax,
      alphaCritDeg: alphaCrit,
    };
  }
  // Post-stall smooth drop-off modeled after NASA wind-tunnel data for cambered wings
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

/**
 * NASA Drag coefficient C_D = C_D0 + induced + flaps + gear + spoiler + wave drag
 */
export function computeCD(CL, flapIndex, gearDown, spoiler, mach, aglM = 100) {
  const flap = FLAP_DETENTS[Math.max(0, Math.min(FLAP_DETENTS.length - 1, flapIndex))];
  // Ground effect reduces induced drag factor (NASA/McCormick)
  const hOverB = Math.max(0.06, aglM / AIRCRAFT.wingspan);
  const geFactor = aglM < AIRCRAFT.wingspan
    ? Math.pow(16 * hOverB, 2) / (1 + Math.pow(16 * hOverB, 2))
    : 1.0;
  const k = 1 / (Math.PI * AIRCRAFT.oswaldE * AIRCRAFT.aspectRatio);
  const CDi = k * CL * CL * geFactor;
  const CDwave = mach > AIRCRAFT.mCrit ? 20 * Math.pow(mach - AIRCRAFT.mCrit, 4) : 0;
  const CD =
    AIRCRAFT.CD0 +
    CDi +
    flap.dCD +
    (gearDown ? AIRCRAFT.CDgear : 0) +
    spoiler * AIRCRAFT.CDspoiler +
    CDwave;
  return { CD, CDi, CDwave, geFactor };
}

/**
 * Create initial flight state for either Final Approach (default) or Runway Takeoff
 */
export function createFlightState(mode = 'approach') {
  const base = {
    // Position in airport world coordinates (m): runway threshold at (0,0,0), nose points -Z
    x: 0,
    y: 0,      // AGL (meters)
    z: 0,
    // Ground-relative velocity components (m/s)
    vx: 0,     // +X east/starboard
    vy: 0,     // +Y up
    vz: 0,     // -Z forward along runway
    // Orientation (radians): pitch nose up +, roll right wing down +, heading 0 = North/-Z
    pitch: 0,
    roll: 0,
    heading: 0,
    // Angular rates (rad/s)
    pitchRate: 0,
    rollRate: 0,
    yawRate: 0,
    // Controls (normalized)
    elevator: 0,    // -1 nose down, +1 nose up
    aileron: 0,     // -1 left roll, +1 right roll
    rudder: 0,      // -1 left yaw, +1 right yaw
    throttle: 0.45, // 0..1
    n1: 0.45,       // actual turbine spool 0..1
    trim: 0.0,      // pitch trim -0.3..0.3
    flaps: 2,       // detent index 0..3
    gearDown: true,
    gearPos: 1.0,   // animated 0..1
    spoiler: 0.0,   // 0..1
    brakes: 0.0,    // 0..1
    reverseThrust: false,
    parkingBrake: false,
    // Mass & fuel
    fuelKg: 9500,
    massKg: AIRCRAFT.emptyMass + AIRCRAFT.payloadMass + 9500,
    // Telemetry (computed each step)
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
    // Warnings & flight phase
    onGround: false,
    stalled: false,
    stallWarning: false,
    overspeed: false,
    bankWarning: false,
    sinkRateWarning: false,
    pullUpWarning: false,
    gearWarning: false,
    ilsLocDev: 0,   // -1..1 (full scale)
    ilsGsDev: 0,    // -1..1 (full scale)
    distToAimM: 0,
    distToThresholdM: 0,
    phase: mode,    // 'approach' | 'takeoff'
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
    base.n1 = 0.22;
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
  } else {
    // Final approach ~2.6 km out on 3-deg glideslope, aligned with slight offset for engagement
    base.x = 18;
    base.z = 2100;
    const distToAim = base.z - AIRCRAFT.aimPointZ;
    base.y = Math.tan(AIRCRAFT.glideSlopeDeg * DEG) * distToAim; // ~126 m AGL
    const approachSpeedMps = 74; // ~144 kt TAS (~135 kt IAS at 1230 m)
    base.vx = 0;
    base.vy = -approachSpeedMps * Math.sin(AIRCRAFT.glideSlopeDeg * DEG);
    base.vz = -approachSpeedMps * Math.cos(AIRCRAFT.glideSlopeDeg * DEG);
    base.pitch = 1.8 * DEG;
    base.throttle = 0.42;
    base.n1 = 0.42;
    base.flaps = 2; // Flaps 25
    base.gearDown = true;
    base.gearPos = 1.0;
    base.trim = 0.05;
  }
  return base;
}

/**
 * Advance NASA 6-DOF flight dynamics by dt seconds.
 * @param {object} s mutable flight state
 * @param {object} input { elevator, aileron, rudder, throttleDelta, brakes }
 * @param {object} weather { windX, windZ, gustAmp, turbulence, tempOffsetC, wetRunway }
 * @param {number} dt timestep (seconds, clamped <= 0.05)
 */
export function stepFlightPhysics(s, input, weather, dt) {
  if (s.touchdown || s.crashed) return s;
  const h = Math.min(0.05, Math.max(0.001, dt));
  s.time += h;

  // Apply smooth control inputs
  s.elevator = input.elevator ?? s.elevator;
  s.aileron = input.aileron ?? s.aileron;
  s.rudder = input.rudder ?? s.rudder;
  s.brakes = input.brakes ?? 0;

  // Gear transit animation (~6s cycle)
  const gearTarget = s.gearDown ? 1 : 0;
  s.gearPos += Math.sign(gearTarget - s.gearPos) * Math.min(Math.abs(gearTarget - s.gearPos), h / 5.5);

  // Turbine N1 spool dynamics (first-order lag)
  const n1Target = s.reverseThrust && s.onGround ? Math.max(0.55, s.throttle) : Math.max(0.2, s.throttle);
  const spoolTau = n1Target > s.n1 ? 1.8 : 2.3;
  s.n1 += (n1Target - s.n1) * (1 - Math.exp(-h / spoolTau));

  // ISA atmosphere at current altitude
  const atm = isaAtmosphere(AIRCRAFT.runwayElevationM + s.y, weather.tempOffsetC || 0);
  s.altitudeMslM = atm.altitudeM;
  s.altitudeMslFt = atm.altitudeM * M_TO_FT;
  s.densityKgM3 = atm.rho;
  s.pressureHpa = atm.pressureHpa;
  s.tempC = atm.tempC;

  // Stochastic Dryden-inspired gusts & turbulence
  const gustT = s.time;
  const gAmp = weather.gustAmp || 0;
  const turb = weather.turbulence || 0;
  const windGustX = gAmp * (0.55 * Math.sin(gustT * 0.7) + 0.3 * Math.sin(gustT * 1.9 + 1.1) + 0.15 * Math.cos(gustT * 3.7));
  const windGustZ = gAmp * 0.6 * (0.5 * Math.cos(gustT * 0.6) + 0.5 * Math.sin(gustT * 1.5));
  s.windX = (weather.windX || 0) + windGustX;
  s.windZ = (weather.windZ || 0) + windGustZ;
  s.turbulenceY = turb * (0.6 * Math.sin(gustT * 2.3) + 0.4 * Math.cos(gustT * 5.1));

  // Air-relative velocity vector (TAS)
  const vax = s.vx - s.windX;
  const vay = s.vy - (s.onGround ? 0 : s.turbulenceY);
  const vaz = s.vz - s.windZ;
  const tas = Math.max(0.1, Math.hypot(vax, vay, vaz));
  s.tasMps = tas;
  s.mach = tas / atm.a;
  s.iasMps = tas * Math.sqrt(atm.sigma);
  s.iasKt = s.iasMps * MPS_TO_KT;
  s.gsKt = Math.hypot(s.vx, s.vz) * MPS_TO_KT;

  // Forward heading vector in horizontal plane (heading 0 = -Z)
  const sinH = Math.sin(s.heading);
  const cosH = Math.cos(s.heading);
  const fwdHoriz = Math.max(0.5, -vax * sinH - vaz * cosH);
  const sideAir = vax * cosH - vaz * sinH; // +right

  // Flight path angle gamma and Angle of Attack alpha = pitch - gamma
  const gamma = Math.atan2(vay, fwdHoriz);
  const alphaRad = s.onGround ? Math.max(0, s.pitch) : s.pitch - gamma;
  s.aoaDeg = alphaRad * RAD;
  s.sideslipDeg = Math.atan2(sideAir, Math.max(2, tas)) * RAD;

  // Dynamic pressure q = 0.5 * rho * V^2 (NASA fundamental)
  const q = 0.5 * atm.rho * tas * tas;

  // NASA Lift & Drag
  const liftRes = computeCL(alphaRad, s.flaps, s.y);
  const dragRes = computeCD(liftRes.CL, s.flaps, s.gearPos > 0.5, s.spoiler, s.mach, s.y);
  s.CL = liftRes.CL;
  s.CD = dragRes.CD;
  s.ldRatio = dragRes.CD > 0.001 ? Math.abs(liftRes.CL / dragRes.CD) : 0;

  const liftN = q * AIRCRAFT.wingArea * liftRes.CL;
  const dragN = q * AIRCRAFT.wingArea * dragRes.CD;
  s.liftN = liftN;
  s.dragN = dragN;

  // Turbofan thrust with air-density lapse (rho/rho0)^0.7
  const thrustAvail = AIRCRAFT.maxThrustSL * Math.pow(atm.sigma, 0.7);
  const thrustMag = s.reverseThrust && s.onGround
    ? -0.45 * thrustAvail * Math.max(0.2, s.n1)
    : thrustAvail * Math.pow(Math.max(0, s.n1), 1.15);
  s.thrustN = thrustMag;

  // Fuel burn & weight update
  const fuelBurn = Math.abs(thrustMag) * AIRCRAFT.fuelBurnTSFC * h;
  s.fuelKg = Math.max(0, s.fuelKg - fuelBurn);
  s.massKg = AIRCRAFT.emptyMass + AIRCRAFT.payloadMass + s.fuelKg;
  const weightN = s.massKg * G0;
  s.weightN = weightN;
  s.loadFactorG = Math.max(-2.5, Math.min(4.5, (liftN * Math.cos(s.roll)) / weightN));

  // === Rotational dynamics (stability derivatives + damping + control authority) ===
  const dynAuthority = Math.min(1.0, Math.pow(s.iasKt / 95, 1.4));
  const rollTargetRate = s.aileron * 0.62 * dynAuthority - s.roll * 0.14; // mild dihedral stability
  s.rollRate += (rollTargetRate - s.rollRate) * (1 - Math.exp(-5.2 * h));
  // Turbulence roll jitter
  if (!s.onGround && turb > 0) s.rollRate += Math.sin(s.time * 3.7) * turb * 0.04 * h;

  const stallNoseDown = liftRes.stalled ? -0.22 : 0;
  // Auto-pitch stability toward mild AoA when stick neutral
  const desiredPitchRate =
    (s.elevator + s.trim) * 0.42 * (s.onGround ? Math.min(1, s.iasKt / 115) : dynAuthority) +
    stallNoseDown -
    0.18 * (s.pitch - (s.onGround ? 0 : 0.03)) -
    0.55 * s.pitchRate;
  s.pitchRate += desiredPitchRate * (1 - Math.exp(-4.5 * h));

  if (!s.onGround) {
    s.roll = Math.max(-1.05, Math.min(1.05, s.roll + s.rollRate * h));
    s.pitch = Math.max(-0.42, Math.min(0.45, s.pitch + s.pitchRate * h));
    // Coordinated turn rate: omega = g * tan(bank) / V
    const coordYaw = (G0 * Math.tan(s.roll)) / Math.max(30, tas);
    s.yawRate = coordYaw + s.rudder * 0.18 * dynAuthority;
    s.heading += s.yawRate * h;
  } else {
    // On runway: nosewheel steering + roll leveling
    s.roll *= Math.exp(-6 * h);
    s.rollRate = 0;
    const maxGroundPitch = s.iasKt > 95 ? 0.24 : 0.03;
    s.pitch = Math.max(-0.02, Math.min(maxGroundPitch, s.pitch + s.pitchRate * h * (s.iasKt > 85 ? 1 : 0.15)));
    if (s.elevator <= 0.02 && s.iasKt < 120) s.pitch *= Math.exp(-4 * h);
    const steerRate = (s.rudder * 0.4 + s.aileron * 0.25) * Math.min(1, s.gsKt / 20) * (1 - 0.55 * Math.min(1, s.gsKt / 120));
    s.heading += steerRate * h;
  }

  // === Linear forces in world coordinates ===
  const sinH2 = Math.sin(s.heading);
  const cosH2 = Math.cos(s.heading);
  // Forward unit vector along nose pitch & heading
  const fx = sinH2 * Math.cos(s.pitch);
  const fy = Math.sin(s.pitch);
  const fz = -cosH2 * Math.cos(s.pitch);

  // Airspeed unit vector for drag
  const ux = vax / tas;
  const uy = vay / tas;
  const uz = vaz / tas;

  // Lift acts perpendicular to velocity and banked by roll
  const cosR = Math.cos(s.roll);
  const sinR = Math.sin(s.roll);
  const lx = cosH2 * sinR;
  const ly = cosR;
  const lz = sinH2 * sinR;

  let Fx = thrustMag * fx - dragN * ux + liftN * lx;
  let Fy = thrustMag * fy - dragN * uy + liftN * ly - weightN;
  let Fz = thrustMag * fz - dragN * uz + liftN * lz;

  // Ground normal & tire friction forces
  if (s.onGround) {
    const muRoll = weather.wetRunway ? 0.028 : 0.022;
    const muBrake = weather.wetRunway ? 0.26 : 0.52;
    const onRunway = Math.abs(s.x) <= AIRCRAFT.runwayWidthM / 2 + 2 && s.z <= 20 && s.z >= -AIRCRAFT.runwayLengthM - 20;
    const muExtra = onRunway ? 0 : 0.12; // grass drags strongly
    const normalForce = Math.max(0, weightN - liftN * cosR);
    const speedHoriz = Math.hypot(s.vx, s.vz);
    if (speedHoriz > 0.2) {
      const friction = normalForce * (muRoll + muExtra + (s.brakes || (s.parkingBrake ? 1 : 0)) * muBrake);
      Fx -= (s.vx / speedHoriz) * friction;
      Fz -= (s.vz / speedHoriz) * friction;
    } else if (Math.abs(thrustMag) < weightN * 0.05 && (s.parkingBrake || s.brakes > 0.2)) {
      s.vx = 0;
      s.vz = 0;
      Fx = 0;
      Fz = 0;
    }
    // Check liftoff: lift exceeds weight and nose rotated positive
    if (liftN * cosR > weightN * 1.02 && s.pitch > 0.04 && s.iasKt > 105) {
      s.onGround = false;
      Fy = Math.max(18000, Fy);
      s.reverseThrust = false;
    } else {
      Fy = Math.max(0, Fy);
    }
  }

  // Integrate velocity & position
  s.vx += (Fx / s.massKg) * h;
  s.vy += (Fy / s.massKg) * h;
  s.vz += (Fz / s.massKg) * h;

  s.x += s.vx * h;
  s.y += s.vy * h;
  s.z += s.vz * h;

  // Prevent sinking below runway surface
  if (s.onGround && s.y <= 0.02) {
    s.y = 0;
    if (s.vy < 0) s.vy = 0;
  }

  // Vertical speed in fpm
  s.vsFpm = s.vy * MPS_TO_FPM;

  // ILS Localizer & Glideslope deviations (3 deg glideslope to aim point at z = -300)
  s.distToThresholdM = Math.max(-4000, s.z);
  s.distToAimM = Math.hypot(s.x, s.z - AIRCRAFT.aimPointZ);
  const locAngleDeg = Math.atan2(s.x, Math.max(120, s.z - AIRCRAFT.aimPointZ)) * RAD;
  s.ilsLocDev = Math.max(-1.2, Math.min(1.2, locAngleDeg / 2.5));
  const gsAngleDeg = Math.atan2(s.y, Math.max(120, s.z - AIRCRAFT.aimPointZ)) * RAD;
  s.ilsGsDev = Math.max(-1.2, Math.min(1.2, (gsAngleDeg - AIRCRAFT.glideSlopeDeg) / 0.7));

  // === NASA Flight Envelope Rules & GPWS Warnings ===
  s.stalled = !s.onGround && liftRes.stalled;
  s.stallWarning = !s.onGround && liftRes.stallRatio > 0.82 && s.iasKt > 40;
  const vfe = AIRCRAFT.vFE_kt[s.flaps] || AIRCRAFT.vMO_kt;
  s.overspeed = s.iasKt > Math.min(AIRCRAFT.vMO_kt, vfe) || s.mach > 0.84;
  s.bankWarning = !s.onGround && Math.abs(s.roll * RAD) > AIRCRAFT.maxBankAlertDeg;
  s.sinkRateWarning = !s.onGround && s.y < 300 && s.vsFpm < -1600;
  s.pullUpWarning = !s.onGround && s.y < 140 && s.vsFpm < -1200;
  s.gearWarning = !s.onGround && s.y < 160 && !s.gearDown;

  // === Touchdown Detection ===
  if (!s.onGround && s.y <= 0 && s.time > 0.5) {
    s.y = 0;
    const vsTouchFpm = s.vsFpm;
    const bankDeg = Math.abs(s.roll * RAD);
    const onRunway = Math.abs(s.x) <= AIRCRAFT.runwayWidthM / 2 && s.z <= 25 && s.z >= -AIRCRAFT.runwayLengthM;
    const hardCrash = !s.gearDown || vsTouchFpm < -1100 || bankDeg > 14 || !onRunway;

    if (hardCrash && s.phase === 'approach') {
      s.crashed = !s.gearDown
        ? 'Belly landing — landing gear was retracted.'
        : !onRunway
        ? `Touchdown off runway (${Math.round(Math.abs(s.x))} m from centerline).`
        : bankDeg > 14
        ? `Wing strike — excessive bank angle (${bankDeg.toFixed(1)}°).`
        : `Hard landing — vertical speed ${Math.round(vsTouchFpm)} fpm exceeded structural limit.`;
    } else {
      s.onGround = true;
      s.vy = 0;
      if (s.phase === 'approach' && s.z <= 50 && s.z >= -AIRCRAFT.runwayLengthM) {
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
        s.spoiler = 1.0; // auto-deploy ground spoilers on touchdown
      }
    }
  }

  return s;
}

/**
 * Compute NASA V-speeds for current aircraft weight & flap setting
 */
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
