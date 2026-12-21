// Physical Atmospheric Scattering Sky Shader (Rayleigh + Henyey-Greenstein Mie)
struct SkyUniforms {
    top_color: vec4<f32>,
    mid_color: vec4<f32>,
    horizon_color: vec4<f32>,
    sun_dir: vec4<f32>,      // xyz = unit sun direction, w = night factor (0..1)
    sun_color: vec4<f32>,    // rgb = linear sun radiance, w = exposure
};

@group(0) @binding(0)
var<uniform> sky: SkyUniforms;

struct VsOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) world_dir: vec3<f32>,
};

fn hg_phase(cos_theta: f32, g: f32) -> f32 {
    let g2 = g * g;
    return (1.0 - g2) / (4.0 * 3.14159265 * pow(1.0 + g2 - 2.0 * g * cos_theta, 1.5));
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let dir = normalize(in.world_dir);
    let h = clamp(dir.y, 0.0, 1.0);
    let night = sky.sun_dir.w;

    var col = mix(sky.horizon_color.rgb, sky.mid_color.rgb, smoothstep(0.0, 0.24, h));
    col = mix(col, sky.top_color.rgb, smoothstep(0.20, 0.82, h));

    let cos_theta = max(dot(dir, normalize(sky.sun_dir.xyz)), 0.0);
    let mie = hg_phase(cos_theta, mix(0.76, 0.88, night));
    let disc = smoothstep(0.9988, 0.9995, cos_theta);
    col += sky.sun_color.rgb * (mie * mix(0.32, 0.14, night) + disc * mix(4.2, 1.6, night));

    let horizon_band = exp(-abs(dir.y) * 16.0);
    let warm_scatter = mix(sky.horizon_color.rgb, sky.sun_color.rgb * 0.92, (1.0 - night) * 0.28 * pow(cos_theta, 2.0));
    col = mix(col, warm_scatter, horizon_band * 0.55);

    return vec4<f32>(col * sky.sun_color.w, 1.0);
}
