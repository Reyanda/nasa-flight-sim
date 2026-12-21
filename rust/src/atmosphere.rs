//! NASA 1976 U.S. Standard Atmosphere (troposphere + lower stratosphere)

pub const G0: f64 = 9.80665;
pub const R_AIR: f64 = 287.05287;
pub const GAMMA: f64 = 1.4;
pub const T0: f64 = 288.15;
pub const P0: f64 = 101325.0;
pub const RHO0: f64 = 1.225;
pub const LAPSE: f64 = 0.0065;
pub const TROPOPAUSE: f64 = 11000.0;

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Atmosphere {
    pub altitude_m: f64,
    pub temp_k: f64,
    pub temp_c: f64,
    pub pressure_pa: f64,
    pub pressure_hpa: f64,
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
        altitude_m: h,
        temp_k,
        temp_c: temp_k - 273.15,
        pressure_pa: p,
        pressure_hpa: p / 100.0,
        density,
        speed_of_sound,
        sigma: density / RHO0,
    }
}
