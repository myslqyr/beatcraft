import { PPQ } from '../constants/drumKit';
import { Score } from '../types/score';
import {
  buildPlaybackOrder,
  getEffectiveBpm,
  getEffectiveTimeSignature,
  getMeasureTicks,
  getResolvedMeasureNotes,
} from '../utils/rhythm';
import { drumSynth } from './drumSynth';

export interface PlaybackState {
  isPlaying: boolean;
  currentMeasureIndex: number;
  currentTick: number;
}

export interface PlaybackConfig {
  metronome: boolean;
  loop: boolean;
  loopStartMeasure: number | null;
  loopEndMeasure: number | null;
  speedMultiplier: number; // 0.5 .. 1.5
}

interface ScheduledEvent {
  audioTime: number;
  measureIndex: number;
  tick: number;
}

class PlaybackEngine {
  private score: Score | null = null;
  private config: PlaybackConfig = {
    metronome: false,
    loop: false,
    loopStartMeasure: null,
    loopEndMeasure: null,
    speedMultiplier: 1.0,
  };

  private isPlaying = false;
  private order: number[] = [];
  private orderPos = 0;
  private currentTick = 0;
  private nextStepAudioTime = 0;

  private schedulerTimer: number | null = null;
  private rafId: number | null = null;
  private visualQueue: ScheduledEvent[] = [];

  private onStateChange: ((state: PlaybackState) => void) | null = null;

  public setListener(cb: (state: PlaybackState) => void) {
    this.onStateChange = cb;
  }

  public updateScore(score: Score) {
    this.score = score;
  }

  public updateConfig(partial: Partial<PlaybackConfig>) {
    this.config = { ...this.config, ...partial };
  }

  public start(score: Score, startMeasureIndex = 0, startTick = 0) {
    this.score = score;
    const ctx = drumSynth.getContext();

    // Build playback sequence (either loop range or full expanded repeat order)
    if (
      this.config.loop &&
      this.config.loopStartMeasure !== null &&
      this.config.loopEndMeasure !== null
    ) {
      const a = Math.max(0, Math.min(this.config.loopStartMeasure, this.config.loopEndMeasure));
      const b = Math.min(
        score.measures.length - 1,
        Math.max(this.config.loopStartMeasure, this.config.loopEndMeasure)
      );
      this.order = [];
      for (let i = a; i <= b; i++) this.order.push(i);
      this.orderPos = 0;
      this.currentTick = 0;
    } else {
      this.order = buildPlaybackOrder(score.measures);
      const foundPos = this.order.indexOf(startMeasureIndex);
      this.orderPos = foundPos >= 0 ? foundPos : 0;
      this.currentTick = startTick;
    }

    if (this.order.length === 0) return;

    this.isPlaying = true;
    this.visualQueue = [];
    this.nextStepAudioTime = ctx.currentTime + 0.05;

    this.emitState(this.order[this.orderPos], this.currentTick);

    if (this.schedulerTimer !== null) window.clearInterval(this.schedulerTimer);
    this.schedulerTimer = window.setInterval(() => this.schedule(), 25);

    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafLoop();
  }

  public stop() {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.visualQueue = [];
    this.emitState(this.order[this.orderPos] ?? 0, 0);
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  private schedule() {
    if (!this.isPlaying || !this.score) return;
    const ctx = drumSynth.getContext();
    const lookahead = 0.14; // 140ms lookahead

    // Step in 2-tick increments (GCD of 6, 8, 12, 16, 24, 48 is 2!)
    const STEP_TICKS = 2;

    while (this.nextStepAudioTime < ctx.currentTime + lookahead) {
      if (this.orderPos >= this.order.length) {
        if (this.config.loop) {
          this.orderPos = 0;
          this.currentTick = 0;
        } else {
          // Schedule stop once remaining audio finishes
          const stopDelayMs = Math.max(0, (this.nextStepAudioTime - ctx.currentTime) * 1000 + 80);
          if (this.schedulerTimer !== null) {
            window.clearInterval(this.schedulerTimer);
            this.schedulerTimer = null;
          }
          window.setTimeout(() => {
            if (this.isPlaying) this.stop();
          }, stopDelayMs);
          return;
        }
      }

      const measureIndex = this.order[this.orderPos];
      const ts = getEffectiveTimeSignature(this.score, measureIndex);
      const bpm = getEffectiveBpm(this.score, measureIndex) * this.config.speedMultiplier;
      const measureTicks = getMeasureTicks(ts);
      const secondsPerTick = 60 / (bpm * PPQ);

      // Trigger notes at currentTick
      const notes = getResolvedMeasureNotes(this.score.measures, measureIndex);
      for (const note of notes) {
        if (note.tick === this.currentTick) {
          const velocity = note.accent ? 1.05 : note.ghost ? 0.28 : 0.78;
          drumSynth.playDrum(note.piece, {
            time: this.nextStepAudioTime,
            velocity,
            flam: note.flam,
            hihatState: note.hihatState,
          });
        }
      }

      // Trigger metronome click on beat boundaries
      if (this.config.metronome) {
        const beatTicks = (PPQ * 4) / ts.beatValue;
        if (this.currentTick % beatTicks === 0) {
          drumSynth.playMetronomeClick(this.currentTick === 0, this.nextStepAudioTime);
        }
      }

      // Push visual playhead update every 6 ticks (smooth & lightweight)
      if (this.currentTick % 6 === 0) {
        this.visualQueue.push({
          audioTime: this.nextStepAudioTime,
          measureIndex,
          tick: this.currentTick,
        });
      }

      // Advance
      this.nextStepAudioTime += STEP_TICKS * secondsPerTick;
      this.currentTick += STEP_TICKS;
      if (this.currentTick >= measureTicks) {
        this.currentTick = 0;
        this.orderPos++;
      }
    }
  }

  private rafLoop = () => {
    if (!this.isPlaying) return;
    const ctx = drumSynth.getContext();
    const now = ctx.currentTime;

    let latest: ScheduledEvent | null = null;
    while (this.visualQueue.length > 0 && this.visualQueue[0].audioTime <= now) {
      latest = this.visualQueue.shift()!;
    }
    if (latest) {
      this.emitState(latest.measureIndex, latest.tick);
    }
    this.rafId = requestAnimationFrame(this.rafLoop);
  };

  private emitState(measureIndex: number, tick: number) {
    this.onStateChange?.({
      isPlaying: this.isPlaying,
      currentMeasureIndex: measureIndex,
      currentTick: tick,
    });
  }
}

export const playbackEngine = new PlaybackEngine();
