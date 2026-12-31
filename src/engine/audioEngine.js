/**
 * Web Audio API 程序化中世紀音效引擎（零外部音檔依賴，離線即響）
 */

const OVERWORLD_NOTES = [146.83, 174.61, 220.0, 261.63, 246.94, 220.0, 196.0, 164.81]; // D3, F3, A3, C4, B3, A3, G3, E3 (D-Dorian)
const BATTLE_FIFTHS = [
  [146.83, 220.0], // D3 + A3
  [174.61, 261.63], // F3 + C4
];

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmEnabled = true;
    this.bgmMode = null;
    this._bgmTimer = null;
    this._bgmStep = 0;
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
    if (this.muted) {
      this._clearBgmTimer();
    } else if (this.bgmEnabled && this.bgmMode) {
      this._startBgmLoop(this.bgmMode);
    }
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _clearBgmTimer() {
    if (this._bgmTimer !== null) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _bgmDrum() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(102, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.2);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.075, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  _playBgmStep() {
    if (this.muted || !this.bgmEnabled || !this.bgmMode) return;
    const step = this._bgmStep++;

    if (this.bgmMode === 'battle') {
      if (step % 2 === 0) {
        this._bgmDrum();
      } else {
        const pair = BATTLE_FIFTHS[Math.floor(step / 2) % BATTLE_FIFTHS.length];
        this._tone(pair[0], 0.34, 'sawtooth', 0.026, 0);
        this._tone(pair[1], 0.36, 'triangle', 0.024, 0.01);
      }
      return;
    }

    // Default 'overworld': soft medieval D-Dorian lute/harp arpeggio
    const note = OVERWORLD_NOTES[step % OVERWORLD_NOTES.length];
    this._tone(note, 0.62, 'triangle', 0.042, 0);
    if (step % OVERWORLD_NOTES.length === 0) {
      this._tone(73.42, 1.2, 'sine', 0.026, 0); // Soft D2 drone root
    }
  }

  _startBgmLoop(mode) {
    this._clearBgmTimer();
    if (typeof window === 'undefined' || this.muted || !this.bgmEnabled) return;
    const intervalMs = mode === 'battle' ? 420 : 680;
    this._playBgmStep();
    this._bgmTimer = setInterval(() => this._playBgmStep(), intervalMs);
  }

  startBgm(mode = 'overworld') {
    if (this.bgmMode === mode && this._bgmTimer !== null) return;
    this.bgmMode = mode;
    this._bgmStep = 0;
    this._startBgmLoop(mode);
  }

  stopBgm() {
    this._clearBgmTimer();
    this.bgmMode = null;
  }

  toggleBgm() {
    this.bgmEnabled = !this.bgmEnabled;
    if (!this.bgmEnabled) {
      this._clearBgmTimer();
    } else if (this.bgmMode && !this.muted) {
      this._startBgmLoop(this.bgmMode);
    }
    return this.bgmEnabled;
  }

  isBgmEnabled() {
    return this.bgmEnabled;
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
