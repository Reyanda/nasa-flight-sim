use nasa_flight_physics::app::{
    compute_flight_coach, end_state_message, format_heading, CameraView, CoachLevel, FlightApp,
};
use nasa_flight_physics::atmosphere::isa_atmosphere;
use nasa_flight_physics::physics::{
    compute_cd, compute_cl, compute_v_speeds, step_flight_physics, ControlInput, EndState,
    FlightPhase, FlightState, SurfaceType,
};
use nasa_flight_physics::weather::{WeatherConditions, WeatherId};
use nasa_flight_physics::render::{
    floating_origin_relative, PostFxUniforms, SkyUniforms, TerrainUniforms, WaterUniforms,
    POST_AGX_WGSL, SKY_WGSL, TERRAIN_WGSL, WATER_WGSL,
};
use nasa_flight_physics::unreal_pipeline::{
    cloud_uniforms_for_weather, compute_cascade_splits, AutoExposureState, FoliageUniforms,
    GtaoPbrUniforms, PcssUniforms, VolumetricCloudUniforms, FOLIAGE_SSS_WGSL, PBR_GTAO_WGSL,
    SHADOWS_PCSS_WGSL, VOLUMETRIC_CLOUDS_WGSL,
};
use std::mem::size_of;

#[test]
fn isa_1976_sea_level_and_fl350() {
    let sl = isa_atmosphere(0.0, 0.0);
    assert!((sl.temp_c - 15.0).abs() < 0.01);
    assert!((sl.pressure_hpa - 1013.25).abs() < 0.05);
    assert!((sl.density - 1.225).abs() < 0.002);

    let fl350 = isa_atmosphere(10668.0, 0.0);
    assert!((fl350.temp_c - (-54.34)).abs() < 0.3);
    assert!(fl350.density > 0.36 && fl350.density < 0.40);
}

#[test]
fn lift_flaps_ground_effect_and_stall() {
    let clean = compute_cl(0.08, 0, 100.0);
    let flap = compute_cl(0.08, 3, 100.0);
    let ge = compute_cl(0.08, 3, 5.0);
    let stall = compute_cl(0.45, 0, 100.0);
    assert!(flap.cl > clean.cl + 0.8);
    assert!(ge.cl > flap.cl);
    assert!(stall.stalled && stall.cl < clean.cl_max);
}

#[test]
fn drag_polar_and_transonic_wave_drag() {
    let clean = compute_cd(0.5, 0, false, 0.0, 0.4, 100.0);
    let dirty = compute_cd(0.5, 3, true, 1.0, 0.4, 100.0);
    let ge = compute_cd(0.5, 0, false, 0.0, 0.4, 4.0);
    let wave = compute_cd(0.5, 0, false, 0.0, 0.86, 10000.0);
    assert!(dirty.cd > clean.cd + 0.1);
    assert!(ge.cd_i < clean.cd_i);
    assert!(wave.cd_wave > 0.004);
}

#[test]
fn hands_off_approach_touches_down_smoothly_on_runway() {
    let mut s = FlightState::new(FlightPhase::Approach);
    let weather = WeatherConditions {
        wind_x: 0.0,
        wind_z: 0.0,
        gust_amp: 0.0,
        turbulence: 0.0,
        temp_offset_c: 0.0,
        wet_runway: false,
        ..WeatherConditions::preset(WeatherId::Clear)
    };
    let neutral = ControlInput { elevator: 0.0, aileron: 0.0, rudder: 0.0, brakes: 0.0 };
    for _ in 0..(120 * 45) {
        step_flight_physics(&mut s, neutral, &weather, 1.0 / 120.0);
        if s.end_state != EndState::Flying {
            break;
        }
    }
    assert_eq!(s.end_state, EndState::TouchdownOk, "Expected smooth hands-off touchdown, got {:?}", s.end_state);
    assert!(s.touchdown_score >= 85, "Score should be high: {}", s.touchdown_score);
}

#[test]
fn takeoff_stays_grounded_until_rotated() {
    let mut s = FlightState::new(FlightPhase::Takeoff);
    s.throttle = 1.0;
    let weather = WeatherConditions {
        wind_x: 0.0, wind_z: 0.0, gust_amp: 0.0, turbulence: 0.0,
        ..WeatherConditions::preset(WeatherId::Clear)
    };
    // Hands-off full throttle: stays on runway at 1.00G!
    for _ in 0..(120 * 24) {
        step_flight_physics(&mut s, ControlInput { elevator: 0.0, aileron: 0.0, rudder: 0.0, brakes: 0.0 }, &weather, 1.0 / 120.0);
    }
    assert!(s.on_ground && (s.load_factor_g - 1.0).abs() < 0.001);

    // Pull up gently above VR -> rotates and lifts off cleanly!
    for _ in 0..(120 * 6) {
        step_flight_physics(&mut s, ControlInput { elevator: 0.65, aileron: 0.0, rudder: 0.0, brakes: 0.0 }, &weather, 1.0 / 120.0);
    }
    assert!(!s.on_ground && s.y > 5.0);
}

