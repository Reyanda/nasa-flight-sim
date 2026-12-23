import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HyperRealismShader } from './post_fx.js';
import { createVFXSystem } from './vfx.js';
import { airliner } from '../airliner.js';
import {
  AIRCRAFT,
  FLAP_DETENTS,
  M_TO_FT,
  RAD,
  computeVSpeeds,
  createFlightState,
  stepFlightPhysics,
} from './nasa_physics.js';
import { WEATHER_PRESETS, createWeatherSystem } from './weather.js';
import { createEnvironment } from './environment.js';
import { createCockpit } from './cockpit.js';
import { loadCaptainPilot } from './pilot.js';
import { drawCockpitHUD } from './hud.js';
import { createFlightAudio } from './audio.js';
import { initRustPhysicsWasm, isRustWasmActive } from './rust_wasm.js';
import { createAutopilot, computeCabinVibration } from './autopilot.js';

// Kick off live Rust/WASM aerodynamics engine immediately
initRustPhysicsWasm('./assets/nasa_flight_physics.wasm');

const $ = (id) => document.getElementById(id);

// === HUD Overlay Canvas (collimated cockpit Head-Up Display) ===
const hudCanvas = $('hud-overlay');
const hudCtx = hudCanvas ? hudCanvas.getContext('2d') : null;
let hudEnabled = true;

// === Renderer & Scene ===
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(58, innerWidth / innerHeight, 0.12, 22000);
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = T.AgXToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

// === Physically-Based HDR Post-Processing (Subtle Bloom + Volumetric God Rays + Lens Realism + AgX) ===
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), 0.14, 0.42, 1.08);
composer.addPass(bloomPass);
const fxPass = new ShaderPass(HyperRealismShader);
composer.addPass(fxPass);
composer.addPass(new OutputPass());

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 1.75);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloomPass.setSize(innerWidth, innerHeight);
  if (hudCanvas && hudCtx) {
    hudCanvas.width = Math.round(innerWidth * dpr);
    hudCanvas.height = Math.round(innerHeight * dpr);
    hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}
window.addEventListener('resize', resize);
resize();

// === World, Weather (with PMREM Image-Based Lighting), VFX, Aircraft, Cockpit & GTAA Captain ===
const weather = createWeatherSystem(scene, renderer);
const env = createEnvironment(scene);
const vfx = createVFXSystem(scene);
const sunProj = new T.Vector3();

const aircraft = new T.Group();
const exteriorProcedural = new T.Group();
const exteriorShell = new T.Group();
const landingGear = new T.Group();
aircraft.add(exteriorProcedural);
aircraft.add(exteriorShell);
aircraft.add(landingGear);
scene.add(aircraft);
airliner(exteriorProcedural, exteriorShell, landingGear);

let b737Loaded = false;
// Load CC BY 4.0 Boeing 737 GLB (amvlab/aircraft-models) for crisp exterior geometry
new GLTFLoader().load('./assets/b737.glb', (gltf) => {
  const b737 = gltf.scene;
  // Note: the B737 node inside the GLB already carries scale=[0.01,0.01,0.01] and 180° Y rotation!
  // So keep wrapper scale at 1.0 (37.87 m long x 35.74 m span) and rotate +90° Y so nose (+X) faces -Z.
  b737.scale.setScalar(1.0);
  b737.rotation.y = Math.PI / 2;
  b737.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(b737);
  b737.position.set(0, -box.min.y - 2.35, -((box.min.z + box.max.z) / 2));
  b737.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        obj.material.metalness = 0.22;
        obj.material.roughness = 0.28;
      }
    }
  });
  b737Loaded = true;
  exteriorProcedural.visible = false;
  exteriorShell.clear();
  exteriorShell.add(b737);
});

// Aircraft external navigation / landing / strobe lights
const navRed = new T.Mesh(new T.SphereGeometry(0.18, 8, 8), new T.MeshBasicMaterial({ color: 0xff2d20 }));
navRed.position.set(-17.3, 0.96, 5.15);
aircraft.add(navRed);
const navGreen = new T.Mesh(new T.SphereGeometry(0.18, 8, 8), new T.MeshBasicMaterial({ color: 0x30d158 }));
navGreen.position.set(17.3, 0.96, 5.15);
aircraft.add(navGreen);
const strobeMat = new T.MeshBasicMaterial({ color: 0xffffff });
const strobeL = new T.Mesh(new T.SphereGeometry(0.24, 8, 8), strobeMat);
strobeL.position.set(-17.5, 1.0, 5.3);
const strobeR = new T.Mesh(new T.SphereGeometry(0.24, 8, 8), strobeMat);
strobeR.position.set(17.5, 1.0, 5.3);
aircraft.add(strobeL, strobeR);
const landingBeam = new T.SpotLight(0xfff6dc, 0, 260, Math.PI / 5, 0.6, 1.2);
landingBeam.position.set(0, -1.2, -16.5);
landingBeam.target.position.set(0, -18, -140);
aircraft.add(landingBeam, landingBeam.target);

