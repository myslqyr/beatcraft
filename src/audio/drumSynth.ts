import { DrumPieceId } from '../types/score';

/**
 * Pure Web Audio API realistic drum kit synthesizer.
 * Zero external audio files required -> 100% offline, instant response.
 */
class DrumSynth {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private openHihatGain: GainNode | null = null;

  public getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public playMetronomeClick(accent: boolean, time?: number) {
    const ctx = this.getContext();
    const t = time ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1350 : 920, t);
    osc.frequency.exponentialRampToValueAtTime(accent ? 800 : 520, t + 0.03);

    gain.gain.setValueAtTime(accent ? 0.35 : 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  public playDrum(
    piece: DrumPieceId,
    options?: {
      time?: number;
      velocity?: number; // 0..1
      flam?: boolean;
      hihatState?: 'open' | 'closed' | null;
    }
  ) {
    const ctx = this.getContext();
    const t = options?.time ?? ctx.currentTime;
    const vel = Math.max(0.08, Math.min(1.2, options?.velocity ?? 0.8));

    // Optional flam grace note ~28ms before main strike
    if (options?.flam) {
      this.triggerPiece(ctx, piece, Math.max(ctx.currentTime, t - 0.028), vel * 0.45, options?.hihatState);
    }
    this.triggerPiece(ctx, piece, t, vel, options?.hihatState);
  }

  private triggerPiece(
    ctx: AudioContext,
    piece: DrumPieceId,
    t: number,
    vel: number,
    hihatState?: 'open' | 'closed' | null
  ) {
    // Allow hihatState override to switch between open/closed sound
    let effectivePiece = piece;
    if ((piece === 'hihat-closed' || piece === 'hihat-open') && hihatState) {
      effectivePiece = hihatState === 'open' ? 'hihat-open' : 'hihat-closed';
    }

    switch (effectivePiece) {
      case 'kick':
        this.playKick(ctx, t, vel);
        break;
      case 'snare':
        this.playSnare(ctx, t, vel);
        break;
      case 'snare-rim':
        this.playRimshot(ctx, t, vel);
        break;
      case 'hihat-closed':
        this.chokeOpenHihat(t);
        this.playHiHat(ctx, t, vel, 0.055, 7800);
        break;
      case 'hihat-open':
        this.playHiHat(ctx, t, vel, 0.42, 6800, true);
        break;
      case 'hihat-pedal':
        this.chokeOpenHihat(t);
        this.playHiHat(ctx, t, vel * 0.75, 0.075, 6200);
        break;
      case 'tom-high':
        this.playTom(ctx, t, vel, 210, 125, 0.24);
        break;
      case 'tom-mid':
        this.playTom(ctx, t, vel, 160, 92, 0.28);
        break;
      case 'tom-floor':
        this.playTom(ctx, t, vel, 112, 62, 0.36);
        break;
      case 'crash':
        this.playCymbal(ctx, t, vel, 1.35, 4800, false);
        break;
      case 'ride':
        this.playCymbal(ctx, t, vel * 0.78, 0.85, 6200, false);
        break;
      case 'ride-bell':
        this.playCymbal(ctx, t, vel * 0.9, 0.7, 5200, true);
        break;
    }
  }

  private chokeOpenHihat(t: number) {
    if (this.openHihatGain) {
      try {
        this.openHihatGain.gain.cancelScheduledValues(t);
        this.openHihatGain.gain.setTargetAtTime(0.0001, t, 0.012);
      } catch {
        // ignore if already finished
      }
      this.openHihatGain = null;
    }
  }

  private playKick(ctx: AudioContext, t: number, vel: number) {
    // Sub body
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.075);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.28);

    gain.gain.setValueAtTime(vel * 0.95, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.34);

    // Beater click transient
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1400, t);
    clickOsc.frequency.exponentialRampToValueAtTime(180, t + 0.02);
    clickGain.gain.setValueAtTime(vel * 0.3, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(t);
    clickOsc.stop(t + 0.03);
  }

  private playSnare(ctx: AudioContext, t: number, vel: number) {
    // Snare wires (bandpass + highpass white noise)
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1400, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(vel * 0.58, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.21);

    // Drum shell body tone
    const osc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(215, t);
    osc.frequency.exponentialRampToValueAtTime(135, t + 0.09);

    bodyGain.gain.setValueAtTime(vel * 0.52, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    osc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  private playRimshot(ctx: AudioContext, t: number, vel: number) {
    // Woody cross-stick click
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(380, t + 0.035);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, t);
    filter.Q.setValueAtTime(2.5, t);

    gain.gain.setValueAtTime(vel * 0.75, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  private playTom(
    ctx: AudioContext,
    t: number,
    vel: number,
    startFreq: number,
    endFreq: number,
    decay: number
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + decay * 0.65);

    gain.gain.setValueAtTime(vel * 0.78, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + decay);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + decay + 0.02);

    // Subtle stick attack
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(startFreq * 4, t);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(vel * 0.18, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(t);
    noise.stop(t + 0.035);
  }

  private playHiHat(
    ctx: AudioContext,
    t: number,
    vel: number,
    decay: number,
    hpFreq: number,
    isOpen = false
  ) {
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(hpFreq, t);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(10200, t);
    bp.Q.setValueAtTime(0.8, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.38, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + decay);

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);

    if (isOpen) {
      this.openHihatGain = gain;
    }

    noise.start(t);
    noise.stop(t + decay + 0.02);
  }

  private playCymbal(
    ctx: AudioContext,
    t: number,
    vel: number,
    decay: number,
    hpFreq: number,
    bellAccent: boolean
  ) {
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(hpFreq, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + decay);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(ctx.destination);
    noise.start(t);
    noise.stop(t + decay + 0.03);

    // Metallic overtone ping (especially pronounced for ride bell)
    const pingFreqs = bellAccent ? [2420, 3680] : [3100, 4650];
    for (const freq of pingFreqs) {
      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      oGain.gain.setValueAtTime(vel * (bellAccent ? 0.22 : 0.05), t);
      oGain.gain.exponentialRampToValueAtTime(0.0008, t + (bellAccent ? 0.45 : 0.25));
      osc.connect(oGain);
      oGain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    }
  }
}

export const drumSynth = new DrumSynth();
