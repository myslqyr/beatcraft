import React, { useMemo, useState } from 'react';
import {
  DRUM_KIT_MAP,
  DURATION_MAP,
  SLOT_TO_DEFAULT_PIECE,
} from '../constants/drumKit';
import {
  DrumNote,
  DrumPieceId,
  EditorMode,
  Measure,
  NoteDuration,
  TimeSignature,
} from '../types/score';
import {
  BeamGroup,
  ChordEvent,
  getDurationTicks,
  getMeasureTicks,
  layoutVoiceEvents,
  RestEvent,
} from '../utils/rhythm';

export const LINE_SPACING = 10;
export const HALF_SPACE = LINE_SPACING / 2;
export const TOP_LINE_Y = 64;
export const BOTTOM_LINE_Y = TOP_LINE_Y + 4 * LINE_SPACING; // 104
export const MEASURE_HEIGHT = 154;

export function slotToY(slot: number): number {
  return TOP_LINE_Y + slot * HALF_SPACE;
}

export function yToSlot(y: number): number {
  const raw = Math.round((y - TOP_LINE_Y) / HALF_SPACE);
  return Math.max(-2, Math.min(9, raw));
}

interface MeasureSvgProps {
  measure: Measure;
  measureIndex: number;
  width: number;
  isFirstInSystem: boolean;
  isLastMeasure: boolean;
  effectiveTimeSig: TimeSignature;
  showTimeSig: boolean;
  twoVoiceMode: boolean;
  editorMode: EditorMode;
  activeDuration: NoteDuration;
  activeDotted: boolean;
  activeTriplet: boolean;
  activeRestMode: boolean;
  lockedPiece: DrumPieceId | null;
  isSelectedMeasure: boolean;
  selectedNoteId: string | null;
  isInLoopRange: boolean;
  cursorTick: number | null;
  playheadTick: number | null;
  onSelectMeasure: (measureIndex: number) => void;
  onSelectNote: (measureIndex: number, noteId: string) => void;
  onPlaceNote: (measureIndex: number, tick: number, piece: DrumPieceId) => void;
  onPlaceRest: (measureIndex: number, tick: number) => void;
  onDeleteNote: (measureIndex: number, noteId: string) => void;
}

