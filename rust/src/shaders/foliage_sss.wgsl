// Hyper-Realistic Instanced Foliage Shader
// Alpha-cutout masking, spherical bent canopy normals, backlit SSS translucency, dual-frequency wind.

struct FoliageUniforms {
    sun_dir: vec4<f32>,      // xyz = unit sun direction, w = time
    sun_color: vec4<f32>,    // rgb = linear sun radiance, w = sss_strength
    wind_params: vec4<f32>,  // xy = wind_dir, z = trunk_sway_amp, w = leaf_flutter_amp
    sky_ambient: vec4<f32>,  // rgb = sky bounce irradiance, w = alpha_cutoff
};

@group(0) @binding(0)
var<uniform> fol: FoliageUniforms;
@group(0) @binding(1)
var linear_smp: sampler;
@group(0) @binding(2)
var leaf_tex: texture_2d<f32>;

struct VsOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) world_pos: vec3<f32>,
    @location(2) world_normal: vec3<f32>,
    @location(3) canopy_normal: vec3<f32>,
    @location(4) view_dir: vec3<f32>,
};

fn compute_wind_offset(base_pos: vec3<f32>, height_mask: f32) -> vec3<f32> {
    let t = fol.sun_dir.w;
    let wdir = normalize(fol.wind_params.xy);
    let trunk = sin(t * 0.85 + dot(base_pos.xz, vec2<f32>(0.17, 0.23))) * fol.wind_params.z * height_mask;
    let flutter = sin(t * 5.2 + dot(base_pos, vec3<f32>(2.1, 1.7, 2.5))) * fol.wind_params.w * height_mask;
    return vec3<f32>(wdir.x * (trunk + flutter), flutter * 0.25, wdir.y * (trunk + flutter));
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let texel = textureSample(leaf_tex, linear_smp, in.uv);
    if (texel.a < fol.sky_ambient.w) {
        discard;
    }

    // Bend leaf card normal outward toward spherical canopy normal so crowns read as rich volumes
    let n = normalize(mix(in.world_normal, in.canopy_normal, 0.72));
    let l = normalize(fol.sun_dir.xyz);
    let v = normalize(in.view_dir);

    let ndotl = max(dot(n, l), 0.0);
    let direct = texel.rgb * fol.sun_color.rgb * ndotl;

    // Backlit Subsurface Scattering (SSS) yellow-green glow through thin leaves
    let back_light = max(dot(v, -(l + n * 0.35)), 0.0);
    let sss = pow(back_light, 3.0) * fol.sun_color.w * fol.sun_color.rgb * texel.rgb * vec3<f32>(0.72, 1.0, 0.22);

    let ambient = texel.rgb * fol.sky_ambient.rgb * (0.45 + 0.55 * n.y);
    return vec4<f32>(direct + sss + ambient, texel.a);
}
