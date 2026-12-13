import React from 'react';
import {
  Copy,
  ClipboardPaste,
  Plus,
  Trash2,
  Eraser,
  Repeat,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { DRUM_KIT_MAP, SECTION_PRESETS, TIME_SIGNATURE_PRESETS } from '../constants/drumKit';
import { DrumNote, Measure, Score, TimeSignature } from '../types/score';

interface InspectorPanelProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  score: Score;
  selectedMeasureIndex: number;
  selectedNote: DrumNote | null;
  hasClipboardMeasure: boolean;
  loopRange: { enabled: boolean; start: number | null; end: number | null };
  onUpdateMeasure: (measureIndex: number, patch: Partial<Measure>) => void;
  onInsertMeasureAfter: (measureIndex: number) => void;
  onDuplicateMeasure: (measureIndex: number) => void;
  onCopyMeasure: (measureIndex: number) => void;
  onPasteMeasure: (measureIndex: number) => void;
  onClearMeasure: (measureIndex: number) => void;
  onDeleteMeasure: (measureIndex: number) => void;
  onUpdateNote: (measureIndex: number, noteId: string, patch: Partial<DrumNote>) => void;
  onDeleteNote: (measureIndex: number, noteId: string) => void;
  onChangeMeasuresPerLine: (count: number) => void;
  onSetLoopStart: (measureIndex: number) => void;
  onSetLoopEnd: (measureIndex: number) => void;
  onClearLoopRange: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  collapsed,
  onToggleCollapse,
  score,
  selectedMeasureIndex,
  selectedNote,
  hasClipboardMeasure,
  loopRange,
  onUpdateMeasure,
  onInsertMeasureAfter,
  onDuplicateMeasure,
  onCopyMeasure,
  onPasteMeasure,
  onClearMeasure,
  onDeleteMeasure,
  onUpdateNote,
  onDeleteNote,
  onChangeMeasuresPerLine,
  onSetLoopStart,
  onSetLoopEnd,
  onClearLoopRange,
}) => {
  const measure = score.measures[selectedMeasureIndex];

  if (collapsed) {
    return (
      <aside className="inspector-collapsed no-print">
        <button
          type="button"
          className="inspector-toggle-btn"
          onClick={onToggleCollapse}
          title="展开属性面板"
        >
          <ChevronLeft size={16} />
        </button>
      </aside>
    );
  }

  const measureTsVal = measure?.timeSignature
    ? `${measure.timeSignature.beats}/${measure.timeSignature.beatValue}`
    : '';

  return (
    <aside className="inspector-panel no-print">
      <div className="inspector-header">
        <span>属性与小节面板</span>
        <button
          type="button"
          className="inspector-toggle-btn"
          onClick={onToggleCollapse}
          title="收起面板"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      <div className="inspector-scroll">
        {/* Selected Note Section */}
        {selectedNote && (
          <section className="insp-section">
            <h4 className="insp-title">选中音符</h4>
            <div className="insp-note-badge">
              <span>{DRUM_KIT_MAP[selectedNote.piece].nameZh}</span>
              <span className="insp-sub">{DRUM_KIT_MAP[selectedNote.piece].name}</span>
            </div>
            <div className="insp-chip-grid">
              <button
                className={`insp-chip ${selectedNote.accent ? 'active' : ''}`}
                onClick={() =>
                  onUpdateNote(selectedMeasureIndex, selectedNote.id, {
                    accent: !selectedNote.accent,
                  })
                }
              >
                &gt; 重音
              </button>
              <button
                className={`insp-chip ${selectedNote.ghost ? 'active' : ''}`}
                onClick={() =>
                  onUpdateNote(selectedMeasureIndex, selectedNote.id, {
                    ghost: !selectedNote.ghost,
                  })
                }
              >
                ( ) 鬼音
              </button>
              <button
                className={`insp-chip ${selectedNote.flam ? 'active' : ''}`}
                onClick={() =>
                  onUpdateNote(selectedMeasureIndex, selectedNote.id, {
                    flam: !selectedNote.flam,
                  })
                }
              >
                Flam 倚音
              </button>
              <button
                className={`insp-chip ${selectedNote.hihatState === 'open' ? 'active' : ''}`}
                onClick={() =>
                  onUpdateNote(selectedMeasureIndex, selectedNote.id, {
                    hihatState: selectedNote.hihatState === 'open' ? null : 'open',
                  })
                }
              >
                ○ 开镲
              </button>
              <button
                className={`insp-chip ${selectedNote.hihatState === 'closed' ? 'active' : ''}`}
                onClick={() =>
                  onUpdateNote(selectedMeasureIndex, selectedNote.id, {
                    hihatState: selectedNote.hihatState === 'closed' ? null : 'closed',
                  })
                }
              >
                + 闭镲
              </button>
            </div>
            <button
              className="insp-danger-btn"
              onClick={() => onDeleteNote(selectedMeasureIndex, selectedNote.id)}
            >
              <Trash2 size={13} />
              <span>删除此音符 (Del)</span>
            </button>
          </section>
        )}

        {/* Current Measure Controls */}
        {measure && (
          <section className="insp-section">
            <h4 className="insp-title">第 {selectedMeasureIndex + 1} 小节</h4>

            <div className="insp-action-grid">
              <button
                className="insp-btn"
                onClick={() => onInsertMeasureAfter(selectedMeasureIndex)}
                title="在此小节后插入空白小节"
              >
                <Plus size={13} />
                <span>插入小节</span>
              </button>
              <button
                className="insp-btn"
                onClick={() => onDuplicateMeasure(selectedMeasureIndex)}
                title="克隆此小节到后方"
              >
                <Copy size={13} />
                <span>克隆</span>
              </button>
              <button
                className="insp-btn"
                onClick={() => onCopyMeasure(selectedMeasureIndex)}
              >
                <Copy size={13} />
                <span>复制</span>
              </button>
              <button
                className="insp-btn"
                disabled={!hasClipboardMeasure}
                onClick={() => onPasteMeasure(selectedMeasureIndex)}
              >
                <ClipboardPaste size={13} />
                <span>粘贴</span>
              </button>
              <button
                className="insp-btn"
                onClick={() => onClearMeasure(selectedMeasureIndex)}
              >
                <Eraser size={13} />
                <span>清空</span>
              </button>
              <button
                className="insp-btn danger"
                disabled={score.measures.length <= 1}
                onClick={() => onDeleteMeasure(selectedMeasureIndex)}
              >
                <Trash2 size={13} />
                <span>删除</span>
              </button>
            </div>

            {/* Structure & Repeats */}
            <div className="insp-field">
              <label>反复与结构记号</label>
              <div className="insp-chip-grid">
                <button
                  className={`insp-chip ${measure.repeatStart ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateMeasure(selectedMeasureIndex, { repeatStart: !measure.repeatStart })
                  }
                >
                  ||: 反复开始
                </button>
                <button
                  className={`insp-chip ${measure.repeatEnd ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateMeasure(selectedMeasureIndex, { repeatEnd: !measure.repeatEnd })
                  }
                >
                  :|| 反复结束
                </button>
                <button
                  className={`insp-chip ${measure.ending === 1 ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateMeasure(selectedMeasureIndex, {
                      ending: measure.ending === 1 ? null : 1,
                    })
                  }
                >
                  1. 一房子
                </button>
                <button
                  className={`insp-chip ${measure.ending === 2 ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateMeasure(selectedMeasureIndex, {
                      ending: measure.ending === 2 ? null : 2,
                    })
                  }
                >
                  2. 二房子
                </button>
                <button
                  className={`insp-chip ${measure.isMeasureRepeat ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateMeasure(selectedMeasureIndex, {
                      isMeasureRepeat: !measure.isMeasureRepeat,
                    })
                  }
                >
                  % 重复上小节
                </button>
              </div>
            </div>

            {/* Section Label */}
            <div className="insp-field">
              <label>段落标记 (如 Intro / Chorus)</label>
              <input
                type="text"
                className="insp-input"
                value={measure.sectionLabel ?? ''}
                placeholder="无标记"
                onChange={(e) =>
                  onUpdateMeasure(selectedMeasureIndex, {
                    sectionLabel: e.target.value || undefined,
                  })
                }
              />
              <div className="insp-preset-row">
                {SECTION_PRESETS.slice(0, 6).map((label) => (
                  <button
                    key={label}
                    type="button"
                    className="insp-mini-pill"
                    onClick={() =>
                      onUpdateMeasure(selectedMeasureIndex, {
                        sectionLabel: measure.sectionLabel === label ? undefined : label,
                      })
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mid-song Tempo Change */}
            <div className="insp-field">
              <label>此小节中途变速 (BPM)</label>
              <div className="insp-inline-row">
                <input
                  type="number"
                  min={30}
                  max={300}
                  className="insp-input"
                  value={measure.tempo ?? ''}
                  placeholder={`沿用全局 (${score.bpm})`}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    onUpdateMeasure(selectedMeasureIndex, {
                      tempo: Number.isNaN(val) ? undefined : Math.max(30, Math.min(300, val)),
                    });
                  }}
                />
                {measure.tempo && (
                  <button
                    className="insp-mini-pill"
                    onClick={() => onUpdateMeasure(selectedMeasureIndex, { tempo: undefined })}
                  >
                    清除
                  </button>
                )}
              </div>
            </div>

            {/* Mid-song Time Signature Change */}
            <div className="insp-field">
              <label>此小节中途变拍号</label>
              <select
                className="insp-select"
                value={measureTsVal}
                onChange={(e) => {
                  if (!e.target.value) {
                    onUpdateMeasure(selectedMeasureIndex, { timeSignature: undefined });
                  } else {
                    const [beats, beatValue] = e.target.value.split('/').map(Number);
                    onUpdateMeasure(selectedMeasureIndex, {
                      timeSignature: { beats, beatValue } as TimeSignature,
                    });
                  }
                }}
              >
                <option value="">沿用前一小节</option>
                {TIME_SIGNATURE_PRESETS.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Loop Range */}
            <div className="insp-field">
              <label>
                <Repeat size={12} style={{ display: 'inline', marginRight: 4 }} />
                选区循环练习
              </label>
              <div className="insp-chip-grid">
                <button
                  className="insp-chip"
                  onClick={() => onSetLoopStart(selectedMeasureIndex)}
                >
                  设为起点
                </button>
                <button
                  className="insp-chip"
                  onClick={() => onSetLoopEnd(selectedMeasureIndex)}
                >
                  设为终点
                </button>
                {(loopRange.start !== null || loopRange.end !== null) && (
                  <button className="insp-chip" onClick={onClearLoopRange}>
                    清除区间
                  </button>
                )}
              </div>
              {loopRange.start !== null && loopRange.end !== null && (
                <div className="insp-loop-status">
                  当前循环：第 {Math.min(loopRange.start, loopRange.end) + 1} –{' '}
                  {Math.max(loopRange.start, loopRange.end) + 1} 小节
                </div>
              )}
            </div>
          </section>
        )}

        {/* Page Layout */}
        <section className="insp-section">
          <h4 className="insp-title">版面排版</h4>
          <div className="insp-field">
            <label>每行小节数：{score.measuresPerLine}</label>
            <div className="insp-stepper">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`insp-step-btn ${score.measuresPerLine === n ? 'active' : ''}`}
                  onClick={() => onChangeMeasuresPerLine(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Shortcuts Cheat Sheet */}
        <section className="insp-section insp-shortcuts">
          <h4 className="insp-title">MuseScore 快捷键</h4>
          <ul>
            <li><kbd>N</kbd> 切换音符输入模式</li>
            <li><kbd>Esc</kbd> 切换选择模式</li>
            <li><kbd>2</kbd>–<kbd>7</kbd> 1/32 到全音符</li>
            <li><kbd>.</kbd> 附点 · <kbd>0</kbd> 休止模式</li>
            <li><kbd>←</kbd><kbd>→</kbd> 移动输入光标</li>
            <li><kbd>S</kbd> 军鼓 · <kbd>B</kbd> 底鼓 · <kbd>H</kbd> 闭镲</li>
            <li><kbd>O</kbd> 开镲 · <kbd>C</kbd> 吊镲 · <kbd>R</kbd> 叮叮</li>
            <li><kbd>Space</kbd> 播放/停止 · <kbd>右键</kbd> 删音符</li>
          </ul>
        </section>
      </div>
    </aside>
  );
};
