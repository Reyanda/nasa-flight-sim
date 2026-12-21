// Live WebAssembly bridge for Rust `nasa-flight-physics` (`assets/nasa_flight_physics.wasm`)
let wasmExports = null;
let loadAttempted = false;

export function isRustWasmActive() {
  return Boolean(wasmExports);
}

export function getRustWasm() {
  return wasmExports;
}

export async function initRustPhysicsWasm(url = './assets/nasa_flight_physics.wasm') {
  if (loadAttempted) return Boolean(wasmExports);
  loadAttempted = true;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return false;
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    wasmExports = instance.exports;
    return true;
  } catch (_) {
    return false;
  }
}
