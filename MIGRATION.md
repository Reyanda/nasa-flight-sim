# Rust + WebGPU (`wgpu` / WASM) Migration Plan

Branch: `rust-wgpu-migration` (live GitHub Pages continues serving `main` safely until Phase 3 swap).

## Phase 1 — Completed (This Branch)
Zero-Python, zero-external-dependency **pure Rust 6-DOF aerodynamics engine** compiled to `wasm32-unknown-unknown`:
- `rust/src/atmosphere.rs` — NASA 1976 U.S. Standard Atmosphere
- `rust/src/weather.rs` — 6 climatic presets (`Clear`, `Crosswind`, `HeavyRain`, `Thunderstorm`, `DenseFog`, `NightClear`) + METAR strings
- `rust/src/physics.rs` — Full 6-DOF physics engine (lift/drag/stall/ground effect, trimmed 3° glideslope, rotation-gated takeoff, oleo strut compression, anti-explosion clamps, NaN/kill-plane failsafe, surface friction tags, exact failure diagnostics)
- `rust/src/lib.rs` — C-ABI WASM exports (`sim_reset`, `sim_step`, `sim_get_*`, `wasm_*`)
- `rust/tests/integration_tests.rs` — Full integration test suite matching JS physics checks

## Phase 2 — WGSL Shaders & WebGPU Uniforms Completed (This Branch)
- `rust/src/render.rs` — 16-byte-aligned `#[repr(C)]` WebGPU uniforms (`SkyUniforms`, `TerrainUniforms`, `WaterUniforms`, `PostFxUniforms`), `floating_origin_relative` (`f64 -> f32` camera-relative rebasing), embedded WGSL sources
- `rust/src/shaders/sky.wgsl` — Rayleigh + Henyey-Greenstein Mie atmospheric scattering
- `rust/src/shaders/terrain.wgsl` — Triplanar cliff mapping + height-blended splatting + exponential height fog
- `rust/src/shaders/water.wgsl` — Flow-map phase-shifted waves + Beer-Lambert absorption + chromatic caustics + Schlick Fresnel
- `rust/src/shaders/post_agx.wgsl` — 16-tap radial volumetric god rays + AgX tone mapping + vignette + edge-only CA + film grain
- Next in Phase 2b: wire `wgpu` + `winit` + `gltf` WebGPU canvas runtime crate to render `.glb` assets directly via these shaders

## Phase 3 — Final Cutover
- Port HUD & PFD/ND/EICAS overlays to WGSL / `egui_wgpu`
- Port Web Audio engine via `web-sys`
- Merge `rust-wgpu-migration` into `main` and publish pure Rust/WASM build to GitHub Pages
