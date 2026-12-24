import type { SpecialTileKind } from '../game/types';

const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicEnabled = false;
  private masterVolume = 0.65;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
  }

  public isSfxEnabled() {
    return this.sfxEnabled;
  }

  public setVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
  }

  public getVolume() {
    return this.masterVolume;
  }

  public isMusicEnabled() {
    return this.musicEnabled;
  }

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (enabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.22,
    delay = 0,
    endFreq?: number
  ) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration
      );
    }

    const peak = Math.max(0.001, gainLevel * this.masterVolume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(duration: number, filterFreq: number, gainLevel = 0.14, delay = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(2.5, now);

    const gain = ctx.createGain();
    const peak = Math.max(0.001, gainLevel * this.masterVolume);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start(now);
    source.stop(now + duration + 0.01);
  }

  public playClick() {
    this.playTone(640, 0.06, 'triangle', 0.14, 0, 820);
  }

  public playDiceShake() {
    // 5 quick wooden rattles
    for (let i = 0; i < 5; i++) {
      const delay = i * 0.075;
      const pitch = 900 + Math.random() * 500;
      this.playNoiseBurst(0.045, pitch, 0.16, delay);
      this.playTone(260 + Math.random() * 140, 0.04, 'triangle', 0.08, delay);
    }
  }

  public playDiceLand() {
    this.playTone(220, 0.09, 'triangle', 0.25, 0, 110);
    this.playNoiseBurst(0.04, 700, 0.12, 0);
  }

  public playTokenHop(stepIndex: number) {
    const hz = PENTATONIC_HZ[stepIndex % PENTATONIC_HZ.length];
    this.playTone(hz, 0.11, 'sine', 0.22, 0, hz * 1.08);
    this.playTone(hz * 2, 0.06, 'triangle', 0.06, 0.01);
  }

  public playStartBoost() {
    const notes = [392.0, 523.25, 659.25, 783.99];
    notes.forEach((n, i) => {
      this.playTone(n, 0.16, 'triangle', 0.2, i * 0.065);
    });
  }

  public playSpecialEffect(kind: SpecialTileKind) {
    switch (kind) {
      case 'bridge':
        [523.25, 659.25, 783.99, 1046.5].forEach((n, i) =>
          this.playTone(n, 0.22, 'triangle', 0.22, i * 0.07)
        );
        break;
      case 'tunnel':
        this.playTone(260, 0.32, 'sine', 0.2, 0, 680);
        this.playTone(523.25, 0.24, 'triangle', 0.18, 0.22, 783.99);
        break;
      case 'vine':
        this.playTone(300, 0.42, 'sine', 0.24, 0, 980);
        this.playTone(987.77, 0.18, 'triangle', 0.18, 0.35);
        break;
      case 'milkWave':
        this.playNoiseBurst(0.26, 1200, 0.18, 0);
        [587.33, 739.99, 880].forEach((n, i) =>
          this.playTone(n, 0.18, 'sine', 0.2, 0.06 + i * 0.07)
        );
        break;
      case 'banana':
        // Cartoon slide whistle down + boing
        this.playTone(980, 0.32, 'sine', 0.24, 0, 220);
        this.playTone(190, 0.2, 'triangle', 0.2, 0.3, 320);
        break;
      case 'bees':
        // Rapid buzz + drop
        for (let i = 0; i < 6; i++) {
          this.playTone(190 + (i % 2) * 35, 0.06, 'sawtooth', 0.09, i * 0.055);
        }
        this.playTone(440, 0.28, 'triangle', 0.18, 0.32, 185);
        break;
      case 'alligator':
        // Chomp + dramatic slide down
        this.playNoiseBurst(0.08, 420, 0.28, 0);
        this.playTone(150, 0.12, 'sawtooth', 0.22, 0, 75);
        this.playTone(540, 0.55, 'sawtooth', 0.14, 0.14, 110);
        break;
      case 'roadblock':
        this.playTone(170, 0.14, 'square', 0.15, 0, 95);
        this.playTone(120, 0.18, 'triangle', 0.2, 0.12, 80);
        break;
      case 'finish':
        this.playVictory();
        break;
    }
  }

  public playTurnSkip() {
    this.playTone(349.23, 0.16, 'triangle', 0.18, 0, 311.13);
    this.playTone(293.66, 0.26, 'triangle', 0.18, 0.16, 233.08);
  }

  public playVictory() {
    const melody = [
      { f: 523.25, d: 0.14, t: 0 },
      { f: 659.25, d: 0.14, t: 0.14 },
      { f: 783.99, d: 0.14, t: 0.28 },
      { f: 1046.5, d: 0.36, t: 0.42 },
      { f: 783.99, d: 0.14, t: 0.8 },
      { f: 1046.5, d: 0.55, t: 0.94 },
    ];
    melody.forEach((n) => {
      this.playTone(n.f, n.d, 'triangle', 0.24, n.t);
      this.playTone(n.f * 0.5, n.d, 'sine', 0.14, n.t);
    });
  }

  private startMusic() {
    this.stopMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Cozy light marimba groove (16-step pentatonic loop)
    const lead = [
      523.25, 0, 659.25, 587.33, 783.99, 0, 659.25, 0,
      880.0, 0, 783.99, 659.25, 587.33, 0, 523.25, 0,
    ];
    const bass = [
      130.81, 0, 0, 196.0, 146.83, 0, 0, 196.0,
      164.81, 0, 0, 196.0, 146.83, 0, 196.0, 0,
    ];

    this.bgmTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.bgmStep % lead.length;
      const l = lead[idx];
      const b = bass[idx];
      const now = this.ctx.currentTime;

      if (l > 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(l, now);
        const vol = 0.055 * this.masterVolume;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
      }

      if (b > 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(b, now);
        const vol = 0.05 * this.masterVolume;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.27);
      }

      this.bgmStep += 1;
    }, 240);
  }

  private stopMusic() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
