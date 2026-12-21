//! WebGPU (`wgpu` / WGSL) Render Data Structures, Floating-Origin Math & Embedded Shaders
//! Every uniform struct is strictly 16-byte aligned for WebGPU buffer binding.

pub const SKY_WGSL: &str = include_str!("shaders/sky.wgsl");
pub const TERRAIN_WGSL: &str = include_str!("shaders/terrain.wgsl");
pub const WATER_WGSL: &str = include_str!("shaders/water.wgsl");
pub const POST_AGX_WGSL: &str = include_str!("shaders/post_agx.wgsl");

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SkyUniforms {
    pub top_color: [f32; 4],
    pub mid_color: [f32; 4],
    pub horizon_color: [f32; 4],
    pub sun_dir: [f32; 4],
    pub sun_color: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct TerrainUniforms {
    pub fog_color: [f32; 4],
    pub fog_params: [f32; 4],
    pub sun_dir: [f32; 4],
    pub sun_color: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WaterUniforms {
    pub sun_dir: [f32; 4],
    pub sun_color: [f32; 4],
    pub sky_color: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PostFxUniforms {
    pub sun_screen: [f32; 4],
    pub ray_color: [f32; 4],
    pub lens_params: [f32; 4],
}

/// Convert a double-precision (`f64`) world entity position to a camera-relative `f32` vector
/// before uploading to WebGPU/WGSL shaders — eliminates float32 jitter beyond 2-4 km!
#[inline]
pub fn floating_origin_relative(entity_pos: [f64; 3], camera_pos: [f64; 3]) -> [f32; 3] {
    [
        (entity_pos[0] - camera_pos[0]) as f32,
        (entity_pos[1] - camera_pos[1]) as f32,
        (entity_pos[2] - camera_pos[2]) as f32,
    ]
}
