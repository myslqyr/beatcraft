import React from 'react';
import { Crosshair } from 'lucide-react';
import { DRUM_KIT } from '../constants/drumKit';
import { DrumPieceId } from '../types/score';

interface DrumPaletteProps {
  lockedPiece: DrumPieceId | null;
  onSelectPiece: (piece: DrumPieceId | null) => void;
  onInsertAtCursor: (piece: DrumPieceId) => void;
}

export const DrumPalette: React.FC<DrumPaletteProps> = ({
  lockedPiece,
  onSelectPiece,
  onInsertAtCursor,
}) => {
  return (
    <div className="drum-palette no-print">
      <div className="drum-palette-header">
        <button
          type="button"
          className={`auto-slot-btn ${lockedPiece === null ? 'active' : ''}`}
          onClick={() => onSelectPiece(null)}
          title="根据鼠标点击的五线谱线/间位置自动识别对应鼓件"
        >
          <Crosshair size={14} />
          <span>随线位自动识别</span>
        </button>
        <span className="palette-hint">
          单击选中画笔并试音 · 再次点击或按键盘字母直接填入蓝色光标处
        </span>
      </div>

      <div className="drum-pads-grid">
        {DRUM_KIT.map((drum) => {
          const isLocked = lockedPiece === drum.id;
          return (
            <button
              key={drum.id}
              type="button"
              className={`drum-pad ${isLocked ? 'active' : ''}`}
              style={{ ['--pad-accent' as string]: drum.color }}
              onClick={() => {
                if (isLocked) {
                  onInsertAtCursor(drum.id);
                } else {
                  onSelectPiece(drum.id);
                }
              }}
              onDoubleClick={() => onInsertAtCursor(drum.id)}
              title={`${drum.nameZh} (${drum.name}) · 快捷键 ${drum.shortcut}`}
            >
              <div className="drum-pad-top">
                <span className="drum-pad-symbol">
                  {drum.noteHead === 'x-circled'
                    ? '⊗'
                    : drum.noteHead === 'x'
                    ? '×'
                    : drum.noteHead === 'diamond'
                    ? '◆'
                    : '●'}
                </span>
                <span className="drum-pad-key">{drum.shortcut}</span>
              </div>
              <div className="drum-pad-name">{drum.nameZh}</div>
              <div className="drum-pad-short">{drum.shortName}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
