// Hyper-Realism Post-Processing: Volumetric God Rays + AgX Tone Mapping + Vignette + Film Grain
struct PostFxUniforms {
    sun_screen: vec4<f32>,   // xy = sun uv, z = visible (0/1), w = time
    ray_color: vec4<f32>,    // rgb = ray tint, w = ray strength
    lens_params: vec4<f32>,  // x = vignette, y = grain, z = chromatic aberration, w = exposure
};

@group(0) @binding(0)
var<uniform> fx: PostFxUniforms;
@group(0) @binding(1)
var linear_smp: sampler;
@group(0) @binding(2)
var hdr_tex: texture_2d<f32>;

fn hash21(p: vec2<f32>) -> f32 {
    return fract(sin(dot(p, vec2<f32>(127.1, 311.7))) * 43758.5453123);
}

fn agx_default_contrast_approx(x: vec3<f32>) -> vec3<f32> {
    let x2 = x * x;
    let x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}

fn agx_tonemap(color: vec3<f32>) -> vec3<f32> {
    let agx_mat = mat3x3<f32>(
        vec3<f32>(0.84247906, 0.04232824, 0.04237565),
        vec3<f32>(0.07843360, 0.87846864, 0.07843360),
        vec3<f32>(0.07922375, 0.07916613, 0.87914297),
    );
    let agx_inv = mat3x3<f32>(
        vec3<f32>(1.1968790, -0.05289685, -0.05297164),
        vec3<f32>(-0.09802088, 1.1519031, -0.09804345),
        vec3<f32>(-0.09902975, -0.09896118, 1.1510737),
    );
    var v = max(agx_mat * color, vec3<f32>(1e-6));
    v = clamp((log2(v) + 12.47393) / (4.026069 + 12.47393), vec3<f32>(0.0), vec3<f32>(1.0));
    v = agx_default_contrast_approx(v);
    return max(agx_inv * v, vec3<f32>(0.0));
}

@fragment
fn fs_main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
    let centered = uv - vec2<f32>(0.5);
    let dist = length(centered);
    let ca = centered * dist * fx.lens_params.z;

    var col = vec3<f32>(
        textureSample(hdr_tex, linear_smp, uv + ca).r,
        textureSample(hdr_tex, linear_smp, uv).g,
        textureSample(hdr_tex, linear_smp, uv - ca).b,
    );

    if (fx.sun_screen.z > 0.01 && fx.ray_color.w > 0.001) {
        let delta = (uv - fx.sun_screen.xy) * (0.92 / 16.0);
        var suv = uv;
        var illum = 0.0;
        var decay = 1.0;
        for (var i = 0; i < 16; i = i + 1) {
            suv -= delta;
            let s = textureSample(hdr_tex, linear_smp, clamp(suv, vec2<f32>(0.001), vec2<f32>(0.999))).rgb;
            let lum = dot(s, vec3<f32>(0.2126, 0.7152, 0.0722));
            illum += smoothstep(0.75, 1.6, lum) * decay;
            decay *= 0.92;
        }
        col += fx.ray_color.rgb * (illum / 16.0) * fx.ray_color.w * fx.sun_screen.z;
    }

    let vig = smoothstep(0.95, 0.28, dist * 1.15);
    col *= mix(1.0 - fx.lens_params.x, 1.0, vig);
    col *= fx.lens_params.w;

    col = agx_tonemap(col);
    let grain = (hash21(uv * 820.0 + fract(fx.sun_screen.w) * 31.7) - 0.5) * fx.lens_params.y;
    col = clamp(col + vec3<f32>(grain), vec3<f32>(0.0), vec3<f32>(1.0));
    return vec4<f32>(col, 1.0);
}
