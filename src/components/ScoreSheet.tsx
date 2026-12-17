import React, { useEffect, useState } from 'react';
import {
  CursorPosition,
  DrumPieceId,
  EditorMode,
  NoteDuration,
  Score,
} from '../types/score';
import { getEffectiveTimeSignature } from '../utils/rhythm';
import { MeasureSvg } from './MeasureSvg';

interface ScoreSheetProps {
  score: Score;
  zoom: number;
  editorMode: EditorMode;
  activeDuration: NoteDuration;
  activeDotted: boolean;
  activeTriplet: boolean;
  activeRestMode: boolean;
  lockedPiece: DrumPieceId | null;
  selectedMeasureIndex: number;
  selectedNoteId: string | null;
  cursor: CursorPosition;
  playhead: { isPlaying: boolean; measureIndex: number; tick: number };
  loopRange: { enabled: boolean; start: number | null; end: number | null };
  onUpdateMeta: (patch: Partial<Pick<Score, 'title' | 'subtitle' | 'composer' | 'bpm'>>) => void;
  onSelectMeasure: (measureIndex: number) => void;
  onSelectNote: (measureIndex: number, noteId: string) => void;
  onPlaceNote: (measureIndex: number, tick: number, piece: DrumPieceId) => void;
  onPlaceRest: (measureIndex: number, tick: number) => void;
  onDeleteNote: (measureIndex: number, noteId: string) => void;
  onAddMeasure: () => void;
}

const SHEET_CONTENT_WIDTH = 1160; // Spacious horizontal width so every quarter-note beat feels wide and balanced

