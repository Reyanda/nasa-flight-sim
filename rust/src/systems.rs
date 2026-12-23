//! Aircraft Systems, Center-of-Gravity (% MAC), Engine-Out Yaw & 3-Mode Autopilot/Autothrottle
//! Pure Rust, zero external dependencies.

/// Compute realistic Center of Gravity (% Mean Aerodynamic Chord) shifting with fuel burn.
#[inline]
pub fn compute_cg_mac_pct(fuel_kg: f64, payload_kg: f64, empty_mass_kg: f64) -> f64 {
    let f = fuel_kg.clamp(0.0, 22_000.0);
    let p = payload_kg.max(0.0);
    let e = empty_mass_kg.max(10_000.0);
    let total = e + p + f;
    // Representative twin-jet arms (% MAC equivalent): empty 24.5%, payload 26.8%, wing/center fuel 19.5..29.5%
    let fuel_frac = f / 22_000.0;
    let fuel_mac = 21.5 + fuel_frac * 7.5;
    let mac = (e * 24.5 + p * 26.8 + f * fuel_mac) / total;
    mac.clamp(14.0, 34.0)
}

/// Asymmetric yaw torque (N·m) when one turbofan fails (V1 cut / single-engine flight).
#[inline]
pub fn compute_engine_out_yaw_moment(eng1_ok: bool, eng2_ok: bool, thrust_total_n: f64, lever_arm_m: f64) -> f64 {
    let t_each = thrust_total_n.max(0.0) * 0.5;
    let f_l = if eng1_ok { t_each } else { 0.0 };
    let f_r = if eng2_ok { t_each } else { 0.0 };
    // Positive = yaw right (left engine stronger than right engine)
    (f_l - f_r) * lever_arm_m.max(0.0)
}

/// Normalize signed heading error into [-PI, +PI].
#[inline]
pub fn wrap_angle_err(err: f64) -> f64 {
    let mut e = err;
    while e > std::f64::consts::PI {
        e -= std::f64::consts::TAU;
    }
    while e < -std::f64::consts::PI {
        e += std::f64::consts::TAU;
    }
    e
}

/// Autopilot roll command (aileron deflection -0.7..+0.7) tracking a target heading.
#[inline]
pub fn compute_ap_roll_cmd(target_hdg_rad: f64, current_hdg_rad: f64, current_roll_rad: f64) -> f64 {
    let hdg_err = wrap_angle_err(target_hdg_rad - current_hdg_rad);
    let max_bank = 25.0_f64.to_radians();
    let target_bank = (hdg_err * 1.45).clamp(-max_bank, max_bank);
    ((target_bank - current_roll_rad) * 2.2).clamp(-0.7, 0.7)
}

/// Autopilot pitch command (elevator deflection -0.6..+0.6) tracking a target vertical speed (fpm).
#[inline]
pub fn compute_ap_pitch_cmd(target_vs_fpm: f64, current_vs_fpm: f64, current_pitch_rad: f64) -> f64 {
    let vs_err = (target_vs_fpm - current_vs_fpm).clamp(-2000.0, 2000.0);
    let target_pitch = (0.068 + (vs_err / 1800.0) * 0.14).clamp(-0.14, 0.24);
    ((target_pitch - current_pitch_rad) * 2.8).clamp(-0.6, 0.6)
}

/// Autothrottle PID command holding target indicated airspeed (knots).
#[inline]
pub fn compute_at_throttle(target_ias_kt: f64, current_ias_kt: f64, current_throttle: f64) -> f64 {
    let err = target_ias_kt - current_ias_kt;
    (current_throttle + err * 0.012).clamp(0.05, 0.98)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cg_shifts_with_fuel_burn_within_certified_envelope() {
        let heavy = compute_cg_mac_pct(18_000.0, 14_000.0, 41_000.0);
        let light = compute_cg_mac_pct(1_500.0, 14_000.0, 41_000.0);
        assert!(heavy >= 14.0 && heavy <= 34.0);
        assert!(light >= 14.0 && light <= 34.0);
        assert!(heavy > light, "Full wing/center tank should shift CG aft relative to near-empty");
    }

    #[test]
    fn engine_out_yaw_is_symmetric_and_zero_when_both_running() {
        assert_eq!(compute_engine_out_yaw_moment(true, true, 240_000.0, 5.8), 0.0);
        let left_out = compute_engine_out_yaw_moment(false, true, 240_000.0, 5.8);
        let right_out = compute_engine_out_yaw_moment(true, false, 240_000.0, 5.8);
        assert!(left_out < 0.0 && right_out > 0.0);
        assert!((left_out + right_out).abs() < 1e-6);
    }

    #[test]
    fn autopilot_and_autothrottle_converge_directionally() {
        assert!(compute_ap_roll_cmd(0.4, 0.0, 0.0) > 0.1);
        assert!(compute_ap_pitch_cmd(500.0, -500.0, 0.0) > 0.05);
        assert!(compute_at_throttle(145.0, 125.0, 0.40) > 0.40);
        assert!(compute_at_throttle(135.0, 165.0, 0.60) < 0.60);
    }
}