const cockpit = createCockpit(aircraft);
let pilot = { seat: null, update: () => {}, loaded: false };
loadCaptainPilot(cockpit).then((p) => {
  pilot = p;
  if ($('pilot-status')) {
    $('pilot-status').textContent = p.loaded ? 'GTAA Capt. Onboard' : 'Pilot Standby';
  }
});

// === Physics-Driven Web Audio Engine ===
const flightAudio = createFlightAudio();
function initAudio() { flightAudio.init(); }
function updateAudio(s) { flightAudio.update(s, weather.getPreset(), running); }

// === Cockpit Free-Look (Mouse Drag) ===
let lookYaw = 0, lookPitch = 0, draggingLook = false, lastMouseX = 0, lastMouseY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (currentView !== 'cockpit') return;
  draggingLook = true; lastMouseX = e.clientX; lastMouseY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!draggingLook || currentView !== 'cockpit') return;
  lookYaw = Math.max(-1.05, Math.min(1.05, lookYaw - (e.clientX - lastMouseX) * 0.0045));
  lookPitch = Math.max(-0.45, Math.min(0.45, lookPitch - (e.clientY - lastMouseY) * 0.0038));
  lastMouseX = e.clientX; lastMouseY = e.clientY;
});
window.addEventListener('pointerup', () => { draggingLook = false; });
renderer.domElement.addEventListener('dblclick', () => { lookYaw = 0; lookPitch = 0; });

// === State & Input ===
let state = createFlightState('approach');
const autopilot = createAutopilot();
let running = false;
let currentView = 'cockpit';
let weatherId = 'clear';
const keys = new Set();

const VIEW_ORDER = ['cockpit', 'pilot', 'chase', 'quarter', 'wing', 'side', 'tower'];
const menu = $('menu');

function reset(mode) {
  const targetMode = mode || ($('mode')?.value || 'approach');
  state = createFlightState(targetMode);
  updateSceneObjects(0);
  updateHUD();
}

function showMenu(title, hint, buttonLabel) {
  running = false;
  keys.clear();
  $('title').textContent = title;
  $('hint').textContent = hint;
  $('start').textContent = buttonLabel;
  // Hide redundant Restart button when showing Touchdown / Crash dialog
  if ($('reset')) $('reset').hidden = Boolean(state.touchdown || state.crashed);
  if (!menu.open) menu.showModal();
  // Focus primary action button so held arrow keys NEVER change the Flight Mode <select>!
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  requestAnimationFrame(() => $('start')?.focus());
}

function pause() {
  if (!running) return;
  showMenu(
    'Flight Paused',
    'NASA 6-DOF aerodynamics active at Kamuzu International (FWKI). Use W/S or ↑/↓ to pitch, A/D or ←/→ to roll, R/F for throttle, G for gear, K for flaps, and C to switch between Cockpit, Captain Close-Up, and Chase views.',
    'Resume'
  );
}

// Bind UI buttons
if ($('pause')) $('pause').onclick = pause;
if ($('start')) {
  $('start').onclick = () => {
    initAudio();
    if (state.touchdown || state.crashed) reset();
    menu.close();
    running = true;
  };
}
if ($('reset')) {
  $('reset').onclick = () => {
    initAudio();
    reset($('mode')?.value);
    menu.close();
    running = true;
  };
}
if ($('view')) {
  $('view').onchange = () => {
    currentView = $('view').value;
    updateCamera();
  };
}
if ($('weather')) {
  $('weather').onchange = () => {
    weatherId = $('weather').value;
    const p = weather.applyPreset(weatherId);
    if ($('metar')) $('metar').textContent = p.metar;
  };
}
if ($('mode')) {
  $('mode').onchange = () => {
    reset($('mode').value);
  };
}

