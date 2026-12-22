// Gritty turbine + ceramic scraping + industrial horn SFX for REDLINE // CANYON

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.osc1 = null;
    this.osc2 = null;
    this.filter = null;
    this.gain = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setMuted(m) {
    this.muted = m;
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(m ? 0 : 0.03, this.ctx.currentTime, 0.05);
    }
  }

  startEngine() {
    const ctx = this.ensure();
    if (!ctx || this.osc1) return;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'bandpass';
    this.filter.Q.value = 1.6;
    this.filter.frequency.value = 180;

    this.gain = ctx.createGain();
    this.gain.gain.value = 0;

    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 54;

    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    this.osc2.frequency.value = 108;

    this.osc1.connect(this.filter);
    this.osc2.connect(this.filter);
    this.filter.connect(this.gain);
    this.gain.connect(ctx.destination);
    this.osc1.start();
    this.osc2.start();
  }

  updateEngine(ratio, boost, active) {
    if (!this.ctx || !this.osc1) return;
    const t = this.ctx.currentTime;
    const f = 48 + ratio * 92 + (boost ? 48 : 0);
    this.osc1.frequency.setTargetAtTime(f, t, 0.07);
    this.osc2.frequency.setTargetAtTime(f * 2.02, t, 0.07);
    this.filter.frequency.setTargetAtTime(boost ? 760 : 190 + ratio * 310, t, 0.08);
    this.gain.gain.setTargetAtTime(this.muted || !active ? 0 : boost ? 0.065 : 0.03, t, 0.08);
  }

  noise(dur, f0, f1, vol) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(ctx.destination);
    src.start(t);
  }

  tone(type, f0, f1, dur, vol, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  nearMiss() {
    this.noise(0.11, 2400, 500, 0.12);
    this.tone('triangle', 480, 720, 0.09, 0.06);
  }

  pickup() {
    this.tone('triangle', 620, 930, 0.1, 0.07);
  }

  jump() {
    this.noise(0.14, 700, 180, 0.14);
    this.tone('sine', 160, 320, 0.12, 0.08);
  }

  boost() {
    this.noise(0.32, 320, 1400, 0.18);
    this.tone('sawtooth', 95, 340, 0.28, 0.09);
  }

  hit(heavy = true) {
    this.noise(heavy ? 0.28 : 0.14, heavy ? 800 : 1500, 80, heavy ? 0.28 : 0.14);
    this.tone('sawtooth', heavy ? 110 : 180, 32, heavy ? 0.25 : 0.12, heavy ? 0.18 : 0.09);
  }

  finish() {
    [440, 554.37, 659.25, 880].forEach((f, i) => this.tone('triangle', f, f, 0.26, 0.09, i * 0.07));
  }
}
