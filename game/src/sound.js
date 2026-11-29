// Every sound in DRAWSTONE is synthesised here with WebAudio: no audio files. Oscillators and
// short noise bursts with envelopes cover the card draw, a block being placed, the spring's
// bounce, the blast, the altar's chime and the loss of a heart. The context starts on the first
// click, as browsers require.

let noiseCache = null;

function noiseBuffer(ctx) {
  if (noiseCache && noiseCache.sampleRate === ctx.sampleRate) return noiseCache.buffer;
  const length = Math.floor(ctx.sampleRate * 1.2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseCache = { sampleRate: ctx.sampleRate, buffer };
  return buffer;
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.out = null;
  }

  /** Create or resume the audio context from inside a user gesture. */
  unlock() {
    const ctx = this.context();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  context() {
    if (this.ctx) return this.ctx;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    this.ctx = new AudioContextClass();
    this.out = this.ctx.createGain();
    this.out.gain.value = 0.32;
    this.out.connect(this.ctx.destination);
    return this.ctx;
  }

  play(build) {
    // Silence until the first click has unlocked the context; a context made outside a gesture
    // would only sit suspended and log a warning.
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    build(ctx, ctx.currentTime + 0.001);
  }

  tone(ctx, { at, freq, to = freq, type = 'sine', duration = 0.2, gain = 0.3 }) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, freq), at);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + duration);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + Math.min(0.015, duration * 0.25));
    amp.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(amp);
    amp.connect(this.out);
    osc.start(at);
    osc.stop(at + duration + 0.03);
  }

  noise(ctx, { at, duration = 0.2, gain = 0.25, from = 4000, to = 400, type = 'lowpass', q = 0.8 }) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(20, from), at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + duration);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + Math.min(0.02, duration * 0.2));
    amp.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(this.out);
    source.start(at);
    source.stop(at + duration + 0.03);
  }

  /** A card leaves the deck and lands in the hand: a papery flick and a rising blip. */
  cardDraw() {
    this.play((ctx, at) => {
      this.noise(ctx, { at, duration: 0.14, gain: 0.18, from: 7000, to: 1400, type: 'highpass' });
      this.tone(ctx, { at: at + 0.03, freq: 520, to: 900, type: 'triangle', duration: 0.12, gain: 0.16 });
    });
  }

  /** A block set into the tower: a short, dry thud. */
  blockPlace() {
    this.play((ctx, at) => {
      this.tone(ctx, { at, freq: 165, to: 88, type: 'square', duration: 0.09, gain: 0.22 });
      this.noise(ctx, { at, duration: 0.07, gain: 0.16, from: 1100, to: 220 });
    });
  }

  /** The spring pad throws the climber up: a rising boing. */
  springBounce() {
    this.play((ctx, at) => {
      this.tone(ctx, { at, freq: 190, to: 780, type: 'sine', duration: 0.32, gain: 0.3 });
      this.tone(ctx, { at: at + 0.02, freq: 380, to: 1240, type: 'triangle', duration: 0.24, gain: 0.1 });
    });
  }

  /** The blast charge clears its 3x3x3: a body of noise over a low drop. */
  blast() {
    this.play((ctx, at) => {
      this.noise(ctx, { at, duration: 0.5, gain: 0.5, from: 2200, to: 90, q: 0.6 });
      this.tone(ctx, { at, freq: 95, to: 38, type: 'sine', duration: 0.45, gain: 0.35 });
      this.noise(ctx, { at: at + 0.02, duration: 0.18, gain: 0.22, from: 5000, to: 900, type: 'highpass' });
    });
  }

  /** The altar wakes: a four-note chime that rings out. */
  altarChime() {
    this.play((ctx, at) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        this.tone(ctx, { at: at + index * 0.075, freq, type: 'sine', duration: 0.85, gain: 0.2 });
        this.tone(ctx, { at: at + index * 0.075, freq: freq * 2, type: 'triangle', duration: 0.4, gain: 0.05 });
      });
    });
  }

  /** A heart is gone: two falling notes, dull and final. */
  heartLost() {
    this.play((ctx, at) => {
      this.tone(ctx, { at, freq: 440, to: 190, type: 'sawtooth', duration: 0.3, gain: 0.18 });
      this.tone(ctx, { at: at + 0.08, freq: 300, to: 120, type: 'triangle', duration: 0.42, gain: 0.18 });
    });
  }
}