// Quick toolbar action buttons
if ($('btn-gear')) $('btn-gear').onclick = () => { state.gearDown = !state.gearDown; };
if ($('btn-flaps')) $('btn-flaps').onclick = () => { state.flaps = (state.flaps + 1) % FLAP_DETENTS.length; };
if ($('btn-spd')) $('btn-spd').onclick = () => { state.spoiler = state.spoiler > 0.5 ? 0 : 1; };
function syncApButtons() {
  if ($('btn-ap')) $('btn-ap').style.background = autopilot.ap.master ? '#0a84ff' : '';
  if ($('btn-at')) $('btn-at').style.background = autopilot.ap.autoThrottle ? '#30d15888' : '';
  if ($('btn-apmode')) $('btn-apmode').textContent = autopilot.ap.mode;
}

if ($('btn-ap')) $('btn-ap').onclick = () => { autopilot.toggleMaster(state, computeVSpeeds(state.massKg, state.flaps)); syncApButtons(); };
if ($('btn-at')) $('btn-at').onclick = () => { autopilot.ap.autoThrottle = !autopilot.ap.autoThrottle; autopilot.updateFma(); syncApButtons(); };
if ($('btn-apmode')) $('btn-apmode').onclick = () => { autopilot.cycleMode(state); syncApButtons(); };
if ($('btn-hud')) $('btn-hud').onclick = () => { hudEnabled = !hudEnabled; };
if ($('btn-guide')) $('btn-guide').onclick = () => {
  const k = $('kneeboard');
  if (k) k.open ? k.close() : k.showModal();
};
if ($('close-guide')) $('close-guide').onclick = () => $('kneeboard')?.close();
if ($('btn-cam')) $('btn-cam').onclick = () => {
  const idx = (VIEW_ORDER.indexOf(currentView) + 1) % VIEW_ORDER.length;
  currentView = VIEW_ORDER[idx];
  if ($('view')) $('view').value = currentView;
  updateCamera();
};

menu?.addEventListener('cancel', (e) => e.preventDefault());
window.addEventListener('blur', () => { keys.clear(); });

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (e.key === 'Escape') {
    if (menu.open) { menu.close(); running = true; } else pause();
    return;
  }
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
    e.preventDefault();
  }
  if (k === 'c') {
    const idx = (VIEW_ORDER.indexOf(currentView) + 1) % VIEW_ORDER.length;
    currentView = VIEW_ORDER[idx];
    if ($('view')) $('view').value = currentView;
    return;
  }
  if (k === 'h') { hudEnabled = !hudEnabled; return; }
  if (k === 'z') { autopilot.toggleMaster(state, computeVSpeeds(state.massKg, state.flaps)); syncApButtons(); return; }
  if (k === 'u') { autopilot.ap.autoThrottle = !autopilot.ap.autoThrottle; autopilot.updateFma(); syncApButtons(); return; }
  if (k === 'n') { autopilot.cycleMode(state); syncApButtons(); return; }
  if (k === 'o') { autopilot.ap.eng1Ok = !autopilot.ap.eng1Ok; return; }
  if (k === 'v') { lookYaw = 0; lookPitch = 0; return; }
  if (k === 't') { state.trim = Math.max(-0.25, state.trim - 0.02); return; }
  if (k === 'y') { state.trim = Math.min(0.25, state.trim + 0.02); return; }
  if (k === '?' || e.key === '/') {
    const kb = $('kneeboard');
    if (kb) kb.open ? kb.close() : kb.showModal();
    return;
  }
  if (k === 'g') { state.gearDown = !state.gearDown; return; }
  if (k === 'k' || k === ']') { state.flaps = Math.min(FLAP_DETENTS.length - 1, state.flaps + 1); return; }
  if (k === '[') { state.flaps = Math.max(0, state.flaps - 1); return; }
  if (k === 'p') { state.parkingBrake = !state.parkingBrake; return; }
  if (k === 'x') { state.reverseThrust = !state.reverseThrust; return; }
  if (k === ' ') { state.spoiler = state.spoiler > 0.5 ? 0 : 1; return; }
  if (k === 'm') {
    const ids = Object.keys(WEATHER_PRESETS);
    weatherId = ids[(ids.indexOf(weatherId) + 1) % ids.length];
    const p = weather.applyPreset(weatherId);
    if ($('weather')) $('weather').value = weatherId;
    if ($('metar')) $('metar').textContent = p.metar;
    return;
  }
  keys.add(k);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// Touch buttons
