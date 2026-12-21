/**
 * Physics-driven Web Audio synthesizer:
 *  - Dual turbofan turbine hum + high-bypass jet whine scaled by N1
 *  - Dynamic-pressure rushing wind hiss (bandpass noise scaled by IAS)
 *  - Aerodynamic stall buffet rumble near critical AoA
 *  - Rain ambient patter during Heavy Rain / Thunderstorm
 *  - Tire touchdown chirp/thump
 *  - Crisp stall horn & GPWS warning tone
 */
export function createFlightAudio() {
  let ctx = null;
  let engineOsc = null, whineOsc = null, engineGain = null, whineGain = null;
  let windGain = null, rainGain = null, buffetGain = null, warnOsc = null, warnGain = null;
  let wasOnGround = true;

  function makeNoiseBuffer(ac, seconds = 2.0) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const master = ctx.createGain();
      master.gain.value = 0.72;
      master.connect(ctx.destination);

      // 1. Turbofan low core hum + high-bypass fan whine
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 220;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(lp).connect(engineGain).connect(master);
      engineOsc.start();

      whineOsc = ctx.createOscillator();
      whineOsc.type = 'sine';
      whineOsc.frequency.value = 420;
      whineGain = ctx.createGain(); whineGain.gain.value = 0;
      whineOsc.connect(whineGain).connect(master);
      whineOsc.start();

      // 2. Rushing wind hiss (bandpass noise scaled by IAS)
      const noiseBuf = makeNoiseBuffer(ctx);
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf; windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass'; windFilter.frequency.value = 680; windFilter.Q.value = 0.9;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      windSrc.connect(windFilter).connect(windGain).connect(master);
      windSrc.start();

      // 3. Rain patter noise bed
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf; rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass'; rainFilter.frequency.value = 2400;
      rainGain = ctx.createGain(); rainGain.gain.value = 0;
      rainSrc.connect(rainFilter).connect(rainGain).connect(master);
      rainSrc.start();

      // 4. Aerodynamic stall buffet rumble
      const bufSrc = ctx.createBufferSource();
      bufSrc.buffer = noiseBuf; bufSrc.loop = true;
      const bufFilter = ctx.createBiquadFilter();
      bufFilter.type = 'lowpass'; bufFilter.frequency.value = 85;
      buffetGain = ctx.createGain(); buffetGain.gain.value = 0;
      bufSrc.connect(bufFilter).connect(buffetGain).connect(master);
      bufSrc.start();

      // 5. Stall horn / GPWS alert oscillator
      warnOsc = ctx.createOscillator();
      warnOsc.type = 'square'; warnOsc.frequency.value = 790;
      warnGain = ctx.createGain(); warnGain.gain.value = 0;
      warnOsc.connect(warnGain).connect(master);
      warnOsc.start();
    } catch (_) {}
  }

  function playTouchdownChirp() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  function update(s, weatherPreset, running) {
    if (!ctx || !engineGain) return;
    const now = ctx.currentTime;
    if (running && s.onGround && !wasOnGround && s.gsKt > 35) playTouchdownChirp();
    wasOnGround = s.onGround;

    // Turbine harmonic scaling with N1
    engineOsc.frequency.setTargetAtTime(48 + s.n1 * 96, now, 0.08);
    whineOsc.frequency.setTargetAtTime(340 + s.n1 * 1120, now, 0.1);
    engineGain.gain.setTargetAtTime(running ? 0.016 + s.n1 * 0.048 : 0.004, now, 0.1);
    whineGain.gain.setTargetAtTime(running ? 0.002 + s.n1 * 0.008 : 0, now, 0.12);

    // Dynamic-pressure wind rush
    const iasNorm = Math.min(1.0, s.iasKt / 240);
    windGain.gain.setTargetAtTime(running ? iasNorm * iasNorm * 0.065 : 0, now, 0.1);

    // Rain patter
    const rainAmt = weatherPreset.rainIntensity || 0;
    rainGain.gain.setTargetAtTime(running && rainAmt > 0 ? rainAmt * 0.024 : 0, now, 0.25);

    // Stall buffet rumble
    const buffet = running && !s.onGround && (s.stallWarning || s.stalled) ? (s.stalled ? 0.16 : 0.08) : 0;
    buffetGain.gain.setTargetAtTime(buffet, now, 0.05);

    // Stall horn / Pull-up chime
    const beep = running && (s.stallWarning || s.pullUpWarning || s.tailstrikeWarning) && Math.sin(s.time * 18) > 0;
    warnOsc.frequency.setTargetAtTime(s.pullUpWarning ? 920 : 760, now, 0.02);
    warnGain.gain.setTargetAtTime(beep ? 0.026 : 0, now, 0.02);
  }

  return { init, update };
}
