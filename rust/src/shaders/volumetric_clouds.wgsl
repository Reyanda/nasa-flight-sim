// Unreal SkyAtmosphere-style Volumetric Cloud Raymarcher
// Beer-Powder lighting, dual-lobe Henyey-Greenstein scattering, and curl-advected FBM.

struct VolumetricCloudUniforms {
    sun_dir: vec4<f32>,      // xyz = unit sun direction, w = time (seconds)
    sun_color: vec4<f32>,    // rgb = linear sun radiance, w = cloud coverage (0..1)
    layer_params: vec4<f32>, // x = base_alt_m, y = top_alt_m, z = density_scale, w = wind_speed
    ambient_color: vec4<f32>,// rgb = sky bounce radiance, w = max_steps
};

@group(0) @binding(0)
var<uniform> cloud: VolumetricCloudUniforms;

fn hash31(p: vec3<f32>) -> f32 {
    var q = fract(p * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

fn value_noise3(p: vec3<f32>) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(mix(hash31(i + vec3<f32>(0.0, 0.0, 0.0)), hash31(i + vec3<f32>(1.0, 0.0, 0.0)), u.x),
            mix(hash31(i + vec3<f32>(0.0, 1.0, 0.0)), hash31(i + vec3<f32>(1.0, 1.0, 0.0)), u.x), u.y),
        mix(mix(hash31(i + vec3<f32>(0.0, 0.0, 1.0)), hash31(i + vec3<f32>(1.0, 0.0, 1.0)), u.x),
            mix(hash31(i + vec3<f32>(0.0, 1.0, 1.0)), hash31(i + vec3<f32>(1.0, 1.0, 1.0)), u.x), u.y),
        u.z
    );
}

fn cloud_fbm(p: vec3<f32>) -> f32 {
    var sum = 0.0;
    var amp = 0.5;
    var freq = 1.0;
    for (var i = 0; i < 4; i = i + 1) {
        sum += amp * value_noise3(p * freq);
        freq *= 2.03;
        amp *= 0.5;
    }
    return sum;
}

fn beer_powder(optical_depth: f32) -> f32 {
    let beer = exp(-optical_depth);
    let powder = 1.0 - exp(-optical_depth * 2.0);
    return mix(beer, beer * powder * 2.0, 0.5);
}

fn hg_dual_lobe(cos_theta: f32) -> f32 {
    let g_fwd = 0.72;
    let g_bck = -0.25;
    let p_fwd = (1.0 - g_fwd * g_fwd) / (4.0 * 3.14159265 * pow(1.0 + g_fwd * g_fwd - 2.0 * g_fwd * cos_theta, 1.5));
    let p_bck = (1.0 - g_bck * g_bck) / (4.0 * 3.14159265 * pow(1.0 + g_bck * g_bck - 2.0 * g_bck * cos_theta, 1.5));
    return mix(p_bck, p_fwd, 0.7);
}

fn sample_cloud_density(world_pos: vec3<f32>) -> f32 {
    let base_alt = cloud.layer_params.x;
    let top_alt = max(cloud.layer_params.y, base_alt + 100.0);
    let h = clamp((world_pos.y - base_alt) / (top_alt - base_alt), 0.0, 1.0);
    let height_profile = smoothstep(0.0, 0.16, h) * smoothstep(1.0, 0.72, h);
    let wind_offset = vec3<f32>(cloud.sun_dir.w * cloud.layer_params.w, 0.0, cloud.sun_dir.w * cloud.layer_params.w * 0.35);
    let n = cloud_fbm((world_pos + wind_offset) * 0.00045);
    let cov = 1.0 - cloud.sun_color.w;
    return max(n - cov, 0.0) * height_profile * cloud.layer_params.z;
}

@fragment
fn fs_main(@location(0) world_dir: vec3<f32>, @builtin(position) frag_pos: vec4<f32>) -> @location(0) vec4<f32> {
    let dir = normalize(world_dir);
    if (dir.y < 0.02) {
        return vec4<f32>(0.0, 0.0, 0.0, 0.0);
    }
    let t_start = cloud.layer_params.x / dir.y;
    let t_end = cloud.layer_params.y / dir.y;
    let steps = i32(clamp(cloud.ambient_color.w, 8.0, 48.0));
    let step_len = (t_end - t_start) / f32(steps);
    let jitter = hash31(vec3<f32>(frag_pos.xy, cloud.sun_dir.w)) * step_len;

    let sun_d = normalize(cloud.sun_dir.xyz);
    let phase = hg_dual_lobe(dot(dir, sun_d));

    var transmittance = 1.0;
    var scattered = vec3<f32>(0.0);
    var t = t_start + jitter;

    for (var i = 0; i < steps; i = i + 1) {
        let p = dir * t;
        let density = sample_cloud_density(p);
        if (density > 0.001) {
            let light_sample = sample_cloud_density(p + sun_d * 220.0) * 2.2;
            let light_energy = beer_powder(light_sample + density * 0.8) * phase;
            let luminance = cloud.sun_color.rgb * light_energy + cloud.ambient_color.rgb * 0.45;
            let step_alpha = 1.0 - exp(-density * step_len * 0.004);
            scattered += transmittance * luminance * step_alpha;
            transmittance *= 1.0 - step_alpha;
            if (transmittance < 0.01) {
                break;
            }
        }
        t += step_len;
    }

    return vec4<f32>(scattered, 1.0 - transmittance);
}
