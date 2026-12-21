# Rust + WebGPU (`wgpu` / WASM) Migration Plan

Branch: `rust-wgpu-migration` (live GitHub Pages continues serving `main` safely until Phase 3 swap).

## Phase 1 — Completed (This Branch)
Zero-Python, zero-external-dependency **pure Rust 6-DOF aerodynamics engine** compiled to `wasm32-unknown-unknown`:
- `rust/src/atmosphere.rs` — NASA 1976 U.S. Standard Atmosphere
- `rust/src/weather.rs` — 6 climatic presets (`Clear`, `Crosswind`, `HeavyRain`, `Thunderstorm`, `DenseFog`, `NightClear`) + METAR strings
- `rust/src/physics.rs` — Full 6-DOF physics engine (lift/drag/stall/ground effect, trimmed 3° glideslope, rotation-gated takeoff, oleo strut compression, anti-explosion clamps, NaN/kill-plane failsafe, surface friction tags, exact failure diagnostics)
- `rust/src/lib.rs` — C-ABI WASM exports (`sim_reset`, `sim_step`, `sim_get_*`, `wasm_*`)
- `rust/tests/integration_tests.rs` — Full integration test suite matching JS physics checks

## Phase 2 — Next
- Add `wgpu` + `winit` + `gltf` renderer crate (`rust/src/render/`) targeting WebGPU (`wasm32-unknown-unknown`)
- WGSL shaders: Rayleigh/Mie sky LUT, AgX tone mapping, HDR bloom, displaced terrain + triplanar rock, Beer-Lambert flow-map water with caustics, and instanced `tree.glb` / `kia-terminal.glb` / `sankofa_citizen_m_02.glb`

## Phase 3 — Final Cutover
- Port HUD & PFD/ND/EICAS overlays to WGSL / `egui_wgpu`
- Port Web Audio engine via `web-sys`
- Merge `rust-wgpu-migration` into `main` and publish pure Rust/WASM build to GitHub Pages