for (const b of document.querySelectorAll('[data-key]')) {
  b.addEventListener('pointerdown', (e) => {
    b.setPointerCapture(e.pointerId);
    keys.add(b.dataset.key.toLowerCase());
  });
  const release = () => keys.delete(b.dataset.key.toLowerCase());
  b.addEventListener('pointerup', release);
  b.addEventListener('pointercancel', release);
  b.addEventListener('lostpointercapture', release);
}

// === Camera Placement ===
const camPos = new T.Vector3();
const camTarget = new T.Vector3();

function updateCamera() {
  const isInterior = currentView === 'cockpit' || currentView === 'pilot';
  // Hide exterior nose/airframe in interior views; hide interior cockpit in exterior views (ZERO nose clipping!)
  exteriorShell.visible = !isInterior;
  exteriorProcedural.visible = !isInterior && !b737Loaded;
  cockpit.root.visible = isInterior;
  if (pilot.seat) pilot.seat.visible = isInterior;

  aircraft.updateMatrixWorld(true);

  if (currentView === 'cockpit') {
    // Captain eye view with mouse-drag Free-Look + subtle tactile cabin vibration
    const vib = running ? computeCabinVibration(state, weather.getPreset()) : { dx: 0, dy: 0 };
    camPos.set(-0.14 + vib.dx, 0.92 + vib.dy, -15.10);
    camTarget.set(-0.14 + Math.sin(lookYaw) * 7.5, 0.24 + Math.sin(lookPitch) * 6.5, -15.10 - Math.cos(lookYaw) * 7.5);
    aircraft.localToWorld(camPos);
    aircraft.localToWorld(camTarget);
    camera.fov = 66;
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
  } else if (currentView === 'pilot') {
    // Hero close-up from First Officer side showing full GTAA Captain in uniform gripping the yoke!
    camPos.set(0.76, 0.72, -16.18);
    camTarget.set(-0.56, 0.40, -15.32);
    aircraft.localToWorld(camPos);
    aircraft.localToWorld(camTarget);
    camera.fov = 56;
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
  } else if (currentView === 'wing') {
    camPos.set(4.5, 0.85, -3.5);
    camTarget.set(16.0, 0.4, 5.2);
    aircraft.localToWorld(camPos);
    aircraft.localToWorld(camTarget);
    camera.fov = 56;
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
  } else if (currentView === 'tower') {
    camera.fov = 42;
    camera.position.set(175, 49, -740);
    camera.lookAt(state.x, state.y + AIRCRAFT.gearHeightM, state.z);
  } else {
    const back = Math.max(54, 42 / camera.aspect);
    camera.fov = 52;
    const offsets = {
      chase: [0, back * 0.28, back * 0.95],
      quarter: [back * 0.68, back * 0.28, -back * 0.62],
      side: [back * 0.92, back * 0.14, 0],
    };
    const [dx, dy, dz] = offsets[currentView] || offsets.chase;
    const sinH = Math.sin(state.heading);
    const cosH = Math.cos(state.heading);
    camera.position.set(
      state.x + dx * cosH + dz * sinH,
      Math.max(2, state.y + AIRCRAFT.gearHeightM + dy),
      state.z - dx * sinH + dz * cosH
    );
    camera.lookAt(state.x, state.y + AIRCRAFT.gearHeightM + 0.8, state.z - 8);
  }
  camera.updateProjectionMatrix();
}

// === Step Simulation (Keyboard + Browser Gamepad/HOTAS API + 120 Hz Fixed Timestep) ===
function readGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = pads.find((p) => p && p.connected);
  if (!gp) return null;
  const dead = (v) => (Math.abs(v) < 0.04 ? 0 : v);
  return {
    roll: dead(gp.axes[0] || 0),
    pitch: dead(-(gp.axes[1] || 0)),
    yaw: dead(gp.axes[2] || 0),
    brakes: gp.buttons[0]?.pressed ? 1.0 : 0.0,
  };
}

