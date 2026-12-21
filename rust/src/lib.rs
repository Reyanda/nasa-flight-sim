//! NASA 1976 Standard Atmosphere & 6-DOF Aerodynamics Core (Rust -> WASM)
//! Zero external dependencies for instant compilation and minimal WASM footprint.

pub const G0: f64 = 9.80665;
pub const R_AIR: f64 = 287.05287;
pub const GAMMA: f64 = 1.4;
pub const T0: f64 = 288.15;
pub const P0: f64 = 101325.0;
pub const RHO0: f64 = 1.225;
pub const LAPSE: f64 = 0.0065;
pub const TROPOPAUSE: f64 = 11000.0;

pub const WING_AREA: f64 = 125.0;
pub const WINGSPAN: f64 = 35.8;
pub const ASPECT_RATIO: f64 = 10.25;
pub const OSWALD_E: f64 = 0.81;
pub const CL0: f64 = 0.24;
pub const CL_ALPHA: f64 = 5.15;
pub const ALPHA_CRIT_CLEAN_DEG: f64 = 14.5;
pub const CD0: f64 = 0.021;
pub const CD_GEAR: f64 = 0.018;
pub const CD_SPOILER: f64 = 0.055;
pub const M_CRIT: f64 = 0.74;
pub const DEG: f64 = std::f64::consts::PI / 180.0;
pub const RAD: f64 = 180.0 / std::f64::consts::PI;

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct Atmosphere {
    pub temp_k: f64,
    pub temp_c: f64,
    pub pressure_pa: f64,
    pub density: f64,
    pub speed_of_sound: f64,
    pub sigma: f64,
}

#[inline]
pub fn isa_atmosphere(altitude_m: f64, temp_offset_c: f64) -> Atmosphere {
    let h = altitude_m.clamp(-500.0, 20000.0);
    let (t_std, p) = if h <= TROPOPAUSE {
        let t = T0 - LAPSE * h;
        let pr = P0 * (t / T0).powf(G0 / (R_AIR * LAPSE));
        (t, pr)
    } else {
        let t_trop = T0 - LAPSE * TROPOPAUSE;
        let p_trop = P0 * (t_trop / T0).powf(G0 / (R_AIR * LAPSE));
        (t_trop, p_trop * ((-G0 * (h - TROPOPAUSE)) / (R_AIR * t_trop)).exp())
    };
    let temp_k = (t_std + temp_offset_c).max(180.0);
    let density = p / (R_AIR * temp_k);
    let speed_of_sound = (GAMMA * R_AIR * temp_k).sqrt();
    Atmosphere {
        temp_k,
        temp_c: temp_k - 273.15,
        pressure_pa: p,
        density,
        speed_of_sound,
        sigma: density / RHO0,
    }
}

fn flap_params(flap_index: u32) -> (f64, f64, f64) {
    match flap_index {
        0 => (0.0, 0.0, 0.0),
        1 => (0.34, 0.012, 0.8),
        2 => (0.62, 0.028, 1.4),
        _ => (0.88, 0.048, 1.8),
    }
}

#[inline]
pub fn compute_cl(alpha_rad: f64, flap_index: u32, agl_m: f64) -> f64 {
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
        (CL0 + CL_ALPHA * alpha_rad + d_cl) * ge_boost
    } else {
        let sign = if alpha_deg >= 0.0 { 1.0 } else { -1.0 };
        let excess = alpha_deg.abs() - alpha_crit;
        let decay = (-excess / 14.0).exp();
        let deep_stall = sign * (0.48 + 0.35 * (2.0 * alpha_rad).sin());
        let peak = if sign > 0.0 { cl_max } else { -cl_max * 0.65 };
        peak * decay + deep_stall * (1.0 - decay)
    }
}

#[inline]
pub fn compute_cd(cl: f64, flap_index: u32, gear_down: bool, spoiler: f64, mach: f64, agl_m: f64) -> f64 {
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
    CD0 + cd_i + d_cd + (if gear_down { CD_GEAR } else { 0.0 }) + spoiler * CD_SPOILER + cd_wave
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
    compute_cl(alpha_rad, flap_index, agl_m)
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
    compute_cd(cl, flap_index, gear_down != 0, spoiler, mach, agl_m)
}

#[no_mangle]
pub extern "C" fn wasm_clamp_coord(val: f64) -> f64 {
    if !val.is_finite() { 0.0 } else { val.clamp(-18000.0, 18000.0) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn isa_sea_level_and_fl350() {
        let sl = isa_atmosphere(0.0, 0.0);
        assert!((sl.temp_c - 15.0).abs() < 0.01);
        assert!((sl.pressure_pa - 101325.0).abs() < 5.0);
        assert!((sl.density - 1.225).abs() < 0.002);

        let fl350 = isa_atmosphere(10668.0, 0.0);
        assert!((fl350.temp_c - (-54.34)).abs() < 0.3);
        assert!(fl350.density > 0.36 && fl350.density < 0.40);
    }

    #[test]
    fn lift_flaps_ground_effect_and_stall() {
        let cl_clean = compute_cl(0.08, 0, 100.0);
        let cl_flap = compute_cl(0.08, 3, 100.0);
        let cl_ge = compute_cl(0.08, 3, 5.0);
        let cl_stall = compute_cl(0.45, 0, 100.0);
        assert!(cl_flap > cl_clean + 0.8);
        assert!(cl_ge > cl_flap);
        assert!(cl_stall < cl_ge);
    }

    #[test]
    fn drag_polar_and_wave_drag() {
        let cd_clean = compute_cd(0.5, 0, false, 0.0, 0.4, 100.0);
        let cd_dirty = compute_cd(0.5, 3, true, 1.0, 0.4, 100.0);
        let cd_transonic = compute_cd(0.5, 0, false, 0.0, 0.86, 10000.0);
        assert!(cd_dirty > cd_clean + 0.1);
        assert!(cd_transonic > cd_clean + 0.004);
    }

    #[test]
    fn anti_explosion_coord_clamp() {
        assert_eq!(wasm_clamp_coord(f64::NAN), 0.0);
        assert_eq!(wasm_clamp_coord(f64::INFINITY), 0.0);
        assert_eq!(wasm_clamp_coord(99999.0), 18000.0);
        assert_eq!(wasm_clamp_coord(-99999.0), -18000.0);
    }
}
