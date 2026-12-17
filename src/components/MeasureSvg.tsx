import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Articulation,
  BarlineType,
  Beam,
  Dot,
  Formatter,
  Fraction,
  GraceNote,
  GraceNoteGroup,
  ModifierPosition,
  Parenthesis,
  Renderer,
  RepeatNote,
  Stave,
  StaveNote,
  Tuplet,
  Voice,
  VoiceMode,
  VoltaType,
} from 'vexflow';
import { DRUM_KIT_MAP, SLOT_TO_DEFAULT_PIECE } from '../constants/drumKit';
import {
  DrumNote,
  DrumPieceId,
  EditorMode,
  Measure,
  NoteDuration,
  TimeSignature,
} from '../types/score';
import {
  ChordEvent,
  getDurationTicks,
  getMeasureTicks,
  layoutVoiceEvents,
  RestEvent,
} from '../utils/rhythm';

export const MEASURE_HEIGHT = 152;
const STAVE_Y = 16;
const LINE_SPACING = 10;
const VF_SCALE_X = 0.96;
const VF_SCALE_Y = 0.96;

/** Maps our DrumPieceId to VexFlow percussion-clef key + Bravura SMuFL notehead suffix */
const DRUM_VEX_KEY: Record<DrumPieceId, string> = {
  crash: 'a/5/x3',          // Circled X on ledger line above top line
  'hihat-closed': 'g/5/x2', // Bold X on space above top line
  'hihat-open': 'g/5/x2',   // Bold X + open circle articulation
  ride: 'f/5/x2',           // Bold X on top line
  'ride-bell': 'f/5/d2',    // Diamond notehead on top line (standard ride bell)
  'tom-high': 'e/5',        // Normal notehead on top space
  'tom-mid': 'd/5',         // Normal notehead on 4th line
  snare: 'c/5',             // Normal notehead on 3rd space
  'snare-rim': 'c/5/x2',    // Bold X on 3rd space
  'tom-floor': 'a/4',       // Normal notehead on 2nd space
  kick: 'f/4',              // Normal notehead on 1st space
  'hihat-pedal': 'd/4/x2',  // Bold X below bottom line
};

const DURATION_TO_VEX: Record<NoteDuration, string> = {
  whole: 'w',
  half: 'h',
  quarter: 'q',
  eighth: '8',
  sixteenth: '16',
  thirtysecond: '32',
};

interface TickAnchor {
  tick: number;
  x: number;
}

interface HitNote {
  id: string;
  x: number;
  y: number;
}

interface LayoutGeometry {
  topLineY: number;
  bottomLineY: number;
  noteStartX: number;
  noteEndX: number;
  anchors: TickAnchor[];
  hitNotes: HitNote[];
}

function interpolateX(tick: number, anchors: TickAnchor[], fallbackStart: number, fallbackEnd: number, measureTicks: number): number {
  if (anchors.length === 0) {
    return fallbackStart + (tick / measureTicks) * Math.max(20, fallbackEnd - fallbackStart);
  }
  if (tick <= anchors[0].tick) return anchors[0].x;
  if (tick >= anchors[anchors.length - 1].tick) return anchors[anchors.length - 1].x;

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (tick >= a.tick && tick <= b.tick) {
      if (b.tick === a.tick) return a.x;
      const ratio = (tick - a.tick) / (b.tick - a.tick);
      return a.x + ratio * (b.x - a.x);
    }
  }
  return anchors[anchors.length - 1].x;
}

