// Multi-Biome Terrain Shader: Triplanar Cliffs + Height Splatting + Exponential Height Fog
struct TerrainUniforms {
    fog_color: vec4<f32>,    // rgb = fog color, w = base density
    fog_params: vec4<f32>,   // x = base height, y = height falloff, z = displacement scale, w = unused
    sun_dir: vec4<f32>,      // xyz = sun direction
    sun_color: vec4<f32>,    // rgb = sun radiance
};

@group(0) @binding(0)
var<uniform> u: TerrainUniforms;
@group(0) @binding(1)
var linear_smp: sampler;
@group(0) @binding(2)
var grass_tex: texture_2d<f32>;
@group(0) @binding(3)
var rock_tex: texture_2d<f32>;

fn sample_triplanar(tex: texture_2d<f32>, pos: vec3<f32>, n: vec3<f32>, scale: f32) -> vec3<f32> {
    var w = pow(abs(n), vec3<f32>(4.0));
    w /= max(w.x + w.y + w.z, 0.0001);
    if (w.y > 0.9) {
        return textureSample(tex, linear_smp, pos.xz * scale).rgb;
    }
    let tx = textureSample(tex, linear_smp, pos.zy * scale).rgb;
    let ty = textureSample(tex, linear_smp, pos.xz * scale).rgb;
    let tz = textureSample(tex, linear_smp, pos.xy * scale).rgb;
    return tx * w.x + ty * w.y + tz * w.z;
}

fn height_blend(h0: f32, w0: f32, h1: f32, w1: f32, depth: f32) -> vec2<f32> {
    let ma = max(h0 + w0, h1 + w1) - depth;
    let b0 = max(h0 + w0 - ma, 0.0);
    let b1 = max(h1 + w1 - ma, 0.0);
    return vec2<f32>(b0, b1) / max(b0 + b1, 0.0001);
}

struct VsOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) world_pos: vec3<f32>,
    @location(1) world_normal: vec3<f32>,
};

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
    let n = normalize(in.world_normal);
    let slope = clamp(n.y, 0.0, 1.0);
    let grass = textureSample(grass_tex, linear_smp, in.world_pos.xz * 0.04).rgb;
    let rock = sample_triplanar(rock_tex, in.world_pos, n, 0.05);

    let weights = height_blend(grass.g, slope, rock.r, 1.0 - slope, 0.2);
    var albedo = grass * weights.x + rock * weights.y;

    let ndotl = max(dot(n, normalize(u.sun_dir.xyz)), 0.0);
    var col = albedo * (vec3<f32>(0.22, 0.26, 0.30) + u.sun_color.rgb * ndotl);

    // Exponential Valley Height Fog
    let dist = length(in.world_pos);
    let h_above = max(in.world_pos.y - u.fog_params.x, 0.0);
    let density = u.fog_color.w * exp(-h_above * u.fog_params.y);
    let fog_factor = clamp(1.0 - exp(-dist * density), 0.0, 1.0);
    col = mix(col, u.fog_color.rgb, fog_factor);

    return vec4<f32>(col, 1.0);
}
