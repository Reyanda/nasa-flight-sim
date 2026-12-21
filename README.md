# NASA Flight Simulator · FWKI

3D browser flight simulator built with Three.js, featuring NASA 1976 Standard Atmosphere & 6-DOF aerodynamics, 6 live climatic conditions, a CAT-III synthetic-vision HUD, live glass cockpit avionics (PFD, ND, EICAS), and the GTAA Captain pilot dressed in full airline uniform with live yoke & rudder IK.

## Quick Start

Serve the folder over HTTP (the pre-bundled `approach.js` runs directly with no build step):

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080/`.

## Features

- **NASA 6-DOF Physics (`flight/nasa_physics.js`)**: 1976 U.S. Standard Atmosphere, lift/drag polar with flaps (`UP`, `10`, `25`, `FULL`), post-stall drop-off, McCormick ground effect, turbofan N1 spool lag, dry/wet runway braking, and GPWS/V-speed envelope rules.
- **CAT-III Synthetic-Vision HUD (`flight/hud.js`)**: Conformal 3D runway outline projected from the live camera, heading compass tape, bank arc, pitch ladder, airspeed & elevation tapes (MSL + radio AGL), flight path vector, ILS localizer & glideslope dot scales with diamonds, flight director crossbars, plain-English alignment callouts, and live 4-light PAPI repeater.
- **Weather & Environment (`flight/weather.js`, `flight/environment.js`)**: Clear Daylight, Crosswind Gusts, Heavy Rain, Thunderstorm (turbulence + lightning), Dense Fog (IFR), and Night Clear (IFR). Kamuzu International (FWKI) RWY 14/32 with ICAO markings, terminal, hangars, ATC tower, ALS strobe, and 4-light PAPI.
- **Glass Cockpit (`flight/cockpit.js`)**: Live canvas-textured PFD, ND, and EICAS displays, animated throttles, flaps, speedbrake, gear lever, and dual control yokes.
- **GTAA Captain Pilot (`flight/pilot.js`)**: Uses `assets/sankofa_citizen_m_02.glb` dressed in a navy captain uniform with peaked visor cap, sunglasses, headset, white dress shirt, black tie, brass buttons, gold wings, 4-stripe shoulder epaulettes, and 4 gold sleeve cuff rings.

## Controls

| Action | Keys |
|---|---|
| Pitch | `W`/`S` or `↑`/`↓` |
| Roll | `A`/`D` or `←`/`→` |
| Rudder / Steering | `Q`/`E` |
| Throttle | `R`/`F` or `+`/`−` |
| Landing Gear | `G` |
| Flaps | `K` (or `[`/`]`) |
| Speedbrake | `Space` |
| Brakes / Parking Brake | `B` / `P` |
| Reverse Thrust (ground) | `X` |
| Toggle HUD | `H` |
| Cycle Camera | `C` |
| Cycle Weather | `M` |
| Menu / Pause | `Esc` |

## Rebuild & Verify

No Python runtime is required or shipped in this repository. The NASA aerodynamics core is written in **Rust** (`rust/src/lib.rs`) and compiled to WebAssembly (`assets/nasa_flight_physics.wasm`, 12 KB):

```bash
cd rust && cargo test && cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/nasa_flight_physics.wasm ../assets/
npm run build   # bundles flight/main.js -> approach.js via esbuild
npm test        # runs tests/verify_nasa_physics.mjs
```
