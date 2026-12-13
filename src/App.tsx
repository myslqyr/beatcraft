import React, { useCallback, useEffect, useRef, useState } from 'react';
import { drumSynth } from './audio/drumSynth';
import { playbackEngine, PlaybackState } from './audio/playbackEngine';
import { DrumPalette } from './components/DrumPalette';
import { InspectorPanel } from './components/InspectorPanel';
import { ScoreSheet } from './components/ScoreSheet';
import { TopToolbar } from './components/TopToolbar';
import { DRUM_KIT, DRUM_KIT_MAP, DURATION_DEFS } from './constants/drumKit';
import {
  CursorPosition,
  DrumNote,
  DrumPieceId,
  EditorMode,
  Measure,
  NoteDuration,
  Score,
  TimeSignature,
} from './types/score';
import {
  createBlankScore,
  createEmptyMeasure,
  createStarterScore,
  genId,
} from './utils/defaultScore';
import {
  getDurationTicks,
  getEffectiveTimeSignature,
  getMeasureTicks,
} from './utils/rhythm';

const AUTOSAVE_KEY = 'beatcraft_autosave_v1';
const MAX_HISTORY = 60;

function loadInitialScore(): Score {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Score;
      if (parsed && Array.isArray(parsed.measures) && parsed.measures.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted autosave
  }
  return createStarterScore();
}

