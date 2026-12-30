// Web Audio API synthesized sound engine for Valombre (no external audio files)
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.ambientTimer = null;
    this.stepTimer = 0;
    this.started = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.started && this.ctx) {
      this.started = true;
      this.startAmbient();
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _noiseBuffer(duration = 0.25) {
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  playTone(freq, endFreq, dur, type = 'triangle', vol = 0.2, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playNoise(dur = 0.12, filterFreq = 900, vol = 0.15, q = 1.2) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(dur);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
  }

  footstep(inDungeon = false) {
    const f = inDungeon ? 240 + Math.random() * 90 : 380 + Math.random() * 140;
    this.playNoise(0.055, f, inDungeon ? 0.07 : 0.05, 1.5);
  }

  swordSwing(combo = 0) {
    this.playNoise(0.14, 1400 + combo * 280, 0.18, 0.9);
    this.playTone(260 + combo * 40, 95, 0.13, 'sawtooth', 0.06);
  }

  hit(heavy = false) {
    this.playNoise(heavy ? 0.18 : 0.09, heavy ? 420 : 650, heavy ? 0.28 : 0.18, 0.8);
    this.playTone(heavy ? 130 : 180, 48, heavy ? 0.16 : 0.09, 'square', heavy ? 0.14 : 0.08);
  }

  playerHurt() {
    this.playNoise(0.18, 300, 0.22, 0.7);
    this.playTone(170, 62, 0.22, 'sawtooth', 0.15);
  }

  dodge() {
    this.playNoise(0.18, 720, 0.14, 1.1);
    this.playTone(240, 140, 0.14, 'sine', 0.07);
  }

  special() {
    this.playTone(320, 680, 0.28, 'sine', 0.18);
    this.playTone(480, 960, 0.34, 'triangle', 0.12, 0.04);
    this.playNoise(0.28, 1800, 0.16, 1.6);
  }

  potion() {
    this.playTone(440, 660, 0.15, 'sine', 0.14);
    this.playTone(660, 880, 0.22, 'sine', 0.12, 0.09);
  }

  chest() {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      this.playTone(n, n * 1.01, 0.28, 'triangle', 0.14, i * 0.075);
    });
  }

  lever() {
    this.playNoise(0.16, 320, 0.18, 2.2);
    this.playTone(180, 110, 0.18, 'square', 0.08);
    this.playTone(340, 420, 0.2, 'sine', 0.08, 0.08);
  }

  levelUp() {
    [392, 493.88, 587.33, 783.99, 987.77].forEach((n, i) => {
      this.playTone(n, n, 0.36, 'triangle', 0.16, i * 0.09);
    });
  }

  bossAlert() {
    this.playTone(92, 82, 0.9, 'sawtooth', 0.16);
    this.playTone(138, 116, 0.85, 'sawtooth', 0.12, 0.08);
    this.playNoise(0.55, 220, 0.18, 1.2);
  }

  bossPhase2() {
    this.playTone(110, 220, 0.55, 'sawtooth', 0.18);
    this.playTone(73.4, 55, 0.75, 'sawtooth', 0.18, 0.1);
    this.playNoise(0.5, 900, 0.2, 0.9);
  }

  click() {
    this.playTone(540, 420, 0.06, 'sine', 0.08);
  }

  npc() {
    this.playTone(320 + Math.random() * 80, 290, 0.07, 'triangle', 0.07);
  }

  startAmbient() {
    if (this.ambientTimer) clearInterval(this.ambientTimer);
    const scale = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
    let step = 0;
    this.ambientTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      if (step % 4 === 0) {
        this.playTone(110, 108, 2.8, 'sine', 0.032);
        this.playTone(164.8, 162, 2.6, 'sine', 0.022, 0.1);
      }
      if (Math.random() < 0.65) {
        const note = scale[Math.floor(Math.random() * scale.length)];
        this.playTone(note, note * 0.998, 1.35, 'triangle', 0.028);
      }
      step++;
    }, 1800);
  }

  dispose() {
    if (this.ambientTimer) clearInterval(this.ambientTimer);
    if (this.ctx) this.ctx.close().catch(() => {});
  }
}
