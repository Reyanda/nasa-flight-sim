//! Unreal-Grade Rust + WebGPU (`wgpu` / WGSL) Pipeline Modules
//! Zero external dependencies. Every uniform struct is strictly 16-byte aligned.
//!
//! Covers:
//! - Cascaded PCSS Soft Shadows + 8-Step Screen-Space Contact Shadows
//! - Volumetric Cloud Raymarching (Beer-Powder + Dual-Lobe Henyey-Greenstein)
//! - Instanced Foliage with Bent Canopy Normals + Backlit SSS + Dual Wind
//! - Cook-Torrance GGX PBR + IBL + GTAO + Peeling Paint + Interior Mapping
//! - Physical EV100 Auto-Exposure (Eye Adaptation)

pub const SHADOWS_PCSS_WGSL: &str = include_str!("shaders/shadows_pcss.wgsl");
pub const VOLUMETRIC_CLOUDS_WGSL: &str = include_str!("shaders/volumetric_clouds.wgsl");
pub const FOLIAGE_SSS_WGSL: &str = include_str!("shaders/foliage_sss.wgsl");
pub const PBR_GTAO_WGSL: &str = include_str!("shaders/pbr_gtao.wgsl");

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PcssUniforms {
    pub light_dir: [f32; 4],
    pub cascade_splits: [f32; 4],
    pub shadow_params: [f32; 4],
    pub cam_pos: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct VolumetricCloudUniforms {
    pub sun_dir: [f32; 4],
    pub sun_color: [f32; 4],
    pub layer_params: [f32; 4],
    pub ambient_color: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct FoliageUniforms {
    pub sun_dir: [f32; 4],
    pub sun_color: [f32; 4],
    pub wind_params: [f32; 4],
    pub sky_ambient: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct GtaoPbrUniforms {
    pub sun_dir: [f32; 4],
    pub sun_color: [f32; 4],
    pub ibl_params: [f32; 4],
    pub detail_params: [f32; 4],
}

/// Practical Split Scheme (PSSM) for 4 cascaded shadow maps — blends logarithmic and linear splits
/// so cockpit/runway shadows stay razor-sharp while distant mountain shadows stay smooth.
pub fn compute_cascade_splits(near: f32, far: f32, lambda: f32) -> [f32; 4] {
    let n = near.max(0.1);
    let f = far.max(n + 1.0);
    let l = lambda.clamp(0.0, 1.0);
    let mut splits = [0.0_f32; 4];
    for i in 0..4 {
        let p = (i + 1) as f32 / 4.0;
        let log_split = n * (f / n).powf(p);
        let lin_split = n + (f - n) * p;
        splits[i] = log_split * l + lin_split * (1.0 - l);
    }
    splits
}

/// Physical camera EV100 auto-exposure (eye adaptation) driven by average scene luminance.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct AutoExposureState {
    pub current_ev100: f32,
    pub min_ev100: f32,
    pub max_ev100: f32,
    pub speed_up: f32,
    pub speed_down: f32,
}

impl Default for AutoExposureState {
    fn default() -> Self {
        Self {
            current_ev100: 12.0,
            min_ev100: -2.0,
            max_ev100: 16.0,
            speed_up: 3.0,
            speed_down: 1.5,
        }
    }
}

impl AutoExposureState {
    /// Convert linear scene luminance (cd/m²) to target EV100 (ISO 100, K = 12.5).
    #[inline]
    pub fn luminance_to_ev100(avg_luminance: f32) -> f32 {
        let lum = avg_luminance.max(1e-4);
        (lum * 100.0 / 12.5).log2()
    }

    /// Update eye adaptation smoothly over `dt` seconds and return linear exposure multiplier.
    pub fn update(&mut self, avg_luminance: f32, dt: f32) -> f32 {
        let target = Self::luminance_to_ev100(avg_luminance).clamp(self.min_ev100, self.max_ev100);
        let rate = if target > self.current_ev100 {
            self.speed_up
        } else {
            self.speed_down
        };
        let alpha = 1.0 - (-rate * dt.max(0.0)).exp();
        self.current_ev100 += (target - self.current_ev100) * alpha;
        Self::ev100_to_exposure(self.current_ev100)
    }

    /// Convert EV100 to linear exposure multiplier (`1 / (1.2 * 2^EV100)`).
    #[inline]
    pub fn ev100_to_exposure(ev100: f32) -> f32 {
        1.0 / (1.2 * 2.0_f32.powf(ev100))
    }
}

/// Weather-preset-driven volumetric cloud parameters (coverage, base/top altitude, wind speed).
pub fn cloud_uniforms_for_weather(weather_id: u32, time_s: f32) -> VolumetricCloudUniforms {
    let (coverage, base_alt, top_alt, density, wind_speed, sun_dir, sun_rgb, amb_rgb) =
        match weather_id {
            1 => (0.48, 1300.0, 2900.0, 1.35, 16.0, [0.42, 0.58, 0.69], [2.4, 2.3, 2.1], [0.45, 0.52, 0.62]), // Crosswind
            2 => (0.82, 850.0, 3200.0, 1.95, 22.0, [0.35, 0.42, 0.84], [1.1, 1.2, 1.35], [0.28, 0.34, 0.42]), // Rain
            3 => (0.94, 550.0, 4800.0, 2.50, 34.0, [0.25, 0.30, 0.92], [0.75, 0.82, 0.95], [0.16, 0.20, 0.28]), // Thunderstorm
            4 => (0.76, 220.0, 1600.0, 1.75, 6.0, [0.30, 0.48, 0.82], [1.3, 1.32, 1.35], [0.42, 0.45, 0.48]),  // Fog
            5 => (0.34, 1500.0, 3000.0, 1.05, 9.0, [0.22, 0.28, 0.93], [0.18, 0.22, 0.38], [0.04, 0.06, 0.12]), // Night
            _ => (0.36, 1500.0, 3100.0, 1.15, 11.0, [0.45, 0.62, 0.64], [3.2, 3.05, 2.8], [0.48, 0.58, 0.72]), // Clear
        };
    VolumetricCloudUniforms {
        sun_dir: [sun_dir[0], sun_dir[1], sun_dir[2], time_s],
        sun_color: [sun_rgb[0], sun_rgb[1], sun_rgb[2], coverage],
        layer_params: [base_alt, top_alt, density, wind_speed],
        ambient_color: [amb_rgb[0], amb_rgb[1], amb_rgb[2], 28.0],
    }
}
