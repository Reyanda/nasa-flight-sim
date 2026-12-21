//! Complete NASA 6-DOF Flight Dynamics Engine (Pure Rust, zero external deps)

use crate::atmosphere::{isa_atmosphere, G0, RHO0};
use crate::weather::WeatherConditions;

pub const DEG: f64 = std::f64::consts::PI / 180.0;
pub const RAD: f64 = 180.0 / std::f64::consts::PI;
pub const MPS_TO_KT: f64 = 1.94384449;
pub const M_TO_FT: f64 = 3.2808399;
pub const MPS_TO_FPM: f64 = 196.850394;

// Aircraft parameters (mid-size twin-jet airliner matching FWKI geometry)
pub const EMPTY_MASS: f64 = 41400.0;
pub const PAYLOAD_MASS: f64 = 12000.0;
pub const WING_AREA: f64 = 125.0;
pub const WINGSPAN: f64 = 35.8;
pub const ASPECT_RATIO: f64 = 10.25;
pub const OSWALD_E: f64 = 0.81;
pub const MAX_THRUST_SL: f64 = 2.0 * 118000.0;
pub const FUEL_BURN_TSFC: f64 = 0.000017;
pub const CL0: f64 = 0.24;
pub const CL_ALPHA: f64 = 5.15;
pub const ALPHA_CRIT_CLEAN_DEG: f64 = 14.5;
pub const CD0: f64 = 0.021;
pub const CD_GEAR: f64 = 0.018;
pub const CD_SPOILER: f64 = 0.055;
pub const M_CRIT: f64 = 0.74;
pub const MAX_BANK_ALERT_DEG: f64 = 35.0;
pub const V_MO_KT: f64 = 340.0;
pub const RUNWAY_ELEV_M: f64 = 1230.0;
pub const RUNWAY_LENGTH_M: f64 = 3540.0;
pub const RUNWAY_WIDTH_M: f64 = 45.0;
pub const GLIDE_SLOPE_DEG: f64 = 3.0;
pub const AIM_POINT_Z: f64 = -300.0;

#[repr(u32)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FlightPhase {
    Approach = 0,
    Takeoff = 1,
}

#[repr(u32)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SurfaceType {
    Air = 0,
    Asphalt = 1,
    WetAsphalt = 2,
    Grass = 3,
}

