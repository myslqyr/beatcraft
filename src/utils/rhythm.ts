import { DURATION_MAP, DRUM_KIT_MAP, PPQ } from '../constants/drumKit';
import { DrumNote, DrumVoice, Measure, NoteDuration, Score, TimeSignature } from '../types/score';

/** Compute exact tick length of a note duration with optional dot or triplet */
export function getDurationTicks(
  duration: NoteDuration,
  dotted?: boolean,
  triplet?: boolean
): number {
  const base = DURATION_MAP[duration].baseTicks;
  if (triplet) {
    // 3 notes in the time of 2 (e.g., 8th triplet = 24 * 2/3 = 16; 16th triplet = 8; quarter triplet = 32)
    return Math.round((base * 2) / 3);
  }
  if (dotted) {
    return Math.round(base * 1.5);
  }
  return base;
}

/** Total ticks in a measure for a given time signature */
export function getMeasureTicks(ts: TimeSignature): number {
  // beatValue = 4 -> each beat is 48 ticks; beatValue = 8 -> each beat is 24 ticks
  return Math.round(ts.beats * ((PPQ * 4) / ts.beatValue));
}

/** Effective time signature at measureIndex (inherits from previous measures or score default) */
export function getEffectiveTimeSignature(score: Score, measureIndex: number): TimeSignature {
  let ts = score.timeSignature;
  for (let i = 0; i <= measureIndex && i < score.measures.length; i++) {
    if (score.measures[i].timeSignature) {
      ts = score.measures[i].timeSignature!;
    }
  }
  return ts;
}

/** Effective BPM at measureIndex */
export function getEffectiveBpm(score: Score, measureIndex: number): number {
  let bpm = score.bpm;
  for (let i = 0; i <= measureIndex && i < score.measures.length; i++) {
    if (score.measures[i].tempo) {
      bpm = score.measures[i].tempo!;
    }
  }
  return bpm;
}

/** Beat group size in ticks for automatic beaming */
export function getBeamGroupTicks(ts: TimeSignature): number {
  if (ts.beatValue === 8 && ts.beats % 3 === 0) {
    // Compound meter (6/8, 9/8, 12/8): group by dotted quarter (3 eighths = 72 ticks)
    return 72;
  }
  // Simple meter (4/4, 3/4, 2/4, 5/4): group by quarter note (48 ticks)
  return 48;
}

export interface ChordEvent {
  tick: number;
  duration: NoteDuration;
  dotted: boolean;
  triplet: boolean;
  durationTicks: number;
  voice: DrumVoice;
  notes: DrumNote[];
  /** Min staffSlot (highest visually) and max staffSlot (lowest visually) */
  minSlot: number;
  maxSlot: number;
}

export interface RestEvent {
  tick: number;
  duration: NoteDuration;
  dotted: boolean;
  durationTicks: number;
  voice: DrumVoice;
  isWholeMeasureRest?: boolean;
}

export interface BeamGroup {
  chords: ChordEvent[];
  voice: DrumVoice;
  isTripletGroup?: boolean;
}

const STANDARD_REST_VALUES: Array<{ ticks: number; duration: NoteDuration; dotted: boolean }> = [
  { ticks: 192, duration: 'whole', dotted: false },
  { ticks: 144, duration: 'half', dotted: true },
  { ticks: 96, duration: 'half', dotted: false },
  { ticks: 72, duration: 'quarter', dotted: true },
  { ticks: 48, duration: 'quarter', dotted: false },
  { ticks: 36, duration: 'eighth', dotted: true },
  { ticks: 24, duration: 'eighth', dotted: false },
  { ticks: 18, duration: 'sixteenth', dotted: true },
  { ticks: 12, duration: 'sixteenth', dotted: false },
  { ticks: 6, duration: 'thirtysecond', dotted: false },
];

