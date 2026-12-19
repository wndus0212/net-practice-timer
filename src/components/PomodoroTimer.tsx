import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { formatTime } from '../utils/formatters';
import type { FullTheme } from '../types';

interface PomodoroTimerProps {
  isPracticing: boolean;
  onlyCountWhenPlaying: boolean;
  onSessionComplete?: (type: 'focus' | 'break', durationMins: number) => void;
  compact?: boolean;
  theme?: FullTheme;
  dragHandle?: React.ReactNode;
}

export const PomodoroTimer: React.FC<PomodoroTimerProps> = ({
  isPracticing,
  onlyCountWhenPlaying,
  onSessionComplete,
  compact = false,
  theme,
  dragHandle,
}) => {
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [focusDurationMins, setFocusDurationMins] = useState<number>(25);
  const [breakDurationMins, setBreakDurationMins] = useState<number>(5);
  const [timeLeftSec, setTimeLeftSec] = useState<number>(25 * 60);
  const [roundsCompleted, setRoundsCompleted] = useState<number>(0);

  const accentColor = theme?.accent || '#f59e0b';
  const audioCtxRef = useRef<AudioContext | null>(null);
  const isPracticingRef = useRef<boolean>(isPracticing);
  const lastTickRef = useRef<number>(performance.now());
  const fractionalSecRef = useRef<number>(0);

  useEffect(() => {
    isPracticingRef.current = isPracticing;
  }, [isPracticing]);

  // Clean up AudioContext on unmount to prevent browser AudioContext limit exhaustion
  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  const playChime = () => {
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.6);
    } catch {}
  };

  // Delta-time countdown loop (never resets when isPracticing toggles briefly)
  useEffect(() => {
    if (!isRunning) {
      fractionalSecRef.current = 0;
      return;
    }

    lastTickRef.current = performance.now();

    const interval = setInterval(() => {
      const now = performance.now();
      const deltaSec = Math.max(0, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;

      if (mode === 'focus' && onlyCountWhenPlaying && !isPracticingRef.current) {
        return;
      }

      fractionalSecRef.current += deltaSec;
      const wholeSecs = Math.floor(fractionalSecRef.current);
      if (wholeSecs > 0) {
        fractionalSecRef.current -= wholeSecs;
        setTimeLeftSec((prev) => Math.max(0, prev - wholeSecs));
      }
    }, 250);

    return () => clearInterval(interval);
  }, [isRunning, mode, onlyCountWhenPlaying]);

  // Handle phase transition & chime outside of state updater
  useEffect(() => {
    if (!isRunning || timeLeftSec > 0) return;

    playChime();
    if (mode === 'focus') {
      setMode('break');
      setRoundsCompleted((r) => r + 1);
      setTimeLeftSec(breakDurationMins * 60);
      if (onSessionComplete) onSessionComplete('focus', focusDurationMins);
    } else {
      setMode('focus');
      setTimeLeftSec(focusDurationMins * 60);
      if (onSessionComplete) onSessionComplete('break', breakDurationMins);
    }
  }, [timeLeftSec, isRunning, mode, focusDurationMins, breakDurationMins, onSessionComplete]);

  const handleReset = () => {
    setIsRunning(false);
    setTimeLeftSec(mode === 'focus' ? focusDurationMins * 60 : breakDurationMins * 60);
  };

  const handleToggle = () => {
    setIsRunning(!isRunning);
  };

  const setPreset = (focus: number, rest: number) => {
    setFocusDurationMins(focus);
    setBreakDurationMins(rest);
    setMode('focus');
    setIsRunning(false);
    setTimeLeftSec(focus * 60);
  };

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
