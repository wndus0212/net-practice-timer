import React from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { formatTime } from '../utils/formatters';
import type { FullTheme } from '../types';
import type { PomodoroController } from '../hooks/usePomodoro';

interface PomodoroTimerProps {
  pomodoro: PomodoroController;
  compact?: boolean;
  theme?: FullTheme;
  dragHandle?: React.ReactNode;
}

export const PomodoroTimer: React.FC<PomodoroTimerProps> = ({
  pomodoro,
  compact = false,
  theme,
  dragHandle,
}) => {
  const {
    mode,
    isRunning,
    focusDurationMins,
    breakDurationMins,
    timeLeftSec,
    roundsCompleted,
    toggle: handleToggle,
    reset: handleReset,
    setPreset,
  } = pomodoro;

  const accentColor = theme?.accent || '#f59e0b';

  const totalModeSec = (mode === 'focus' ? focusDurationMins : breakDurationMins) * 60;
  const progressRatio = Math.max(0, Math.min(1, 1 - (timeLeftSec / totalModeSec)));

  const bgPanel = theme?.bgPanel || '#1b2129';
  const bgCard = theme?.bgCard || '#232b35';
  const borderColor = theme?.border || '#2f3946';
  const textPrimary = theme?.textPrimary || '#e8edf2';
  const textSecondary = theme?.textSecondary || '#8694a6';

  if (compact) {
    return (
      <div
        className="flex items-center gap-1.5 rounded-[2px] px-2 py-1 border"
        style={{ backgroundColor: bgCard, borderColor }}
      >
        <button
          onClick={handleToggle}
          className="p-1 rounded-[1px] text-[10px] font-mono transition-colors"
          style={
            isRunning
              ? { backgroundColor: '#ef4444', color: '#fff' }
              : { backgroundColor: bgPanel, color: textPrimary }
          }
          title={isRunning ? "일시정지" : "시작"}
        >
          {isRunning ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5 fill-current" />}
        </button>
        <span
          className="text-xs font-mono font-bold tabular-nums"
          style={{ color: mode === 'focus' ? accentColor : '#10b981' }}
        >
          {formatTime(timeLeftSec)}
        </span>
        <span className="text-[9px] font-mono" style={{ color: textSecondary }}>
          {mode === 'focus' ? 'FOC' : 'BRK'}
        </span>
      </div>
    );
  }

  return (
    <div
      className="p-3.5 rounded-[4px] border"
      style={{
        backgroundColor: bgPanel,
        borderColor,
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between pb-2 mb-2 border-b"
        style={{ borderColor }}
      >
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono tracking-wider font-bold uppercase" style={{ color: textSecondary }}>
            INTERVAL TIMER // {roundsCompleted} SETS
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Preset Selector */}
          <div
            className="flex items-center gap-1 p-0.5 rounded-[2px] border"
            style={{ backgroundColor: bgCard, borderColor }}
          >
            <button
              onClick={() => setPreset(25, 5)}
              className="px-1.5 py-0.5 text-[9px] font-mono rounded-[1px] font-bold transition-colors"
              style={
                focusDurationMins === 25
                  ? { backgroundColor: accentColor, color: '#000' }
                  : { color: textSecondary }
              }
            >
              25/5M
            </button>
            <button
              onClick={() => setPreset(50, 10)}
              className="px-1.5 py-0.5 text-[9px] font-mono rounded-[1px] font-bold transition-colors"
              style={
                focusDurationMins === 50
                  ? { backgroundColor: accentColor, color: '#000' }
                  : { color: textSecondary }
              }
            >
              50/10M
            </button>
          </div>
          {dragHandle}
        </div>
      </div>

      {/* Main Countdown Display */}
      <div
        className="flex flex-col items-center my-1 p-3 rounded-[2px] border"
        style={{ backgroundColor: bgCard, borderColor }}
      >
        <div className="flex items-baseline gap-2">
          <span
            className="text-3xl font-black font-mono tracking-tight tabular-nums"
            style={{ color: mode === 'focus' ? accentColor : '#10b981' }}
          >
            {formatTime(timeLeftSec)}
          </span>
          <span className="text-[10px] font-mono uppercase" style={{ color: textSecondary }}>
            [{mode === 'focus' ? 'FOCUS' : 'BREAK'}]
          </span>
        </div>

        {/* Linear Progress Bar */}
        <div
          className="w-full h-1 rounded-full overflow-hidden mt-2"
          style={{ backgroundColor: borderColor }}
        >
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${progressRatio * 100}%`,
              backgroundColor: mode === 'focus' ? accentColor : '#10b981',
            }}
          />
        </div>
      </div>

      {/* Control Buttons */}
      <div className="flex items-center gap-2 mt-2.5">
        <button
          onClick={handleToggle}
          className="flex-1 py-1.5 px-3 rounded-[2px] font-mono font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
          style={
            isRunning
              ? { backgroundColor: bgCard, color: '#ef4444', border: '1px solid #ef4444' }
              : { backgroundColor: accentColor, color: '#000' }
          }
        >
          {isRunning ? (
            <>
              <Pause className="w-2.5 h-2.5" /> PAUSE
            </>
          ) : (
            <>
              <Play className="w-2.5 h-2.5 fill-current" /> START INTERVAL
            </>
          )}
        </button>

        <button
          onClick={handleReset}
          className="p-1.5 rounded-[2px] border transition-colors"
          style={{ backgroundColor: bgCard, borderColor, color: textSecondary }}
          title="타이머 리셋"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
