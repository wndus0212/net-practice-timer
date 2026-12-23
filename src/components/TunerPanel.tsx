import React from 'react';
import type { TunerResult, FullTheme } from '../types';
import { Mic, Activity } from 'lucide-react';

interface TunerPanelProps {
  tunerResult: TunerResult | null;
  isListening: boolean;
  onStartListening: () => void;
  currentAudioLevel?: number;
  theme: FullTheme;
  compact?: boolean;
}

export const TunerPanel: React.FC<TunerPanelProps> = ({
  tunerResult,
  isListening,
  onStartListening,
  currentAudioLevel = 0,
  theme,
  compact = false
}) => {
  const isInTune = tunerResult && Math.abs(tunerResult.cents) <= 5;
  const cents = tunerResult ? tunerResult.cents : 0;
  const clampedCents = Math.max(-50, Math.min(50, cents));
  const needlePosition = 50 + clampedCents; // 0% to 100%

  if (compact) {
    return (
      <div
        className="flex items-center gap-1.5 rounded px-2 py-1 border"
        style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
      >
        <span className="text-[10px] font-mono" style={{ color: theme.textSecondary }}>튜너</span>
        {tunerResult ? (
          <div className="flex items-baseline gap-1 font-mono">
            <span
              className={`text-xs font-bold ${isInTune ? 'text-emerald-500' : ''}`}
              style={!isInTune ? { color: theme.textPrimary } : undefined}
            >
              {tunerResult.note}
              <span className="text-[9px]" style={{ color: theme.textSecondary }}>{tunerResult.octave}</span>
            </span>
            <span className={`text-[10px] tabular-nums font-semibold ${
              isInTune ? 'text-emerald-500' : cents > 0 ? 'text-amber-500' : 'text-sky-500'
            }`}>
              {cents > 0 ? `+${cents}` : cents}c
            </span>
          </div>
        ) : (
          <span className="text-xs font-mono" style={{ color: theme.textSecondary }}>--</span>
        )}
      </div>
    );
  }

  return (
    <div
      className="rounded-xl p-4 border flex flex-col items-center"
      style={{ backgroundColor: theme.bgPanel, borderColor: theme.border }}
    >
      <div className="w-full flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <Activity className="w-3.5 h-3.5" style={{ color: theme.textSecondary }} />
          <span className="text-[11px] font-mono tracking-wider font-semibold" style={{ color: theme.textSecondary }}>
            크로매틱 튜너
          </span>
        </div>
        {!isListening && (
          <button
            onClick={onStartListening}
            className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border font-mono transition-colors"
            style={{
              backgroundColor: theme.bgCard,
              borderColor: theme.border,
              color: theme.textPrimary,
            }}
          >
            <Mic className="w-3 h-3" /> 마이크 켜기
          </button>
        )}
      </div>

      {/* Main Pitch Meter Display */}
      <div className="my-3 flex flex-col items-center">
        {tunerResult ? (
          <div className="flex flex-col items-center">
            <div className="flex items-baseline gap-1">
              <span
                className={`text-5xl font-black font-mono tracking-tighter ${
                  isInTune ? 'text-emerald-500' : ''
                }`}
                style={!isInTune ? { color: theme.textPrimary } : undefined}
              >
                {tunerResult.note}
              </span>
              <span className="text-xl font-bold font-mono" style={{ color: theme.textSecondary }}>
                {tunerResult.octave}
              </span>
            </div>
            <div className="flex items-center gap-3 mt-1 font-mono text-xs" style={{ color: theme.textSecondary }}>
              <span>{tunerResult.frequency} Hz</span>
              <span className={`font-semibold ${
                isInTune ? 'text-emerald-500' : cents > 0 ? 'text-amber-500' : 'text-sky-500'
              }`}>
                {cents > 0 ? `+${cents}c (높음)` : cents < 0 ? `${cents}c (낮음)` : '정확함'}
              </span>
            </div>
          </div>
        ) : (
          <div className="py-4 flex flex-col items-center" style={{ color: theme.textSecondary }}>
            <span className="text-3xl font-mono font-bold tracking-widest">--</span>
            <span className="text-[10px] font-mono mt-1">소리를 내어 튜닝하세요</span>
          </div>
        )}
      </div>

      {/* Cent Meter Needle Gauge */}
      <div className="w-full max-w-xs mt-1">
        <div className="relative h-5 flex items-center justify-center">
          <div
            className="absolute inset-x-0 h-1 rounded-full overflow-hidden"
            style={{ backgroundColor: theme.border }}
          >
            <div className="absolute left-1/2 top-0 bottom-0 w-1 bg-emerald-500 -translate-x-1/2" />
          </div>

          <div
            className={`absolute top-0 bottom-0 w-0.5 transition-all duration-75 ease-out ${
              isInTune ? 'bg-emerald-500 shadow-[0_0_8px_#34d399]' : 'bg-amber-500'
            }`}
            style={{ left: `${needlePosition}%` }}
          >
            <div
              className={`w-2.5 h-2.5 -ml-[4px] -mt-0.5 rounded-sm ${
                isInTune ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
          </div>
        </div>

        {/* Labels */}
        <div className="flex justify-between text-[9px] text-[#52525b] font-mono mt-0.5 px-1">
          <span>-50♭</span>
          <span className="text-emerald-500 font-bold">0</span>
          <span>+50♯</span>
        </div>

        {/* Live Input Signal Bar */}
        <div className="mt-3 pt-2 border-t flex items-center gap-2" style={{ borderColor: theme.border }}>
          <span className="text-[9px] font-mono shrink-0" style={{ color: theme.textSecondary }}>
            INPUT
          </span>
          <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: theme.bgCard }}>
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${Math.min(100, currentAudioLevel)}%`,
                backgroundColor: currentAudioLevel > 5 ? theme.accent : theme.border,
              }}
            />
          </div>
          <span className="text-[9px] font-mono tabular-nums w-7 text-right shrink-0" style={{ color: theme.textSecondary }}>
            {currentAudioLevel}%
          </span>
        </div>
      </div>
    </div>
  );
};