function gatherInput(dt) {
  const gp = readGamepad();
  const pitchIn = gp && Math.abs(gp.pitch) > 0
    ? gp.pitch
    : (Number(keys.has('arrowup') || keys.has('s')) - Number(keys.has('arrowdown') || keys.has('w')));
  const rollIn = gp && Math.abs(gp.roll) > 0
    ? gp.roll
    : (Number(keys.has('arrowright') || keys.has('d')) - Number(keys.has('arrowleft') || keys.has('a')));
  const yawIn = gp && Math.abs(gp.yaw) > 0
    ? gp.yaw
    : (Number(keys.has('e')) - Number(keys.has('q')));
  const thrIn = (Number(keys.has('r') || keys.has('=')) - Number(keys.has('f') || keys.has('-')));
  if (thrIn !== 0) {
    state.throttle = Math.max(0, Math.min(1, state.throttle + thrIn * 0.45 * dt));
    if (autopilot.ap.autoThrottle) {
      autopilot.ap.targetIasKt = Math.round(state.iasKt + thrIn * 20);
    }
  }
  // Autopilot servo yields smoothly whenever pilot moves stick manually
  if (pitchIn !== 0 || rollIn !== 0) {
    if (autopilot.ap.master) {
      autopilot.ap.master = false;
      autopilot.updateFma();
      syncApButtons();
    }
  }
  const apCmd = autopilot.computeControls(state, computeVSpeeds(state.massKg, state.flaps), dt);
  state.fmaText = autopilot.ap.fmaText;
  state.cgMacPct = autopilot.computeCgMacPct(state);
  const engYawOffset = (!autopilot.ap.eng1Ok && autopilot.ap.eng2Ok) ? -0.22 * state.n1
    : (autopilot.ap.eng1Ok && !autopilot.ap.eng2Ok) ? 0.22 * state.n1 : 0;

  return {
    elevator: T.MathUtils.damp(state.elevator, apCmd ? apCmd.elevator : pitchIn * 0.85, 7, dt),
    aileron: T.MathUtils.damp(state.aileron, apCmd ? apCmd.aileron : rollIn * 0.85, 8, dt),
    rudder: T.MathUtils.damp(state.rudder, (apCmd ? apCmd.rudder : yawIn * 0.9) + engYawOffset, 8, dt),
    brakes: keys.has('b') || (gp && gp.brakes) ? 1.0 : 0.0,
  };
}

function updateSceneObjects(dt) {
  const p = weather.getPreset();
  // Position & orient aircraft with live oleo gear strut compression (YXZ: heading -> pitch -> roll)
  aircraft.position.set(state.x, state.y + AIRCRAFT.gearHeightM - (state.gearCompressionM || 0), state.z);
  aircraft.rotation.order = 'YXZ';
  aircraft.rotation.set(state.pitch, -state.heading, -state.roll);

  // Retract/extend landing gear
  landingGear.scale.y = Math.max(0.01, state.gearPos);
  landingGear.visible = state.gearPos > 0.08;

  // Aircraft strobes & landing lights
  strobeMat.color.setHex(Math.sin(state.time * 9) > 0.82 ? 0xffffff : 0x333333);
  landingBeam.intensity = state.gearDown && (p.nightFactor > 0.2 || p.fogDensity > 0.0008) ? 6.5 : 0;

  const vSpeeds = computeVSpeeds(state.massKg, state.flaps);
  cockpit.update(state, vSpeeds, p, !running && state.time === 0);
  pilot.update(state);
  env.update(dt, state, p, weather.sunDirection);
  vfx.update(dt, state, p);
  updateCamera();
  weather.update(dt, camera.position, state.windX, state.windZ);

  // Project live sun direction into screen space for Volumetric God Rays
  sunProj.copy(camera.position).addScaledVector(weather.sunDirection, 4000).project(camera);
  fxPass.uniforms.uTime.value = state.time;
  fxPass.uniforms.uSunScreen.value.set(sunProj.x * 0.5 + 0.5, sunProj.y * 0.5 + 0.5);
  fxPass.uniforms.uSunVisible.value = sunProj.z > 0 && sunProj.z < 1 && p.nightFactor < 0.7 ? 1.0 : 0.0;
  fxPass.uniforms.uRayStrength.value = p.rainIntensity > 0 ? 0.03 : 0.10;
  fxPass.uniforms.uRayColor.value.setHex(p.sunColor);
}