#[repr(u32)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EndState {
    Flying = 0,
    TouchdownOk = 1,
    CrashBelly = 2,
    CrashUndershoot = 3,
    CrashOvershoot = 4,
    CrashOffLateral = 5,
    CrashWingStrike = 6,
    CrashHardLanding = 7,
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct ControlInput {
    pub elevator: f64,
    pub aileron: f64,
    pub rudder: f64,
    pub brakes: f64,
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct VSpeeds {
    pub v_s0: f64,
    pub v_s1: f64,
    pub v1: f64,
    pub v_r: f64,
    pub v2: f64,
    pub v_ref: f64,
    pub v_mo: f64,
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct LiftResult {
    pub cl: f64,
    pub stalled: bool,
    pub stall_ratio: f64,
    pub cl_max: f64,
    pub alpha_crit_deg: f64,
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct DragResult {
    pub cd: f64,
    pub cd_i: f64,
    pub cd_wave: f64,
    pub ge_factor: f64,
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct FlightState {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub vx: f64,
    pub vy: f64,
    pub vz: f64,
    pub pitch: f64,
    pub roll: f64,
    pub heading: f64,
    pub pitch_rate: f64,
    pub roll_rate: f64,
    pub yaw_rate: f64,
    pub elevator: f64,
    pub aileron: f64,
    pub rudder: f64,
    pub throttle: f64,
    pub n1: f64,
    pub trim: f64,
    pub flaps: u32,
    pub gear_down: bool,
    pub gear_pos: f64,
    pub spoiler: f64,
    pub brakes: f64,
    pub reverse_thrust: bool,
    pub parking_brake: bool,
    pub fuel_kg: f64,
    pub mass_kg: f64,
    pub tas_mps: f64,
    pub ias_kt: f64,
    pub gs_kt: f64,
    pub mach: f64,
    pub aoa_deg: f64,
    pub sideslip_deg: f64,
    pub load_factor_g: f64,
    pub vs_fpm: f64,
    pub cl: f64,
    pub cd: f64,
    pub ld_ratio: f64,
    pub altitude_msl_ft: f64,
    pub density: f64,
    pub wind_x: f64,
    pub wind_z: f64,
    pub on_ground: bool,
    pub stalled: bool,
    pub stall_warning: bool,
    pub overspeed: bool,
    pub bank_warning: bool,
    pub pull_up_warning: bool,
    pub tailstrike_warning: bool,
    pub gear_warning: bool,
    pub ils_loc_dev: f64,
    pub ils_gs_dev: f64,
    pub dist_to_threshold_m: f64,
    pub gear_compression_m: f64,
    pub phase: FlightPhase,
    pub surface: SurfaceType,
    pub end_state: EndState,
    pub touchdown_score: i32,
    pub touchdown_vs_fpm: i32,
    pub time: f64,
}

pub fn flap_params(flap_index: u32) -> (f64, f64, f64) {
    match flap_index {
        0 => (0.0, 0.0, 0.0),
        1 => (0.34, 0.012, 0.8),
        2 => (0.62, 0.028, 1.4),
        _ => (0.88, 0.048, 1.8),
    }
}

pub fn v_fe_kt(flap_index: u32) -> f64 {
    match flap_index {
        0 => 340.0,
        1 => 250.0,
        2 => 215.0,
        _ => 185.0,
    }
}

pub fn compute_cl(alpha_rad: f64, flap_index: u32, agl_m: f64) -> LiftResult {
    let (d_cl, _, d_alpha_crit) = flap_params(flap_index);
    let alpha_deg = alpha_rad * RAD;
    let alpha_crit = ALPHA_CRIT_CLEAN_DEG + d_alpha_crit;
    let alpha_crit_rad = alpha_crit * DEG;
    let h_over_b = (agl_m / WINGSPAN).max(0.05);
    let ge_boost = if agl_m < WINGSPAN {
        1.0 + 0.14 * (-3.2 * h_over_b).exp()
    } else {
        1.0
    };
    let cl_max = (CL0 + CL_ALPHA * alpha_crit_rad + d_cl) * ge_boost;
    if alpha_deg.abs() <= alpha_crit {
        LiftResult {
            cl: (CL0 + CL_ALPHA * alpha_rad + d_cl) * ge_boost,
            stalled: false,
            stall_ratio: (alpha_deg / alpha_crit).max(0.0),
            cl_max,
            alpha_crit_deg: alpha_crit,
        }
    } else {
        let sign = if alpha_deg >= 0.0 { 1.0 } else { -1.0 };
        let excess = alpha_deg.abs() - alpha_crit;
        let decay = (-excess / 14.0).exp();
        let deep_stall = sign * (0.48 + 0.35 * (2.0 * alpha_rad).sin());
        let peak = if sign > 0.0 { cl_max } else { -cl_max * 0.65 };
        LiftResult {
            cl: peak * decay + deep_stall * (1.0 - decay),
            stalled: alpha_deg > alpha_crit,
            stall_ratio: (alpha_deg / alpha_crit).min(1.6),
            cl_max,
            alpha_crit_deg: alpha_crit,
        }
    }
}

pub fn compute_cd(cl: f64, flap_index: u32, gear_down: bool, spoiler: f64, mach: f64, agl_m: f64) -> DragResult {
    let (_, d_cd, _) = flap_params(flap_index);
    let h_over_b = (agl_m / WINGSPAN).max(0.06);
    let ge_factor = if agl_m < WINGSPAN {
        let t = (16.0 * h_over_b).powi(2);
        t / (1.0 + t)
    } else {
        1.0
    };
    let k = 1.0 / (std::f64::consts::PI * OSWALD_E * ASPECT_RATIO);
    let cd_i = k * cl * cl * ge_factor;
    let cd_wave = if mach > M_CRIT { 20.0 * (mach - M_CRIT).powi(4) } else { 0.0 };
    DragResult {
        cd: CD0 + cd_i + d_cd + (if gear_down { CD_GEAR } else { 0.0 }) + spoiler * CD_SPOILER + cd_wave,
        cd_i,
        cd_wave,
        ge_factor,
    }
}

pub fn compute_v_speeds(mass_kg: f64, flap_index: u32) -> VSpeeds {
    let w_scale = (mass_kg / 62900.0).sqrt();
    let v_ref_base = if flap_index >= 3 {
        128.0
    } else if flap_index == 2 {
        134.0
    } else {
        144.0
    };
    VSpeeds {
        v_s0: (108.0 * w_scale).round(),
        v_s1: (122.0 * w_scale).round(),
        v1: (132.0 * w_scale).round(),
        v_r: (138.0 * w_scale).round(),
        v2: (146.0 * w_scale).round(),
        v_ref: (v_ref_base * w_scale).round(),
        v_mo: V_MO_KT,
    }
}

impl FlightState {
    pub fn new(phase: FlightPhase) -> Self {
        let fuel_kg = 9500.0;
        let mass_kg = EMPTY_MASS + PAYLOAD_MASS + fuel_kg;
        match phase {
            FlightPhase::Takeoff => Self {
                x: 0.0, y: 0.0, z: -120.0,
                vx: 0.0, vy: 0.0, vz: 0.0,
                pitch: 0.0, roll: 0.0, heading: 0.0,
                pitch_rate: 0.0, roll_rate: 0.0, yaw_rate: 0.0,
                elevator: 0.0, aileron: 0.0, rudder: 0.0,
                throttle: 0.0, n1: 0.20, trim: 0.0,
                flaps: 1, gear_down: true, gear_pos: 1.0,
                spoiler: 0.0, brakes: 0.0, reverse_thrust: false, parking_brake: false,
                fuel_kg, mass_kg,
                tas_mps: 0.0, ias_kt: 0.0, gs_kt: 0.0, mach: 0.0,
                aoa_deg: 0.0, sideslip_deg: 0.0, load_factor_g: 1.0, vs_fpm: 0.0,
                cl: 0.0, cd: 0.0, ld_ratio: 0.0,
                altitude_msl_ft: RUNWAY_ELEV_M * M_TO_FT, density: RHO0,
                wind_x: 0.0, wind_z: 0.0,
                on_ground: true, stalled: false, stall_warning: false,
                overspeed: false, bank_warning: false, pull_up_warning: false,
                tailstrike_warning: false, gear_warning: false,
                ils_loc_dev: 0.0, ils_gs_dev: 0.0, dist_to_threshold_m: -120.0,
                gear_compression_m: 0.22,
                phase, surface: SurfaceType::Asphalt, end_state: EndState::Flying,
                touchdown_score: 0, touchdown_vs_fpm: 0, time: 0.0,
            },
            FlightPhase::Approach => {
                let z = 2100.0;
                let dist_to_aim = z - AIM_POINT_Z;
                let y = (GLIDE_SLOPE_DEG * DEG).tan() * dist_to_aim;
                let spd = 74.5;
                Self {
                    x: 0.0, y, z,
                    vx: 0.0,
                    vy: -spd * (GLIDE_SLOPE_DEG * DEG).sin(),
                    vz: -spd * (GLIDE_SLOPE_DEG * DEG).cos(),
                    pitch: 4.1 * DEG, roll: 0.0, heading: 0.0,
                    pitch_rate: 0.0, roll_rate: 0.0, yaw_rate: 0.0,
                    elevator: 0.0, aileron: 0.0, rudder: 0.0,
                    throttle: 0.39, n1: 0.39, trim: 0.0,
                    flaps: 2, gear_down: true, gear_pos: 1.0,
                    spoiler: 0.0, brakes: 0.0, reverse_thrust: false, parking_brake: false,
                    fuel_kg, mass_kg,
                    tas_mps: spd, ias_kt: 135.6, gs_kt: 135.6, mach: 0.22,
                    aoa_deg: 7.1, sideslip_deg: 0.0, load_factor_g: 1.0, vs_fpm: -770.0,
                    cl: 0.0, cd: 0.0, ld_ratio: 0.0,
                    altitude_msl_ft: (RUNWAY_ELEV_M + y) * M_TO_FT, density: RHO0,
                    wind_x: 0.0, wind_z: 0.0,
                    on_ground: false, stalled: false, stall_warning: false,
                    overspeed: false, bank_warning: false, pull_up_warning: false,
                    tailstrike_warning: false, gear_warning: false,
                    ils_loc_dev: 0.0, ils_gs_dev: 0.0, dist_to_threshold_m: z,
                    gear_compression_m: 0.0,
                    phase, surface: SurfaceType::Air, end_state: EndState::Flying,
                    touchdown_score: 0, touchdown_vs_fpm: 0, time: 0.0,
                }
            }
        }
    }
}

pub fn step_flight_physics(s: &mut FlightState, input: ControlInput, weather: &WeatherConditions, dt: f64) {
    if s.end_state != EndState::Flying {
        return;
    }
    let h = dt.clamp(0.001, 0.05);
    s.time += h;

    s.elevator = input.elevator;
    s.aileron = input.aileron;
    s.rudder = input.rudder;
    s.brakes = input.brakes;

    // Gear transit
    let gear_target = if s.gear_down { 1.0 } else { 0.0 };
    let dg = gear_target - s.gear_pos;
    s.gear_pos += dg.signum() * dg.abs().min(h / 5.5);

    // Turbine spool lag
    let n1_target = if s.reverse_thrust && s.on_ground {
        s.throttle.max(0.55)
    } else {
        s.throttle.max(0.20)
    };
    let spool_tau = if n1_target > s.n1 { 1.8 } else { 2.3 };
    s.n1 += (n1_target - s.n1) * (1.0 - (-h / spool_tau).exp());

    // ISA atmosphere
    let atm = isa_atmosphere(RUNWAY_ELEV_M + s.y, weather.temp_offset_c);
    s.altitude_msl_ft = atm.altitude_m * M_TO_FT;
    s.density = atm.density;

    // Gusts & turbulence
    let t = s.time;
    let gx = weather.gust_amp * (0.55 * (t * 0.7).sin() + 0.30 * (t * 1.9 + 1.1).sin() + 0.15 * (t * 3.7).cos());
    let gz = weather.gust_amp * 0.6 * (0.5 * (t * 0.6).cos() + 0.5 * (t * 1.5).sin());
    s.wind_x = weather.wind_x + gx;
    s.wind_z = weather.wind_z + gz;
    let turb_y = if s.on_ground {
        0.0
    } else {
        weather.turbulence * (0.6 * (t * 2.3).sin() + 0.4 * (t * 5.1).cos())
    };

    let vax = s.vx - s.wind_x;
    let vay = s.vy - turb_y;
    let vaz = s.vz - s.wind_z;
    let tas = (vax * vax + vay * vay + vaz * vaz).sqrt().max(0.1);
    s.tas_mps = tas;
    s.mach = tas / atm.speed_of_sound;
    let ias_mps = tas * atm.sigma.sqrt();
    s.ias_kt = ias_mps * MPS_TO_KT;
    s.gs_kt = (s.vx * s.vx + s.vz * s.vz).sqrt() * MPS_TO_KT;

    let sin_h = s.heading.sin();
    let cos_h = s.heading.cos();
    let fwd_horiz = (-vax * sin_h - vaz * cos_h).max(0.5);
    let side_air = vax * cos_h - vaz * sin_h;

    let gamma = vay.atan2(fwd_horiz);
    let alpha_rad = if s.on_ground { s.pitch.max(0.0) } else { s.pitch - gamma };
    s.aoa_deg = alpha_rad * RAD;
    s.sideslip_deg = side_air.atan2(tas.max(2.0)) * RAD;

    let q = 0.5 * atm.density * tas * tas;
    let lift_res = compute_cl(alpha_rad, s.flaps, s.y);
    let drag_res = compute_cd(lift_res.cl, s.flaps, s.gear_pos > 0.5, s.spoiler, s.mach, s.y);
    s.cl = lift_res.cl;
    s.cd = drag_res.cd;
    s.ld_ratio = if drag_res.cd > 0.001 { (lift_res.cl / drag_res.cd).abs() } else { 0.0 };

    let lift_n = q * WING_AREA * lift_res.cl;
    let drag_n = q * WING_AREA * drag_res.cd;

    let thrust_avail = MAX_THRUST_SL * atm.sigma.powf(0.7);
    let thrust_mag = if s.reverse_thrust && s.on_ground {
        -0.45 * thrust_avail * s.n1.max(0.2)
    } else {
        thrust_avail * s.n1.max(0.0).powf(1.15)
    };

    s.fuel_kg = (s.fuel_kg - thrust_mag.abs() * FUEL_BURN_TSFC * h).max(0.0);
    s.mass_kg = EMPTY_MASS + PAYLOAD_MASS + s.fuel_kg;
    let weight_n = s.mass_kg * G0;
    s.load_factor_g = if s.on_ground {
        1.0
    } else {
        ((lift_n * s.roll.cos()) / weight_n).clamp(-2.0, 3.8)
    };

    let dyn_auth = (s.ias_kt / 100.0).powf(1.4).min(1.0);
    let roll_target = s.aileron * 0.52 * dyn_auth - s.roll * 0.36;
    s.roll_rate += (roll_target - s.roll_rate) * (1.0 - (-6.5 * h).exp());
    if !s.on_ground && weather.turbulence > 0.0 {
        s.roll_rate += (t * 3.7).sin() * weather.turbulence * 0.03 * h;
    }

    let stall_nose_down = if lift_res.stalled { -0.28 } else { 0.0 };
    let trim_pitch = if s.on_ground {
        0.0
    } else if s.phase == FlightPhase::Approach {
        0.072
    } else {
        0.055
    };
    let turn_bp = if !s.on_ground { (s.roll.sin().abs() * 0.05).min(0.06) } else { 0.0 };
    let ground_pitch_scale = if s.on_ground {
        if s.ias_kt > 115.0 { 0.72 } else { 0.0 }
    } else {
        1.0
    };
    let desired_pr = (s.elevator + s.trim) * 0.24 * dyn_auth * ground_pitch_scale
        + stall_nose_down
        + 0.55 * (trim_pitch + turn_bp - s.pitch)
        - 1.15 * s.pitch_rate;
    s.pitch_rate += desired_pr * (1.0 - (-5.0 * h).exp());

    if !s.on_ground {
        s.roll = (s.roll + s.roll_rate * h).clamp(-0.92, 0.92);
        s.pitch = (s.pitch + s.pitch_rate * h).clamp(-0.35, 0.32);
        let coord_yaw = (G0 * s.roll.tan()) / tas.max(35.0);
        s.yaw_rate = coord_yaw + s.rudder * 0.16 * dyn_auth;
        s.heading += s.yaw_rate * h;
    } else {
        s.roll *= (-8.0 * h).exp();
        s.roll_rate = 0.0;
        let max_gp = if s.ias_kt > 115.0 { 0.24 } else { 0.0 };
        s.pitch = (s.pitch + s.pitch_rate * h).clamp(0.0, max_gp);
        if s.elevator <= 0.02 && s.ias_kt < 130.0 {
            s.pitch *= (-5.0 * h).exp();
        }
        let steer_rate = (s.rudder * 0.38 + s.aileron * 0.22)
            * (s.gs_kt / 20.0).min(1.0)
            * (1.0 - 0.55 * (s.gs_kt / 130.0).min(1.0));
        s.heading += steer_rate * h;
    }

    let sin_h2 = s.heading.sin();
    let cos_h2 = s.heading.cos();
    let fx = sin_h2 * s.pitch.cos();
    let fy = s.pitch.sin();
    let fz = -cos_h2 * s.pitch.cos();

    let (ux, uy, uz) = (vax / tas, vay / tas, vaz / tas);
    let (cos_r, sin_r) = (s.roll.cos(), s.roll.sin());
    let (lx, ly, lz) = (cos_h2 * sin_r, cos_r, sin_h2 * sin_r);

    let mut force_x = thrust_mag * fx - drag_n * ux + lift_n * lx;
    let mut force_y = thrust_mag * fy - drag_n * uy + lift_n * ly - weight_n;
    let mut force_z = thrust_mag * fz - drag_n * uz + lift_n * lz;

    if s.on_ground {
        let mu_roll = if weather.wet_runway { 0.028 } else { 0.022 };
        let mu_brake = if weather.wet_runway { 0.26 } else { 0.52 };
        let on_rwy = s.x.abs() <= RUNWAY_WIDTH_M / 2.0 + 2.0 && s.z <= 20.0 && s.z >= -RUNWAY_LENGTH_M - 20.0;
        s.surface = if on_rwy {
            if weather.wet_runway { SurfaceType::WetAsphalt } else { SurfaceType::Asphalt }
        } else {
            SurfaceType::Grass
        };
        let mu_extra = if on_rwy { 0.0 } else { 0.12 };
        let normal_force = (weight_n - lift_n * cos_r).max(0.0);
        let target_comp = ((normal_force / weight_n) * 0.22).min(0.35);
        s.gear_compression_m += (target_comp - s.gear_compression_m) * (1.0 - (-14.0 * h).exp());
        let speed_h = (s.vx * s.vx + s.vz * s.vz).sqrt();
        if speed_h > 0.2 {
            let brake_val = if s.parking_brake { 1.0 } else { s.brakes };
            let fric = normal_force * (mu_roll + mu_extra + brake_val * mu_brake);
            force_x -= (s.vx / speed_h) * fric;
            force_z -= (s.vz / speed_h) * fric;
        } else if thrust_mag.abs() < weight_n * 0.05 && (s.parking_brake || s.brakes > 0.2) {
            s.vx = 0.0; s.vz = 0.0; force_x = 0.0; force_z = 0.0;
        }
        if lift_n * cos_r > weight_n * 1.02 && s.pitch > 0.045 && s.ias_kt > 115.0 {
            s.on_ground = false;
            s.surface = SurfaceType::Air;
            s.gear_compression_m = 0.0;
            force_y = force_y.max(12000.0);
            s.reverse_thrust = false;
        } else {
            force_y = 0.0;
        }
    } else {
        s.surface = SurfaceType::Air;
        s.gear_compression_m *= (-10.0 * h).exp();
    }

    // Anti-explosion clamps
    s.pitch_rate = s.pitch_rate.clamp(-1.2, 1.2);
    s.roll_rate = s.roll_rate.clamp(-1.8, 1.8);
    s.yaw_rate = s.yaw_rate.clamp(-1.2, 1.2);

    s.vx += (force_x / s.mass_kg) * h;
    s.vy += (force_y / s.mass_kg) * h;
    s.vz += (force_z / s.mass_kg) * h;
    let v_mag = (s.vx * s.vx + s.vy * s.vy + s.vz * s.vz).sqrt();
    if v_mag > 320.0 {
        let k = 320.0 / v_mag;
        s.vx *= k; s.vy *= k; s.vz *= k;
    }
    s.x += s.vx * h;
    s.y += s.vy * h;
    s.z += s.vz * h;

    // NaN / kill-plane / world bounds failsafe
    if !s.x.is_finite() || !s.y.is_finite() || !s.z.is_finite() {
        s.x = 0.0; s.y = 120.0; s.z = 1200.0; s.vx = 0.0; s.vy = -3.8; s.vz = -72.0;
    }
    s.x = s.x.clamp(-18000.0, 18000.0);
    s.z = s.z.clamp(-18000.0, 18000.0);
    s.y = s.y.min(15000.0);
    if s.y < -5.0 { s.y = 0.0; s.vy = 0.0; s.on_ground = true; }
    if s.on_ground { s.y = 0.0; s.vy = 0.0; }

    s.vs_fpm = s.vy * MPS_TO_FPM;
    s.dist_to_threshold_m = s.z.max(-4000.0);
    let loc_deg = s.x.atan2((s.z - AIM_POINT_Z).max(120.0)) * RAD;
    s.ils_loc_dev = (loc_deg / 2.5).clamp(-1.2, 1.2);
    let gs_deg = s.y.max(0.0).atan2((s.z - AIM_POINT_Z).max(120.0)) * RAD;
    s.ils_gs_dev = ((gs_deg - GLIDE_SLOPE_DEG) / 0.7).clamp(-1.2, 1.2);

    s.stalled = !s.on_ground && lift_res.stalled;
    s.stall_warning = !s.on_ground && lift_res.stall_ratio > 0.82 && s.ias_kt > 40.0;
    s.overspeed = s.ias_kt > V_MO_KT.min(v_fe_kt(s.flaps)) || s.mach > 0.84;
    s.bank_warning = !s.on_ground && (s.roll * RAD).abs() > MAX_BANK_ALERT_DEG;
    s.pull_up_warning = !s.on_ground && s.y < 140.0 && s.vs_fpm < -1200.0;
    s.gear_warning = !s.on_ground && s.y < 160.0 && !s.gear_down;
    s.tailstrike_warning = s.on_ground && s.pitch * RAD > 11.5;

    if !s.on_ground && s.y <= 0.0 && s.time > 0.5 {
        s.y = 0.0;
        let vs_td = s.vs_fpm;
        let bank_deg = (s.roll * RAD).abs();
        let short_rwy = s.z > 25.0;
        let past_rwy = s.z < -RUNWAY_LENGTH_M;
        let off_lat = s.x.abs() > RUNWAY_WIDTH_M / 2.0;
        let on_rwy = !short_rwy && !past_rwy && !off_lat;
        if s.phase == FlightPhase::Approach && (!s.gear_down || vs_td < -1100.0 || bank_deg > 14.0 || !on_rwy) {
            s.end_state = if !s.gear_down {
                EndState::CrashBelly
            } else if short_rwy {
                EndState::CrashUndershoot
            } else if past_rwy {
                EndState::CrashOvershoot
            } else if off_lat {
                EndState::CrashOffLateral
            } else if bank_deg > 14.0 {
                EndState::CrashWingStrike
            } else {
                EndState::CrashHardLanding
            };
            s.touchdown_vs_fpm = vs_td.round() as i32;
        } else {
            s.on_ground = true;
            s.vy = 0.0;
            if s.phase == FlightPhase::Approach && on_rwy {
                let score = (100.0
                    - s.x.abs() * 1.8
                    - (s.z - AIM_POINT_Z).abs() * 0.035
                    - (vs_td.abs() - 120.0).max(0.0) * 0.06
                    - bank_deg * 2.5)
                    .round()
                    .clamp(10.0, 100.0) as i32;
                s.touchdown_score = score;
                s.touchdown_vs_fpm = vs_td.round() as i32;
                s.end_state = EndState::TouchdownOk;
                s.spoiler = 1.0;
            }
        }
    }
}
