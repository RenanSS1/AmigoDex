import type { Rarity } from './types';

interface VoiceOptions {
  startTime: number;
  duration: number;
  freqStart: number;
  freqEnd?: number;
  type: OscillatorType;
  gainPeak: number;
  attack?: number;
  detune?: number;
  filterFreqStart?: number;
  filterFreqEnd?: number;
  filterQ?: number;
  reverbSend?: number;
}

interface NoiseBurstOptions {
  startTime: number;
  duration: number;
  gainPeak: number;
  attack?: number;
  filterType: BiquadFilterType;
  freqStart: number;
  freqEnd?: number;
  q?: number;
  reverbSend?: number;
}

const REVERB_WET_LEVEL = 0.24;
const REVERB_DURATION_SEC = 0.45;
const NOISE_BUFFER_SEC = 1.0;
const MIN_GAIN = 0.0001;
const MIN_FREQ = 20;

class AmigoDexAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbSend: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private lastFrictionAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.92;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      const reverbSend = ctx.createGain();
      reverbSend.gain.value = REVERB_WET_LEVEL;

      const convolver = ctx.createConvolver();
      convolver.buffer = this.createImpulseResponse(ctx, REVERB_DURATION_SEC);

      reverbSend.connect(convolver);
      convolver.connect(masterGain);

      this.masterGain = masterGain;
      this.compressor = compressor;
      this.reverbSend = reverbSend;
      this.convolver = convolver;
      this.noiseBuffer = this.createNoiseBuffer(ctx, NOISE_BUFFER_SEC);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Short stereo procedural impulse response with filtered white noise and smooth exponential decay.
   */
  private createImpulseResponse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const impulse = ctx.createBuffer(2, length, sampleRate);
    const fadeInSamples = Math.max(1, Math.floor(sampleRate * 0.003));
    // Gentle one-pole lowpass coefficient (~4 kHz warmth)
    const lpAlpha = Math.min(1, (2 * Math.PI * 3800) / (sampleRate + 2 * Math.PI * 3800));

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lpState = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lpState += lpAlpha * (white - lpState);
        const progress = i / length;
        const fadeIn = i < fadeInSamples ? i / fadeInSamples : 1;
        const decay = Math.exp(-progress * 5.4) * (1 - progress);
        data[i] = lpState * fadeIn * decay;
      }
    }

    return impulse;
  }

  /**
   * Micro pitch/frequency variation (±2% to ±4%) so repetitive UI sounds feel organic.
   */
  private jitter(value: number, amount = 0.03): number {
    return value * (1 + (Math.random() * 2 - 1) * amount);
  }

  private routeToMaster(ctx: AudioContext, node: AudioNode, reverbAmount = 0) {
    if (!this.masterGain) return;
    node.connect(this.masterGain);
    if (reverbAmount > 0 && this.reverbSend) {
      if (reverbAmount >= 0.99) {
        node.connect(this.reverbSend);
      } else {
        const send = ctx.createGain();
        send.gain.value = reverbAmount;
        node.connect(send);
        send.connect(this.reverbSend);
      }
    }
  }

  private playVoice(ctx: AudioContext, opts: VoiceOptions) {
    const start = Math.max(ctx.currentTime, opts.startTime);
    const duration = Math.max(0.012, opts.duration);
    const attack = Math.min(opts.attack ?? 0.012, duration * 0.45);
    const peakTime = start + Math.max(0.001, attack);
    const endTime = start + duration;
    const freqStart = Math.max(MIN_FREQ, opts.freqStart);
    const freqEnd = opts.freqEnd !== undefined ? Math.max(MIN_FREQ, opts.freqEnd) : undefined;
    const gainPeak = Math.max(MIN_GAIN * 2, opts.gainPeak);

    const osc = ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== undefined && Math.abs(freqEnd - freqStart) > 0.01) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, endTime);
    }
    if (opts.detune) {
      osc.detune.setValueAtTime(opts.detune, start);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(MIN_GAIN, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, peakTime);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, endTime);
    gain.gain.linearRampToValueAtTime(0, endTime + 0.008);

    const shouldFilter =
      opts.filterFreqStart !== undefined || opts.type !== 'sine';

    if (shouldFilter) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const defaultStart = Math.min(freqStart * 4.5, 4200);
      const fStart = Math.max(MIN_FREQ, opts.filterFreqStart ?? defaultStart);
      const fEnd = Math.max(
        MIN_FREQ,
        opts.filterFreqEnd ?? Math.min(fStart * 0.55, 2200),
      );
      filter.Q.value = opts.filterQ ?? 0.85;
      filter.frequency.setValueAtTime(fStart, start);
      if (Math.abs(fEnd - fStart) > 1) {
        filter.frequency.exponentialRampToValueAtTime(fEnd, endTime);
      }
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    this.routeToMaster(ctx, gain, opts.reverbSend ?? 0);
    osc.start(start);
    osc.stop(endTime + 0.02);
  }

  private playNoiseBurst(ctx: AudioContext, opts: NoiseBurstOptions) {
    if (!this.noiseBuffer) return;

    const start = Math.max(ctx.currentTime, opts.startTime);
    const duration = Math.max(0.008, opts.duration);
    const attack = Math.min(opts.attack ?? 0.005, duration * 0.45);
    const peakTime = start + Math.max(0.001, attack);
    const endTime = start + duration;
    const freqStart = Math.max(MIN_FREQ, opts.freqStart);
    const freqEnd = opts.freqEnd !== undefined ? Math.max(MIN_FREQ, opts.freqEnd) : undefined;
    const gainPeak = Math.max(MIN_GAIN * 2, opts.gainPeak);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.Q.value = opts.q ?? 1.5;
    filter.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== undefined && Math.abs(freqEnd - freqStart) > 1) {
      filter.frequency.exponentialRampToValueAtTime(freqEnd, endTime);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(MIN_GAIN, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, peakTime);
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, endTime);
    gain.gain.linearRampToValueAtTime(0, endTime + 0.006);

    noise.connect(filter);
    filter.connect(gain);
    this.routeToMaster(ctx, gain, opts.reverbSend ?? 0);

    const maxOffset = Math.max(0.01, this.noiseBuffer.duration - 0.05);
    const randomOffset = Math.random() * maxOffset;
    noise.start(start, randomOffset);
    noise.stop(endTime + 0.015);
  }

  /**
   * Glass/bell chime voice: detuned pair (±4 cents) + soft octave overtone routed into reverb.
   */
  private playBellNote(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    gainPeak: number,
    reverbSend: number,
  ) {
    this.playVoice(ctx, {
      startTime,
      duration,
      freqStart: freq,
      type: 'sine',
      detune: -4,
      gainPeak: gainPeak * 0.65,
      attack: 0.016,
      reverbSend,
    });

    this.playVoice(ctx, {
      startTime,
      duration: duration * 0.92,
      freqStart: freq,
      type: 'triangle',
      detune: 4,
      gainPeak: gainPeak * 0.35,
      attack: 0.018,
      filterFreqStart: Math.min(freq * 3.4, 5600),
      filterFreqEnd: Math.min(freq * 1.7, 2600),
      filterQ: 0.7,
      reverbSend,
    });

    const octaveFreq = freq * 2;
    if (octaveFreq < 11000) {
      this.playVoice(ctx, {
        startTime,
        duration: duration * 0.58,
        freqStart: octaveFreq,
        type: 'sine',
        gainPeak: gainPeak * 0.18,
        attack: 0.012,
        reverbSend: Math.min(1, reverbSend * 1.1),
      });
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.92, now, 0.015);
    }
  }

  isMuted() {
    return this.muted;
  }

  playTone(freq: number, duration = 0.12, type: OscillatorType = 'triangle', gainPeak = 0.12) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.playVoice(ctx, {
      startTime: ctx.currentTime,
      duration,
      freqStart: freq,
      type,
      gainPeak,
      attack: 0.012,
      filterFreqStart: type === 'sine' ? undefined : Math.min(freq * 4.2, 4000),
      filterFreqEnd: type === 'sine' ? undefined : Math.min(freq * 2.0, 2000),
      reverbSend: 0.12,
    });
  }

  playClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Micro bandpass noise transient (1800–2400 Hz, 12ms)
    this.playNoiseBurst(ctx, {
      startTime: now,
      duration: 0.012,
      gainPeak: 0.065,
      attack: 0.002,
      filterType: 'bandpass',
      freqStart: this.jitter(2100, 0.08),
      q: 2.2,
    });

    // Soft tactile body with fast pitch drop (~420 Hz -> ~190 Hz in 45ms)
    this.playVoice(ctx, {
      startTime: now,
      duration: 0.045,
      freqStart: this.jitter(420, 0.035),
      freqEnd: this.jitter(190, 0.035),
      type: 'triangle',
      gainPeak: 0.075,
      attack: 0.003,
      filterFreqStart: 1700,
      filterFreqEnd: 680,
      filterQ: 0.9,
    });
  }

  playCarouselTick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Primary crisp card-edge micro-snap
    this.playNoiseBurst(ctx, {
      startTime: now,
      duration: 0.011,
      gainPeak: 0.042,
      attack: 0.0015,
      filterType: 'bandpass',
      freqStart: this.jitter(2800, 0.04),
      freqEnd: this.jitter(1850, 0.04),
      q: 2.6,
    });

    // Soft wood/plastic body (~360 Hz -> ~260 Hz, 30ms)
    this.playVoice(ctx, {
      startTime: now,
      duration: 0.03,
      freqStart: this.jitter(360, 0.03),
      freqEnd: this.jitter(260, 0.03),
      type: 'triangle',
      gainPeak: 0.052,
      attack: 0.002,
      filterFreqStart: 1350,
      filterFreqEnd: 580,
      filterQ: 0.85,
    });

    // Subtle secondary organic settle snap (~14ms later)
    this.playNoiseBurst(ctx, {
      startTime: now + 0.014,
      duration: 0.009,
      gainPeak: 0.022,
      attack: 0.0015,
      filterType: 'bandpass',
      freqStart: this.jitter(2150, 0.04),
      q: 3.0,
    });
  }

  /**
   * Filtered noise burst mimicking metallic foil tearing as user drags across the top seam.
   */
  playTearFriction(progress01: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastFrictionAt < 50) return;
    this.lastFrictionAt = nowMs;

    const p = Math.max(0, Math.min(1, progress01));
    const now = ctx.currentTime;

    // Progressive bandpass layer (900 -> 3000 Hz) with smooth envelope
    this.playNoiseBurst(ctx, {
      startTime: now,
      duration: 0.064,
      gainPeak: 0.052 + p * 0.018,
      attack: 0.016,
      filterType: 'bandpass',
      freqStart: this.jitter(900 + p * 2100, 0.03),
      q: 2.7,
      reverbSend: 0.08,
    });

    // Light highpass sheen ("thin aluminum foil")
    this.playNoiseBurst(ctx, {
      startTime: now,
      duration: 0.054,
      gainPeak: 0.016 + p * 0.01,
      attack: 0.014,
      filterType: 'highpass',
      freqStart: this.jitter(4200 + p * 1600, 0.03),
      q: 0.85,
      reverbSend: 0.08,
    });
  }

  playPackTear() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Layered tearing sweep (220ms, 800 -> 4200 Hz)
    this.playNoiseBurst(ctx, {
      startTime: now,
      duration: 0.22,
      gainPeak: 0.11,
      attack: 0.02,
      filterType: 'bandpass',
      freqStart: 800,
      freqEnd: 4200,
      q: 2.1,
      reverbSend: 0.18,
    });

    // Crisp foil highpass edge
    this.playNoiseBurst(ctx, {
      startTime: now + 0.015,
      duration: 0.19,
      gainPeak: 0.042,
      attack: 0.025,
      filterType: 'highpass',
      freqStart: 2400,
      freqEnd: 5400,
      q: 0.8,
      reverbSend: 0.18,
    });

    // Soft mini whoosh
    this.playNoiseBurst(ctx, {
      startTime: now + 0.04,
      duration: 0.2,
      gainPeak: 0.08,
      attack: 0.055,
      filterType: 'bandpass',
      freqStart: 360,
      freqEnd: 1250,
      q: 1.1,
      reverbSend: 0.24,
    });

    // Final harmonic shimmer: two soft notes in a fifth (C5 -> G5) with light reverb
    this.playBellNote(ctx, 523.25, now + 0.155, 0.34, 0.068, 0.72);
    this.playBellNote(ctx, 783.99, now + 0.215, 0.42, 0.074, 0.85);
  }

  playRarityChime(rarity: Rarity) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (rarity === 'comum') {
      this.playBellNote(ctx, 440, now, 0.24, 0.075, 0.45);
      return;
    }

    if (rarity === 'incomum') {
      [493.88, 659.25].forEach((freq, idx) => {
        this.playBellNote(ctx, freq, now + idx * 0.075, 0.28 + idx * 0.04, 0.08, 0.65);
      });
      return;
    }

    if (rarity === 'rara') {
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        this.playBellNote(ctx, freq, now + idx * 0.075, 0.32 + idx * 0.04, 0.086, 0.85);
      });
      return;
    }

    if (rarity === 'epica') {
      // Subtle sustained warm pad underneath
      [293.66, 440].forEach((padFreq) => {
        this.playVoice(ctx, {
          startTime: now,
          duration: 0.76,
          freqStart: padFreq,
          type: 'triangle',
          gainPeak: 0.03,
          attack: 0.085,
          filterFreqStart: 920,
          filterFreqEnd: 480,
          filterQ: 0.7,
          reverbSend: 0.9,
        });
      });

      [587.33, 739.99, 880, 1174.66].forEach((freq, idx) => {
        this.playBellNote(ctx, freq, now + idx * 0.075, 0.38 + idx * 0.045, 0.09, 1.0);
      });
      return;
    }

    // mitica: warm chord bed + soaring crystalline arpeggio
    [329.63, 415.3, 493.88].forEach((padFreq) => {
      this.playVoice(ctx, {
        startTime: now,
        duration: 0.95,
        freqStart: padFreq,
        type: 'triangle',
        gainPeak: 0.028,
        attack: 0.095,
        filterFreqStart: 1050,
        filterFreqEnd: 520,
        filterQ: 0.7,
        reverbSend: 1.0,
      });
    });

    [659.25, 830.61, 987.77, 1318.51, 1661.22].forEach((freq, idx) => {
      this.playBellNote(ctx, freq, now + idx * 0.072, 0.44 + idx * 0.05, 0.094, 1.0);
    });
  }

  playCardFlip(isRareOrHigher = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Paper/card snap: bandpass noise sweep (~1400 -> 2600 Hz, 72ms)
    this.playNoiseBurst(ctx, {
      startTime: now,
      duration: 0.072,
      gainPeak: 0.082,
      attack: 0.008,
      filterType: 'bandpass',
      freqStart: this.jitter(1400, 0.04),
      freqEnd: this.jitter(2600, 0.04),
      q: 2.0,
      reverbSend: 0.14,
    });

    // Short soft tonal body
    this.playVoice(ctx, {
      startTime: now,
      duration: 0.065,
      freqStart: this.jitter(isRareOrHigher ? 420 : 340, 0.03),
      freqEnd: this.jitter(isRareOrHigher ? 520 : 250, 0.03),
      type: 'triangle',
      gainPeak: 0.058,
      attack: 0.005,
      filterFreqStart: 1550,
      filterFreqEnd: 620,
      filterQ: 0.85,
      reverbSend: 0.15,
    });

    // Subtle harmonic shimmer with reverb for rare+ cards
    if (isRareOrHigher) {
      this.playBellNote(ctx, 880, now + 0.045, 0.28, 0.048, 0.88);
      this.playBellNote(ctx, 1318.51, now + 0.09, 0.34, 0.042, 0.95);
    }
  }

  playAttackHit(isSuper = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Physical sub-bass impact (150 Hz -> 45 Hz in 120ms)
    this.playVoice(ctx, {
      startTime: now,
      duration: 0.125,
      freqStart: this.jitter(isSuper ? 162 : 150, 0.03),
      freqEnd: 45,
      type: 'sine',
      gainPeak: isSuper ? 0.2 : 0.16,
      attack: 0.004,
      reverbSend: 0.06,
    });

    // Lowpass noise thud/punch
    this.playNoiseBurst(ctx, {
      startTime: now,
      duration: 0.075,
      gainPeak: isSuper ? 0.14 : 0.11,
      attack: 0.003,
      filterType: 'lowpass',
      freqStart: this.jitter(isSuper ? 960 : 760, 0.04),
      freqEnd: 210,
      q: 1.2,
      reverbSend: 0.08,
    });

    if (isSuper) {
      // Brighter critical crack
      this.playNoiseBurst(ctx, {
        startTime: now,
        duration: 0.045,
        gainPeak: 0.09,
        attack: 0.002,
        filterType: 'bandpass',
        freqStart: this.jitter(2600, 0.04),
        freqEnd: 1200,
        q: 1.8,
        reverbSend: 0.28,
      });

      // Short critical harmonic accent
      this.playVoice(ctx, {
        startTime: now + 0.015,
        duration: 0.18,
        freqStart: 523.25,
        type: 'triangle',
        gainPeak: 0.065,
        attack: 0.006,
        filterFreqStart: 3200,
        filterFreqEnd: 950,
        reverbSend: 0.55,
      });
      this.playVoice(ctx, {
        startTime: now + 0.025,
        duration: 0.2,
        freqStart: 783.99,
        type: 'triangle',
        detune: 4,
        gainPeak: 0.052,
        attack: 0.008,
        filterFreqStart: 3400,
        filterFreqEnd: 1050,
        reverbSend: 0.65,
      });
    }
  }

  playHeal() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm root cushion
    this.playVoice(ctx, {
      startTime: now,
      duration: 0.48,
      freqStart: 261.63,
      type: 'sine',
      gainPeak: 0.032,
      attack: 0.05,
      reverbSend: 0.7,
    });

    // Rising warm arpeggio (root, third, fifth, octave) with opening lowpass + reverb tail
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const startTime = now + idx * 0.068;
      const dur = 0.3 + idx * 0.045;

      this.playVoice(ctx, {
        startTime,
        duration: dur,
        freqStart: freq,
        type: 'triangle',
        detune: -3,
        gainPeak: 0.06,
        attack: 0.024,
        filterFreqStart: freq * 1.35,
        filterFreqEnd: Math.min(freq * 3.6, 5200),
        filterQ: 0.9,
        reverbSend: 0.9,
      });

      this.playVoice(ctx, {
        startTime,
        duration: dur * 0.95,
        freqStart: freq,
        type: 'sine',
        detune: 3,
        gainPeak: 0.042,
        attack: 0.026,
        reverbSend: 0.95,
      });
    });
  }

  playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Polished fanfare lead-in (C5 -> E5 -> G5)
    const leadIn = [523.25, 659.25, 783.99];
    leadIn.forEach((freq, idx) => {
      this.playVoice(ctx, {
        startTime: now + idx * 0.095,
        duration: 0.22,
        freqStart: freq,
        type: 'triangle',
        gainPeak: 0.075,
        attack: 0.015,
        filterFreqStart: 2600,
        filterFreqEnd: 1150,
        filterQ: 0.8,
        reverbSend: 0.65,
      });
    });

    // Full warm final chord (root + third + fifth + octave + low bass root)
    const chordStart = now + 0.29;
    const chordNotes = [
      { freq: 261.63, gain: 0.055 }, // C4 bass support
      { freq: 523.25, gain: 0.068 }, // C5 fundamental
      { freq: 659.25, gain: 0.062 }, // E5 major third
      { freq: 783.99, gain: 0.062 }, // G5 fifth
      { freq: 1046.5, gain: 0.056 }, // C6 octave
    ];

    chordNotes.forEach(({ freq, gain }) => {
      ([-4, 4] as const).forEach((detune) => {
        this.playVoice(ctx, {
          startTime: chordStart,
          duration: 0.82,
          freqStart: freq,
          type: 'triangle',
          detune,
          gainPeak: gain * 0.55,
          attack: 0.026,
          filterFreqStart: 2400,
          filterFreqEnd: 920,
          filterQ: 0.75,
          reverbSend: 1.0,
        });
      });
    });
  }
}

export const soundFx = new AmigoDexAudioEngine();
