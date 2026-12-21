// Water Shader: Flow Map Normals + Beer-Lambert Depth Absorption + Chromatic Caustics + Fresnel
struct WaterUniforms {
    sun_dir: vec4<f32>,      // xyz = sun dir, w = time (s)
    sun_color: vec4<f32>,    // rgb = sun radiance, w = flow speed
    sky_color: vec4<f32>,    // rgb = horizon/sky color, w = absorption scale
};

@group(0) @binding(0)
var<uniform> w: WaterUniforms;

struct VsOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) world_pos: vec3<f32>,
    @location(1) uv: vec2<f32>,
};

fn hash21(p: vec2<f32>) -> f32 {
    return fract(sin(dot(p, vec2<f32>(127.1, 311.7))) * 43758.5453123);
}

fn value_noise(p: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash21(i), hash21(i + vec2<f32>(1.0, 0.0)), u.x),
        mix(hash21(i + vec2<f32>(0.0, 1.0)), hash21(i + vec2<f32>(1.0, 1.0)), u.x),
        u.y
    );
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let t = w.sun_dir.w * w.sun_color.w;
    let p = in.world_pos.xz * 0.025;
    let flow = vec2<f32>(0.18, 0.09);

    let phase0 = fract(t);
    let phase1 = fract(t + 0.5);
    let blend = abs(0.5 - phase0) / 0.5;
    let n0 = value_noise(p * 1.4 + flow * phase0);
    let n1 = value_noise(p * 2.7 - flow * phase1);
    let wave = mix(n0, n1, blend);

    let normal = normalize(vec3<f32>((wave - 0.5) * 0.35, 1.0, (n1 - 0.5) * 0.30));
    let view_dir = normalize(-in.world_pos);
    let sun_dir = normalize(w.sun_dir.xyz);

    // Beer-Lambert depth absorption
    let shore = max(0.0, 1.0 - length(in.uv - vec2<f32>(0.5)) * 2.0);
    let depth = shore * 14.0 * w.sky_color.w;
    let absorption = vec3<f32>(0.42, 0.10, 0.045);
    let transmittance = exp(-depth * absorption);
    var col = mix(vec3<f32>(0.02, 0.09, 0.16), vec3<f32>(0.28, 0.30, 0.22), transmittance.g);

    // Chromatic animated caustics
    let c_r = value_noise(p * 4.5 + vec2<f32>(t * 0.3, 0.02));
    let c_g = value_noise(p * 4.5 + vec2<f32>(t * 0.3, 0.0));
    let c_b = value_noise(p * 4.5 + vec2<f32>(t * 0.3, -0.02));
    col += pow(vec3<f32>(c_r, c_g, c_b), vec3<f32>(4.0)) * 0.65 * transmittance * w.sun_color.rgb;

    // Schlick Fresnel (F0 = 0.02 for water)
    let ndotv = max(dot(normal, view_dir), 0.0);
    let fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 5.0);
    col = mix(col, w.sky_color.rgb, clamp(fresnel * 1.15, 0.0, 0.92));

    let half_vec = normalize(sun_dir + view_dir);
    col += w.sun_color.rgb * pow(max(dot(normal, half_vec), 0.0), 180.0) * 2.8;

    return vec4<f32>(col, 0.78);
}
