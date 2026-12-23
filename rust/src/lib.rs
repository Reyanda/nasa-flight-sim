//! NASA Flight Simulator — Pure Rust / WASM Core Engine
//! Zero external dependencies, zero Python. Compiles cleanly to wasm32-unknown-unknown.

pub mod app;
pub mod atmosphere;
pub mod physics;
pub mod render;
pub mod systems;
pub mod unreal_pipeline;
pub mod weather;

use atmosphere::isa_atmosphere;
use physics::{compute_cd, compute_cl, compute_v_speeds, FlightPhase, FlightState};
use std::sync::Mutex;
use weather::WeatherConditions;

// Global simulation handle for direct C-ABI WASM stepping
static SIM: Mutex<Option<FlightState>> = Mutex::new(None);

#[no_mangle]
pub extern "C" fn sim_reset(phase: u32) {
    let p = if phase == 1 { FlightPhase::Takeoff } else { FlightPhase::Approach };
    if let Ok(mut guard) = SIM.lock() {
        *guard = Some(FlightState::new(p));
    }
}

#[no_mangle]
pub extern "C" fn sim_step(
    elevator: f64,
    aileron: f64,
    rudder: f64,
    brakes: f64,
    weather_id: u32,
    dt: f64,
) {
    let weather = WeatherConditions::preset(WeatherConditions::from_u32(weather_id));
    let input = physics::ControlInput { elevator, aileron, rudder, brakes };
    if let Ok(mut guard) = SIM.lock() {
        let state = guard.get_or_insert_with(|| FlightState::new(FlightPhase::Approach));
        physics::step_flight_physics(state, input, &weather, dt);
    }
}

#[no_mangle]
pub extern "C" fn sim_get_x() -> f64 {
    SIM.lock().ok().and_then(|g| g.map(|s| s.x)).unwrap_or(0.0)
}
#[no_mangle]
pub extern "C" fn sim_get_y() -> f64 {
    SIM.lock().ok().and_then(|g| g.map(|s| s.y)).unwrap_or(0.0)
}
#[no_mangle]
pub extern "C" fn sim_get_z() -> f64 {
    SIM.lock().ok().and_then(|g| g.map(|s| s.z)).unwrap_or(0.0)
}
#[no_mangle]
pub extern "C" fn sim_get_ias_kt() -> f64 {
    SIM.lock().ok().and_then(|g| g.map(|s| s.ias_kt)).unwrap_or(0.0)
}
#[no_mangle]
pub extern "C" fn sim_get_vs_fpm() -> f64 {
    SIM.lock().ok().and_then(|g| g.map(|s| s.vs_fpm)).unwrap_or(0.0)
}

#[no_mangle]
pub extern "C" fn wasm_isa_density(altitude_m: f64, temp_offset_c: f64) -> f64 {
    isa_atmosphere(altitude_m, temp_offset_c).density
}

#[no_mangle]
pub extern "C" fn wasm_isa_temp_c(altitude_m: f64, temp_offset_c: f64) -> f64 {
    isa_atmosphere(altitude_m, temp_offset_c).temp_c
}

#[no_mangle]
pub extern "C" fn wasm_compute_cl(alpha_rad: f64, flap_index: u32, agl_m: f64) -> f64 {
    compute_cl(alpha_rad, flap_index, agl_m).cl
}

#[no_mangle]
pub extern "C" fn wasm_compute_cd(
    cl: f64,
    flap_index: u32,
    gear_down: u32,
    spoiler: f64,
    mach: f64,
    agl_m: f64,
) -> f64 {
    compute_cd(cl, flap_index, gear_down != 0, spoiler, mach, agl_m).cd
}

#[no_mangle]
pub extern "C" fn wasm_v_ref_kt(mass_kg: f64, flap_index: u32) -> f64 {
    compute_v_speeds(mass_kg, flap_index).v_ref
}

#[no_mangle]
pub extern "C" fn wasm_clamp_coord(val: f64) -> f64 {
    if !val.is_finite() { 0.0 } else { val.clamp(-18000.0, 18000.0) }
}

#[no_mangle]
pub extern "C" fn wasm_cascade_split(near: f32, far: f32, lambda: f32, index: u32) -> f32 {
    let splits = unreal_pipeline::compute_cascade_splits(near, far, lambda);
    splits[(index.min(3)) as usize]
}

#[no_mangle]
pub extern "C" fn wasm_ev100_from_luminance(avg_luminance: f32) -> f32 {
    unreal_pipeline::AutoExposureState::luminance_to_ev100(avg_luminance)
}

#[no_mangle]
pub extern "C" fn wasm_ev100_to_exposure(ev100: f32) -> f32 {
    unreal_pipeline::AutoExposureState::ev100_to_exposure(ev100)
}

#[no_mangle]
pub extern "C" fn wasm_cloud_coverage(weather_id: u32) -> f32 {
    unreal_pipeline::cloud_uniforms_for_weather(weather_id, 0.0).sun_color[3]
}

#[no_mangle]
pub extern "C" fn wasm_cg_mac_pct(fuel_kg: f64, payload_kg: f64, empty_mass_kg: f64) -> f64 {
    systems::compute_cg_mac_pct(fuel_kg, payload_kg, empty_mass_kg)
}

#[no_mangle]
pub extern "C" fn wasm_engine_out_yaw(eng1_ok: u32, eng2_ok: u32, thrust_n: f64, lever_arm_m: f64) -> f64 {
    systems::compute_engine_out_yaw_moment(eng1_ok != 0, eng2_ok != 0, thrust_n, lever_arm_m)
}

#[no_mangle]
pub extern "C" fn wasm_ap_roll_cmd(target_hdg_rad: f64, current_hdg_rad: f64, current_roll_rad: f64) -> f64 {
    systems::compute_ap_roll_cmd(target_hdg_rad, current_hdg_rad, current_roll_rad)
}

#[no_mangle]
pub extern "C" fn wasm_ap_pitch_cmd(target_vs_fpm: f64, current_vs_fpm: f64, current_pitch_rad: f64) -> f64 {
    systems::compute_ap_pitch_cmd(target_vs_fpm, current_vs_fpm, current_pitch_rad)
}

#[no_mangle]
pub extern "C" fn wasm_at_throttle(target_ias_kt: f64, current_ias_kt: f64, current_throttle: f64) -> f64 {
    systems::compute_at_throttle(target_ias_kt, current_ias_kt, current_throttle)
}
