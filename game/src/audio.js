// audio.js — every sound is synthesized with WebAudio: soft footsteps, pickup
// chimes, the gate unlocking, a win arpeggio and a low ambient pad.
// Nothing starts until the first key press or click (browser autoplay rules).

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.padNodes = null;
    this.lastStepAt = 0;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startAmbientPad();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  // Two detuned triangle waves through a slow filter: dusk in the hedge.
  startAmbientPad() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    for (const freq of [110, 164.8, 220.5]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    filter.connect(gain);
    gain.connect(this.master);
    lfo.start();
    this.padNodes = { gain, filter };
  }

  tone(freq, seconds, type, volume, slideTo) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  footstep(sprinting) {
    const now = performance.now();
    if (now - this.lastStepAt < (sprinting ? 210 : 300)) return;
    this.lastStepAt = now;
    this.tone(sprinting ? 150 : 120, 0.07, 'triangle', 0.05, 70);
  }

  bumpWall() {
    this.tone(90, 0.09, 'square', 0.035, 60);
  }

  pickupEmber(combo) {
    const base = 660 * Math.pow(1.059, Math.min(combo, 12));
    this.tone(base, 0.16, 'sine', 0.14);
    this.tone(base * 1.5, 0.22, 'sine', 0.08);
  }

  pickupKey() {
    this.tone(880, 0.18, 'triangle', 0.16);
    setTimeout(() => this.tone(1318, 0.3, 'triangle', 0.14), 110);
  }

  pickupFlask() {
    this.tone(392, 0.25, 'sine', 0.13, 587);
  }

  chalkMark() {
    this.tone(1200, 0.06, 'square', 0.03, 900);
  }

  compassPulse() {
    this.tone(1046, 0.4, 'sine', 0.1, 1568);
  }

  gateUnlocked() {
    [523, 659, 784].forEach((freq, i) => {
      setTimeout(() => this.tone(freq, 0.35, 'triangle', 0.15), i * 120);
    });
  }

  sentryCatch() {
    this.tone(330, 0.45, 'sawtooth', 0.12, 110);
  }

  levelComplete() {
    [523, 659, 784, 1046, 1318].forEach((freq, i) => {
      setTimeout(() => this.tone(freq, 0.5, 'triangle', 0.16), i * 130);
    });
  }

  gameOver() {
    [392, 330, 262, 196].forEach((freq, i) => {
      setTimeout(() => this.tone(freq, 0.55, 'triangle', 0.14), i * 190);
    });
  }

  uiClick() {
    this.tone(740, 0.08, 'sine', 0.08);
  }
}
