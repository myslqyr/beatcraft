import React from 'react';
import {
  FilePlus,
  FolderOpen,
  Save,
  FileDown,
  Printer,
  Undo2,
  Redo2,
  Play,
  Square,
  Repeat,
  Timer,
  MousePointer2,
  Music,
  ZoomIn,
  ZoomOut,
  SplitSquareVertical,
} from 'lucide-react';
import { DURATION_DEFS, TIME_SIGNATURE_PRESETS } from '../constants/drumKit';
import { EditorMode, NoteDuration, TimeSignature } from '../types/score';

interface TopToolbarProps {
  fileName: string | null;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  editorMode: EditorMode;
  activeDuration: NoteDuration;
  activeDotted: boolean;
  activeTriplet: boolean;
  activeRestMode: boolean;
  activeAccent: boolean;
  activeGhost: boolean;
  activeFlam: boolean;
  activeHihatState: 'open' | 'closed' | null;
  timeSignature: TimeSignature;
  twoVoiceMode: boolean;
  isPlaying: boolean;
  metronome: boolean;
  loop: boolean;
  speedMultiplier: number;
  zoom: number;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onExportPdf: () => void;
  onPrint: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSetMode: (mode: EditorMode) => void;
  onSetDuration: (d: NoteDuration) => void;
  onToggleDotted: () => void;
  onToggleTriplet: () => void;
  onToggleRestMode: () => void;
  onToggleAccent: () => void;
  onToggleGhost: () => void;
  onToggleFlam: () => void;
  onToggleHihatState: (state: 'open' | 'closed') => void;
  onChangeTimeSig: (ts: TimeSignature) => void;
  onToggleTwoVoice: () => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleMetronome: () => void;
  onToggleLoop: () => void;
  onChangeSpeed: (speed: number) => void;
  onChangeZoom: (zoom: number) => void;
}