export const MeasureSvg: React.FC<MeasureSvgProps> = ({
  measure,
  measureIndex,
  width,
  isFirstInSystem,
  isLastMeasure,
  effectiveTimeSig,
  showTimeSig,
  twoVoiceMode,
  editorMode,
  activeDuration,
  activeDotted,
  activeTriplet,
  activeRestMode,
  lockedPiece,
  isSelectedMeasure,
  selectedNoteId,
  isInLoopRange,
  cursorTick,
  playheadTick,
  onSelectMeasure,
  onSelectNote,
  onPlaceNote,
  onPlaceRest,
  onDeleteNote,
}) => {
  const [hoverInfo, setHoverInfo] = useState<{
    tick: number;
    piece: DrumPieceId;
    x: number;
    y: number;
  } | null>(null);

  const measureTicks = getMeasureTicks(effectiveTimeSig);

  // Horizontal content padding inside the measure
  const clefWidth = isFirstInSystem ? 26 : 0;
  const timeSigWidth = showTimeSig ? 24 : 0;
  const repeatStartPad = measure.repeatStart ? 10 : 0;
  const leftPad = 14 + clefWidth + timeSigWidth + repeatStartPad;
  const rightPad = measure.repeatEnd ? 22 : isLastMeasure ? 18 : 14;
  const usableWidth = Math.max(40, width - leftPad - rightPad);

  const tickToX = (tick: number) => leftPad + (tick / measureTicks) * usableWidth;

  const handsLayout = useMemo(
    () =>
      measure.isMeasureRepeat
        ? { chords: [], rests: [], beamGroups: [] }
        : layoutVoiceEvents(measure.notes, 'hands', measureTicks, effectiveTimeSig, twoVoiceMode),
    [measure.notes, measure.isMeasureRepeat, measureTicks, effectiveTimeSig, twoVoiceMode]
  );

  const feetLayout = useMemo(
    () =>
      measure.isMeasureRepeat || !twoVoiceMode
        ? { chords: [], rests: [], beamGroups: [] }
        : layoutVoiceEvents(measure.notes, 'feet', measureTicks, effectiveTimeSig, twoVoiceMode),
    [measure.notes, measure.isMeasureRepeat, measureTicks, effectiveTimeSig, twoVoiceMode]
  );

  // Map chord ticks that belong to beam groups so we don't draw individual flags on them
  const beamedChordKeys = useMemo(() => {
    const set = new Set<string>();
    for (const bg of [...handsLayout.beamGroups, ...feetLayout.beamGroups]) {
      for (const ch of bg.chords) {
        set.add(`${bg.voice}:${ch.tick}`);
      }
    }
    return set;
  }, [handsLayout.beamGroups, feetLayout.beamGroups]);

  const computeGridHit = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = MEASURE_HEIGHT / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const stepTicks = Math.max(6, getDurationTicks(activeDuration, activeDotted, activeTriplet));
    const relX = Math.max(0, Math.min(usableWidth - 1, x - leftPad));
    const rawTick = (relX / usableWidth) * measureTicks;
    let snappedTick = Math.floor(rawTick / stepTicks) * stepTicks;
    if (snappedTick >= measureTicks) {
      snappedTick = Math.max(0, measureTicks - stepTicks);
    }

    const slot = yToSlot(y);
    const piece = lockedPiece ?? SLOT_TO_DEFAULT_PIECE[slot] ?? 'snare';
    const pieceSlot = DRUM_KIT_MAP[piece].staffSlot;

    return {
      tick: snappedTick,
      piece,
      x: tickToX(snappedTick),
      y: slotToY(pieceSlot),
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (editorMode !== 'input' || measure.isMeasureRepeat) {
      if (hoverInfo) setHoverInfo(null);
      return;
    }
    setHoverInfo(computeGridHit(e));
  };

  const handleMouseLeave = () => {
    if (hoverInfo) setHoverInfo(null);
  };

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    onSelectMeasure(measureIndex);
    if (editorMode !== 'input' || measure.isMeasureRepeat) return;
    const hit = computeGridHit(e);
    if (activeRestMode) {
      onPlaceRest(measureIndex, hit.tick);
    } else {
      onPlaceNote(measureIndex, hit.tick, hit.piece);
    }
  };

  const renderNoteHead = (
    note: DrumNote,
    x: number,
    y: number,
    isSelected: boolean,
    isGhostPreview = false
  ) => {
    const def = DRUM_KIT_MAP[note.piece];
    const fill = isGhostPreview
      ? 'rgba(37, 99, 235, 0.55)'
      : isSelected
      ? '#2563eb'
      : '#111827';
    const stroke = fill;
    const isHollow = note.duration === 'whole' || note.duration === 'half';

    return (
      <g
        key={note.id}
        className={isGhostPreview ? 'pointer-events-none' : 'cursor-pointer'}
        onClick={(e) => {
          if (isGhostPreview) return;
          if (editorMode === 'select') {
            e.stopPropagation();
            onSelectNote(measureIndex, note.id);
          }
        }}
        onContextMenu={(e) => {
          if (isGhostPreview) return;
          e.preventDefault();
          e.stopPropagation();
          onDeleteNote(measureIndex, note.id);
        }}
      >
        {/* Ledger line for Crash (slot <= -2) */}
        {def.staffSlot <= -2 && (
          <line
            x1={x - 9}
            y1={slotToY(-2)}
            x2={x + 9}
            y2={slotToY(-2)}
            stroke={isGhostPreview ? 'rgba(37,99,235,0.4)' : '#111827'}
            strokeWidth={1.1}
          />
        )}

        {/* Flam grace note */}
        {note.flam && !isGhostPreview && (
          <g>
            <ellipse
              cx={x - 10}
              cy={y + 1}
              rx={2.7}
              ry={2}
              transform={`rotate(-18 ${x - 10} ${y + 1})`}
              fill={fill}
            />
            <line x1={x - 7.5} y1={y + 1} x2={x - 7.5} y2={y - 12} stroke={stroke} strokeWidth={1} />
            <line x1={x - 11} y1={y - 5} x2={x - 4.5} y2={y - 10} stroke={stroke} strokeWidth={1} />
            <path
              d={`M ${x - 9} ${y + 4} Q ${x - 5} ${y + 7} ${x - 3} ${y + 3}`}
              fill="none"
              stroke={stroke}
              strokeWidth={0.9}
            />
          </g>
        )}

        {/* Ghost note parentheses */}
        {note.ghost && (
          <g fill="none" stroke={stroke} strokeWidth={1.1}>
            <path d={`M ${x - 7.5} ${y - 4.5} Q ${x - 10.5} ${y} ${x - 7.5} ${y + 4.5}`} />
            <path d={`M ${x + 7.5} ${y - 4.5} Q ${x + 10.5} ${y} ${x + 7.5} ${y + 4.5}`} />
          </g>
        )}

        {/* Actual Notehead shape */}
        {def.noteHead === 'normal' && (
          <ellipse
            cx={x}
            cy={y}
            rx={5.1}
            ry={3.6}
            transform={`rotate(-18 ${x} ${y})`}
            fill={isHollow ? '#ffffff' : fill}
            stroke={stroke}
            strokeWidth={isHollow ? 1.6 : 0.6}
          />
        )}
        {def.noteHead === 'x' && (
          <g stroke={stroke} strokeWidth={1.75} strokeLinecap="round">
            <line x1={x - 4.2} y1={y - 4.2} x2={x + 4.2} y2={y + 4.2} />
            <line x1={x + 4.2} y1={y - 4.2} x2={x - 4.2} y2={y + 4.2} />
          </g>
        )}
        {def.noteHead === 'x-circled' && (
          <g stroke={stroke} strokeLinecap="round">
            <circle cx={x} cy={y} r={6.1} fill="none" strokeWidth={1.25} />
            <line x1={x - 3.8} y1={y - 3.8} x2={x + 3.8} y2={y + 3.8} strokeWidth={1.6} />
            <line x1={x + 3.8} y1={y - 3.8} x2={x - 3.8} y2={y + 3.8} strokeWidth={1.6} />
          </g>
        )}
        {def.noteHead === 'diamond' && (
          <polygon
            points={`${x},${y - 4.5} ${x + 5.2},${y} ${x},${y + 4.5} ${x - 5.2},${y}`}
            fill={isHollow ? '#ffffff' : fill}
            stroke={stroke}
            strokeWidth={1.4}
          />
        )}

        {/* Augmentation Dot */}
        {note.dotted && <circle cx={x + 8.5} cy={y - 1} r={1.8} fill={fill} />}

        {/* Accent > */}
        {note.accent && (
          <path
            d={`M ${x - 4.5} ${TOP_LINE_Y - 24} L ${x + 4.5} ${TOP_LINE_Y - 21} L ${x - 4.5} ${TOP_LINE_Y - 18}`}
            fill="none"
            stroke={stroke}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Open (o) / Closed (+) Hi-Hat Articulation */}
        {note.hihatState === 'open' && (
          <circle
            cx={x}
            cy={TOP_LINE_Y - 14}
            r={3.2}
            fill="none"
            stroke={stroke}
            strokeWidth={1.3}
          />
        )}
        {note.hihatState === 'closed' && (
          <g stroke={stroke} strokeWidth={1.4} strokeLinecap="round">
            <line x1={x - 3.2} y1={TOP_LINE_Y - 14} x2={x + 3.2} y2={TOP_LINE_Y - 14} />
            <line x1={x} y1={TOP_LINE_Y - 17.2} x2={x} y2={TOP_LINE_Y - 10.8} />
          </g>
        )}
      </g>
    );
  };

  const getStemTipY = (chord: ChordEvent): number => {
    const isUp = !twoVoiceMode || chord.voice === 'hands';
    if (isUp) {
      return Math.min(TOP_LINE_Y - 20, slotToY(chord.minSlot) - 24);
    }
    return Math.max(BOTTOM_LINE_Y + 24, slotToY(chord.maxSlot) + 24);
  };

  const renderChordsAndStems = (chords: ChordEvent[]) => {
    return chords.map((ch) => {
      const x = tickToX(ch.tick);
      const isUp = !twoVoiceMode || ch.voice === 'hands';
      const stemX = isUp ? x + 4.6 : x - 4.6;
      const isWhole = ch.duration === 'whole';
      const isBeamed = beamedChordKeys.has(`${ch.voice}:${ch.tick}`);
      const beamCount = DURATION_MAP[ch.duration].beamCount;
      const startY = isUp ? slotToY(ch.maxSlot) : slotToY(ch.minSlot);
      const tipY = getStemTipY(ch);

      return (
        <g key={`${ch.voice}_${ch.tick}`}>
          {/* Stem (skip for whole notes; beamed chords have stems drawn inside renderBeamGroups) */}
          {!isWhole && !isBeamed && (
            <>
              <line
                x1={stemX}
                y1={startY}
                x2={stemX}
                y2={tipY}
                stroke="#111827"
                strokeWidth={1.35}
              />
              {/* Unbeamed flags */}
              {beamCount > 0 &&
                Array.from({ length: beamCount }).map((_, fi) => {
                  const fy = isUp ? tipY + fi * 5.5 : tipY - fi * 5.5;
                  const dir = isUp ? 1 : -1;
                  return (
                    <path
                      key={fi}
                      d={`M ${stemX} ${fy} C ${stemX + 6} ${fy + 3 * dir}, ${stemX + 8} ${fy + 9 * dir}, ${stemX + 3.5} ${fy + 13 * dir}`}
                      fill="none"
                      stroke="#111827"
                      strokeWidth={1.8}
                      strokeLinecap="round"
                    />
                  );
                })}
            </>
          )}

          {/* Noteheads in this chord */}
          {ch.notes.map((note) => {
            const ny = slotToY(DRUM_KIT_MAP[note.piece].staffSlot);
            return renderNoteHead(note, x, ny, note.id === selectedNoteId);
          })}
        </g>
      );
    });
  };

  const renderBeamGroups = (groups: BeamGroup[]) => {
    return groups.map((group, gi) => {
      const isUp = !twoVoiceMode || group.voice === 'hands';
      const first = group.chords[0];
      const last = group.chords[group.chords.length - 1];
      const x1 = tickToX(first.tick) + (isUp ? 4.6 : -4.6);
      const x2 = tickToX(last.tick) + (isUp ? 4.6 : -4.6);

      // Compute uniform horizontal beam Y that clears every chord in the group
      const beamY = isUp
        ? Math.min(...group.chords.map((c) => getStemTipY(c)))
        : Math.max(...group.chords.map((c) => getStemTipY(c)));

      const dir = isUp ? 1 : -1;
      const beamGap = 5.5;

      // Sub-beam helper for 16th (level 2) & 32nd (level 3)
      const renderBeamLevel = (level: number) => {
        const yOffset = (level - 1) * beamGap * dir;
        const y = beamY + yOffset;
        const segments: React.ReactNode[] = [];
        let segStart: number | null = null;

        for (let i = 0; i < group.chords.length; i++) {
          const hasLevel = DURATION_MAP[group.chords[i].duration].beamCount >= level;
          if (hasLevel && segStart === null) {
            segStart = i;
          }
          const isEnd = i === group.chords.length - 1;
          const nextHas = !isEnd && DURATION_MAP[group.chords[i + 1].duration].beamCount >= level;

          if (segStart !== null && (!nextHas || isEnd)) {
            const sx1 = tickToX(group.chords[segStart].tick) + (isUp ? 4.6 : -4.6);
            if (segStart === i) {
              // Single note needs a partial stub beam
              const stubDir = i === group.chords.length - 1 ? -1 : 1;
              segments.push(
                <line
                  key={`b_${level}_${i}`}
                  x1={sx1}
                  y1={y}
                  x2={sx1 + 9 * stubDir}
                  y2={y}
                  stroke="#111827"
                  strokeWidth={3.2}
                />
              );
            } else {
              const sx2 = tickToX(group.chords[i].tick) + (isUp ? 4.6 : -4.6);
              segments.push(
                <line
                  key={`b_${level}_${i}`}
                  x1={sx1}
                  y1={y}
                  x2={sx2}
                  y2={y}
                  stroke="#111827"
                  strokeWidth={3.2}
                />
              );
            }
            segStart = null;
          }
        }
        return segments;
      };

      return (
        <g key={`bg_${group.voice}_${gi}`}>
          {/* Stems from each chord up/down to beamY */}
          {group.chords.map((ch) => {
            const sx = tickToX(ch.tick) + (isUp ? 4.6 : -4.6);
            const startY = isUp ? slotToY(ch.maxSlot) : slotToY(ch.minSlot);
            return (
              <line
                key={`st_${ch.tick}`}
                x1={sx}
                y1={startY}
                x2={sx}
                y2={beamY}
                stroke="#111827"
                strokeWidth={1.35}
              />
            );
          })}

          {/* Primary 8th beam */}
          <line x1={x1} y1={beamY} x2={x2} y2={beamY} stroke="#111827" strokeWidth={3.5} />
          {/* Secondary 16th beam */}
          {renderBeamLevel(2)}
          {/* Tertiary 32nd beam */}
          {renderBeamLevel(3)}

          {/* Triplet '3' numeral */}
          {group.isTripletGroup && (
            <text
              x={(x1 + x2) / 2}
              y={isUp ? beamY - 5 : beamY + 13}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight="bold"
              fontStyle="italic"
              fill="#111827"
            >
              3
            </text>
          )}
        </g>
      );
    });
  };

  const renderRests = (rests: RestEvent[]) => {
    return rests.map((r, i) => {
      const x = r.isWholeMeasureRest ? leftPad + usableWidth / 2 : tickToX(r.tick);
      const baseY = twoVoiceMode && r.voice === 'feet' ? BOTTOM_LINE_Y - 8 : TOP_LINE_Y + 20;

      return (
        <g key={`rest_${r.voice}_${r.tick}_${i}`} opacity={0.85}>
          {r.duration === 'whole' && (
            <rect x={x - 6} y={TOP_LINE_Y + LINE_SPACING} width={12} height={4.5} fill="#1f2937" />
          )}
          {r.duration === 'half' && (
            <rect
              x={x - 6}
              y={TOP_LINE_Y + 2 * LINE_SPACING - 4.5}
              width={12}
              height={4.5}
              fill="#1f2937"
            />
          )}
          {r.duration === 'quarter' && (
            <path
              d={`M ${x - 2.5} ${baseY - 10} L ${x + 3.5} ${baseY - 4} L ${x - 2} ${baseY + 2} L ${x + 3.5} ${baseY + 7} C ${x - 1} ${baseY + 6}, ${x - 3} ${baseY + 10}, ${x + 1.5} ${baseY + 12}`}
              fill="none"
              stroke="#1f2937"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {(r.duration === 'eighth' ||
            r.duration === 'sixteenth' ||
            r.duration === 'thirtysecond') && (
            <g stroke="#1f2937" fill="#1f2937">
              <circle cx={x - 2} cy={baseY - 4} r={2.1} />
              <path
                d={`M ${x - 1} ${baseY - 3} Q ${x + 4} ${baseY - 2} ${x + 4} ${baseY - 7} L ${x - 1.5} ${baseY + 9}`}
                fill="none"
                strokeWidth={1.6}
                strokeLinecap="round"
              />
              {(r.duration === 'sixteenth' || r.duration === 'thirtysecond') && (
                <>
                  <circle cx={x - 3.5} cy={baseY + 2} r={1.9} />
                  <path
                    d={`M ${x - 2.5} ${baseY + 3} Q ${x + 2} ${baseY + 4} ${x + 2.5} ${baseY - 1}`}
                    fill="none"
                    strokeWidth={1.5}
                  />
                </>
              )}
              {r.duration === 'thirtysecond' && <circle cx={x - 5} cy={baseY + 7.5} r={1.7} />}
            </g>
          )}
          {r.dotted && <circle cx={x + 7.5} cy={baseY - 3} r={1.6} fill="#1f2937" />}
        </g>
      );
    });
  };

  return (
    <svg
      width={width}
      height={MEASURE_HEIGHT}
      viewBox={`0 0 ${width} ${MEASURE_HEIGHT}`}
      className="select-none overflow-visible shrink-0"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
    >
      {/* Background highlight for selected measure or loop range */}
      {isInLoopRange && (
        <rect
          x={0}
          y={TOP_LINE_Y - 12}
          width={width}
          height={BOTTOM_LINE_Y - TOP_LINE_Y + 24}
          fill="rgba(16, 185, 129, 0.08)"
          className="no-print"
        />
      )}
      {isSelectedMeasure && (
        <rect
          x={1}
          y={TOP_LINE_Y - 14}
          width={width - 2}
          height={BOTTOM_LINE_Y - TOP_LINE_Y + 28}
          rx={3}
          fill="rgba(37, 99, 235, 0.05)"
          stroke="rgba(37, 99, 235, 0.45)"
          strokeWidth={1.2}
          strokeDasharray="4 2"
          className="no-print"
        />
      )}

      {/* Measure Number (shown on first measure of each line, or every 4 bars) */}
      {(isFirstInSystem || measureIndex % 4 === 0) && (
        <text
          x={3}
          y={TOP_LINE_Y - 22}
          fontSize={10}
          fill="#6b7280"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {measureIndex + 1}
        </text>
      )}

      {/* Section Label (Intro, Verse, Chorus...) */}
      {measure.sectionLabel && (
        <g transform={`translate(${leftPad - 4}, 14)`}>
          <rect
            x={-4}
            y={-11}
            width={Math.max(44, measure.sectionLabel.length * 8.2 + 12)}
            height={17}
            rx={3}
            fill="#1e293b"
          />
          <text
            x={2}
            y={1}
            fontSize={11}
            fontWeight={700}
            fill="#ffffff"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            {measure.sectionLabel}
          </text>
        </g>
      )}

      {/* Mid-song Tempo Change marker */}
      {measure.tempo && (
        <text
          x={measure.sectionLabel ? leftPad + 72 : leftPad}
          y={16}
          fontSize={11.5}
          fontWeight={700}
          fill="#111827"
          fontFamily="Georgia, serif"
        >
          ♩ = {measure.tempo}
        </text>
      )}

      {/* 1st / 2nd Ending Volta Bracket */}
      {measure.ending && (
        <g stroke="#111827" strokeWidth={1.3} fill="none">
          <path d={`M 2 ${TOP_LINE_Y - 24} L 2 ${TOP_LINE_Y - 38} L ${width - 2} ${TOP_LINE_Y - 38}`} />
          <text
            x={8}
            y={TOP_LINE_Y - 26}
            fontSize={11}
            fontWeight={700}
            fill="#111827"
            stroke="none"
          >
            {measure.ending}.
          </text>
        </g>
      )}

      {/* 5 Horizontal Staff Lines */}
      {[0, 1, 2, 3, 4].map((line) => (
        <line
          key={line}
          x1={0}
          y1={TOP_LINE_Y + line * LINE_SPACING}
          x2={width}
          y2={TOP_LINE_Y + line * LINE_SPACING}
          stroke="#1f2937"
          strokeWidth={1}
        />
      ))}

      {/* Subtle Beat Grid Lines in Note Input Mode */}
      {editorMode === 'input' && !measure.isMeasureRepeat && (
        <g className="no-print" opacity={0.16}>
          {Array.from({ length: effectiveTimeSig.beats }).map((_, bi) => {
            const beatTicks = (48 * 4) / effectiveTimeSig.beatValue;
            const bx = tickToX(bi * beatTicks);
            return (
              <line
                key={bi}
                x1={bx}
                y1={TOP_LINE_Y}
                x2={bx}
                y2={BOTTOM_LINE_Y}
                stroke="#2563eb"
                strokeWidth={1}
                strokeDasharray="2 3"
              />
            );
          })}
        </g>
      )}

      {/* Left Barline */}
      <line x1={0.5} y1={TOP_LINE_Y} x2={0.5} y2={BOTTOM_LINE_Y} stroke="#111827" strokeWidth={1.2} />

      {/* Percussion Clef on first measure of every system */}
      {isFirstInSystem && (
        <g transform={`translate(10, ${TOP_LINE_Y + LINE_SPACING})`}>
          <rect x={0} y={0} width={3.6} height={2 * LINE_SPACING} fill="#111827" />
          <rect x={6.4} y={0} width={3.6} height={2 * LINE_SPACING} fill="#111827" />
        </g>
      )}

      {/* Time Signature */}
      {showTimeSig && (
        <g
          transform={`translate(${isFirstInSystem ? 34 : 10}, ${TOP_LINE_Y})`}
          fontFamily="Georgia, 'Times New Roman', serif"
          fontWeight={700}
          fontSize={21}
          fill="#111827"
          textAnchor="middle"
        >
          <text x={8} y={17.5}>
            {effectiveTimeSig.beats}
          </text>
          <text x={8} y={37.5}>
            {effectiveTimeSig.beatValue}
          </text>
        </g>
      )}

      {/* Repeat Start ||: */}
      {measure.repeatStart && (
        <g transform={`translate(${clefWidth + timeSigWidth + 2}, ${TOP_LINE_Y})`}>
          <rect x={0} y={0} width={3.5} height={4 * LINE_SPACING} fill="#111827" />
          <line x1={6.5} y1={0} x2={6.5} y2={4 * LINE_SPACING} stroke="#111827" strokeWidth={1.2} />
          <circle cx={11} cy={1.5 * LINE_SPACING} r={2} fill="#111827" />
          <circle cx={11} cy={2.5 * LINE_SPACING} r={2} fill="#111827" />
        </g>
      )}

      {/* Right Barline / Repeat End :|| / Final Double Barline */}
      {measure.repeatEnd ? (
        <g transform={`translate(${width - 14}, ${TOP_LINE_Y})`}>
          <circle cx={2} cy={1.5 * LINE_SPACING} r={2} fill="#111827" />
          <circle cx={2} cy={2.5 * LINE_SPACING} r={2} fill="#111827" />
          <line x1={6.5} y1={0} x2={6.5} y2={4 * LINE_SPACING} stroke="#111827" strokeWidth={1.2} />
          <rect x={9.5} y={0} width={4} height={4 * LINE_SPACING} fill="#111827" />
        </g>
      ) : isLastMeasure ? (
        <g transform={`translate(${width - 9}, ${TOP_LINE_Y})`}>
          <line x1={1} y1={0} x2={1} y2={4 * LINE_SPACING} stroke="#111827" strokeWidth={1.2} />
          <rect x={4.5} y={0} width={4.2} height={4 * LINE_SPACING} fill="#111827" />
        </g>
      ) : (
        <line
          x1={width - 0.6}
          y1={TOP_LINE_Y}
          x2={width - 0.6}
          y2={BOTTOM_LINE_Y}
          stroke="#111827"
          strokeWidth={1.2}
        />
      )}

      {/* Measure Repeat Sign (%) */}
      {measure.isMeasureRepeat ? (
        <g transform={`translate(${leftPad + usableWidth / 2}, ${TOP_LINE_Y + 2 * LINE_SPACING})`}>
          <line x1={-9} y1={10} x2={9} y2={-10} stroke="#111827" strokeWidth={3.2} strokeLinecap="round" />
          <circle cx={-6.5} cy={-5.5} r={2.4} fill="#111827" />
          <circle cx={6.5} cy={5.5} r={2.4} fill="#111827" />
        </g>
      ) : (
        <>
          {/* Rests */}
          {renderRests(handsLayout.rests)}
          {renderRests(feetLayout.rests)}

          {/* Beam Groups */}
          {renderBeamGroups(handsLayout.beamGroups)}
          {renderBeamGroups(feetLayout.beamGroups)}

          {/* Chords & Stems */}
          {renderChordsAndStems(handsLayout.chords)}
          {renderChordsAndStems(feetLayout.chords)}
        </>
      )}

      {/* MuseScore-style Blue Note Input Cursor */}
      {editorMode === 'input' && cursorTick !== null && (
        <g className="no-print pointer-events-none">
          <rect
            x={tickToX(cursorTick) - 7}
            y={TOP_LINE_Y - 12}
            width={14}
            height={BOTTOM_LINE_Y - TOP_LINE_Y + 24}
            rx={3}
            fill="rgba(37, 99, 235, 0.14)"
            stroke="#2563eb"
            strokeWidth={1.4}
          />
        </g>
      )}

      {/* Hover Ghost Note Preview (Note Input Mode) */}
      {editorMode === 'input' && hoverInfo && !activeRestMode && (
        <g className="no-print pointer-events-none">
          <line
            x1={hoverInfo.x}
            y1={TOP_LINE_Y - 10}
            x2={hoverInfo.x}
            y2={BOTTOM_LINE_Y + 12}
            stroke="rgba(37, 99, 235, 0.35)"
            strokeWidth={1}
          />
          {renderNoteHead(
            {
              id: 'ghost',
              tick: hoverInfo.tick,
              duration: activeDuration,
              dotted: activeDotted,
              triplet: activeTriplet,
              piece: hoverInfo.piece,
            },
            hoverInfo.x,
            hoverInfo.y,
            false,
            true
          )}
          {/* Small tooltip label */}
          <g transform={`translate(${hoverInfo.x}, ${BOTTOM_LINE_Y + 26})`}>
            <rect x={-26} y={-9} width={52} height={15} rx={3} fill="#1e40af" opacity={0.9} />
            <text
              x={0}
              y={1.5}
              textAnchor="middle"
              fontSize={9.5}
              fill="#ffffff"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {DRUM_KIT_MAP[hoverInfo.piece].nameZh}
            </text>
          </g>
        </g>
      )}

      {/* Live Playback Playhead */}
      {playheadTick !== null && (
        <line
          x1={tickToX(playheadTick)}
          y1={TOP_LINE_Y - 16}
          x2={tickToX(playheadTick)}
          y2={BOTTOM_LINE_Y + 18}
          stroke="#10b981"
          strokeWidth={2.4}
          className="no-print pointer-events-none"
        />
      )}
    </svg>
  );
};
