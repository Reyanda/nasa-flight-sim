// Unreal-Grade Soft Shadows: Cascaded PCSS (Percentage-Closer Soft Shadows)
// + 8-Step Screen-Space Contact Shadows (grounds wheels, trees, and pebbles).

struct PcssUniforms {
    light_dir: vec4<f32>,       // xyz = unit direction toward sun, w = light radius
    cascade_splits: vec4<f32>,  // x,y,z,w = far view-space distances of 4 cascades
    shadow_params: vec4<f32>,   // x = shadow_map_size, y = normal_bias, z = depth_bias, w = contact_steps
    cam_pos: vec4<f32>,         // xyz = camera-relative world pos, w = contact_max_dist
};

@group(0) @binding(0)
var<uniform> pcss: PcssUniforms;
@group(0) @binding(1)
var shadow_smp: sampler;
@group(0) @binding(2)
var shadow_cmp_smp: sampler_comparison;
@group(0) @binding(3)
var shadow_map: texture_depth_2d_array;
@group(0) @binding(4)
var scene_depth: texture_depth_2d;

const POISSON_16: array<vec2<f32>, 16> = array<vec2<f32>, 16>(
    vec2<f32>(-0.94201624, -0.39906216),
    vec2<f32>( 0.94558609, -0.76890725),
    vec2<f32>(-0.09418410, -0.92938870),
    vec2<f32>( 0.34495938,  0.29387760),
    vec2<f32>(-0.91588581,  0.45771432),
    vec2<f32>(-0.81544232, -0.87912464),
    vec2<f32>(-0.38277543,  0.27676845),
    vec2<f32>( 0.97484398,  0.75648379),
    vec2<f32>( 0.44323325, -0.97511554),
    vec2<f32>( 0.53742981, -0.47373420),
    vec2<f32>(-0.26496911, -0.41893023),
    vec2<f32>( 0.79197514,  0.19090188),
    vec2<f32>(-0.24188840,  0.99706507),
    vec2<f32>(-0.81409955,  0.91437590),
    vec2<f32>( 0.19984126,  0.78641367),
    vec2<f32>( 0.14383161, -0.14100790)
);

fn select_cascade(view_depth: f32) -> i32 {
    if (view_depth < pcss.cascade_splits.x) { return 0; }
    if (view_depth < pcss.cascade_splits.y) { return 1; }
    if (view_depth < pcss.cascade_splits.z) { return 2; }
    return 3;
}

fn find_blocker_distance(uv: vec2<f32>, receiver_z: f32, cascade: i32, search_radius: f32) -> vec2<f32> {
    var blocker_sum = 0.0;
    var blockers = 0.0;
    for (var i = 0; i < 16; i = i + 1) {
        let sample_uv = clamp(uv + POISSON_16[i] * search_radius, vec2<f32>(0.001), vec2<f32>(0.999));
        let d = textureSampleLevel(shadow_map, shadow_smp, sample_uv, cascade, 0);
        if (d < receiver_z) {
            blocker_sum += d;
            blockers += 1.0;
        }
    }
    if (blockers < 0.5) {
        return vec2<f32>(-1.0, 0.0);
    }
    return vec2<f32>(blocker_sum / blockers, blockers);
}

fn pcss_shadow(uv: vec2<f32>, world_normal: vec3<f32>, receiver_z: f32, view_depth: f32) -> f32 {
    let cascade = select_cascade(view_depth);
    let texel = 1.0 / max(pcss.shadow_params.x, 1.0);
    let ndotl = max(dot(normalize(world_normal), normalize(pcss.light_dir.xyz)), 0.0);
    let bias = max(pcss.shadow_params.z * (1.0 - ndotl), pcss.shadow_params.z * 0.25);
    let biased_z = receiver_z - bias;

    let search_radius = max(pcss.light_dir.w * 0.015, texel * 2.0);
    let blocker = find_blocker_distance(uv, biased_z, cascade, search_radius);
    if (blocker.x < 0.0) {
        return 1.0;
    }

    let penumbra = ((biased_z - blocker.x) / max(blocker.x, 0.0001)) * pcss.light_dir.w;
    let filter_radius = clamp(penumbra * texel * 8.0, texel * 1.5, texel * 24.0);

    var lit = 0.0;
    for (var i = 0; i < 16; i = i + 1) {
        let sample_uv = clamp(uv + POISSON_16[i] * filter_radius, vec2<f32>(0.001), vec2<f32>(0.999));
        lit += textureSampleCompareLevel(shadow_map, shadow_cmp_smp, sample_uv, cascade, biased_z);
    }
    return lit / 16.0;
}

fn screen_space_contact_shadow(screen_uv: vec2<f32>, pixel_depth: f32, sun_screen_step: vec2<f32>, dims: vec2<i32>) -> f32 {
    let steps = i32(clamp(pcss.shadow_params.w, 4.0, 16.0));
    var uv = screen_uv;
    var expected_z = pixel_depth;
    let dz = 0.0008;
    for (var i = 0; i < steps; i = i + 1) {
        uv += sun_screen_step;
        expected_z -= dz;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
            break;
        }
        let coord = vec2<i32>(clamp(uv * vec2<f32>(dims), vec2<f32>(0.0), vec2<f32>(dims - vec2<i32>(1))));
        let sampled_z = textureLoad(scene_depth, coord, 0);
        let delta = expected_z - sampled_z;
        if (delta > 0.0002 && delta < 0.018) {
            return 0.15;
        }
    }
    return 1.0;
}
