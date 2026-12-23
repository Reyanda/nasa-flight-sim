// Unreal PBR + GTAO + Dual-Layer Peeling Paint + Parallax Interior Mapping
// Physical Cook-Torrance GGX, micro-AO lip bevel for weathered airport facades, Fresnel glass.

struct GtaoPbrUniforms {
    sun_dir: vec4<f32>,      // xyz = unit sun direction, w = sun_lux_scale
    sun_color: vec4<f32>,    // rgb = linear sun radiance, w = gtao_radius
    ibl_params: vec4<f32>,   // rgb = ambient sky irradiance, w = ibl_intensity
    detail_params: vec4<f32>,// x = peel_threshold, y = room_scale, z = glass_fresnel, w = roughness_floor
};

@group(0) @binding(0)
var<uniform> mat: GtaoPbrUniforms;
@group(0) @binding(1)
var linear_smp: sampler;
@group(0) @binding(2)
var brdf_lut: texture_2d<f32>;

const PI: f32 = 3.14159265;

fn distribution_ggx(ndoth: f32, roughness: f32) -> f32 {
    let a = roughness * roughness;
    let a2 = a * a;
    let denom = (ndoth * ndoth * (a2 - 1.0) + 1.0);
    return a2 / max(PI * denom * denom, 0.0001);
}

fn geometry_schlick_ggx(ndotv: f32, roughness: f32) -> f32 {
    let r = roughness + 1.0;
    let k = (r * r) / 8.0;
    return ndotv / max(ndotv * (1.0 - k) + k, 0.0001);
}

fn fresnel_schlick(cos_theta: f32, f0: vec3<f32>) -> vec3<f32> {
    return f0 + (vec3<f32>(1.0) - f0) * pow(clamp(1.0 - cos_theta, 0.0, 1.0), 5.0);
}

fn cook_torrance_pbr(
    albedo: vec3<f32>,
    n: vec3<f32>,
    v: vec3<f32>,
    l: vec3<f32>,
    metallic: f32,
    roughness_in: f32,
    ao: f32,
) -> vec3<f32> {
    let roughness = clamp(roughness_in, mat.detail_params.w, 1.0);
    let h = normalize(v + l);
    let ndotl = max(dot(n, l), 0.0);
    let ndotv = max(dot(n, v), 0.0001);
    let ndoth = max(dot(n, h), 0.0);
    let hdotv = max(dot(h, v), 0.0);

    let f0 = mix(vec3<f32>(0.04), albedo, metallic);
    let d = distribution_ggx(ndoth, roughness);
    let g = geometry_schlick_ggx(ndotv, roughness) * geometry_schlick_ggx(ndotl, roughness);
    let f = fresnel_schlick(hdotv, f0);

    let spec = (d * g * f) / max(4.0 * ndotv * ndotl, 0.0001);
    let kd = (vec3<f32>(1.0) - f) * (1.0 - metallic);
    let direct = (kd * albedo / PI + spec) * mat.sun_color.rgb * mat.sun_dir.w * ndotl;

    let env_brdf = textureSample(brdf_lut, linear_smp, vec2<f32>(ndotv, roughness)).rg;
    let ambient = (kd * albedo * mat.ibl_params.rgb + mat.ibl_params.rgb * (f * env_brdf.x + env_brdf.y)) * mat.ibl_params.w * ao;
    return direct + ambient;
}

// Dual-layer peeling paint with physical curling lip micro-AO shadow
fn peeling_paint_mask(wear_noise: f32, vertex_wear: f32) -> vec2<f32> {
    let edge = mat.detail_params.x;
    let v = wear_noise + vertex_wear * 0.6;
    let paint_mask = smoothstep(edge - 0.05, edge + 0.05, v);
    let lip_shadow = 1.0 - smoothstep(0.0, 0.04, abs(v - (edge - 0.03))) * 0.35;
    return vec2<f32>(paint_mask, lip_shadow);
}

// Parallax interior mapping ray-box hit for airport terminal windows
fn interior_mapping_hit(uv: vec2<f32>, view_dir_tangent: vec3<f32>) -> vec3<f32> {
    let cell_uv = fract(uv * mat.detail_params.y);
    let ray = normalize(view_dir_tangent);
    let inv_r = 1.0 / (ray + vec3<f32>(0.0001));
    let t = (step(vec3<f32>(0.0), ray) - vec3<f32>(cell_uv, 0.0)) * inv_r;
    let t_min = min(min(t.x, t.y), t.z);
    return vec3<f32>(cell_uv, 0.0) + ray * t_min;
}
