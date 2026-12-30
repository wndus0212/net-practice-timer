import React, { useState, useEffect, useRef } from 'react';
import { Play, Square, Plus, Minus, SlidersHorizontal, Volume2, VolumeX, ChevronDown, Bell } from 'lucide-react';
import { Metronome, METRONOME_SOUND_OPTIONS } from '../utils/metronome';
import { Storage } from '../utils/storage';
import type { FullTheme, MetronomeSoundId } from '../types';

interface MetronomeControlProps {
  metronome: Metronome;
  compact?: boolean;
  theme?: FullTheme;
  dragHandle?: React.ReactNode;
}

const DENOMINATORS = [2, 4, 8, 16];
const POPULAR_PRESETS = [
  { num: 4, den: 4, label: '4/4' },
  { num: 3, den: 4, label: '3/4' },
  { num: 6, den: 8, label: '6/8' },
  { num: 5, den: 4, label: '5/4' },
  { num: 7, den: 8, label: '7/8' },
  { num: 12, den: 8, label: '12/8' },
];

export const MetronomeControl: React.FC<MetronomeControlProps> = ({
  metronome,
  compact = false,
  theme,
  dragHandle,
}) => {
  const [isPlaying, setIsPlaying] = useState(metronome.isActive());
  const [bpm, setBpm] = useState(metronome.getBpm());
  const [numerator, setNumerator] = useState(metronome.getNumerator());
  const [denominator, setDenominator] = useState(metronome.getDenominator());
  const [currentBeat, setCurrentBeat] = useState(-1);
  const [showSettings, setShowSettings] = useState(false);
  const [isEditingBpm, setIsEditingBpm] = useState(false);
  const [bpmInput, setBpmInput] = useState(String(metronome.getBpm()));
  const [soundId, setSoundId] = useState<MetronomeSoundId>(() => metronome.getSoundId());
  const [volume, setVolume] = useState<number>(() => metronome.getVolume());
  const [accentEnabled, setAccentEnabled] = useState<boolean>(() => metronome.getAccentEnabled());

  const accentColor = theme?.accent || '#f59e0b';
  const tapTimesRef = useRef<number[]>([]);
  const bpmInputRef = useRef<HTMLInputElement | null>(null);
  const lastNonZeroVolumeRef = useRef<number>(volume > 0 ? volume : 0.8);

  useEffect(() => {
    metronome.setOnBeat((beat) => {
      setCurrentBeat(beat);
    });
  }, [metronome]);

  useEffect(() => {
    if (isEditingBpm && bpmInputRef.current) {
      bpmInputRef.current.focus();
      bpmInputRef.current.select();
    }
  }, [isEditingBpm]);

  const startEditingBpm = () => {
    setBpmInput(String(bpm));
    setIsEditingBpm(true);
  };

  const commitBpmInput = () => {
    const parsed = parseInt(bpmInput, 10);
    if (!Number.isNaN(parsed)) {
      handleBpmChange(parsed);
    }
    setIsEditingBpm(false);
  };

  const cancelBpmInput = () => {
    setBpmInput(String(bpm));
    setIsEditingBpm(false);
  };

  const persistMetronomeSettings = (nextSound: MetronomeSoundId, nextVol: number, nextAccent: boolean) => {
    Storage.saveMetronomeSettings({
      soundId: nextSound,
      volume: nextVol,
      accentEnabled: nextAccent,
    });
  };

  const handleSoundChange = (nextSound: MetronomeSoundId) => {
    setSoundId(nextSound);
    metronome.setSoundId(nextSound);
    persistMetronomeSettings(nextSound, volume, accentEnabled);
    if (!metronome.isActive()) {
      void metronome.previewSound(nextSound);
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    if (clamped > 0) lastNonZeroVolumeRef.current = clamped;
    setVolume(clamped);
    metronome.setVolume(clamped);
    persistMetronomeSettings(soundId, clamped, accentEnabled);
  };

  const handleToggleMute = () => {
    if (volume > 0) {
      lastNonZeroVolumeRef.current = volume;
      handleVolumeChange(0);
    } else {
      handleVolumeChange(lastNonZeroVolumeRef.current || 0.8);
    }
  };

  const handleToggleAccent = () => {
    const nextAccent = !accentEnabled;
    setAccentEnabled(nextAccent);
    metronome.setAccentEnabled(nextAccent);
    persistMetronomeSettings(soundId, volume, nextAccent);
  };

  const handleToggle = () => {
    const active = metronome.toggle();
    setIsPlaying(active);
    if (!active) setCurrentBeat(-1);
  };

  const handleBpmChange = (newBpm: number) => {
    const clamped = Math.max(30, Math.min(280, newBpm));
    setBpm(clamped);
    metronome.setBpm(clamped);
  };

  const handleNumeratorChange = (newNum: number) => {
    const clamped = Math.max(1, Math.min(16, newNum));
    setNumerator(clamped);
    metronome.setTimeSignature(clamped, denominator);
  };

  const handleDenominatorChange = (newDen: number) => {
    setDenominator(newDen);
    metronome.setTimeSignature(numerator, newDen);
  };

  const applyPreset = (num: number, den: number) => {
    setNumerator(num);
    setDenominator(den);
    metronome.setTimeSignature(num, den);
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const tapTimes = tapTimesRef.current;
    
    if (tapTimes.length > 0 && now - tapTimes[tapTimes.length - 1] > 2000) {
      tapTimes.length = 0;
    }

    tapTimes.push(now);
    if (tapTimes.length > 4) {
      tapTimes.shift();
    }

    if (tapTimes.length >= 2) {
      const intervals = [];
      for (let i = 1; i < tapTimes.length; i++) {
        intervals.push(tapTimes[i] - tapTimes[i - 1]);
      }
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const calculatedBpm = Math.round(60000 / avgInterval);
      handleBpmChange(calculatedBpm);
    }
  };

  const bgMain = theme?.bgMain || '#14191f';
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
          className="p-1 rounded-[1px] text-[10px] font-mono font-bold transition-colors"
          style={
            isPlaying
              ? { backgroundColor: accentColor, color: '#000' }
              : { backgroundColor: bgPanel, color: textPrimary }
          }
          title={isPlaying ? "정지" : "시작"}
        >
          {isPlaying ? <Square className="w-2.5 h-2.5 fill-current" /> : <Play className="w-2.5 h-2.5 fill-current" />}
        </button>
        <span className="text-xs font-mono font-bold tabular-nums" style={{ color: textPrimary }}>{bpm}</span>
        <span className="text-[9px] font-mono font-bold" style={{ color: accentColor }}>
          {numerator}/{denominator}
        </span>
      </div>
    );
  }

  return (
    <div
      className="p-2.5 rounded-[4px] border"
      style={{
        backgroundColor: bgPanel,
        borderColor,
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between pb-1.5 mb-2 border-b"
        style={{ borderColor }}
      >
        <span className="text-[10px] font-mono tracking-wider font-bold uppercase" style={{ color: textSecondary }}>
          METRONOME // {numerator}/{denominator}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSettings(!showSettings)}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[9px] font-mono border transition-colors"
            style={
              showSettings
                ? { color: accentColor, borderColor: `${accentColor}60`, backgroundColor: `${accentColor}15` }
                : { color: textSecondary, borderColor, backgroundColor: bgCard }
            }
            title="박자 및 사운드 설정 펼치기/접기"
          >
            <SlidersHorizontal className="w-2.5 h-2.5" />
            <span>박자·소리</span>
            <ChevronDown className={`w-2.5 h-2.5 transition-transform ${showSettings ? 'rotate-180' : ''}`} />
          </button>
          {dragHandle}
        </div>
      </div>

      {/* Collapsible Time Signature & Sound Settings Drawer */}
      {showSettings && (
        <div
          className="mb-2 p-2 rounded-[2px] border space-y-2"
          style={{ backgroundColor: bgMain, borderColor }}
        >
          {/* Preset Buttons */}
          <div className="grid grid-cols-6 gap-1">
            {POPULAR_PRESETS.map((p) => {
              const isSelected = numerator === p.num && denominator === p.den;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p.num, p.den)}
                  className="py-1 text-[10px] font-mono rounded-[2px] font-bold transition-colors border"
                  style={
                    isSelected
                      ? { backgroundColor: accentColor, color: '#000', borderColor: accentColor }
                      : { backgroundColor: bgCard, color: textSecondary, borderColor }
                  }
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Custom Numerator / Denominator */}
          <div className="grid grid-cols-2 gap-2">
            {/* Numerator */}
            <div
              className="p-1.5 rounded-[2px] border"
              style={{ backgroundColor: bgPanel, borderColor }}
            >
              <span className="text-[9px] font-mono block mb-0.5" style={{ color: textSecondary }}>
                분자 (1~16)
              </span>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleNumeratorChange(numerator - 1)}
                  className="p-1 rounded-[1px] border"
                  style={{ backgroundColor: bgCard, borderColor, color: textPrimary }}
                >
                  <Minus className="w-2.5 h-2.5" />
                </button>
                <span className="text-base font-mono font-bold tabular-nums" style={{ color: accentColor }}>
                  {numerator}
                </span>
                <button
                  type="button"
                  onClick={() => handleNumeratorChange(numerator + 1)}
                  className="p-1 rounded-[1px] border"
                  style={{ backgroundColor: bgCard, borderColor, color: textPrimary }}
                >
                  <Plus className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>

            {/* Denominator */}
            <div
              className="p-1.5 rounded-[2px] border"
              style={{ backgroundColor: bgPanel, borderColor }}
            >
              <span className="text-[9px] font-mono block mb-0.5" style={{ color: textSecondary }}>
                분모
              </span>
              <div className="grid grid-cols-4 gap-1">
                {DENOMINATORS.map((den) => (
                  <button
                    key={den}
                    type="button"
                    onClick={() => handleDenominatorChange(den)}
                    className="py-1 text-[11px] font-mono font-bold rounded-[1px] transition-colors border"
                    style={
                      denominator === den
                        ? { backgroundColor: accentColor, color: '#000', borderColor: accentColor }
                        : { backgroundColor: bgCard, color: textSecondary, borderColor }
                    }
                  >
                    {den}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Sound Preset, Accent Toggle & Volume */}
          <div
            className="p-2 rounded-[2px] border space-y-2"
            style={{ backgroundColor: bgCard, borderColor }}
          >
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <select
                  value={soundId}
                  onChange={(e) => handleSoundChange(e.target.value as MetronomeSoundId)}
                  aria-label="메트로놈 사운드 선택"
                  className="w-full text-[11px] font-mono font-bold rounded-[2px] py-1 pl-2 pr-6 border focus:outline-none appearance-none cursor-pointer"
                  style={{
                    backgroundColor: bgPanel,
                    borderColor,
                    color: textPrimary,
                  }}
                >
                  {METRONOME_SOUND_OPTIONS.map((opt) => (
                    <option
                      key={opt.id}
                      value={opt.id}
                      style={{ backgroundColor: bgPanel, color: textPrimary }}
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-3 h-3 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: textSecondary }}
                />
              </div>

              <button
                type="button"
                onClick={() => void metronome.previewSound(soundId)}
                className="px-2 py-1 rounded-[2px] text-[10px] font-mono font-bold border transition-colors shrink-0"
                style={{ backgroundColor: bgPanel, borderColor, color: textSecondary }}
                title="선택한 사운드 미리듣기"
              >
                TEST
              </button>

              <button
                type="button"
                onClick={handleToggleAccent}
                className="flex items-center gap-1 px-2 py-1 rounded-[2px] text-[10px] font-mono font-bold border transition-colors shrink-0"
                style={
                  accentEnabled
                    ? { backgroundColor: `${accentColor}20`, borderColor: `${accentColor}80`, color: accentColor }
                    : { backgroundColor: bgPanel, borderColor, color: textSecondary }
                }
                title={accentEnabled ? '첫 박 강세 켜짐 (클릭하여 끄기)' : '첫 박 강세 꺼짐 (클릭하여 켜기)'}
              >
                <Bell className="w-2.5 h-2.5" />
                <span>강박</span>
              </button>
            </div>

            {/* Volume Slider */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                className="p-0.5 rounded transition-colors shrink-0"
                style={{ color: volume === 0 ? '#ef4444' : textSecondary }}
                title={volume === 0 ? '음소거 해제' : '음소거'}
              >
                {volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(volume * 100)}
                onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
                aria-label="메트로놈 볼륨"
                className="flex-1 h-1 rounded appearance-none cursor-pointer"
                style={{ accentColor, backgroundColor: borderColor }}
              />
              <span
                className="text-[10px] font-mono font-bold tabular-nums w-8 text-right shrink-0"
                style={{ color: volume === 0 ? '#ef4444' : textSecondary }}
              >
                {Math.round(volume * 100)}%
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Beat Indicator */}
      <div
        className="flex items-center justify-center gap-1.5 mb-2 h-5 px-2.5 py-0 rounded-[2px] border overflow-hidden select-none"
        style={{ backgroundColor: bgCard, borderColor }}
      >
        {Array.from({ length: numerator }).map((_, idx) => {
          const isCurrent = isPlaying && currentBeat === idx;
          const isAccent = accentEnabled && idx === 0;

          return (
            <div
              key={idx}
              className="transition-all duration-75 rounded-[1px] shrink-0 self-center"
              style={{
                width: isCurrent ? '16px' : '10px',
                height: '7px',
                backgroundColor: isCurrent
                  ? isAccent
                    ? accentColor
                    : textPrimary
                  : borderColor,
                boxShadow: isCurrent && isAccent ? `0 0 6px ${accentColor}` : 'none',
              }}
            />
          );
        })}
      </div>

      {/* BPM Controls */}
      <div
        className="flex items-center justify-between gap-2.5 mb-2 px-2 py-1.5 rounded-[2px] border"
        style={{ backgroundColor: bgCard, borderColor }}
      >
        <button
          type="button"
          onClick={() => handleBpmChange(bpm - 1)}
          className="p-1 rounded-[2px] border transition-colors"
          style={{ backgroundColor: bgPanel, borderColor, color: textPrimary }}
        >
          <Minus className="w-3 h-3" />
        </button>

        <div className="flex-1 flex flex-col items-center">
          <div className="flex items-baseline gap-1 font-mono tracking-tight tabular-nums" style={{ color: textPrimary }}>
            {isEditingBpm ? (
              <input
                ref={bpmInputRef}
                type="number"
                min={30}
                max={280}
                value={bpmInput}
                onChange={(e) => setBpmInput(e.target.value)}
                onBlur={commitBpmInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitBpmInput();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelBpmInput();
                  }
                }}
                aria-label="BPM 직접 입력"
                className="w-16 text-center text-lg font-black font-mono rounded-[2px] border px-1 py-0 focus:outline-none"
                style={{
                  backgroundColor: bgPanel,
                  borderColor: accentColor,
                  color: textPrimary,
                }}
              />
            ) : (
              <span
                onDoubleClick={startEditingBpm}
                title="더블클릭하여 BPM 직접 입력 (30~280)"
                className="text-lg font-black cursor-text px-1 rounded hover:opacity-80 transition-opacity"
              >
                {bpm}
              </span>
            )}
            <span className="text-[10px] font-normal" style={{ color: textSecondary }}>BPM</span>
          </div>
          <input
            type="range"
            min="30"
            max="280"
            value={bpm}
            onChange={(e) => handleBpmChange(Number(e.target.value))}
            className="w-full h-1 rounded appearance-none cursor-pointer mt-1"
            style={{ accentColor, backgroundColor: borderColor }}
          />
        </div>

        <button
          type="button"
          onClick={() => handleBpmChange(bpm + 1)}
          className="p-1 rounded-[2px] border transition-colors"
          style={{ backgroundColor: bgPanel, borderColor, color: textPrimary }}
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleToggle}
          className="flex-1 py-1.5 px-3 rounded-[2px] font-mono font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
          style={
            isPlaying
              ? { backgroundColor: bgCard, color: '#ef4444', border: '1px solid #ef4444' }
              : { backgroundColor: accentColor, color: '#000' }
          }
        >
          {isPlaying ? (
            <>
              <Square className="w-2.5 h-2.5 fill-current" /> STOP
            </>
          ) : (
            <>
              <Play className="w-2.5 h-2.5 fill-current" /> START [{numerator}/{denominator}]
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleTapTempo}
          className="px-3 py-1.5 rounded-[2px] text-xs font-mono font-bold border transition-colors"
          style={{ backgroundColor: bgCard, borderColor, color: textPrimary }}
        >
          TAP
        </button>
      </div>
    </div>
  );
};
