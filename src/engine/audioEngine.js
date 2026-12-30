/**
 * Web Audio API 程序化中世紀音效引擎（零外部音檔依賴，離線即響）
 */

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensureCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(flag) {
    this.muted = !!flag;
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, duration, type = 'triangle', gainVal = 0.12, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this._tone(330, 0.07, 'triangle', 0.07);
    this._tone(440, 0.06, 'sine', 0.04, 0.02);
  }

  playSword() {
    this._tone(680 + Math.random() * 240, 0.07, 'sawtooth', 0.04);
    this._tone(220, 0.08, 'triangle', 0.04, 0.015);
  }

  playArrow() {
    this._tone(920, 0.05, 'sine', 0.03);
    this._tone(520, 0.06, 'triangle', 0.025, 0.02);
  }

  playHorn() {
    // Medieval brass war horn fifth
    this._tone(196, 0.55, 'sawtooth', 0.08, 0);
    this._tone(293.66, 0.65, 'sawtooth', 0.09, 0.16);
    this._tone(392, 0.7, 'triangle', 0.08, 0.34);
  }

  playSkill() {
    this._tone(146.8, 0.35, 'sawtooth', 0.12, 0);
    this._tone(220, 0.38, 'sawtooth', 0.11, 0.07);
    this._tone(440, 0.45, 'square', 0.09, 0.15);
    this._tone(587.3, 0.55, 'triangle', 0.11, 0.24);
  }

  playLevelUp() {
    const notes = [293.66, 369.99, 440, 587.33];
    notes.forEach((n, i) => this._tone(n, 0.32, 'triangle', 0.11, i * 0.09));
  }

  playVictory() {
    const fanfare = [261.63, 329.63, 392.0, 523.25, 659.25];
    fanfare.forEach((n, i) => this._tone(n, 0.42, 'triangle', 0.11, i * 0.11));
  }

  playDefeat() {
    const notes = [293.66, 261.63, 220, 174.61];
    notes.forEach((n, i) => this._tone(n, 0.4, 'sawtooth', 0.07, i * 0.14));
  }

  playWarDrum() {
    // Low medieval war drum thud (resonant leather pitch drop + mallet attack)
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep resonant drum body with pitch drop
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(118, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(46, now + 0.26);
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.24, now + 0.012);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.36);

    // Subtle wooden mallet skin slap overtone
    const hitOsc = ctx.createOscillator();
    const hitGain = ctx.createGain();
    hitOsc.type = 'triangle';
    hitOsc.frequency.setValueAtTime(175, now);
    hitOsc.frequency.exponentialRampToValueAtTime(68, now + 0.06);
    hitGain.gain.setValueAtTime(0.001, now);
    hitGain.gain.exponentialRampToValueAtTime(0.11, now + 0.006);
    hitGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    hitOsc.connect(hitGain);
    hitGain.connect(ctx.destination);
    hitOsc.start(now);
    hitOsc.stop(now + 0.09);
  }
}

export const audioEngine = new AudioEngine();