export const App: React.FC = () => {
  const [score, setScore] = useState<Score>(loadInitialScore);
  const [historyPast, setHistoryPast] = useState<Score[]>([]);
  const [historyFuture, setHistoryFuture] = useState<Score[]>([]);

  const [filePath, setFilePath] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // MuseScore-style Editor State
  const [editorMode, setEditorMode] = useState<EditorMode>('input');
  const [activeDuration, setActiveDuration] = useState<NoteDuration>('eighth');
  const [activeDotted, setActiveDotted] = useState(false);
  const [activeTriplet, setActiveTriplet] = useState(false);
  const [activeRestMode, setActiveRestMode] = useState(false);
  const [activeAccent, setActiveAccent] = useState(false);
  const [activeGhost, setActiveGhost] = useState(false);
  const [activeFlam, setActiveFlam] = useState(false);
  const [activeHihatState, setActiveHihatState] = useState<'open' | 'closed' | null>(null);
  const [lockedPiece, setLockedPiece] = useState<DrumPieceId | null>(null);

  const [selectedMeasureIndex, setSelectedMeasureIndex] = useState(0);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [cursor, setCursor] = useState<CursorPosition>({ measureIndex: 0, tick: 0 });
  const [clipboardMeasure, setClipboardMeasure] = useState<Measure | null>(null);

  // UI & Playback State
  const [zoom, setZoom] = useState(1.0);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [metronome, setMetronome] = useState(false);
  const [loop, setLoop] = useState(false);
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [loopEnd, setLoopEnd] = useState<number | null>(null);
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
  const [playState, setPlayState] = useState<PlaybackState>({
    isPlaying: false,
    currentMeasureIndex: 0,
    currentTick: 0,
  });

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Commit score change with Undo/Redo snapshot
  const commitScore = useCallback((updater: (prev: Score) => Score) => {
    setScore((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      setHistoryPast((past) => [...past.slice(-(MAX_HISTORY - 1)), prev]);
      setHistoryFuture([]);
      setIsDirty(true);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((future) => [score, ...future.slice(0, MAX_HISTORY - 1)]);
      setScore(previous);
      setIsDirty(true);
      return past.slice(0, -1);
    });
  }, [score]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setHistoryPast((past) => [...past.slice(-(MAX_HISTORY - 1)), score]);
      setScore(next);
      setIsDirty(true);
      return future.slice(1);
    });
  }, [score]);

  // Autosave to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(score));
    } catch {
      // ignore storage quota errors
    }
    playbackEngine.updateScore(score);
  }, [score]);

  // Sync playback config & listener
  useEffect(() => {
    playbackEngine.setListener(setPlayState);
    return () => playbackEngine.stop();
  }, []);

  useEffect(() => {
    playbackEngine.updateConfig({
      metronome,
      loop,
      loopStartMeasure: loopStart,
      loopEndMeasure: loopEnd,
      speedMultiplier,
    });
  }, [metronome, loop, loopStart, loopEnd, speedMultiplier]);

  // ---- Note & Measure Mutations ----

  const advanceCursor = useCallback(
    (measureIndex: number, tick: number, duration: NoteDuration, dotted: boolean, triplet: boolean) => {
      const step = getDurationTicks(duration, dotted, triplet);
      const ts = getEffectiveTimeSignature(score, measureIndex);
      const mTicks = getMeasureTicks(ts);
      const nextTick = tick + step;
      if (nextTick < mTicks) {
        setCursor({ measureIndex, tick: nextTick });
      } else if (measureIndex + 1 < score.measures.length) {
        setCursor({ measureIndex: measureIndex + 1, tick: 0 });
        setSelectedMeasureIndex(measureIndex + 1);
      } else {
        setCursor({ measureIndex, tick: Math.max(0, mTicks - step) });
      }
    },
    [score]
  );

  const handlePlaceNote = useCallback(
    (measureIndex: number, tick: number, piece: DrumPieceId, autoAdvance = false) => {
      const def = DRUM_KIT_MAP[piece];
      const hihatState = activeHihatState ?? def.defaultHihatState ?? null;

      drumSynth.playDrum(piece, {
        velocity: activeAccent ? 1.05 : activeGhost ? 0.28 : 0.8,
        flam: activeFlam,
        hihatState,
      });

      commitScore((prev) => {
        const measures = [...prev.measures];
        const target = measures[measureIndex];
        if (!target) return prev;

        // Toggle off if exact same piece already exists at this tick (unless autoAdvance keyboard input)
        const existingIdx = target.notes.findIndex(
          (n) => n.tick === tick && n.piece === piece
        );

        let nextNotes: DrumNote[];
        if (existingIdx >= 0 && !autoAdvance) {
          nextNotes = target.notes.filter((_, idx) => idx !== existingIdx);
        } else {
          const newNote: DrumNote = {
            id: genId('n'),
            tick,
            duration: activeDuration,
            dotted: activeDotted || undefined,
            triplet: activeTriplet || undefined,
            piece,
            accent: activeAccent || undefined,
            ghost: activeGhost || undefined,
            flam: activeFlam || undefined,
            hihatState,
          };
          nextNotes =
            existingIdx >= 0
              ? target.notes.map((n, idx) => (idx === existingIdx ? newNote : n))
              : [...target.notes, newNote];
        }

        measures[measureIndex] = { ...target, notes: nextNotes, isMeasureRepeat: false };
        return { ...prev, measures };
      });

      setSelectedMeasureIndex(measureIndex);
      setSelectedNoteId(null);
      if (autoAdvance) {
        advanceCursor(measureIndex, tick, activeDuration, activeDotted, activeTriplet);
      } else {
        setCursor({ measureIndex, tick });
      }
    },
    [
      activeAccent,
      activeDotted,
      activeDuration,
      activeFlam,
      activeGhost,
      activeHihatState,
      activeTriplet,
      advanceCursor,
      commitScore,
    ]
  );

  const handlePlaceRest = useCallback(
    (measureIndex: number, tick: number) => {
      const step = getDurationTicks(activeDuration, activeDotted, activeTriplet);
      commitScore((prev) => {
        const measures = [...prev.measures];
        const target = measures[measureIndex];
        if (!target) return prev;
        // Remove notes falling inside [tick, tick + step)
        const nextNotes = target.notes.filter((n) => n.tick < tick || n.tick >= tick + step);
        measures[measureIndex] = { ...target, notes: nextNotes };
        return { ...prev, measures };
      });
      advanceCursor(measureIndex, tick, activeDuration, activeDotted, activeTriplet);
    },
    [activeDotted, activeDuration, activeTriplet, advanceCursor, commitScore]
  );

  const handleDeleteNote = useCallback(
    (measureIndex: number, noteId: string) => {
      commitScore((prev) => {
        const measures = [...prev.measures];
        const target = measures[measureIndex];
        if (!target) return prev;
        measures[measureIndex] = {
          ...target,
          notes: target.notes.filter((n) => n.id !== noteId),
        };
        return { ...prev, measures };
      });
      setSelectedNoteId((cur) => (cur === noteId ? null : cur));
    },
    [commitScore]
  );

  const handleUpdateNote = useCallback(
    (measureIndex: number, noteId: string, patch: Partial<DrumNote>) => {
      commitScore((prev) => {
        const measures = [...prev.measures];
        const target = measures[measureIndex];
        if (!target) return prev;
        measures[measureIndex] = {
          ...target,
          notes: target.notes.map((n) => (n.id === noteId ? { ...n, ...patch } : n)),
        };
        return { ...prev, measures };
      });
    },
    [commitScore]
  );

  const handleUpdateMeta = useCallback(
    (patch: Partial<Pick<Score, 'title' | 'subtitle' | 'composer' | 'bpm'>>) => {
      setScore((prev) => ({ ...prev, ...patch }));
      setIsDirty(true);
    },
    []
  );

  const handleUpdateMeasure = useCallback(
    (measureIndex: number, patch: Partial<Measure>) => {
      commitScore((prev) => {
        const measures = [...prev.measures];
        if (!measures[measureIndex]) return prev;
        measures[measureIndex] = { ...measures[measureIndex], ...patch };
        return { ...prev, measures };
      });
    },
    [commitScore]
  );

  const handleAddMeasureAtEnd = useCallback(() => {
    commitScore((prev) => ({
      ...prev,
      measures: [...prev.measures, createEmptyMeasure()],
    }));
  }, [commitScore]);

  const handleInsertMeasureAfter = useCallback(
    (idx: number) => {
      commitScore((prev) => {
        const measures = [...prev.measures];
        measures.splice(idx + 1, 0, createEmptyMeasure());
        return { ...prev, measures };
      });
      setSelectedMeasureIndex(idx + 1);
    },
    [commitScore]
  );

  const handleDuplicateMeasure = useCallback(
    (idx: number) => {
      commitScore((prev) => {
        const src = prev.measures[idx];
        if (!src) return prev;
        const clone: Measure = {
          ...src,
          id: genId('m'),
          notes: src.notes.map((n) => ({ ...n, id: genId('n') })),
        };
        const measures = [...prev.measures];
        measures.splice(idx + 1, 0, clone);
        return { ...prev, measures };
      });
      setSelectedMeasureIndex(idx + 1);
      showToast('已克隆小节');
    },
    [commitScore, showToast]
  );

  const handleCopyMeasure = useCallback(
    (idx: number) => {
      const m = score.measures[idx];
      if (!m) return;
      setClipboardMeasure({
        ...m,
        notes: m.notes.map((n) => ({ ...n })),
      });
      showToast(`已复制第 ${idx + 1} 小节`);
    },
    [score.measures, showToast]
  );

  const handlePasteMeasure = useCallback(
    (idx: number) => {
      if (!clipboardMeasure) return;
      commitScore((prev) => {
        const measures = [...prev.measures];
        if (!measures[idx]) return prev;
        measures[idx] = {
          ...measures[idx],
          isMeasureRepeat: clipboardMeasure.isMeasureRepeat,
          notes: clipboardMeasure.notes.map((n) => ({ ...n, id: genId('n') })),
        };
        return { ...prev, measures };
      });
      showToast(`已粘贴到第 ${idx + 1} 小节`);
    },
    [clipboardMeasure, commitScore, showToast]
  );

  const handleClearMeasure = useCallback(
    (idx: number) => {
      commitScore((prev) => {
        const measures = [...prev.measures];
        if (!measures[idx]) return prev;
        measures[idx] = { ...measures[idx], notes: [], isMeasureRepeat: false };
        return { ...prev, measures };
      });
      setSelectedNoteId(null);
    },
    [commitScore]
  );

  const handleDeleteMeasure = useCallback(
    (idx: number) => {
      if (score.measures.length <= 1) return;
      commitScore((prev) => ({
        ...prev,
        measures: prev.measures.filter((_, i) => i !== idx),
      }));
      const nextIdx = Math.max(0, Math.min(idx, score.measures.length - 2));
      setSelectedMeasureIndex(nextIdx);
      setCursor({ measureIndex: nextIdx, tick: 0 });
      setSelectedNoteId(null);
    },
    [commitScore, score.measures.length]
  );

  // ---- File & Export Actions (Electron native + Web fallback) ----

  const handleNewScore = useCallback(() => {
    if (isDirty && !window.confirm('当前鼓谱尚未保存，确定要新建空白鼓谱吗？')) return;
    playbackEngine.stop();
    setScore(createBlankScore());
    setHistoryPast([]);
    setHistoryFuture([]);
    setFilePath(null);
    setIsDirty(false);
    setSelectedMeasureIndex(0);
    setCursor({ measureIndex: 0, tick: 0 });
    setSelectedNoteId(null);
    showToast('已新建空白鼓谱');
  }, [isDirty, showToast]);

  const handleOpenFile = useCallback(async () => {
    playbackEngine.stop();
    if (window.electronAPI) {
      const res = await window.electronAPI.openFile();
      if (!res.canceled && res.content) {
        try {
          const parsed = JSON.parse(res.content) as Score;
          if (parsed && Array.isArray(parsed.measures)) {
            setScore(parsed);
            setHistoryPast([]);
            setHistoryFuture([]);
            setFilePath(res.filePath ?? null);
            setIsDirty(false);
            setSelectedMeasureIndex(0);
            setCursor({ measureIndex: 0, tick: 0 });
            showToast('已打开工程文件');
          }
        } catch {
          showToast('文件格式无效，无法读取');
        }
      }
    } else {
      // Browser fallback
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.bcraft,.json';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text()) as Score;
          if (parsed && Array.isArray(parsed.measures)) {
            setScore(parsed);
            setFilePath(file.name);
            setIsDirty(false);
            showToast(`已打开 ${file.name}`);
          }
        } catch {
          showToast('文件格式无效');
        }
      };
      input.click();
    }
  }, [showToast]);

  const handleSaveFile = useCallback(
    async (forceSaveAs = false) => {
      const content = JSON.stringify(score, null, 2);
      const defaultName = `${(score.title || 'beatcraft-score').replace(/[\\/:*?"<>|]/g, '_')}.bcraft`;

      if (window.electronAPI) {
        const res = forceSaveAs
          ? await window.electronAPI.saveFileAs({ content, defaultName })
          : await window.electronAPI.saveFile({ filePath, content, defaultName });
        if (!res.canceled && res.filePath) {
          setFilePath(res.filePath);
          setIsDirty(false);
          showToast('已保存工程文件');
        }
      } else {
        // Browser download fallback
        const blob = new Blob([content], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = defaultName;
        a.click();
        URL.revokeObjectURL(url);
        setIsDirty(false);
        showToast('已下载工程文件');
      }
    },
    [filePath, score, showToast]
  );

  const handleExportPdf = useCallback(async () => {
    const defaultName = `${(score.title || 'beatcraft-score').replace(/[\\/:*?"<>|]/g, '_')}.pdf`;
    if (window.electronAPI) {
      showToast('正在生成 A4 PDF...');
      const res = await window.electronAPI.exportPdf({ defaultName });
      if (!res.canceled && res.filePath) {
        showToast('PDF 导出成功！');
      } else if (res.error) {
        showToast(`PDF 导出失败: ${res.error}`);
      }
    } else {
      window.print();
    }
  }, [score.title, showToast]);

  const handlePrint = useCallback(() => {
    if (window.electronAPI) {
      window.electronAPI.printScore();
    } else {
      window.print();
    }
  }, []);

  // Listen to Electron native menu actions
  useEffect(() => {
    if (!window.electronAPI?.onMenuAction) return;
    return window.electronAPI.onMenuAction((action) => {
      switch (action) {
        case 'new':
          handleNewScore();
          break;
        case 'open':
          handleOpenFile();
          break;
        case 'save':
          handleSaveFile(false);
          break;
        case 'saveAs':
          handleSaveFile(true);
          break;
        case 'exportPdf':
          handleExportPdf();
          break;
        case 'print':
          handlePrint();
          break;
        case 'undo':
          handleUndo();
          break;
        case 'redo':
          handleRedo();
          break;
      }
    });
  }, [handleExportPdf, handleNewScore, handleOpenFile, handlePrint, handleRedo, handleSaveFile, handleUndo]);

  // ---- Playback Toggle ----
  const handleTogglePlay = useCallback(() => {
    if (playbackEngine.getIsPlaying()) {
      playbackEngine.stop();
    } else {
      playbackEngine.start(score, selectedMeasureIndex, 0);
    }
  }, [score, selectedMeasureIndex]);

  const handleStopPlay = useCallback(() => {
    playbackEngine.stop();
    setPlayState({ isPlaying: false, currentMeasureIndex: 0, currentTick: 0 });
  }, []);

  // ---- Toggle Articulations (apply to selected note if in select mode, else toggle brush) ----
  const selectedNote =
    selectedNoteId && score.measures[selectedMeasureIndex]
      ? score.measures[selectedMeasureIndex].notes.find((n) => n.id === selectedNoteId) ?? null
      : null;

  const handleToggleAccent = () => {
    if (editorMode === 'select' && selectedNote) {
      handleUpdateNote(selectedMeasureIndex, selectedNote.id, { accent: !selectedNote.accent });
    } else {
      setActiveAccent((v) => !v);
      if (!activeAccent) setActiveGhost(false);
    }
  };

  const handleToggleGhost = () => {
    if (editorMode === 'select' && selectedNote) {
      handleUpdateNote(selectedMeasureIndex, selectedNote.id, { ghost: !selectedNote.ghost });
    } else {
      setActiveGhost((v) => !v);
      if (!activeGhost) setActiveAccent(false);
    }
  };

  const handleToggleFlam = () => {
    if (editorMode === 'select' && selectedNote) {
      handleUpdateNote(selectedMeasureIndex, selectedNote.id, { flam: !selectedNote.flam });
    } else {
      setActiveFlam((v) => !v);
    }
  };

  const handleToggleHihatState = (state: 'open' | 'closed') => {
    if (editorMode === 'select' && selectedNote) {
      handleUpdateNote(selectedMeasureIndex, selectedNote.id, {
        hihatState: selectedNote.hihatState === state ? null : state,
      });
    } else {
      setActiveHihatState((cur) => (cur === state ? null : state));
    }
  };

  // ---- MuseScore-style Global Keyboard Shortcuts ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Ctrl/Cmd shortcuts work globally
      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (key === 's') {
          e.preventDefault();
          handleSaveFile(e.shiftKey);
          return;
        }
        if (key === 'o') {
          e.preventDefault();
          handleOpenFile();
          return;
        }
        if (key === 'n') {
          e.preventDefault();
          handleNewScore();
          return;
        }
        if (key === 'p') {
          e.preventDefault();
          handlePrint();
          return;
        }
        return;
      }

      if (isEditingText) return;

      // Space: Play / Stop
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      const key = e.key.toLowerCase();

      // N: toggle Note Input Mode
      if (key === 'n') {
        e.preventDefault();
        setEditorMode((m) => (m === 'input' ? 'select' : 'input'));
        return;
      }

      // Esc: Select mode
      if (e.key === 'Escape') {
        setEditorMode('select');
        setSelectedNoteId(null);
        return;
      }

      // Duration shortcuts 2..7 (MuseScore convention)
      const durMatch = DURATION_DEFS.find((d) => d.shortcut === e.key);
      if (durMatch) {
        e.preventDefault();
        setActiveDuration(durMatch.id);
        setActiveRestMode(false);
        return;
      }

      // '.' toggle dotted
      if (e.key === '.') {
        e.preventDefault();
        setActiveDotted((v) => !v);
        setActiveTriplet(false);
        return;
      }

      // '0' toggle rest mode (or insert rest at cursor)
      if (e.key === '0') {
        e.preventDefault();
        if (editorMode === 'input') {
          handlePlaceRest(cursor.measureIndex, cursor.tick);
        } else {
          setActiveRestMode((v) => !v);
        }
        return;
      }

      // ArrowLeft / ArrowRight: step cursor
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const step = getDurationTicks(activeDuration, activeDotted, activeTriplet);
        const ts = getEffectiveTimeSignature(score, cursor.measureIndex);
        const mTicks = getMeasureTicks(ts);

        if (e.key === 'ArrowRight') {
          if (cursor.tick + step < mTicks) {
            setCursor({ measureIndex: cursor.measureIndex, tick: cursor.tick + step });
          } else if (cursor.measureIndex + 1 < score.measures.length) {
            setCursor({ measureIndex: cursor.measureIndex + 1, tick: 0 });
            setSelectedMeasureIndex(cursor.measureIndex + 1);
          }
        } else {
          if (cursor.tick - step >= 0) {
            setCursor({ measureIndex: cursor.measureIndex, tick: cursor.tick - step });
          } else if (cursor.measureIndex > 0) {
            const prevTs = getEffectiveTimeSignature(score, cursor.measureIndex - 1);
            const prevTicks = getMeasureTicks(prevTs);
            setCursor({
              measureIndex: cursor.measureIndex - 1,
              tick: Math.max(0, prevTicks - step),
            });
            setSelectedMeasureIndex(cursor.measureIndex - 1);
          }
        }
        return;
      }

      // Delete / Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (selectedNoteId) {
          handleDeleteNote(selectedMeasureIndex, selectedNoteId);
        } else if (editorMode === 'input') {
          // Delete notes at current cursor tick
          commitScore((prev) => {
            const measures = [...prev.measures];
            const target = measures[cursor.measureIndex];
            if (!target) return prev;
            const nextNotes = target.notes.filter((n) => n.tick !== cursor.tick);
            if (nextNotes.length === target.notes.length) return prev;
            measures[cursor.measureIndex] = { ...target, notes: nextNotes };
            return { ...prev, measures };
          });
        }
        return;
      }

      // Drum piece letter shortcuts in Note Input Mode (C, H, O, R, E, T, Y, S, X, F, B, P)
      if (editorMode === 'input') {
        const drumMatch = DRUM_KIT.find((d) => d.shortcut.toLowerCase() === key);
        if (drumMatch) {
          e.preventDefault();
          handlePlaceNote(cursor.measureIndex, cursor.tick, drumMatch.id, !e.shiftKey);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeDotted,
    activeDuration,
    activeTriplet,
    commitScore,
    cursor,
    editorMode,
    handleDeleteNote,
    handleNewScore,
    handleOpenFile,
    handlePlaceNote,
    handlePlaceRest,
    handlePrint,
    handleRedo,
    handleSaveFile,
    handleTogglePlay,
    handleUndo,
    score,
    selectedMeasureIndex,
    selectedNoteId,
  ]);

  return (
    <div className="app-shell">
      <TopToolbar
        fileName={filePath}
        isDirty={isDirty}
        canUndo={historyPast.length > 0}
        canRedo={historyFuture.length > 0}
        editorMode={editorMode}
        activeDuration={activeDuration}
        activeDotted={activeDotted}
        activeTriplet={activeTriplet}
        activeRestMode={activeRestMode}
        activeAccent={editorMode === 'select' && selectedNote ? Boolean(selectedNote.accent) : activeAccent}
        activeGhost={editorMode === 'select' && selectedNote ? Boolean(selectedNote.ghost) : activeGhost}
        activeFlam={editorMode === 'select' && selectedNote ? Boolean(selectedNote.flam) : activeFlam}
        activeHihatState={
          editorMode === 'select' && selectedNote
            ? selectedNote.hihatState ?? null
            : activeHihatState
        }
        timeSignature={score.timeSignature}
        twoVoiceMode={score.twoVoiceMode}
        isPlaying={playState.isPlaying}
        metronome={metronome}
        loop={loop}
        speedMultiplier={speedMultiplier}
        zoom={zoom}
        onNew={handleNewScore}
        onOpen={handleOpenFile}
        onSave={() => handleSaveFile(false)}
        onExportPdf={handleExportPdf}
        onPrint={handlePrint}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSetMode={setEditorMode}
        onSetDuration={setActiveDuration}
        onToggleDotted={() => {
          setActiveDotted((v) => !v);
          setActiveTriplet(false);
        }}
        onToggleTriplet={() => {
          setActiveTriplet((v) => !v);
          setActiveDotted(false);
        }}
        onToggleRestMode={() => setActiveRestMode((v) => !v)}
        onToggleAccent={handleToggleAccent}
        onToggleGhost={handleToggleGhost}
        onToggleFlam={handleToggleFlam}
        onToggleHihatState={handleToggleHihatState}
        onChangeTimeSig={(ts: TimeSignature) =>
          commitScore((prev) => ({ ...prev, timeSignature: ts }))
        }
        onToggleTwoVoice={() =>
          commitScore((prev) => ({ ...prev, twoVoiceMode: !prev.twoVoiceMode }))
        }
        onTogglePlay={handleTogglePlay}
        onStop={handleStopPlay}
        onToggleMetronome={() => setMetronome((v) => !v)}
        onToggleLoop={() => setLoop((v) => !v)}
        onChangeSpeed={setSpeedMultiplier}
        onChangeZoom={setZoom}
      />

      <div className="workspace-body">
        <main className="sheet-container">
          <ScoreSheet
            score={score}
            zoom={zoom}
            editorMode={editorMode}
            activeDuration={activeDuration}
            activeDotted={activeDotted}
            activeTriplet={activeTriplet}
            activeRestMode={activeRestMode}
            lockedPiece={lockedPiece}
            selectedMeasureIndex={selectedMeasureIndex}
            selectedNoteId={selectedNoteId}
            cursor={cursor}
            playhead={{
              isPlaying: playState.isPlaying,
              measureIndex: playState.currentMeasureIndex,
              tick: playState.currentTick,
            }}
            loopRange={{ enabled: loop, start: loopStart, end: loopEnd }}
            onUpdateMeta={handleUpdateMeta}
            onSelectMeasure={(mIdx) => {
              setSelectedMeasureIndex(mIdx);
              if (editorMode === 'select') setSelectedNoteId(null);
            }}
            onSelectNote={(mIdx, noteId) => {
              setSelectedMeasureIndex(mIdx);
              setSelectedNoteId(noteId);
            }}
            onPlaceNote={(mIdx, tick, piece) => handlePlaceNote(mIdx, tick, piece, false)}
            onPlaceRest={handlePlaceRest}
            onDeleteNote={handleDeleteNote}
            onAddMeasure={handleAddMeasureAtEnd}
          />
        </main>

        <InspectorPanel
          collapsed={inspectorCollapsed}
          onToggleCollapse={() => setInspectorCollapsed((v) => !v)}
          score={score}
          selectedMeasureIndex={selectedMeasureIndex}
          selectedNote={selectedNote}
          hasClipboardMeasure={clipboardMeasure !== null}
          loopRange={{ enabled: loop, start: loopStart, end: loopEnd }}
          onUpdateMeasure={handleUpdateMeasure}
          onInsertMeasureAfter={handleInsertMeasureAfter}
          onDuplicateMeasure={handleDuplicateMeasure}
          onCopyMeasure={handleCopyMeasure}
          onPasteMeasure={handlePasteMeasure}
          onClearMeasure={handleClearMeasure}
          onDeleteMeasure={handleDeleteMeasure}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
          onChangeMeasuresPerLine={(n) =>
            commitScore((prev) => ({ ...prev, measuresPerLine: n }))
          }
          onSetLoopStart={(idx) => {
            setLoopStart(idx);
            if (loopEnd === null) setLoopEnd(idx);
            setLoop(true);
          }}
          onSetLoopEnd={(idx) => {
            setLoopEnd(idx);
            if (loopStart === null) setLoopStart(idx);
            setLoop(true);
          }}
          onClearLoopRange={() => {
            setLoopStart(null);
            setLoopEnd(null);
          }}
        />
      </div>

      <DrumPalette
        lockedPiece={lockedPiece}
        onSelectPiece={(piece) => {
          setLockedPiece(piece);
          setEditorMode('input');
          setActiveRestMode(false);
          if (piece) {
            drumSynth.playDrum(piece, {
              velocity: 0.82,
              hihatState: DRUM_KIT_MAP[piece].defaultHihatState,
            });
          }
        }}
        onInsertAtCursor={(piece) => {
          setEditorMode('input');
          setActiveRestMode(false);
          handlePlaceNote(cursor.measureIndex, cursor.tick, piece, true);
        }}
      />

      {toast && <div className="toast-banner no-print">{toast}</div>}
    </div>
  );
};

export default App;
