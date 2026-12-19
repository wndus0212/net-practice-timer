import React from 'react';
import type { InstrumentCategory, TunerResult, FullTheme } from '../types';
import { formatTime } from '../utils/formatters';
import { Metronome } from '../utils/metronome';
import { MetronomeControl } from './MetronomeControl';
import { PomodoroTimer } from './PomodoroTimer';
import type { PomodoroController } from '../hooks/usePomodoro';
import { CircularGauge } from './CircularGauge';
import { Maximize2, Pin, PinOff } from 'lucide-react';

interface MiniWidgetProps {
  currentCategory: InstrumentCategory;
  practiceDurationSec: number;
  isPracticing: boolean;
  isSoundDetected: boolean;
  isMidiActive: boolean;
  currentAudioLevel: number;
  hangTimeRemaining: number;
  metronome: Metronome;
  pomodoro: PomodoroController;
  tunerResult: TunerResult | null;
  isAudioEngineRunning: boolean;
  onStartAudioEngine: () => void;
  onExpand: () => void;
  isAlwaysOnTop: boolean;
  onToggleAlwaysOnTop: () => void;
  theme: FullTheme;
  targetMins: number;
}

export const MiniWidget: React.FC<MiniWidgetProps> = ({
  currentCategory,
  practiceDurationSec,
  isPracticing,
  metronome,
  pomodoro,
  onExpand,
  isAlwaysOnTop,
  onToggleAlwaysOnTop,
  theme,
  targetMins,
}) => {
  const targetSec = Math.max(60, targetMins * 60);
  const progressRatio = Math.min(1, practiceDurationSec / targetSec);
  const progressPercent = Math.round(progressRatio * 100);

  return (
    <div
      className="w-full h-full border rounded-xl shadow-2xl p-2.5 flex flex-col justify-between select-none"
      style={{
        backgroundColor: theme.bgMain,
        borderColor: theme.border,
      }}
    >
      {/* Top Header Row */}
      <div
        className="drag-handle flex items-center justify-between pb-1.5 border-b"
        style={{ borderColor: theme.border }}
      >
        <div className="flex items-center gap-2">
          {/* Active LED */}
          <span
            className="w-2 h-2 rounded-full transition-all"
            style={{
              backgroundColor: isPracticing ? theme.accent : '#2a2d36',
              boxShadow: isPracticing ? `0 0 6px ${theme.accent}` : undefined,
            }}
          />
          <span className="text-[11px] font-mono font-bold uppercase tracking-wide flex items-center gap-1" style={{ color: theme.textPrimary }}>
            {currentCategory.icon && <span>{currentCategory.icon}</span>}
            <span>{currentCategory.name}</span>
          </span>
          <span className="text-[9px] font-mono text-[#71717a]">
            {isPracticing ? 'REC' : 'IDLE'}
          </span>
        </div>

        <div className="no-drag flex items-center gap-1">
          <button
            onClick={onToggleAlwaysOnTop}
            title={isAlwaysOnTop ? "항상 위 고정 해제" : "항상 위 고정"}
            className="p-1 rounded transition-colors text-[#71717a] hover:text-[#d4d4d8]"
            style={isAlwaysOnTop ? { color: theme.accent } : {}}
          >
            {isAlwaysOnTop ? <Pin className="w-3 h-3 rotate-45" /> : <PinOff className="w-3 h-3" />}
          </button>
          <button
            onClick={onExpand}
            title="대시보드로 확장"
            className="p-1 rounded text-[#71717a] hover:text-white transition-colors"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Main Center: Circular Progress Gauge & Timer */}
      <div className="my-1 flex items-center justify-between px-2">
        <div className="flex items-center gap-3">
          {/* Progress Gauge */}
          <div className="relative shrink-0">
            <CircularGauge
              progress={progressRatio}
              size={52}
              strokeWidth={5}
              isActive={isPracticing}
              accentColor={theme.accent}
              showTicks={false}
            >
              <span className="text-[10px] font-mono font-bold" style={{ color: theme.accent }}>
                {progressPercent}%
              </span>
            </CircularGauge>
          </div>

          <div>
            <span
              className="text-2xl font-black font-mono tracking-tight tabular-nums block"
              style={{ color: isPracticing ? theme.textPrimary : theme.textSecondary }}
            >
              {formatTime(practiceDurationSec)}
            </span>
            <span className="text-[10px] font-mono" style={{ color: theme.textSecondary }}>
              목표 {targetMins}분 대비 진행중
            </span>
          </div>
        </div>

        {/* Quick Instrument Badge */}
        <div
          className="px-2 py-1 rounded text-[10px] font-mono font-bold border"
          style={{
            borderColor: `${theme.accent}30`,
            backgroundColor: `${theme.accent}10`,
            color: theme.accent,
          }}
        >
          {targetMins}M
        </div>
      </div>

      {/* Bottom Controls Row: Metronome & Pomodoro */}
      <div
        className="flex items-center justify-between gap-1 pt-1.5 border-t"
        style={{ borderColor: theme.border }}
      >
        <MetronomeControl metronome={metronome} compact={true} theme={theme} />
        <PomodoroTimer
          pomodoro={pomodoro}
          compact={true}
          theme={theme}
        />
      </div>
    </div>
  );
};
