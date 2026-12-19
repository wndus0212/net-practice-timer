import React from 'react';
import { Pin, PinOff, Minimize2, Maximize2, Minus, X } from 'lucide-react';
import type { ViewMode, FullTheme } from '../types';

interface HeaderProps {
  viewMode: ViewMode;
  onToggleViewMode: () => void;
  isAlwaysOnTop: boolean;
  onToggleAlwaysOnTop: () => void;
  isSoundDetected: boolean;
  isMidiActive: boolean;
  theme: FullTheme;
}

export const Header: React.FC<HeaderProps> = ({
  viewMode,
  onToggleViewMode,
  isAlwaysOnTop,
  onToggleAlwaysOnTop,
  isSoundDetected,
  isMidiActive,
  theme,
}) => {
  const isDetecting = isSoundDetected || isMidiActive;

  return (
    <header
      className="drag-handle flex items-center justify-between px-3 py-1.5 border-b select-none"
      style={{
        backgroundColor: theme.bgPanel,
        borderColor: theme.border,
      }}
    >
      {/* App Title & Signal Status */}
      <div className="flex items-center gap-2.5">
        <div
          className="flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border"
          style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full transition-all duration-75"
            style={{
              backgroundColor: isDetecting ? theme.accent : theme.border,
              boxShadow: isDetecting ? `0 0 6px ${theme.accent}` : 'none',
            }}
          />
          <span className="text-[9px] font-mono tracking-wider font-bold" style={{ color: theme.textPrimary }}>
            {isDetecting ? '연주 감지' : '대기 중'}
          </span>
        </div>

        <span className="text-[10px] font-mono font-bold tracking-wider" style={{ color: theme.textSecondary }}>
          Net Practice Timer
        </span>
      </div>

      {/* Control Buttons */}
      <div className="no-drag flex items-center gap-0.5">
        <button
          onClick={onToggleAlwaysOnTop}
          title={isAlwaysOnTop ? "항상 위 고정 해제" : "항상 위 고정 (PIN)"}
          className="p-1 rounded transition-colors text-[#71717a] hover:text-[#e4e4e7]"
          style={isAlwaysOnTop ? { color: theme.accent } : {}}
        >
          {isAlwaysOnTop ? <Pin className="w-3 h-3 rotate-45" /> : <PinOff className="w-3 h-3" />}
        </button>

        <button
          onClick={onToggleViewMode}
          title={viewMode === 'mini' ? "전체 창으로 전환" : "컴팩트 위젯 모드로 전환"}
          className="p-1 rounded text-[#71717a] hover:text-[#e4e4e7] transition-colors"
        >
          {viewMode === 'mini' ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
        </button>

        {window.electronAPI && (
          <>
            <button
              onClick={() => window.electronAPI?.minimizeWindow()}
              className="p-1 rounded text-[#71717a] hover:text-[#e4e4e7] transition-colors ml-1"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              onClick={() => window.electronAPI?.closeWindow()}
              className="p-1 rounded text-[#71717a] hover:text-rose-400 transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          </>
        )}
      </div>
    </header>
  );
};
