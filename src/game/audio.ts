import type { Rarity } from './types';

class HextechAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastFrictionAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted() {
    return this.muted;
  }

  playTone(freq: number, duration = 0.12, type: OscillatorType = 'triangle', gainPeak = 0.12) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.playTone(380, 0.055, 'triangle', 0.05);
  }

  playCarouselTick() {
    this.playTone(340, 0.055, 'sine', 0.06);
    setTimeout(() => this.playTone(520, 0.045, 'triangle', 0.04), 20);
  }

  /**
   * Filtered noise burst mimicking metallic foil tearing as user drags across the top seam.
   */
  playTearFriction(progress01: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastFrictionAt < 55) return;
    this.lastFrictionAt = nowMs;

    const bufferSize = Math.floor(ctx.sampleRate * 0.045);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.65;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900 + Math.max(0, Math.min(1, progress01)) * 1800;
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.065, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.05);
  }

  playPackTear() {
    this.playTone(220, 0.14, 'sawtooth', 0.09);
    setTimeout(() => this.playTone(440, 0.16, 'triangle', 0.11), 70);
    setTimeout(() => this.playTone(660, 0.22, 'sine', 0.13), 140);
    setTimeout(() => this.playTone(880, 0.28, 'sine', 0.11), 210);
  }

  playRarityChime(rarity: Rarity) {
    if (rarity === 'comum') {
      this.playTone(440, 0.12, 'triangle', 0.08);
      return;
    }
    if (rarity === 'incomum') {
      this.playTone(494, 0.12, 'triangle', 0.09);
      setTimeout(() => this.playTone(659, 0.18, 'sine', 0.1), 65);
      return;
    }
    if (rarity === 'rara') {
      [523, 659, 784].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.2, 'sine', 0.11), idx * 65);
      });
      return;
    }
    if (rarity === 'epica') {
      [587, 740, 880, 1175].forEach((f, idx) => {
        setTimeout(() => this.playTone(f, 0.24, 'triangle', 0.12), idx * 65);
      });
      return;
    }
    // mitica
    [659, 831, 988, 1319, 1661].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.28, 'sine', 0.13), idx * 65);
    });
  }

  playCardFlip(isRareOrHigher = false) {
    this.playTone(isRareOrHigher ? 587 : 392, 0.12, 'triangle', 0.1);
    if (isRareOrHigher) {
      setTimeout(() => this.playTone(880, 0.22, 'sine', 0.12), 70);
    }
  }

  playAttackHit(isSuper = false) {
    this.playTone(isSuper ? 160 : 120, 0.15, 'square', 0.11);
    if (isSuper) {
      setTimeout(() => this.playTone(523, 0.18, 'triangle', 0.1), 70);
    }
  }

  playHeal() {
    this.playTone(523, 0.14, 'sine', 0.09);
    setTimeout(() => this.playTone(659, 0.18, 'sine', 0.09), 90);
  }

  playVictory() {
    [523, 659, 784, 1046].forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, 0.24, 'triangle', 0.12), idx * 110);
    });
  }
}

export const soundFx = new HextechAudioEngine();