/** Decompose a gap [startTick, endTick) into clean musical rests aligned to beat boundaries */
export function decomposeRests(
  startTick: number,
  endTick: number,
  measureTicks: number,
  voice: DrumVoice,
  ts: TimeSignature
): RestEvent[] {
  const gap = endTick - startTick;
  if (gap <= 0) return [];

  // Full empty measure -> centered whole rest
  if (startTick === 0 && endTick === measureTicks) {
    return [
      {
        tick: 0,
        duration: 'whole',
        dotted: false,
        durationTicks: measureTicks,
        voice,
        isWholeMeasureRest: true,
      },
    ];
  }

  const rests: RestEvent[] = [];
  let cursor = startTick;
  const beatTicks = ts.beatValue === 8 && ts.beats % 3 === 0 ? 72 : 48;

  while (cursor < endTick) {
    const remaining = endTick - cursor;
    // Prefer not crossing a beat boundary if we are off-beat
    const nextBeat = Math.ceil((cursor + 1) / beatTicks) * beatTicks;
    const isOnBeat = cursor % beatTicks === 0;
    const maxAllowed = isOnBeat ? remaining : Math.min(remaining, nextBeat - cursor);

    let matched = false;
    for (const rv of STANDARD_REST_VALUES) {
      // Avoid dotted rests when crossing odd boundaries unless compound meter
      if (rv.dotted && ts.beatValue === 4 && rv.ticks === 72 && cursor % 96 !== 0) {
        continue;
      }
      if (rv.ticks <= maxAllowed) {
        rests.push({
          tick: cursor,
          duration: rv.duration,
          dotted: rv.dotted,
          durationTicks: rv.ticks,
          voice,
        });
        cursor += rv.ticks;
        matched = true;
        break;
      }
    }
    if (!matched) {
      // Handle tiny triplet remainders (e.g. 8 or 16 ticks)
      if (remaining >= 16) {
        rests.push({
          tick: cursor,
          duration: 'eighth',
          dotted: false,
          durationTicks: 16,
          voice,
        });
        cursor += 16;
      } else if (remaining >= 8) {
        rests.push({
          tick: cursor,
          duration: 'sixteenth',
          dotted: false,
          durationTicks: 8,
          voice,
        });
        cursor += 8;
      } else {
        break;
      }
    }
  }

  return rests;
}

/**
 * Analyze a measure's notes for a specific voice (or combined single-voice mode)
 * and return sorted chords, auto-generated gap rests, and beam groups.
 */
