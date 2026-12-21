import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  isaAtmosphere,
  computeCL,
  computeCD,
  createFlightState,
  stepFlightPhysics,
  computeVSpeeds,
} from '../flight/nasa_physics.js';

// 1. NASA 1976 U.S. Standard Atmosphere
const sl = isaAtmosphere(0);
assert.ok(Math.abs(sl.tempC - 15.0) < 0.01, 'Sea-level temperature must be 15 C');
assert.ok(Math.abs(sl.pressureHpa - 1013.25) < 0.05, 'Sea-level pressure must be 1013.25 hPa');
assert.ok(Math.abs(sl.rho - 1.225) < 0.002, 'Sea-level density must be 1.225 kg/m^3');

const fl350 = isaAtmosphere(10668);
assert.ok(Math.abs(fl350.tempC - (-54.34)) < 0.3, 'FL350 temperature check');
assert.ok(fl350.rho < 0.40 && fl350.rho > 0.36, 'FL350 density check');

// 2. Lift curve, flaps, ground effect & post-stall drop-off
const clClean = computeCL(0.08, 0, 100);
const clFlap = computeCL(0.08, 3, 100);
const clGE = computeCL(0.08, 3, 5);
const clStall = computeCL(0.45, 0, 100);
assert.ok(clFlap.CL > clClean.CL + 0.8, 'Flaps must increase CL');
assert.ok(clGE.CL > clFlap.CL, 'Ground effect must boost CL');
assert.ok(clStall.stalled && clStall.CL < clClean.clMax, 'Post-stall CL must drop below CLmax');

// 3. Drag polar (induced + flaps + gear + spoilers + wave drag)
const cdClean = computeCD(0.5, 0, false, 0, 0.4, 100);
const cdDirty = computeCD(0.5, 3, true, 1, 0.4, 100);
const cdGE = computeCD(0.5, 0, false, 0, 0.4, 4);
const cdTransonic = computeCD(0.5, 0, false, 0, 0.86, 10000);
assert.ok(cdDirty.CD > cdClean.CD + 0.1, 'Flaps/gear/spoilers must increase drag');
assert.ok(cdGE.CDi < cdClean.CDi, 'Ground effect must reduce induced drag');
assert.ok(cdTransonic.CDwave > 0.004, 'Wave drag must rise above M_crit');

// 4. Final approach stability (5 seconds)
const s = createFlightState('approach');
for (let i = 0; i < 300; i++) {
  stepFlightPhysics(
    s,
    { elevator: 0, aileron: 0, rudder: 0, brakes: 0 },
    { windX: -3, windZ: 1, gustAmp: 0.5, turbulence: 0.1, wetRunway: false },
    1 / 60
  );
}
assert.ok(s.iasKt > 105 && s.iasKt < 175, 'Approach airspeed must stay realistic');
assert.ok(s.y > 40 && s.y < 140, 'Approach must descend smoothly on glideslope');

// 5. Takeoff acceleration & rotation
const tk = createFlightState('takeoff');
tk.throttle = 1.0;
for (let i = 0; i < 60 * 32; i++) {
  const pull = tk.iasKt > 142 ? 0.6 : 0;
  stepFlightPhysics(
    tk,
    { elevator: pull, aileron: 0, rudder: 0, brakes: 0 },
    { windX: 0, windZ: 0, wetRunway: false },
    1 / 60
  );
}
assert.ok(!tk.onGround && tk.y > 10, 'Aircraft must rotate and lift off cleanly');

// 6. Anti-explosion / NaN recovery & hard world bounds
const bad = createFlightState('approach');
bad.x = Number.NaN;
stepFlightPhysics(bad, { elevator: 0, aileron: 0, rudder: 0, brakes: 0 }, {}, 1 / 120);
assert.ok(Number.isFinite(bad.x) && Number.isFinite(bad.y) && Number.isFinite(bad.z), 'NaN failsafe must recover');

const oob = createFlightState('approach');
oob.z = -99999; oob.vz = -9999;
stepFlightPhysics(oob, { elevator: 0, aileron: 0, rudder: 0, brakes: 0 }, {}, 1 / 120);
assert.ok(oob.z >= -18000 && Math.hypot(oob.vx, oob.vy, oob.vz) <= 325, 'World boundary & velocity clamps must hold');

const wetG = createFlightState('takeoff');
stepFlightPhysics(wetG, { elevator: 0, aileron: 0, rudder: 0, brakes: 0 }, { wetRunway: true }, 1 / 120);
assert.equal(wetG.surface, 'WET ASPHALT', 'Surface material tag must track wet asphalt');

// 7. Live Rust WASM binary parity check (exact match to JS equations!)
const wasmBytes = fs.readFileSync(new URL('../assets/nasa_flight_physics.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(wasmBytes, {});
const wx = instance.exports;
assert.ok(Math.abs(wx.wasm_isa_density(0, 0) - sl.rho) < 1e-9, 'Rust WASM ISA density parity');
assert.ok(Math.abs(wx.wasm_isa_temp_c(10668, 0) - fl350.tempC) < 1e-9, 'Rust WASM FL350 temp parity');
assert.ok(Math.abs(wx.wasm_compute_cl(0.08, 3, 5) - clGE.CL) < 1e-9, 'Rust WASM CL ground-effect parity');
assert.ok(Math.abs(wx.wasm_compute_cd(0.5, 3, 1, 1, 0.4, 100) - cdDirty.CD) < 1e-9, 'Rust WASM CD dirty parity');
assert.equal(wx.wasm_clamp_coord(Number.NaN), 0, 'Rust WASM NaN clamp');
assert.equal(wx.wasm_clamp_coord(99999), 18000, 'Rust WASM bounds clamp');

console.log('PASS all NASA 6-DOF + Rust WASM parity checks:', {
  slRho: +sl.rho.toFixed(3),
  fl350TempC: +fl350.tempC.toFixed(1),
  clClean: +clClean.CL.toFixed(3),
  clFlap: +clFlap.CL.toFixed(3),
  clGE: +clGE.CL.toFixed(3),
  clStall: +clStall.CL.toFixed(3),
  cdClean: +cdClean.CD.toFixed(4),
  cdDirty: +cdDirty.CD.toFixed(4),
  approachIasKt: +s.iasKt.toFixed(1),
  takeoffAglM: +tk.y.toFixed(1),
  vSpeeds: computeVSpeeds(tk.massKg, tk.flaps),
});