const DurationGlyph: React.FC<{ id: NoteDuration }> = ({ id }) => {
  const isHollow = id === 'whole' || id === 'half';
  const hasStem = id !== 'whole';
  const flagCount =
    id === 'eighth' ? 1 : id === 'sixteenth' ? 2 : id === 'thirtysecond' ? 3 : 0;

  return (
    <svg width="18" height="22" viewBox="0 0 18 22" className="shrink-0">
      <ellipse
        cx="7"
        cy="16.5"
        rx="4"
        ry="2.8"
        transform="rotate(-18 7 16.5)"
        fill={isHollow ? 'none' : 'currentColor'}
        stroke="currentColor"
        strokeWidth={isHollow ? 1.5 : 0.6}
      />
      {hasStem && (
        <line x1="10.4" y1="16" x2="10.4" y2="3" stroke="currentColor" strokeWidth="1.5" />
      )}
      {Array.from({ length: flagCount }).map((_, idx) => (
        <path
          key={idx}
          d={`M 10.4 ${3.5 + idx * 3.8} C 14.5 ${5 + idx * 3.8}, 15.5 ${8 + idx * 3.8}, 13 ${10 + idx * 3.8}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
};

export const TopToolbar: React.FC<TopToolbarProps> = ({
  fileName,
  isDirty,
  canUndo,
  canRedo,
  editorMode,
  activeDuration,
  activeDotted,
  activeTriplet,
  activeRestMode,
  activeAccent,
  activeGhost,
  activeFlam,
  activeHihatState,
  timeSignature,
  twoVoiceMode,
  isPlaying,
  metronome,
  loop,
  speedMultiplier,
  zoom,
  onNew,
  onOpen,
  onSave,
  onExportPdf,
  onPrint,
  onUndo,
  onRedo,
  onSetMode,
  onSetDuration,
  onToggleDotted,
  onToggleTriplet,
  onToggleRestMode,
  onToggleAccent,
  onToggleGhost,
  onToggleFlam,
  onToggleHihatState,
  onChangeTimeSig,
  onToggleTwoVoice,
  onTogglePlay,
  onStop,
  onToggleMetronome,
  onToggleLoop,
  onChangeSpeed,
  onChangeZoom,
}) => {
  const tsValue = `${timeSignature.beats}/${timeSignature.beatValue}`;

  return (
    <div className="top-toolbar no-print">
      {/* Row 1: File, History, Transport, Zoom */}
      <div className="toolbar-row toolbar-row-primary">
        <div className="toolbar-group">
          <div className="brand-badge">
            <span className="brand-dot" />
            <span className="brand-name">BeatCraft</span>
          </div>
          <span className="file-indicator" title={fileName ?? '未保存的工程'}>
            {fileName ? fileName.split(/[\\/]/).pop() : '未命名.bcraft'}
            {isDirty ? ' *' : ''}
          </span>
        </div>

        <div className="toolbar-divider" />

        <div className="toolbar-group">
          <button className="tb-btn" onClick={onNew} title="新建鼓谱 (Ctrl+N)">
            <FilePlus size={15} />
            <span>新建</span>
          </button>
          <button className="tb-btn" onClick={onOpen} title="打开工程文件 (Ctrl+O)">
            <FolderOpen size={15} />
            <span>打开</span>
          </button>
          <button className="tb-btn" onClick={onSave} title="保存工程 (Ctrl+S)">
            <Save size={15} />
            <span>保存</span>
          </button>
          <button className="tb-btn" onClick={onExportPdf} title="导出 A4 PDF 鼓谱">
            <FileDown size={15} />
            <span>导出 PDF</span>
          </button>
          <button className="tb-btn icon-only" onClick={onPrint} title="打印 (Ctrl+P)">
            <Printer size={15} />
          </button>
        </div>

        <div className="toolbar-divider" />

        <div className="toolbar-group">
          <button
            className="tb-btn icon-only"
            disabled={!canUndo}
            onClick={onUndo}
            title="撤销 (Ctrl+Z)"
          >
            <Undo2 size={15} />
          </button>
          <button
            className="tb-btn icon-only"
            disabled={!canRedo}
            onClick={onRedo}
            title="重做 (Ctrl+Y)"
          >
            <Redo2 size={15} />
          </button>
        </div>

        <div className="toolbar-spacer" />

        {/* Playback Transport */}
        <div className="toolbar-group transport-group">
          <button
            className={`tb-btn transport-play ${isPlaying ? 'active' : ''}`}
            onClick={onTogglePlay}
            title="播放 / 暂停 (Space)"
          >
            {isPlaying ? <Square size={14} /> : <Play size={14} />}
            <span>{isPlaying ? '停止' : '试听'}</span>
          </button>
          <button className="tb-btn icon-only" onClick={onStop} title="回到开头">
            <Square size={13} />
          </button>
          <button
            className={`tb-btn ${metronome ? 'active' : ''}`}
            onClick={onToggleMetronome}
            title="节拍器开关"
          >
            <Timer size={14} />
            <span>节拍器</span>
          </button>
          <button
            className={`tb-btn ${loop ? 'active' : ''}`}
            onClick={onToggleLoop}
            title="循环播放（可在右侧面板设置循环小节区间）"
          >
            <Repeat size={14} />
            <span>循环</span>
          </button>

          <label className="speed-control" title="练习倍速">
            <span>{Math.round(speedMultiplier * 100)}%</span>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={speedMultiplier}
              onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
            />
          </label>
        </div>

        <div className="toolbar-divider" />

        {/* Zoom */}
        <div className="toolbar-group">
          <button
            className="tb-btn icon-only"
            onClick={() => onChangeZoom(Math.max(0.7, +(zoom - 0.1).toFixed(2)))}
            title="缩小"
          >
            <ZoomOut size={15} />
          </button>
          <span className="zoom-label">{Math.round(zoom * 100)}%</span>
          <button
            className="tb-btn icon-only"
            onClick={() => onChangeZoom(Math.min(1.5, +(zoom + 0.1).toFixed(2)))}
            title="放大"
          >
            <ZoomIn size={15} />
          </button>
        </div>
      </div>

      {/* Row 2: MuseScore-style Note Input Toolbar */}
      <div className="toolbar-row toolbar-row-notation">
        {/* Mode Switch: Note Input (N) vs Select (Esc) */}
        <div className="toolbar-group mode-pill">
          <button
            className={`tb-btn ${editorMode === 'input' ? 'active-primary' : ''}`}
            onClick={() => onSetMode('input')}
            title="音符输入模式 (快捷键 N) — 点击五线谱直接填入音符"
          >
            <Music size={14} />
            <span>音符输入 (N)</span>
          </button>
          <button
            className={`tb-btn ${editorMode === 'select' ? 'active-primary' : ''}`}
            onClick={() => onSetMode('select')}
            title="选择编辑模式 (快捷键 Esc) — 选中音符或小节修改属性"
          >
            <MousePointer2 size={14} />
            <span>选择 (Esc)</span>
          </button>
        </div>

        <div className="toolbar-divider" />

        {/* Note Durations (MuseScore shortcuts 2..7) */}
        <div className="toolbar-group">
          {DURATION_DEFS.map((d) => (
            <button
              key={d.id}
              className={`tb-btn duration-btn ${activeDuration === d.id && !activeRestMode ? 'active' : ''}`}
              onClick={() => {
                onSetDuration(d.id);
                if (activeRestMode) onToggleRestMode();
              }}
              title={`${d.labelZh} (${d.label}) · 快捷键 ${d.shortcut}`}
            >
              <DurationGlyph id={d.id} />
              <span className="shortcut-sup">{d.shortcut}</span>
            </button>
          ))}
        </div>

        <div className="toolbar-divider" />

        {/* Rhythmic Modifiers: Dotted, Triplet, Rest */}
        <div className="toolbar-group">
          <button
            className={`tb-btn ${activeDotted ? 'active' : ''}`}
            onClick={onToggleDotted}
            title="附点音符 (快捷键 .)"
          >
            <span className="symbol-bold">•</span>
            <span>附点</span>
          </button>
          <button
            className={`tb-btn ${activeTriplet ? 'active' : ''}`}
            onClick={onToggleTriplet}
            title="三连音模式"
          >
            <span className="symbol-bold">3</span>
            <span>三连音</span>
          </button>
          <button
            className={`tb-btn ${activeRestMode ? 'active' : ''}`}
            onClick={onToggleRestMode}
            title="休止符模式 (快捷键 0) — 点击清空该位置音符形成休止"
          >
            <span>𝄽 休止</span>
          </button>
        </div>

        <div className="toolbar-divider" />

        {/* Percussion Articulations */}
        <div className="toolbar-group">
          <button
            className={`tb-btn ${activeAccent ? 'active' : ''}`}
            onClick={onToggleAccent}
            title="重音记号 (>)"
          >
            <span className="symbol-bold">&gt;</span>
            <span>重音</span>
          </button>
          <button
            className={`tb-btn ${activeGhost ? 'active' : ''}`}
            onClick={onToggleGhost}
            title="鬼音记号 ( )"
          >
            <span className="symbol-bold">( )</span>
            <span>鬼音</span>
          </button>
          <button
            className={`tb-btn ${activeFlam ? 'active' : ''}`}
            onClick={onToggleFlam}
            title="装饰音 / 倚音 (Flam)"
          >
            <span>Flam</span>
          </button>
          <button
            className={`tb-btn ${activeHihatState === 'open' ? 'active' : ''}`}
            onClick={() => onToggleHihatState('open')}
            title="开镲记号 (o)"
          >
            <span className="symbol-bold">○</span>
            <span>开镲</span>
          </button>
          <button
            className={`tb-btn ${activeHihatState === 'closed' ? 'active' : ''}`}
            onClick={() => onToggleHihatState('closed')}
            title="闭镲记号 (+)"
          >
            <span className="symbol-bold">+</span>
            <span>闭镲</span>
          </button>
        </div>

        <div className="toolbar-spacer" />

        {/* Global Time Sig & Two-Voice Toggle */}
        <div className="toolbar-group">
          <label className="ts-select-wrap" title="全局默认拍号">
            <span>拍号</span>
            <select
              value={tsValue}
              onChange={(e) => {
                const [b, v] = e.target.value.split('/').map(Number);
                onChangeTimeSig({ beats: b, beatValue: v });
              }}
            >
              {TIME_SIGNATURE_PRESETS.map((p) => (
                <option key={p.label} value={p.label}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>

          <button
            className={`tb-btn ${twoVoiceMode ? 'active' : ''}`}
            onClick={onToggleTwoVoice}
            title="双声部自动分干：手部符干朝上，脚部（底鼓/踩镲脚）符干朝下"
          >
            <SplitSquareVertical size={14} />
            <span>双声部分干</span>
          </button>
        </div>
      </div>
    </div>
  );
};
