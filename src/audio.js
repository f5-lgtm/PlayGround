// Small synthesized sound engine — no external audio assets.
export class LabAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambientGain = null;
    this.muted = false;
    this.ambientStarted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.startAmbient();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.9, this.ctx.currentTime + 0.15);
    }
  }

  startAmbient() {
    if (!this.ctx || this.ambientStarted) return;
    this.ambientStarted = true;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const bus = ctx.createGain();
    bus.gain.value = 0.0001;
    bus.gain.linearRampToValueAtTime(0.11, now + 2.5);
    bus.connect(this.master);
    this.ambientGain = bus;

    // Warm low pad (two slightly detuned voices).
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.4;
    filter.connect(bus);

    [55, 82.4, 110.2].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 2 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = [0.42, 0.22, 0.1][i];
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
    });

    // Slow breathing movement on the pad filter.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    // A quiet, airy high shimmer.
    const shimmer = ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.value = 660;
    const shGain = ctx.createGain();
    shGain.gain.value = 0.018;
    const vib = ctx.createOscillator();
    vib.frequency.value = 0.13;
    const vibGain = ctx.createGain();
    vibGain.gain.value = 0.014;
    vib.connect(vibGain);
    vibGain.connect(shGain.gain);
    shimmer.connect(shGain);
    shGain.connect(bus);
    shimmer.start(now);
    vib.start(now);
  }

  setAmbientDuck(amount) {
    if (!this.ambientGain || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.ambientGain.gain.cancelScheduledValues(t);
    this.ambientGain.gain.linearRampToValueAtTime(0.11 * amount, t + 0.5);
  }

  tone({ freq = 440, freqEnd = null, type = 'sine', dur = 0.16, gain = 0.15, attack = 0.008, delay = 0, pan = 0 }) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = g;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      node = p;
    }
    osc.connect(g);
    node.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.35, gain = 0.12, from = 1200, to = 300, q = 1.2, type = 'bandpass', delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  click() {
    this.tone({ freq: 660, freqEnd: 880, type: 'sine', dur: 0.07, gain: 0.08 });
  }

  hover() {
    this.tone({ freq: 520, type: 'sine', dur: 0.045, gain: 0.035 });
  }

  select() {
    this.tone({ freq: 523.25, type: 'sine', dur: 0.12, gain: 0.1 });
    this.tone({ freq: 783.99, type: 'sine', dur: 0.18, gain: 0.09, delay: 0.07 });
  }

  back() {
    this.tone({ freq: 520, freqEnd: 380, type: 'sine', dur: 0.14, gain: 0.07 });
  }

  aspirate() {
    this.noise({ dur: 0.42, gain: 0.11, from: 1900, to: 260, q: 2.2 });
    this.tone({ freq: 180, freqEnd: 330, type: 'sine', dur: 0.3, gain: 0.07 });
  }

  loaded() {
    this.tone({ freq: 660, type: 'triangle', dur: 0.1, gain: 0.07 });
    this.tone({ freq: 990, type: 'sine', dur: 0.14, gain: 0.06, delay: 0.08 });
  }

  inject() {
    this.tone({ freq: 110, freqEnd: 220, type: 'sawtooth', dur: 1.25, gain: 0.035, attack: 0.25 });
    this.noise({ dur: 1.15, gain: 0.045, from: 420, to: 1200, q: 0.9, type: 'bandpass' });
  }

  release() {
    this.tone({ freq: 140, freqEnd: 70, type: 'sine', dur: 0.32, gain: 0.18 });
    this.tone({ freq: 392, type: 'sine', dur: 0.4, gain: 0.05, delay: 0.04 });
  }

  bump() {
    this.tone({ freq: 150, freqEnd: 80, type: 'triangle', dur: 0.16, gain: 0.14 });
    this.noise({ dur: 0.1, gain: 0.05, from: 500, to: 180 });
  }

  reject() {
    this.tone({ freq: 240, freqEnd: 200, type: 'triangle', dur: 0.11, gain: 0.06 });
  }

  tick() {
    this.tone({ freq: 880, type: 'sine', dur: 0.05, gain: 0.045 });
  }

  success() {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      this.tone({ freq: f, type: 'sine', dur: 0.7, gain: 0.085, delay: i * 0.09, attack: 0.02 });
      this.tone({ freq: f * 2, type: 'sine', dur: 0.5, gain: 0.02, delay: i * 0.09 + 0.02, attack: 0.02 });
    });
    this.noise({ dur: 0.9, gain: 0.035, from: 5200, to: 1800, q: 0.7, delay: 0.05 });
  }

  fail() {
    [392, 329.63, 261.63, 196].forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.42, gain: 0.075, delay: i * 0.13, attack: 0.015 });
    });
  }

  victory() {
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone({ freq: f, type: 'sine', dur: 0.8, gain: 0.08, delay: i * 0.1, attack: 0.03 });
    });
  }
}
