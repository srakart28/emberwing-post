// Synthesised sound: piston engine, wind rush, ring chime, parcel thump,
// stall horn and landing rumble — all WebAudio, no audio files. The
// context only starts after the first user interaction, as browsers require.

export function createAudio() {
  return {
    ctx: null,
    muted: false,
    engineOsc: null,
    engineGain: null,
    windGain: null,
    master: null,
  };
}

export function ensureAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  const ctx = new Ctor();
  audio.ctx = ctx;
  audio.master = ctx.createGain();
  audio.master.gain.value = audio.muted ? 0 : 0.85;
  audio.master.connect(ctx.destination);

  // Engine: two detuned saws through a lowpass, pitch follows throttle.
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  audio.engineGain = ctx.createGain();
  audio.engineGain.gain.value = 0;
  audio.engineOsc = ctx.createOscillator();
  audio.engineOsc.type = 'sawtooth';
  audio.engineOsc.frequency.value = 55;
  const sub = ctx.createOscillator();
  sub.type = 'square';
  sub.frequency.value = 28;
  const subGain = ctx.createGain();
  subGain.gain.value = 0.5;
  audio.engineOsc.connect(engineFilter);
  sub.connect(subGain);
  subGain.connect(engineFilter);
  engineFilter.connect(audio.engineGain);
  audio.engineGain.connect(audio.master);
  audio.engineOsc.start();
  sub.start();
  audio.engineSub = sub;
  audio.engineFilter = engineFilter;

  // Wind: filtered noise, louder with airspeed.
  const noiseLength = ctx.sampleRate * 2;
  const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseLength; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 700;
  windFilter.Q.value = 0.6;
  audio.windGain = ctx.createGain();
  audio.windGain.gain.value = 0;
  noise.connect(windFilter);
  windFilter.connect(audio.windGain);
  audio.windGain.connect(audio.master);
  noise.start();
}

/** Per-frame engine/wind levels from the flight state. */
export function updateAudio(audio, plane, flying) {
  if (!audio.ctx) return;
  const t = audio.ctx.currentTime;
  const rpm = flying ? 0.25 + plane.throttle * 0.95 : 0;
  audio.engineOsc.frequency.setTargetAtTime(48 + rpm * 105, t, 0.08);
  audio.engineSub.frequency.setTargetAtTime(24 + rpm * 52, t, 0.08);
  audio.engineFilter.frequency.setTargetAtTime(320 + rpm * 900, t, 0.1);
  audio.engineGain.gain.setTargetAtTime(flying ? 0.035 + plane.throttle * 0.075 : 0, t, 0.12);
  const wind = flying && !plane.onGround ? Math.min(0.11, plane.speedKt / 1600) : 0.012;
  audio.windGain.gain.setTargetAtTime(flying ? wind : 0, t, 0.2);
}

function blip(audio, freq, seconds, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
  if (!audio.ctx) return;
  const ctx = audio.ctx;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp);
  amp.connect(audio.master);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export function playEvent(audio, event) {
  if (!audio.ctx) return;
  switch (event) {
    case 'ring':
      blip(audio, 880, 0.22, 'sine', 0.18);
      blip(audio, 1318, 0.34, 'sine', 0.16, null, 0.09);
      break;
    case 'drop-hit':
      blip(audio, 523, 0.18, 'triangle', 0.18);
      blip(audio, 784, 0.3, 'triangle', 0.18, null, 0.1);
      break;
    case 'drop-miss':
      blip(audio, 220, 0.3, 'sine', 0.12, 130);
      break;
    case 'drop':
      blip(audio, 640, 0.4, 'sine', 0.08, 240);
      break;
    case 'gear':
      blip(audio, 180, 0.12, 'square', 0.07);
      blip(audio, 140, 0.16, 'square', 0.07, null, 0.14);
      break;
    case 'liftoff':
      blip(audio, 392, 0.25, 'triangle', 0.12, 587);
      break;
    case 'landing':
      blip(audio, 98, 0.35, 'sine', 0.24, 55);
      blip(audio, 659, 0.3, 'triangle', 0.14, null, 0.18);
      blip(audio, 988, 0.45, 'triangle', 0.14, null, 0.32);
      break;
    case 'firm-landing':
    case 'rough-landing':
      blip(audio, 82, 0.45, 'sine', 0.3, 45);
      break;
    case 'crash':
      blip(audio, 160, 0.8, 'sawtooth', 0.22, 38);
      blip(audio, 70, 1.0, 'sine', 0.3, 30, 0.05);
      break;
    case 'stall':
      blip(audio, 740, 0.16, 'square', 0.06);
      break;
    case 'confirm':
      blip(audio, 587, 0.14, 'triangle', 0.12);
      blip(audio, 880, 0.2, 'triangle', 0.12, null, 0.08);
      break;
    default:
      break;
  }
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.85;
  return audio.muted;
}