export const ScoreSheet: React.FC<ScoreSheetProps> = ({
  score,
  zoom,
  editorMode,
  activeDuration,
  activeDotted,
  activeTriplet,
  activeRestMode,
  lockedPiece,
  selectedMeasureIndex,
  selectedNoteId,
  cursor,
  playhead,
  loopRange,
  onUpdateMeta,
  onSelectMeasure,
  onSelectNote,
  onPlaceNote,
  onPlaceRest,
  onDeleteNote,
  onAddMeasure,
}) => {
  const [fontReadyTick, setFontReadyTick] = useState(0);

  useEffect(() => {
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) setFontReadyTick((t) => t + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  const perLine = Math.max(1, Math.min(6, score.measuresPerLine));

  // Split measures into systems (rows)
  const systems: number[][] = [];
  for (let i = 0; i < score.measures.length; i += perLine) {
    const row: number[] = [];
    for (let j = i; j < Math.min(i + perLine, score.measures.length); j++) {
      row.push(j);
    }
    systems.push(row);
  }

  return (
    <div className="sheet-viewport">
      <div
        className="sheet-page"
        style={{
          width: `${SHEET_CONTENT_WIDTH + 96}px`,
          transform: `scale(${zoom})`,
          transformOrigin: 'top center',
        }}
      >
        {/* Editable Score Header (MuseScore-style inline editing directly on the page) */}
        <header className="sheet-header">
          <input
            type="text"
            className="sheet-title-input"
            value={score.title}
            placeholder="点击输入鼓谱标题..."
            onChange={(e) => onUpdateMeta({ title: e.target.value })}
          />
          <input
            type="text"
            className="sheet-subtitle-input"
            value={score.subtitle}
            placeholder="副标题 / 曲风说明（可选）"
            onChange={(e) => onUpdateMeta({ subtitle: e.target.value })}
          />

          <div className="sheet-meta-row">
            <div className="sheet-bpm-inline">
              <span className="bpm-note-symbol">♩ =</span>
              <input
                type="number"
                min={30}
                max={300}
                className="sheet-bpm-input"
                value={score.bpm}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) {
                    onUpdateMeta({ bpm: Math.max(30, Math.min(300, val)) });
                  }
                }}
              />
              <span className="bpm-unit">BPM</span>
            </div>

            <div className="sheet-composer-inline">
              <input
                type="text"
                className="sheet-composer-input"
                value={score.composer}
                placeholder="作者 / 编曲"
                onChange={(e) => onUpdateMeta({ composer: e.target.value })}
              />
            </div>
          </div>
        </header>

        {/* Systems (Staff Lines) */}
        <div className="sheet-systems">
          {systems.map((rowIndices, sysIdx) => {
            // MuseScore-style proportional measure widths:
            // Give denser measures (e.g. 16th-note fills) more horizontal room so 8th notes
            // always remain visibly wider than 16th notes, plus fixed overhead for clef/time-sig.
            const overheads = rowIndices.map((mIdx, posInRow) => {
              const m = score.measures[mIdx];
              let extra = 0;
              if (posInRow === 0) extra += 30; // Percussion clef
              if (mIdx === 0 || Boolean(m.timeSignature)) extra += 28; // Time signature
              if (m.repeatStart) extra += 12;
              if (m.repeatEnd) extra += 12;
              return extra;
            });

            const weights = rowIndices.map((mIdx) => {
              const m = score.measures[mIdx];
              if (m.isMeasureRepeat || m.notes.length === 0) return 7;
              const uniqueTicks = new Set(m.notes.map((n) => n.tick)).size;
              // Scale smoothly so a 13-column 16th fill gets noticeably more width than an 8-column groove
              return Math.max(8, uniqueTicks * 1.15 + 2);
            });

            const totalOverhead = overheads.reduce((a, b) => a + b, 0);
            const totalWeight = weights.reduce((a, b) => a + b, 0);
            const distributable = Math.max(200, SHEET_CONTENT_WIDTH - totalOverhead);

            const measureWidths = rowIndices.map((_, posInRow) =>
              Math.floor(overheads[posInRow] + (distributable * weights[posInRow]) / totalWeight)
            );
            // Absorb rounding remainder into last measure so every system row aligns flush right
            const sumW = measureWidths.reduce((a, b) => a + b, 0);
            if (measureWidths.length > 0) {
              measureWidths[measureWidths.length - 1] += SHEET_CONTENT_WIDTH - sumW;
            }

            return (
              <div key={sysIdx} className="sheet-system-row">
                {rowIndices.map((mIdx, posInRow) => {
                  const measure = score.measures[mIdx];
                  const isFirstInSystem = posInRow === 0;
                  const effectiveTs = getEffectiveTimeSignature(score, mIdx);
                  const showTimeSig = mIdx === 0 || Boolean(measure.timeSignature);
                  const width = measureWidths[posInRow];

                  const isInLoopRange =
                    loopRange.enabled &&
                    loopRange.start !== null &&
                    loopRange.end !== null &&
                    mIdx >= Math.min(loopRange.start, loopRange.end) &&
                    mIdx <= Math.max(loopRange.start, loopRange.end);

                  return (
                    <MeasureSvg
                      key={measure.id}
                      measure={measure}
                      measureIndex={mIdx}
                      width={width}
                      isFirstInSystem={isFirstInSystem}
                      isLastMeasure={mIdx === score.measures.length - 1}
                      effectiveTimeSig={effectiveTs}
                      showTimeSig={showTimeSig}
                      twoVoiceMode={score.twoVoiceMode}
                      editorMode={editorMode}
                      activeDuration={activeDuration}
                      activeDotted={activeDotted}
                      activeTriplet={activeTriplet}
                      activeRestMode={activeRestMode}
                      lockedPiece={lockedPiece}
                      isSelectedMeasure={selectedMeasureIndex === mIdx}
                      selectedNoteId={selectedMeasureIndex === mIdx ? selectedNoteId : null}
                      isInLoopRange={isInLoopRange}
                      cursorTick={cursor.measureIndex === mIdx ? cursor.tick : null}
                      playheadTick={
                        playhead.isPlaying && playhead.measureIndex === mIdx
                          ? playhead.tick
                          : null
                      }
                      fontReadyTick={fontReadyTick}
                      onSelectMeasure={onSelectMeasure}
                      onSelectNote={onSelectNote}
                      onPlaceNote={onPlaceNote}
                      onPlaceRest={onPlaceRest}
                      onDeleteNote={onDeleteNote}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Quick Append Measure Button (hidden in print/PDF) */}
        <div className="sheet-footer-actions no-print">
          <button type="button" className="append-measure-btn" onClick={onAddMeasure}>
            + 追加一小节
          </button>
        </div>
      </div>
    </div>
  );
};
