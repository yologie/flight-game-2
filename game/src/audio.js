// WebAudio synth: engine putter tied to throttle, wind rush tied to speed,
// and small chimes for rings and landings. No audio files, everything is
// oscillators and filtered noise created on the first user gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseLen = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freq, when, dur, type, gain) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
    update(plane, flying) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const rpm = 55 + plane.throttle * 95 + plane.speed * 0.35;
      engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + plane.throttle * 0.05 : 0, t, 0.1);
      windFilter.frequency.setTargetAtTime(400 + plane.speed * 11, t, 0.15);
      windGain.gain.setTargetAtTime(flying && !plane.onGround ? Math.min(0.09, plane.speed * 0.0011) : 0, t, 0.2);
    },
    ringChime() { tone(880, 0, 0.35, 'sine', 0.12); tone(1318, 0.09, 0.45, 'sine', 0.1); },
    ringsDone() { [659, 880, 1108].forEach((f, i) => tone(f, i * 0.11, 0.4, 'triangle', 0.12)); },
    landed() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.55, 'triangle', 0.13)); },
    thud() { tone(72, 0, 0.4, 'sine', 0.22); tone(48, 0.02, 0.55, 'sine', 0.18); },
    stallWarn() { tone(1174, 0, 0.12, 'square', 0.03); },
  };
}