function inverseInterpolateTick(x: number, anchors: TickAnchor[], fallbackStart: number, fallbackEnd: number, measureTicks: number): number {
  if (anchors.length < 2) {
    const ratio = Math.max(0, Math.min(1, (x - fallbackStart) / Math.max(20, fallbackEnd - fallbackStart)));
    return ratio * measureTicks;
  }
  if (x <= anchors[0].x) return anchors[0].tick;
  if (x >= anchors[anchors.length - 1].x) return anchors[anchors.length - 1].tick;

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (x >= a.x && x <= b.x) {
      if (b.x === a.x) return a.tick;
      const ratio = (x - a.x) / (b.x - a.x);
      return a.tick + ratio * (b.tick - a.tick);
    }
  }
  return measureTicks;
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
  fontReadyTick: number;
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
  fontReadyTick,
  onSelectMeasure,
  onSelectNote,
  onPlaceNote,
  onPlaceRest,
  onDeleteNote,
}) => {
  const vfContainerRef = useRef<HTMLDivElement | null>(null);
  const [geom, setGeom] = useState<LayoutGeometry>({
    topLineY: STAVE_Y + 40,
    bottomLineY: STAVE_Y + 80,
    noteStartX: 20,
    noteEndX: width - 16,
    anchors: [],
    hitNotes: [],
  });
  const [hoverInfo, setHoverInfo] = useState<{
    tick: number;
    piece: DrumPieceId;
    x: number;
    y: number;
  } | null>(null);

  const measureTicks = getMeasureTicks(effectiveTimeSig);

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

  // Render VexFlow SVG whenever measure data, layout width, or font state changes
  useLayoutEffect(() => {
    const container = vfContainerRef.current;
    if (!container) return;
    container.innerHTML = '';

    const renderer = new Renderer(container, Renderer.Backends.SVG);
    renderer.resize(width, MEASURE_HEIGHT);
    const context = renderer.getContext();
    context.scale(VF_SCALE_X, VF_SCALE_Y);
    context.setFont('Academico', 11);

    const svgEl = container.querySelector('svg');
    if (svgEl) {
      svgEl.setAttribute('preserveAspectRatio', 'none');
    }

    const logicalWidth = width / VF_SCALE_X;
    const stave = new Stave(0, STAVE_Y, logicalWidth, {
      spaceAboveStaffLn: 4,
      spaceBelowStaffLn: 3,
      spacingBetweenLinesPx: LINE_SPACING,
    });

    // Seamless barlines across a row: only draw left barline on first measure of a system (or repeat start)
    stave.setBegBarType(
      measure.repeatStart
        ? BarlineType.REPEAT_BEGIN
        : isFirstInSystem
        ? BarlineType.SINGLE
        : BarlineType.NONE
    );
    stave.setEndBarType(
      measure.repeatEnd
        ? BarlineType.REPEAT_END
        : isLastMeasure
        ? BarlineType.END
        : BarlineType.SINGLE
    );

    if (isFirstInSystem) {
      stave.addClef('percussion');
    }
    if (showTimeSig) {
      stave.addTimeSignature(`${effectiveTimeSig.beats}/${effectiveTimeSig.beatValue}`);
    }
    if (measure.ending) {
      stave.setVoltaType(VoltaType.BEGIN_END, `${measure.ending}.`, 16);
    }
    if (measure.tempo) {
      stave.setTempo({ duration: 'q', bpm: measure.tempo }, -6);
    }

    stave.setContext(context).draw();

    const topLineY = stave.getYForLine(0) * VF_SCALE_Y;
    const bottomLineY = stave.getYForLine(4) * VF_SCALE_Y;
    const noteStartX = stave.getNoteStartX();
    const noteEndX = stave.getNoteEndX();

    const tickToXMap = new Map<number, number>();
    const renderedNotesMeta: Array<{ vfNote: StaveNote; chord: ChordEvent }> = [];

    // Helper to build VexFlow voice from our sorted chords + auto-rests
    const buildVoice = (
      chords: ChordEvent[],
      rests: RestEvent[],
      voiceId: 'hands' | 'feet'
    ): {
      voice: Voice;
      beams: Beam[];
      tuplets: Tuplet[];
      tickedNotes: Array<{ tick: number; vfNote: StaveNote }>;
    } | null => {
      type Item =
        | { kind: 'chord'; tick: number; chord: ChordEvent }
        | { kind: 'rest'; tick: number; rest: RestEvent };

      const items: Item[] = [
        ...chords.map((chord) => ({ kind: 'chord' as const, tick: chord.tick, chord })),
        ...rests.map((rest) => ({ kind: 'rest' as const, tick: rest.tick, rest })),
      ].sort((a, b) => a.tick - b.tick);

      if (items.length === 0) return null;

      const stemDir = !twoVoiceMode || voiceId === 'hands' ? 1 : -1;
      const tickables: StaveNote[] = [];
      const tickedNotes: Array<{ tick: number; vfNote: StaveNote }> = [];
      const tuplets: Tuplet[] = [];
      let tripletBuf: StaveNote[] = [];

      const flushTriplet = () => {
        if (tripletBuf.length === 3) {
          tuplets.push(
            new Tuplet(tripletBuf, {
              numNotes: 3,
              notesOccupied: 2,
              location: stemDir === 1 ? Tuplet.LOCATION_TOP : Tuplet.LOCATION_BOTTOM,
            })
          );
        }
        tripletBuf = [];
      };

      for (const item of items) {
        if (item.kind === 'rest') {
          flushTriplet();
          const r = item.rest;
          const baseDur = DURATION_TO_VEX[r.duration];
          const durStr = `${baseDur}${r.dotted ? 'd' : ''}r`;
          const restKey = r.isWholeMeasureRest
            ? 'd/5'
            : twoVoiceMode && voiceId === 'feet'
            ? 'f/4'
            : 'd/5';

          const vfRest = new StaveNote({
            keys: [restKey],
            duration: durStr,
            clef: 'percussion',
            alignCenter: Boolean(r.isWholeMeasureRest),
          });
          if (r.dotted) {
            Dot.buildAndAttach([vfRest], { all: true });
          }
          tickables.push(vfRest);
          tickedNotes.push({ tick: r.tick, vfNote: vfRest });
        } else {
          const ch = item.chord;
          const baseDur = DURATION_TO_VEX[ch.duration];
          const durStr = `${baseDur}${ch.dotted ? 'd' : ''}`;

          // Sort notes bottom-to-top by staffSlot (higher slot = lower pitch) for VexFlow chord ordering
          const sortedNotes = [...ch.notes].sort(
            (a, b) => DRUM_KIT_MAP[b.piece].staffSlot - DRUM_KIT_MAP[a.piece].staffSlot
          );
          const keys = sortedNotes.map((n) => DRUM_VEX_KEY[n.piece]);

          const vfNote = new StaveNote({
            keys,
            duration: durStr,
            clef: 'percussion',
            stemDirection: stemDir,
          });
          // Slightly more compact stems for punchy, balanced drum proportions
          if (ch.duration !== 'whole') {
            vfNote.getStem()?.setExtension(-4);
          }

          if (ch.dotted) {
            Dot.buildAndAttach([vfNote], { all: true });
          }

          // Highlight selected note
          sortedNotes.forEach((n, kIdx) => {
            if (n.id === selectedNoteId) {
              vfNote.setKeyStyle(kIdx, { fillStyle: '#2563eb', strokeStyle: '#2563eb' });
            }
          });

          // Ghost note parentheses
          if (sortedNotes.some((n) => n.ghost)) {
            Parenthesis.buildAndAttach([vfNote]);
          }

          // Accent >
          if (sortedNotes.some((n) => n.accent)) {
            vfNote.addModifier(
              new Articulation('a>').setPosition(
                stemDir === 1 ? ModifierPosition.ABOVE : ModifierPosition.BELOW
              )
            );
          }

          // Open (o) / Closed (+) hi-hat articulation
          const openNote = sortedNotes.find((n) => n.hihatState === 'open');
          const closedNote = sortedNotes.find((n) => n.hihatState === 'closed');
          if (openNote) {
            vfNote.addModifier(new Articulation('ah').setPosition(ModifierPosition.ABOVE));
          } else if (closedNote) {
            vfNote.addModifier(new Articulation('a+').setPosition(ModifierPosition.ABOVE));
          }

          // Flam grace note
          const flamNote = sortedNotes.find((n) => n.flam);
          if (flamNote) {
            const grace = new GraceNote({
              keys: [DRUM_VEX_KEY[flamNote.piece]],
              duration: '8',
              slash: true,
            });
            vfNote.addModifier(new GraceNoteGroup([grace], true));
          }

          if (ch.triplet) {
            tripletBuf.push(vfNote);
            if (tripletBuf.length === 3) {
              flushTriplet();
            }
          } else {
            flushTriplet();
          }

          tickables.push(vfNote);
          tickedNotes.push({ tick: ch.tick, vfNote });
          renderedNotesMeta.push({ vfNote, chord: { ...ch, notes: sortedNotes } });
        }
      }
      flushTriplet();

      const voice = new Voice({
        numBeats: effectiveTimeSig.beats,
        beatValue: effectiveTimeSig.beatValue,
      }).setMode(VoiceMode.SOFT);
      voice.addTickables(tickables);

      // Automatic publication-grade beaming with proper partial/stub beams & natural slope!
      const beamGroups =
        effectiveTimeSig.beatValue === 8 && effectiveTimeSig.beats % 3 === 0
          ? [new Fraction(3, 8)]
          : [new Fraction(1, 4)];

      const beams = Beam.generateBeams(tickables, {
        groups: beamGroups,
        stemDirection: stemDir,
        maintainStemDirections: true,
        flatBeams: true,
      });
      // Keep partial/stub secondary beams crisp & beams compact like published drum charts
      beams.forEach((b) => {
        b.renderOptions.partialBeamLength = 7;
        b.renderOptions.minFlatBeamOffset = 10;
      });

      return { voice, beams, tuplets, tickedNotes };
    };

    if (measure.isMeasureRepeat) {
      const repVoice = new Voice({
        numBeats: effectiveTimeSig.beats,
        beatValue: effectiveTimeSig.beatValue,
      }).setMode(VoiceMode.SOFT);
      repVoice.addTickables([new RepeatNote('1')]);
      new Formatter().joinVoices([repVoice]).format([repVoice], Math.max(40, noteEndX - noteStartX - 10));
      repVoice.draw(context, stave);
    } else {
      const builtHands = buildVoice(handsLayout.chords, handsLayout.rests, 'hands');
      const builtFeet = twoVoiceMode
        ? buildVoice(feetLayout.chords, feetLayout.rests, 'feet')
        : null;

      const builtList = [builtHands, builtFeet].filter(
        (b): b is NonNullable<typeof b> => b !== null
      );

      if (builtList.length > 0) {
        const voices = builtList.map((b) => b.voice);
        const formatWidth = Math.max(40, noteEndX - noteStartX - 2);
        new Formatter({ softmaxFactor: 100 }).joinVoices(voices).format(voices, formatWidth);

        // Equal-beat proportional X placement (matches reference drum notation where
        // each quarter-note beat has equal width, so 8th notes are ~2x wider than 16th notes)
        // with collision-safe minimum spacing for dense 16th/32nd fills.
        const isSingleWholeRest =
          builtList.length === 1 &&
          handsLayout.chords.length === 0 &&
          handsLayout.rests.length === 1 &&
          handsLayout.rests[0].isWholeMeasureRest;

        if (!isSingleWholeRest) {
          const tickContextsByTick = new Map<number, Set<ReturnType<StaveNote['getTickContext']>>>();
          for (const b of builtList) {
            for (const tn of b.tickedNotes) {
              const tc = tn.vfNote.getTickContext();
              if (!tc) continue;
              const set = tickContextsByTick.get(tn.tick) ?? new Set();
              set.add(tc);
              tickContextsByTick.set(tn.tick, set);
            }
          }

          const sortedTicks = Array.from(tickContextsByTick.keys()).sort((a, b) => a - b);
          if (sortedTicks.length > 0) {
            const leftInset = 8;
            const rightLimit = Math.max(leftInset + 20, formatWidth - 8);
            const totalSpan = rightLimit - leftInset;

            // 1. Strictly equal width for every beat (1->2 == 2->3 == 3->4 == 4->end)
            // 2. Inside each beat, distribute events by √2 optical spacing (duration^0.5)
            //    without ever pushing across beat boundaries.
            const beatTicks = (48 * 4) / effectiveTimeSig.beatValue;
            const numBeats = Math.max(1, Math.round(measureTicks / beatTicks));
            const beatWidth = totalSpan / numBeats;

            const ticksByBeat: number[][] = Array.from({ length: numBeats }, () => []);
            for (const t of sortedTicks) {
              const bIdx = Math.min(numBeats - 1, Math.floor(t / beatTicks));
              ticksByBeat[bIdx].push(t);
            }

            const tickToComputedX = new Map<number, number>();
            for (let bIdx = 0; bIdx < numBeats; bIdx++) {
              const bTicks = ticksByBeat[bIdx];
              if (bTicks.length === 0) continue;

              const beatStartTick = bIdx * beatTicks;
              const beatEndTick = (bIdx + 1) * beatTicks;
              const beatStartX = leftInset + bIdx * beatWidth;

              // Build duration segments within this single beat
              const segTicks: number[] = [];
              if (bTicks[0] > beatStartTick) {
                segTicks.push(bTicks[0] - beatStartTick);
              }
              for (let i = 0; i < bTicks.length; i++) {
                const nextT = i + 1 < bTicks.length ? bTicks[i + 1] : beatEndTick;
                segTicks.push(Math.max(1, nextT - bTicks[i]));
              }

              // √2 optical weights strictly inside this beat
              const segWeights = segTicks.map((d) => Math.pow(d, 0.5));
              const totalW = segWeights.reduce((a, b) => a + b, 0);

              let accumW = 0;
              let segPtr = 0;
              if (bTicks[0] > beatStartTick) {
                accumW += segWeights[0];
                segPtr = 1;
              }

              const localXs: number[] = [];
              for (let i = 0; i < bTicks.length; i++) {
                localXs.push(beatStartX + (accumW / totalW) * beatWidth);
                accumW += segWeights[segPtr++];
              }

              // Intra-beat collision guard only (never crosses into next beat)
              const beatMaxX = beatStartX + beatWidth - 6;
              const localMinGap = Math.min(12.5, (beatWidth - 6) / Math.max(1, bTicks.length));
              for (let i = 1; i < localXs.length; i++) {
                if (localXs[i] < localXs[i - 1] + localMinGap) {
                  localXs[i] = localXs[i - 1] + localMinGap;
                }
              }
              if (localXs[localXs.length - 1] > beatMaxX) {
                localXs[localXs.length - 1] = beatMaxX;
                for (let i = localXs.length - 2; i >= 1; i--) {
                  if (localXs[i] > localXs[i + 1] - localMinGap) {
                    localXs[i] = localXs[i + 1] - localMinGap;
                  }
                }
              }

              bTicks.forEach((t, i) => tickToComputedX.set(t, localXs[i]));
            }

            sortedTicks.forEach((t) => {
              const x = tickToComputedX.get(t);
              if (x === undefined) return;
              const tcs = tickContextsByTick.get(t)!;
              tcs.forEach((tc) => tc.setX(x));
            });
          }
        }

        for (const b of builtList) {
          b.voice.draw(context, stave);
          b.beams.forEach((beam) => beam.setContext(context).draw());
          b.tuplets.forEach((tuplet) => tuplet.setContext(context).draw());
          for (const tn of b.tickedNotes) {
            if (!tickToXMap.has(tn.tick)) {
              tickToXMap.set(tn.tick, (tn.vfNote.getAbsoluteX() + 5) * VF_SCALE_X);
            }
          }
        }
      }
    }

    // Build sorted (tick, x) anchors for accurate cursor/hover/playhead alignment
    const scaledStartX = noteStartX * VF_SCALE_X;
    const scaledEndX = noteEndX * VF_SCALE_X;
    const anchors: TickAnchor[] = [];
    if (!tickToXMap.has(0)) {
      anchors.push({ tick: 0, x: scaledStartX + 12 });
    }
    Array.from(tickToXMap.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([tick, x]) => anchors.push({ tick, x }));
    anchors.push({ tick: measureTicks, x: scaledEndX - 6 });

    // Extract clickable note hitboxes
    const hitNotes: HitNote[] = [];
    for (const meta of renderedNotesMeta) {
      const x = (meta.vfNote.getAbsoluteX() + 5) * VF_SCALE_X;
      const ys = meta.vfNote.getYs();
      meta.chord.notes.forEach((n, idx) => {
        const y =
          ys[idx] !== undefined
            ? ys[idx] * VF_SCALE_Y
            : topLineY + (DRUM_KIT_MAP[n.piece].staffSlot * LINE_SPACING * VF_SCALE_Y) / 2;
        hitNotes.push({ id: n.id, x, y });
      });
    }

    setGeom({
      topLineY,
      bottomLineY,
      noteStartX: scaledStartX,
      noteEndX: scaledEndX,
      anchors,
      hitNotes,
    });
  }, [
    measure,
    width,
    isFirstInSystem,
    isLastMeasure,
    effectiveTimeSig,
    showTimeSig,
    twoVoiceMode,
    selectedNoteId,
    handsLayout,
    feetLayout,
    measureTicks,
    fontReadyTick,
  ]);

  const scaledLineSpacing = LINE_SPACING * VF_SCALE_Y;
  const slotToY = (slot: number) => geom.topLineY + (slot * scaledLineSpacing) / 2;
  const yToSlot = (y: number) =>
    Math.max(-2, Math.min(9, Math.round(((y - geom.topLineY) * 2) / scaledLineSpacing)));

  const tickToX = (tick: number) =>
    interpolateX(tick, geom.anchors, geom.noteStartX + 12, geom.noteEndX - 6, measureTicks);

  const computeGridHit = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = MEASURE_HEIGHT / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const stepTicks = Math.max(6, getDurationTicks(activeDuration, activeDotted, activeTriplet));
    const rawTick = inverseInterpolateTick(
      x,
      geom.anchors,
      geom.noteStartX + 12,
      geom.noteEndX - 6,
      measureTicks
    );
    let snappedTick = Math.round(rawTick / stepTicks) * stepTicks;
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

  const renderGhostPreviewHead = (piece: DrumPieceId, x: number, y: number) => {
    const def = DRUM_KIT_MAP[piece];
    const color = 'rgba(37, 99, 235, 0.55)';
    return (
      <g className="pointer-events-none">
        {def.staffSlot <= -2 && (
          <line x1={x - 9} y1={slotToY(-2)} x2={x + 9} y2={slotToY(-2)} stroke={color} strokeWidth={1.2} />
        )}
        {def.noteHead === 'normal' && (
          <ellipse cx={x} cy={y} rx={5.2} ry={3.7} transform={`rotate(-20 ${x} ${y})`} fill={color} />
        )}
        {def.noteHead === 'x' && (
          <g stroke={color} strokeWidth={1.8} strokeLinecap="round">
            <line x1={x - 4.2} y1={y - 4.2} x2={x + 4.2} y2={y + 4.2} />
            <line x1={x + 4.2} y1={y - 4.2} x2={x - 4.2} y2={y + 4.2} />
          </g>
        )}
        {def.noteHead === 'x-circled' && (
          <g stroke={color} strokeLinecap="round">
            <circle cx={x} cy={y} r={6.1} fill="none" strokeWidth={1.3} />
            <line x1={x - 3.8} y1={y - 3.8} x2={x + 3.8} y2={y + 3.8} strokeWidth={1.6} />
            <line x1={x + 3.8} y1={y - 3.8} x2={x - 3.8} y2={y + 3.8} strokeWidth={1.6} />
          </g>
        )}
        {def.noteHead === 'diamond' && (
          <polygon
            points={`${x},${y - 4.6} ${x + 5.2},${y} ${x},${y + 4.6} ${x - 5.2},${y}`}
            fill={color}
          />
        )}
      </g>
    );
  };

  return (
    <div
      className="measure-svg-wrapper"
      style={{ position: 'relative', width, height: MEASURE_HEIGHT, flexShrink: 0 }}
    >
      {/* VexFlow Publication-Grade Bravura Engraving Layer */}
      <div
        ref={vfContainerRef}
        className="vexflow-layer"
        style={{ width, height: MEASURE_HEIGHT, pointerEvents: 'none' }}
      />

      {/* Interactive Overlay Layer (Selection, Input Cursor, Hover Preview, Playhead, Section Label) */}
      <svg
        width={width}
        height={MEASURE_HEIGHT}
        viewBox={`0 0 ${width} ${MEASURE_HEIGHT}`}
        style={{ position: 'absolute', inset: 0, overflow: 'visible' }}
        className="select-none"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
      >
        {/* Loop range tint */}
        {isInLoopRange && (
          <rect
            x={0}
            y={geom.topLineY - 12}
            width={width}
            height={geom.bottomLineY - geom.topLineY + 24}
            fill="rgba(16, 185, 129, 0.08)"
            className="no-print pointer-events-none"
          />
        )}

        {/* Selected measure subtle frame */}
        {isSelectedMeasure && (
          <rect
            x={1}
            y={geom.topLineY - 14}
            width={width - 2}
            height={geom.bottomLineY - geom.topLineY + 28}
            rx={3}
            fill="rgba(37, 99, 235, 0.045)"
            stroke="rgba(37, 99, 235, 0.4)"
            strokeWidth={1.1}
            strokeDasharray="4 2"
            className="no-print pointer-events-none"
          />
        )}

        {/* Measure number */}
        {(isFirstInSystem || measureIndex % 4 === 0) && (
          <text
            x={3}
            y={geom.topLineY - 22}
            fontSize={10}
            fill="#6b7280"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
            className="pointer-events-none"
          >
            {measureIndex + 1}
          </text>
        )}

        {/* Section label (Intro, Verse, Chorus...) */}
        {measure.sectionLabel && (
          <g transform={`translate(${Math.max(18, geom.noteStartX - 6)}, 14)`} className="pointer-events-none">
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

        {/* Interactive hit targets on each rendered note (left-click select in Select mode, right-click delete always) */}
        {geom.hitNotes.map((hn) => (
          <circle
            key={hn.id}
            cx={hn.x}
            cy={hn.y}
            r={7.5}
            fill="transparent"
            className="cursor-pointer no-print"
            onClick={(e) => {
              if (editorMode === 'select') {
                e.stopPropagation();
                onSelectNote(measureIndex, hn.id);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onDeleteNote(measureIndex, hn.id);
            }}
          />
        ))}

        {/* MuseScore-style Blue Note Input Cursor */}
        {editorMode === 'input' && cursorTick !== null && (
          <rect
            x={tickToX(cursorTick) - 7}
            y={geom.topLineY - 12}
            width={14}
            height={geom.bottomLineY - geom.topLineY + 24}
            rx={3}
            fill="rgba(37, 99, 235, 0.13)"
            stroke="#2563eb"
            strokeWidth={1.35}
            className="no-print pointer-events-none"
          />
        )}

        {/* Hover Ghost Note Preview */}
        {editorMode === 'input' && hoverInfo && !activeRestMode && (
          <g className="no-print pointer-events-none">
            <line
              x1={hoverInfo.x}
              y1={geom.topLineY - 10}
              x2={hoverInfo.x}
              y2={geom.bottomLineY + 12}
              stroke="rgba(37, 99, 235, 0.35)"
              strokeWidth={1}
            />
            {renderGhostPreviewHead(hoverInfo.piece, hoverInfo.x, hoverInfo.y)}
            <g transform={`translate(${hoverInfo.x}, ${geom.bottomLineY + 28})`}>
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
            y1={geom.topLineY - 16}
            x2={tickToX(playheadTick)}
            y2={geom.bottomLineY + 18}
            stroke="#10b981"
            strokeWidth={2.4}
            className="no-print pointer-events-none"
          />
        )}
      </svg>
    </div>
  );
};
