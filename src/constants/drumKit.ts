import { DrumPieceDef, DrumPieceId, NoteDuration } from '../types/score';

/**
 * Standard PAS / MuseScore drum kit notation mapping.
 * Ordered top-to-bottom on the 5-line percussion staff.
 */
export const DRUM_KIT: DrumPieceDef[] = [
  {
    id: 'crash',
    name: 'Crash Cymbal',
    nameZh: '吊镲',
    shortName: 'CR',
    staffSlot: -2,
    noteHead: 'x-circled',
    voice: 'hands',
    shortcut: 'C',
    color: '#d97706',
  },
  {
    id: 'hihat-closed',
    name: 'Closed Hi-Hat',
    nameZh: '闭镲',
    shortName: 'HH',
    staffSlot: -1,
    noteHead: 'x',
    voice: 'hands',
    shortcut: 'H',
    color: '#0284c7',
  },
  {
    id: 'hihat-open',
    name: 'Open Hi-Hat',
    nameZh: '开镲',
    shortName: 'OH',
    staffSlot: -1,
    noteHead: 'x',
    voice: 'hands',
    shortcut: 'O',
    defaultHihatState: 'open',
    color: '#0ea5e9',
  },
  {
    id: 'ride',
    name: 'Ride Cymbal',
    nameZh: '叮叮镲',
    shortName: 'RD',
    staffSlot: 0,
    noteHead: 'x',
    voice: 'hands',
    shortcut: 'R',
    color: '#b45309',
  },
  {
    id: 'ride-bell',
    name: 'Ride Bell',
    nameZh: '镲帽',
    shortName: 'RB',
    staffSlot: 0,
    noteHead: 'diamond',
    voice: 'hands',
    shortcut: 'E',
    color: '#ca8a04',
  },
  {
    id: 'tom-high',
    name: 'High Tom',
    nameZh: '高音通鼓',
    shortName: 'T1',
    staffSlot: 1,
    noteHead: 'normal',
    voice: 'hands',
    shortcut: 'T',
    color: '#7c3aed',
  },
  {
    id: 'tom-mid',
    name: 'Mid Tom',
    nameZh: '中音通鼓',
    shortName: 'T2',
    staffSlot: 2,
    noteHead: 'normal',
    voice: 'hands',
    shortcut: 'Y',
    color: '#6d28d9',
  },
  {
    id: 'snare',
    name: 'Snare Drum',
    nameZh: '军鼓',
    shortName: 'SD',
    staffSlot: 3,
    noteHead: 'normal',
    voice: 'hands',
    shortcut: 'S',
    color: '#dc2626',
  },
  {
    id: 'snare-rim',
    name: 'Cross-Stick / Rim',
    nameZh: '军鼓边击',
    shortName: 'RS',
    staffSlot: 3,
    noteHead: 'x',
    voice: 'hands',
    shortcut: 'X',
    color: '#ea580c',
  },
  {
    id: 'tom-floor',
    name: 'Floor Tom',
    nameZh: '落地通鼓',
    shortName: 'FT',
    staffSlot: 5,
    noteHead: 'normal',
    voice: 'hands',
    shortcut: 'F',
    color: '#4f46e5',
  },
  {
    id: 'kick',
    name: 'Bass Drum (Kick)',
    nameZh: '底鼓',
    shortName: 'BD',
    staffSlot: 7,
    noteHead: 'normal',
    voice: 'feet',
    shortcut: 'B',
    color: '#1e293b',
  },
  {
    id: 'hihat-pedal',
    name: 'Hi-Hat Pedal',
    nameZh: '踩镲脚',
    shortName: 'HP',
    staffSlot: 9,
    noteHead: 'x',
    voice: 'feet',
    shortcut: 'P',
    color: '#0369a1',
  },
];

export const DRUM_KIT_MAP: Record<DrumPieceId, DrumPieceDef> = DRUM_KIT.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DrumPieceId, DrumPieceDef>
);

/**
 * Maps a clicked staff slot (-2..9) to the default drum piece on that slot
 * when the user is in "Auto-detect from staff line/space" mode.
 */
export const SLOT_TO_DEFAULT_PIECE: Record<number, DrumPieceId> = {
  [-3]: 'crash',
  [-2]: 'crash',
  [-1]: 'hihat-closed',
  0: 'ride',
  1: 'tom-high',
  2: 'tom-mid',
  3: 'snare',
  4: 'snare',
  5: 'tom-floor',
  6: 'tom-floor',
  7: 'kick',
  8: 'kick',
  9: 'hihat-pedal',
  10: 'hihat-pedal',
};

export interface DurationDef {
  id: NoteDuration;
  label: string;
  labelZh: string;
  shortcut: string; // MuseScore convention: 2=32nd, 3=16th, 4=8th, 5=quarter, 6=half, 7=whole
  baseTicks: number; // PPQ = 48
  beamCount: number;
}

export const PPQ = 48;

export const DURATION_DEFS: DurationDef[] = [
  { id: 'thirtysecond', label: '1/32', labelZh: '三十二分音符', shortcut: '2', baseTicks: 6, beamCount: 3 },
  { id: 'sixteenth', label: '1/16', labelZh: '十六分音符', shortcut: '3', baseTicks: 12, beamCount: 2 },
  { id: 'eighth', label: '1/8', labelZh: '八分音符', shortcut: '4', baseTicks: 24, beamCount: 1 },
  { id: 'quarter', label: '1/4', labelZh: '四分音符', shortcut: '5', baseTicks: 48, beamCount: 0 },
  { id: 'half', label: '1/2', labelZh: '二分音符', shortcut: '6', baseTicks: 96, beamCount: 0 },
  { id: 'whole', label: '1/1', labelZh: '全音符', shortcut: '7', baseTicks: 192, beamCount: 0 },
];

export const DURATION_MAP: Record<NoteDuration, DurationDef> = DURATION_DEFS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<NoteDuration, DurationDef>
);

export const TIME_SIGNATURE_PRESETS = [
  { beats: 4, beatValue: 4, label: '4/4' },
  { beats: 3, beatValue: 4, label: '3/4' },
  { beats: 2, beatValue: 4, label: '2/4' },
  { beats: 6, beatValue: 8, label: '6/8' },
  { beats: 12, beatValue: 8, label: '12/8' },
  { beats: 5, beatValue: 4, label: '5/4' },
  { beats: 7, beatValue: 8, label: '7/8' },
  { beats: 9, beatValue: 8, label: '9/8' },
];

export const SECTION_PRESETS = [
  'Intro',
  'Verse',
  'Pre-Chorus',
  'Chorus',
  'Bridge',
  'Guitar Solo',
  'Drum Fill',
  'Outro',
];