#[test]
fn anti_explosion_nan_and_wet_surface_tag() {
    let weather = WeatherConditions::preset(WeatherId::HeavyRain);
    let mut bad = FlightState::new(FlightPhase::Approach);
    bad.x = f64::NAN;
    step_flight_physics(&mut bad, ControlInput { elevator: 0.0, aileron: 0.0, rudder: 0.0, brakes: 0.0 }, &weather, 1.0 / 120.0);
    assert!(bad.x.is_finite() && bad.y.is_finite() && bad.z.is_finite());

    let mut wet = FlightState::new(FlightPhase::Takeoff);
    step_flight_physics(&mut wet, ControlInput { elevator: 0.0, aileron: 0.0, rudder: 0.0, brakes: 0.0 }, &weather, 1.0 / 120.0);
    assert_eq!(wet.surface, SurfaceType::WetAsphalt);
    assert_eq!(compute_v_speeds(wet.mass_kg, 2).v_ref, 134.0);
}

#[test]
fn webgpu_uniforms_are_16_byte_aligned_and_wgsl_embedded() {
    assert_eq!(size_of::<SkyUniforms>() % 16, 0);
    assert_eq!(size_of::<TerrainUniforms>() % 16, 0);
    assert_eq!(size_of::<WaterUniforms>() % 16, 0);
    assert_eq!(size_of::<PostFxUniforms>() % 16, 0);

    assert!(SKY_WGSL.contains("hg_phase"));
    assert!(TERRAIN_WGSL.contains("sample_triplanar") && TERRAIN_WGSL.contains("height_blend"));
    assert!(WATER_WGSL.contains("fresnel") && WATER_WGSL.contains("absorption"));
    assert!(POST_AGX_WGSL.contains("agx_tonemap"));
}

#[test]
fn floating_origin_preserves_submillimeter_precision_at_18km() {
    let cam = [18_000.0_f64, 1_230.0, -18_000.0];
    let ent = [18_000.0025_f64, 1_230.001, -18_000.004];
    let rel = floating_origin_relative(ent, cam);
    assert!((rel[0] - 0.0025).abs() < 1e-6);
    assert!((rel[1] - 0.001).abs() < 1e-6);
    assert!((rel[2] - (-0.004)).abs() < 1e-6);
}

#[test]
fn flight_app_controller_coach_and_heading_format() {
    let mut app = FlightApp::new(FlightPhase::Takeoff);
    assert_eq!(app.camera, CameraView::Cockpit);
    app.cycle_camera();
    assert_eq!(app.camera, CameraView::PilotCloseUp);

    let c0 = compute_flight_coach(&app.state);
    assert_eq!(c0.level, CoachLevel::Info);
    assert!(c0.message.contains("TOGA"));

    assert_eq!(format_heading(0.0), "000°");
    assert_eq!(format_heading(std::f64::consts::TAU - 1e-6), "000°");
    assert!(end_state_message(&app.state).is_none());
}

#[test]
fn unreal_grade_wgsl_uniforms_cascades_and_auto_exposure() {
    assert_eq!(size_of::<PcssUniforms>() % 16, 0);
    assert_eq!(size_of::<VolumetricCloudUniforms>() % 16, 0);
    assert_eq!(size_of::<FoliageUniforms>() % 16, 0);
    assert_eq!(size_of::<GtaoPbrUniforms>() % 16, 0);

    assert!(SHADOWS_PCSS_WGSL.contains("pcss_shadow") && SHADOWS_PCSS_WGSL.contains("screen_space_contact_shadow"));
    assert!(VOLUMETRIC_CLOUDS_WGSL.contains("beer_powder") && VOLUMETRIC_CLOUDS_WGSL.contains("hg_dual_lobe"));
    assert!(FOLIAGE_SSS_WGSL.contains("canopy_normal") && FOLIAGE_SSS_WGSL.contains("sss"));
    assert!(PBR_GTAO_WGSL.contains("cook_torrance_pbr") && PBR_GTAO_WGSL.contains("peeling_paint_mask") && PBR_GTAO_WGSL.contains("interior_mapping_hit"));

    let splits = compute_cascade_splits(0.5, 1200.0, 0.75);
    assert!(splits[0] > 0.5 && splits[0] < splits[1] && splits[1] < splits[2] && splits[2] < splits[3]);
    assert!((splits[3] - 1200.0).abs() < 0.01);

    let mut ae = AutoExposureState::default();
    let bright = ae.update(5000.0, 1.0);
    let dark = ae.update(2.0, 1.0);
    assert!(bright < dark && bright > 0.0 && dark.is_finite());

    let clear = cloud_uniforms_for_weather(0, 10.0);
    let storm = cloud_uniforms_for_weather(3, 10.0);
    assert!(storm.sun_color[3] > clear.sun_color[3] + 0.5);
    assert!(storm.layer_params[0] < clear.layer_params[0]);
}
