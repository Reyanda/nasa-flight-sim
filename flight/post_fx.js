import * as T from 'three';

/**
 * Custom HDR Post-Processing ShaderPass combining:
 *  - Screen-space Volumetric God Rays (sun radial scatter)
 *  - Subtle optical vignette
 *  - Edge-only micro chromatic aberration
 *  - Faint animated film grain (eliminates 8-bit banding in dark fog/night skies)
 */
export const HyperRealismShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uSunScreen: { value: new T.Vector2(0.3, 0.72) },
    uSunVisible: { value: 0.0 },
    uRayStrength: { value: 0.09 },
    uRayColor: { value: new T.Color(0xffe8be) },
    uGrainStrength: { value: 0.0045 },
    uVignetteStrength: { value: 0.16 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uSunScreen;
    uniform float uSunVisible;
    uniform float uRayStrength;
    uniform vec3 uRayColor;
    uniform float uGrainStrength;
    uniform float uVignetteStrength;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      // 1. Barely perceptible edge-only chromatic aberration
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 caOffset = centered * dist * 0.0022;
      float r = texture2D(tDiffuse, vUv + caOffset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - caOffset).b;
      vec3 col = vec3(r, g, b);

      // 2. Fast 16-tap radial Volumetric Light (God Rays) when sun is in front
      if (uSunVisible > 0.01 && uRayStrength > 0.001) {
        vec2 delta = (vUv - uSunScreen) * (0.92 / 16.0);
        vec2 sampleUv = vUv;
        float illum = 0.0;
        float decay = 1.0;
        for (int i = 0; i < 16; i++) {
          sampleUv -= delta;
          vec3 s = texture2D(tDiffuse, clamp(sampleUv, 0.001, 0.999)).rgb;
          float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
          illum += smoothstep(0.75, 1.6, lum) * decay;
          decay *= 0.92;
        }
        col += uRayColor * (illum / 16.0) * uRayStrength * uSunVisible;
      }

      // 3. Subtle optical vignette (camera realism)
      float vig = smoothstep(0.95, 0.28, dist * 1.15);
      col *= mix(1.0 - uVignetteStrength, 1.0, vig);

      // 4. Ultra-subtle luminance-weighted film grain (kills sky banding without speckling dark cockpit panels)
      float outLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float grainMask = smoothstep(0.03, 0.22, outLum);
      float grain = (hash(vUv * 820.0 + fract(uTime) * 31.7) - 0.5) * uGrainStrength * grainMask;
      col += vec3(grain);

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};
