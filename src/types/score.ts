export type DrumPieceId =
  | 'crash'
  | 'ride'
  | 'ride-bell'
  | 'hihat-closed'
  | 'hihat-open'
  | 'hihat-pedal'
  | 'tom-high'
  | 'tom-mid'
  | 'snare'
  | 'snare-rim'
  | 'tom-floor'
  | 'kick';

export type DrumVoice = 'hands' | 'feet';

export type NoteHeadType = 'normal' | 'x' | 'x-circled' | 'diamond';

export type NoteDuration =
  | 'whole'
  | 'half'
  | 'quarter'
  | 'eighth'
  | 'sixteenth'
  | 'thirtysecond';

export interface TimeSignature {
  beats: number;      // e.g. 4, 3, 6, 5, 7, 12
  beatValue: number;  // e.g. 4, 8
}

export interface DrumNote {
  id: string;
  /** Start tick within measure (PPQ = 48 per quarter note) */
  tick: number;
  duration: NoteDuration;
  dotted?: boolean;
  triplet?: boolean;
  piece: DrumPieceId;
  accent?: boolean;
  ghost?: boolean;
  flam?: boolean;
  hihatState?: 'open' | 'closed' | null;
}

export interface Measure {
  id: string;
  /** Optional mid-song time signature override starting at this measure */
  timeSignature?: TimeSignature;
  /** Optional mid-song tempo (BPM) override starting at this measure */
  tempo?: number;
  /** Section marker above measure, e.g. Intro, Verse, Chorus */
  sectionLabel?: string;
  /** Start repeat barline ||: */
  repeatStart?: boolean;
  /** End repeat barline :|| */
  repeatEnd?: boolean;
  /** Volta bracket 1st / 2nd ending */
  ending?: 1 | 2 | null;
  /** Measure repeat sign (%) — repeats previous measure during playback */
  isMeasureRepeat?: boolean;
  notes: DrumNote[];
}

export interface Score {
  id: string;
  title: string;
  subtitle: string;
  composer: string;
  bpm: number;
  timeSignature: TimeSignature;
  measuresPerLine: number;
  twoVoiceMode: boolean;
  measures: Measure[];
}

export interface DrumPieceDef {
  id: DrumPieceId;
  name: string;
  nameZh: string;
  shortName: string;
  /**
   * Vertical staff slot:
   * 0 = top line (F5)
   * 1 = E5 space
   * 2 = D5 line
   * 3 = C5 space (Snare)
   * 4 = B4 middle line
   * 5 = A4 space (Floor Tom)
   * 6 = G4 line
   * 7 = F4 space (Kick)
   * 8 = E4 bottom line
   * Negative = above top line; >8 = below bottom line
   */
  staffSlot: number;
  noteHead: NoteHeadType;
  voice: DrumVoice;
  shortcut: string;
  defaultHihatState?: 'open' | 'closed' | null;
  color: string;
}

export type EditorMode = 'input' | 'select';

export interface CursorPosition {
  measureIndex: number;
  tick: number;
}

export interface ElectronAPI {
  openFile: () => Promise<{ canceled: boolean; filePath?: string; content?: string }>;
  saveFile: (args: { filePath?: string | null; content: string; defaultName?: string }) => Promise<{ canceled: boolean; filePath?: string }>;
  saveFileAs: (args: { content: string; defaultName?: string }) => Promise<{ canceled: boolean; filePath?: string }>;
  exportPdf: (args: { defaultName?: string }) => Promise<{ canceled: boolean; filePath?: string; error?: string }>;
  printScore: () => Promise<void>;
  onMenuAction: (cb: (action: string) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