export function layoutVoiceEvents(
  notes: DrumNote[],
  voice: DrumVoice,
  measureTicks: number,
  ts: TimeSignature,
  twoVoiceMode: boolean
): {
  chords: ChordEvent[];
  rests: RestEvent[];
  beamGroups: BeamGroup[];
} {
  const voiceNotes = twoVoiceMode
    ? notes.filter((n) => DRUM_KIT_MAP[n.piece].voice === voice)
    : voice === 'hands'
    ? notes
    : [];

  if (voiceNotes.length === 0) {
    // In two-voice mode, only show a whole-measure rest in the primary voice ('hands')
    // when the entire measure is empty; if hands has notes and feet is empty, keep feet clean!
    const shouldShowEmptyRest =
      voice === 'hands' && (!twoVoiceMode || notes.length === 0);
    return {
      chords: [],
      rests: shouldShowEmptyRest
        ? decomposeRests(0, measureTicks, measureTicks, voice, ts)
        : [],
      beamGroups: [],
    };
  }

  // Group simultaneous notes at the same tick into a ChordEvent
  const byTick = new Map<number, DrumNote[]>();
  for (const note of voiceNotes) {
    const arr = byTick.get(note.tick) ?? [];
    arr.push(note);
    byTick.set(note.tick, arr);
  }

  const sortedTicks = Array.from(byTick.keys()).sort((a, b) => a - b);
  const chords: ChordEvent[] = [];

  for (let i = 0; i < sortedTicks.length; i++) {
    const tick = sortedTicks[i];
    const group = byTick.get(tick)!;
    // Choose the shortest duration among notes at the same tick for shared stem/beam
    let chosen = group[0];
    let minTicks = getDurationTicks(chosen.duration, chosen.dotted, chosen.triplet);
    for (const n of group) {
      const t = getDurationTicks(n.duration, n.dotted, n.triplet);
      if (t < minTicks) {
        minTicks = t;
        chosen = n;
      }
    }

    // Clamp duration so it doesn't visually overlap the next chord in the same voice
    const nextTick = i + 1 < sortedTicks.length ? sortedTicks[i + 1] : measureTicks;
    const effectiveTicks = Math.min(minTicks, Math.max(6, nextTick - tick));

    let minSlot = Infinity;
    let maxSlot = -Infinity;
    for (const n of group) {
      const slot = DRUM_KIT_MAP[n.piece].staffSlot;
      if (slot < minSlot) minSlot = slot;
      if (slot > maxSlot) maxSlot = slot;
    }

    chords.push({
      tick,
      duration: chosen.duration,
      dotted: Boolean(chosen.dotted),
      triplet: Boolean(chosen.triplet),
      durationTicks: effectiveTicks,
      voice,
      notes: group,
      minSlot,
      maxSlot,
    });
  }

  // Auto-generate rests in gaps between chords
  const rests: RestEvent[] = [];
  let cursor = 0;
  for (const ch of chords) {
    if (ch.tick > cursor) {
      rests.push(...decomposeRests(cursor, ch.tick, measureTicks, voice, ts));
    }
    cursor = Math.max(cursor, ch.tick + ch.durationTicks);
  }
  if (cursor < measureTicks) {
    rests.push(...decomposeRests(cursor, measureTicks, measureTicks, voice, ts));
  }

  // Group beamable chords (eighth, sixteenth, thirtysecond) within each beat group
  const beamGroupTicks = getBeamGroupTicks(ts);
  const beamGroups: BeamGroup[] = [];
  let currentGroup: ChordEvent[] = [];

  const flushGroup = () => {
    if (currentGroup.length >= 2) {
      const allTriplets = currentGroup.every((c) => c.triplet);
      beamGroups.push({
        chords: currentGroup,
        voice,
        isTripletGroup: allTriplets && currentGroup.length === 3,
      });
    }
    currentGroup = [];
  };

  for (const ch of chords) {
    const beamCount = DURATION_MAP[ch.duration].beamCount;
    if (beamCount === 0) {
      flushGroup();
      continue;
    }

    if (currentGroup.length === 0) {
      currentGroup.push(ch);
    } else {
      const prev = currentGroup[currentGroup.length - 1];
      const prevBeat = Math.floor(prev.tick / beamGroupTicks);
      const currBeat = Math.floor(ch.tick / beamGroupTicks);
      const contiguous = prev.tick + prev.durationTicks === ch.tick;

      if (prevBeat === currBeat && contiguous && prev.triplet === ch.triplet) {
        currentGroup.push(ch);
      } else {
        flushGroup();
        currentGroup.push(ch);
      }
    }
  }
  flushGroup();

  return { chords, rests, beamGroups };
}

/**
 * Build linear playback order of measure indices respecting repeat barlines (||: :||)
 * and 1st/2nd endings.
 */
export function buildPlaybackOrder(measures: Measure[]): number[] {
  const order: number[] = [];
  let i = 0;
  let repeatStartIdx = 0;
  const repeatedEndings = new Set<number>();
  let safety = 0;

  while (i < measures.length && safety < 500) {
    safety++;
    const m = measures[i];
    if (m.repeatStart) {
      repeatStartIdx = i;
    }

    // If we are on a second pass through a repeat section and hit ending 1, skip to ending 2
    if (m.ending === 1 && repeatedEndings.has(repeatStartIdx)) {
      let j = i + 1;
      while (j < measures.length && measures[j].ending !== 2) {
        j++;
      }
      i = j;
      continue;
    }

    order.push(i);

    if (m.repeatEnd && !repeatedEndings.has(repeatStartIdx)) {
      repeatedEndings.add(repeatStartIdx);
      i = repeatStartIdx;
      continue;
    }

    i++;
  }

  return order;
}

/** Resolve actual notes of a measure (handling '%' measure repeat sign) */
export function getResolvedMeasureNotes(measures: Measure[], index: number): DrumNote[] {
  let curr = index;
  let guard = 0;
  while (curr > 0 && measures[curr]?.isMeasureRepeat && guard < 16) {
    curr--;
    guard++;
  }
  return measures[curr]?.notes ?? [];
}