function updateHUD() {
  const s = state;
  const hdg = Math.round((((s.heading * RAD) % 360) + 360) % 360) % 360;
  if ($('hud-ias')) $('hud-ias').textContent = `${Math.round(s.iasKt)} KT`;
  if ($('hud-alt')) $('hud-alt').textContent = `${Math.round(s.y * M_TO_FT)} FT`;
  if ($('hud-vs')) $('hud-vs').textContent = `${Math.round(s.vsFpm)} FPM`;
  if ($('hud-hdg')) $('hud-hdg').textContent = `${hdg.toString().padStart(3, '0')}°`;
  if ($('hud-thr')) $('hud-thr').textContent = `${Math.round(s.n1 * 100)}%`;
  if ($('hud-flap')) $('hud-flap').textContent = FLAP_DETENTS[s.flaps].label;
  if ($('hud-gear')) $('hud-gear').textContent = s.gearPos > 0.98 ? 'DN' : s.gearPos < 0.02 ? 'UP' : 'TRN';
  if ($('hud-aoa')) $('hud-aoa').textContent = `${s.aoaDeg.toFixed(1)}°`;
  if ($('hud-ld')) $('hud-ld').textContent = `${s.ldRatio.toFixed(1)}`;
  if ($('hud-g')) $('hud-g').textContent = `${s.loadFactorG.toFixed(2)}G`;

  if (hudCtx) {
    const showHud = hudEnabled && currentView === 'cockpit';
    drawCockpitHUD(hudCtx, innerWidth, innerHeight, s, computeVSpeeds(s.massKg, s.flaps), showHud, camera);
  }

  const alertEl = $('hud-alert');
  if (alertEl) {
    const msg = s.pullUpWarning ? 'PULL UP'
      : s.stalled ? 'STALL'
      : s.stallWarning ? 'STALL WARN'
      : s.sinkRateWarning ? 'SINK RATE'
      : s.overspeed ? 'OVERSPEED'
      : s.bankWarning ? 'BANK ANGLE'
      : s.gearWarning ? 'GEAR'
      : '';
    alertEl.textContent = msg;
    alertEl.hidden = !msg;
  }
}

const PHYSICS_DT = 1 / 120; // Fixed 120 Hz aerodynamics timestep decoupled from render rate
let physicsAccum = 0;
let lastTime = performance.now();
function stepSimulation(dt) {
  physicsAccum = Math.min(0.1, physicsAccum + dt);
  while (physicsAccum >= PHYSICS_DT) {
    const input = gatherInput(PHYSICS_DT);
    stepFlightPhysics(state, input, weather.getPreset(), PHYSICS_DT);
    physicsAccum -= PHYSICS_DT;
    if (state.touchdown || state.crashed) { physicsAccum = 0; break; }
  }
  if (state.touchdown) {
    const td = state.touchdown;
    showMenu(
      `${td.quality} · ${td.score}/100`,
      `Touchdown at ${td.vsFpm} fpm, ${td.iasKt} kt IAS, ${td.distancePastThresholdM} m past threshold, ${td.centerOffsetM} m off centerline, ${td.bankDeg}° bank.`,
      'Fly Again'
    );
  } else if (state.crashed) {
    showMenu('Landing Failed', state.crashed, 'Try Again');
  }
}

function animate(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  if (running) stepSimulation(dt);
  updateSceneObjects(dt);
  updateAudio(state);
  updateHUD();
  composer.render();
  requestAnimationFrame(animate);
}

// === Deterministic test & inspection hooks ===
window.render_game_to_text = () =>
  JSON.stringify({
    mode: state.phase,
    running,
    view: currentView,
    weather: weatherId,
    pilotLoaded: pilot.loaded,
    rustWasmActive: isRustWasmActive(),
    surface: state.surface,
    position: { x: +state.x.toFixed(1), yAglM: +state.y.toFixed(1), z: +state.z.toFixed(1) },
    airspeedKt: +state.iasKt.toFixed(1),
    vsFpm: Math.round(state.vsFpm),
    pitchDeg: +(state.pitch * RAD).toFixed(1),
    rollDeg: +(state.roll * RAD).toFixed(1),
    aoaDeg: +state.aoaDeg.toFixed(1),
    CL: +state.CL.toFixed(3),
    CD: +state.CD.toFixed(3),
    n1Pct: Math.round(state.n1 * 100),
    gearDown: state.gearDown,
    flaps: FLAP_DETENTS[state.flaps].label,
    onGround: state.onGround,
    touchdown: state.touchdown,
    crashed: state.crashed,
  });

window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i++) stepSimulation(1 / 60);
  updateSceneObjects(1 / 60);
  updateHUD();
  composer.render();
};

// Initial startup
if ($('metar')) $('metar').textContent = weather.getPreset().metar;
updateSceneObjects(0);
updateHUD();
showMenu(
  'Flight Simulator · FWKI',
  'Pilot: GTAA Captain in full uniform with live yoke & rudder IK. Real NASA 1976 Standard Atmosphere & 6-DOF lift/drag/stall/ground-effect physics across 6 weather presets.',
  'Start Flight'
);
requestAnimationFrame(animate);
