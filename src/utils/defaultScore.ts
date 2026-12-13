import { DrumNote, Measure, Score } from '../types/score';

let idCounter = 1;
export function genId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${(idCounter++).toString(36)}`;
}

export function createEmptyMeasure(): Measure {
  return {
    id: genId('m'),
    notes: [],
  };
}

/** Create a ready-to-play 4-bar Rock groove starter score so the app opens with a great example */
export function createStarterScore(): Score {
  const makeBasicRockBar = (withCrash = false, withOpenHatEnd = false): Measure => {
    const notes: DrumNote[] = [];
    // 8th-note hi-hats across all 8 subdivisions (ticks: 0, 24, 48, 72, 96, 120, 144, 168)
    for (let i = 0; i < 8; i++) {
      const tick = i * 24;
      if (i === 0 && withCrash) {
        notes.push({ id: genId('n'), tick, duration: 'eighth', piece: 'crash', accent: true });
      } else if (i === 7 && withOpenHatEnd) {
        notes.push({
          id: genId('n'),
          tick,
          duration: 'eighth',
          piece: 'hihat-open',
          hihatState: 'open',
        });
      } else {
        notes.push({ id: genId('n'), tick, duration: 'eighth', piece: 'hihat-closed' });
      }
    }
    // Snare on beats 2 & 4 (ticks 48, 144)
    notes.push({ id: genId('n'), tick: 48, duration: 'eighth', piece: 'snare', accent: true });
    notes.push({ id: genId('n'), tick: 144, duration: 'eighth', piece: 'snare', accent: true });
    // Kick on beat 1 (0) and beat 3 (96) and "3&" (120)
    notes.push({ id: genId('n'), tick: 0, duration: 'quarter', piece: 'kick' });
    notes.push({ id: genId('n'), tick: 96, duration: 'eighth', piece: 'kick' });
    notes.push({ id: genId('n'), tick: 120, duration: 'eighth', piece: 'kick' });

    return {
      id: genId('m'),
      notes,
    };
  };

  const makeFillBar = (): Measure => {
    const notes: DrumNote[] = [
      // Beat 1-2 groove
      { id: genId('n'), tick: 0, duration: 'eighth', piece: 'hihat-closed' },
      { id: genId('n'), tick: 0, duration: 'quarter', piece: 'kick' },
      { id: genId('n'), tick: 24, duration: 'eighth', piece: 'hihat-closed' },
      { id: genId('n'), tick: 48, duration: 'eighth', piece: 'hihat-closed' },
      { id: genId('n'), tick: 48, duration: 'eighth', piece: 'snare', accent: true },
      { id: genId('n'), tick: 72, duration: 'eighth', piece: 'hihat-closed' },
      // Beat 3-4 16th-note tom fill
      { id: genId('n'), tick: 96, duration: 'sixteenth', piece: 'snare' },
      { id: genId('n'), tick: 108, duration: 'sixteenth', piece: 'snare' },
      { id: genId('n'), tick: 120, duration: 'sixteenth', piece: 'tom-high' },
      { id: genId('n'), tick: 132, duration: 'sixteenth', piece: 'tom-high' },
      { id: genId('n'), tick: 144, duration: 'sixteenth', piece: 'tom-mid' },
      { id: genId('n'), tick: 156, duration: 'sixteenth', piece: 'tom-mid' },
      { id: genId('n'), tick: 168, duration: 'sixteenth', piece: 'tom-floor' },
      { id: genId('n'), tick: 180, duration: 'sixteenth', piece: 'tom-floor' },
    ];
    return {
      id: genId('m'),
      notes,
    };
  };

  const m1 = makeBasicRockBar(true, false);
  m1.sectionLabel = 'Intro';
  m1.repeatStart = true;

  const m2 = makeBasicRockBar(false, false);
  const m3 = makeBasicRockBar(false, true);
  const m4 = makeFillBar();
  m4.repeatEnd = true;

  return {
    id: genId('score'),
    title: '未命名鼓谱 (Rock Groove)',
    subtitle: '标准架子鼓五线谱示例',
    composer: 'BeatCraft',
    bpm: 112,
    timeSignature: { beats: 4, beatValue: 4 },
    measuresPerLine: 4,
    twoVoiceMode: true,
    measures: [
      m1,
      m2,
      m3,
      m4,
      createEmptyMeasure(),
      createEmptyMeasure(),
      createEmptyMeasure(),
      createEmptyMeasure(),
    ],
  };
}

export function createBlankScore(): Score {
  return {
    id: genId('score'),
    title: '新鼓谱',
    subtitle: '',
    composer: '',
    bpm: 120,
    timeSignature: { beats: 4, beatValue: 4 },
    measuresPerLine: 4,
    twoVoiceMode: true,
    measures: Array.from({ length: 8 }, () => createEmptyMeasure()),
  };
}
