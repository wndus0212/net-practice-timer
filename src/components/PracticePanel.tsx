import React, { useState, useRef } from 'react';
import type { InstrumentCategory, AudioSettings, FullTheme } from '../types';
import { formatTime } from '../utils/formatters';
import { Metronome } from '../utils/metronome';
import { MetronomeControl } from './MetronomeControl';
import { PomodoroTimer } from './PomodoroTimer';
import type { PomodoroController } from '../hooks/usePomodoro';
import { CircularGauge } from './CircularGauge';
import { HardwareVuMeter } from './HardwareVuMeter';
import { Storage } from '../utils/storage';
import { ChevronDown, SlidersHorizontal, GripVertical } from 'lucide-react';

interface PracticePanelProps {
  categories: InstrumentCategory[];
  currentCategory: InstrumentCategory;
  onSelectCategory: (category: InstrumentCategory) => void;
  practiceDurationSec: number;
  isPracticing: boolean;
  isSoundDetected: boolean;
  isMidiActive: boolean;
  currentAudioLevel: number;
  hangTimeRemaining: number;
  hangTimeTotal: number;
  onSaveSession: () => void;
  onResetTimer: () => void;
  metronome: Metronome;
  pomodoro: PomodoroController;
  audioSettings: AudioSettings;
  onUpdateAudioSettings: (newSettings: Partial<AudioSettings>) => void;
  theme: FullTheme;
  targetMins: number;
  onUpdateTargetMins: (mins: number) => void;
}

type WidgetId = 'timer' | 'metronome' | 'pomodoro';

export const PracticePanel: React.FC<PracticePanelProps> = ({
  categories,
  currentCategory,
  onSelectCategory,
  practiceDurationSec,
  isPracticing,
  isSoundDetected,
  currentAudioLevel,
  hangTimeRemaining,
  hangTimeTotal,
  onSaveSession,
  onResetTimer,
  metronome,
  pomodoro,
  audioSettings,
  onUpdateAudioSettings,
  theme,
  targetMins,
  onUpdateTargetMins,
}) => {
  const [showQuickAudio, setShowQuickAudio] = useState(false);
  const [widgetOrder, setWidgetOrder] = useState<WidgetId[]>(() => Storage.getWidgetOrder());
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragEnabledIndex, setDragEnabledIndex] = useState<number | null>(null);

  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  const targetSec = Math.max(60, targetMins * 60);
  const progressRatio = Math.min(1, practiceDurationSec / targetSec);
  const progressPercent = Math.round(progressRatio * 100);

  // Drag and drop reordering handlers
  const handleDragStart = (index: number) => {
    dragItem.current = index;
    setDraggingIndex(index);
  };

  const handleDragEnter = (index: number) => {
    dragOverItem.current = index;
  };

  const handleGripMouseEnter = (e: React.MouseEvent, index: number) => {
    const card = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-widget-card]');
    if (card) {
      card.draggable = true;
    }
    setDragEnabledIndex(index);
  };

  const handleGripMouseLeave = (e: React.MouseEvent) => {
    if (draggingIndex === null) {
      const card = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-widget-card]');
      if (card) {
        card.draggable = false;
      }
      setDragEnabledIndex(null);
    }
  };

  const handleDragEnd = () => {
    document.querySelectorAll<HTMLElement>('[data-widget-card]').forEach((el) => {
      el.draggable = false;
    });
    setDragEnabledIndex(null);

    if (dragItem.current !== null && dragOverItem.current !== null && dragItem.current !== dragOverItem.current) {
      const newOrder = [...widgetOrder];
      const [draggedItemContent] = newOrder.splice(dragItem.current, 1);
      newOrder.splice(dragOverItem.current, 0, draggedItemContent);

      setWidgetOrder(newOrder);
      Storage.saveWidgetOrder(newOrder);
    }
    dragItem.current = null;
    dragOverItem.current = null;
    setDraggingIndex(null);
  };

  const renderGripHandle = (index: number) => (
    <div
      onMouseEnter={(e) => handleGripMouseEnter(e, index)}
      onMouseLeave={handleGripMouseLeave}
      onMouseDown={(e) => handleGripMouseEnter(e, index)}
      className="cursor-grab active:cursor-grabbing text-[#71717a] hover:text-[#d1d5db] p-1 rounded transition-colors"
      title="마우스로 드래그하여 위아래 순서 변경"
    >
      <GripVertical className="w-3.5 h-3.5" />
    </div>
  );

  return (
    <div className="space-y-2">
      {/* Track Selector */}
      <div
        className="px-2.5 py-1.5 rounded-[3px] border flex items-center justify-between"
        style={{
          backgroundColor: theme.bgPanel,
          borderColor: theme.border,
        }}
      >
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono tracking-wider font-bold uppercase" style={{ color: theme.textSecondary }}>
            TRACK
          </span>
          <div className="relative">
            <select
              value={currentCategory.id}
              onChange={(e) => {
                const selected = categories.find((c) => c.id === e.target.value);
                if (selected) onSelectCategory(selected);
              }}
              className="text-xs font-mono font-bold rounded-[2px] py-1 pl-2.5 pr-7 border focus:outline-none appearance-none cursor-pointer"
              style={{
                backgroundColor: theme.bgCard,
                borderColor: theme.border,
                color: theme.accent,
              }}
            >
              {categories.map((cat) => (
                <option
                  key={cat.id}
                  value={cat.id}
                  style={{ backgroundColor: theme.bgPanel, color: theme.textPrimary }}
                >
                  {cat.icon ? `${cat.icon} ` : ''}{cat.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: theme.textSecondary }}
            />
          </div>
        </div>

        {/* Quick Audio VU Meter Summary */}
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-mono" style={{ color: theme.textSecondary }}>IN LEVEL</span>
          <div className="w-24">
            <HardwareVuMeter
              level={currentAudioLevel}
              threshold={audioSettings.sensitivityThreshold}
              isDetected={isSoundDetected}
              segmentsCount={12}
            />
          </div>
        </div>
      </div>

      {/* Reorderable Modules */}
      {widgetOrder.map((widgetId, index) => {
        const isBeingDragged = draggingIndex === index;

        if (widgetId === 'timer') {
          return (
            <div
              key="timer"
              data-widget-card="true"
              draggable={dragEnabledIndex === index}
              onDragStart={() => handleDragStart(index)}
              onDragEnter={() => handleDragEnter(index)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => e.preventDefault()}
              className={`p-2.5 rounded-[4px] border flex flex-col items-center relative transition-all duration-150 ${
                isBeingDragged ? 'opacity-40 scale-[0.98] border-dashed' : ''
              }`}
              style={{
                backgroundColor: theme.bgPanel,
                borderColor: isBeingDragged ? theme.accent : theme.border,
              }}
            >
              {/* Header Bar */}
              <div
                className="w-full flex items-center justify-between pb-1.5 mb-1.5 border-b"
                style={{ borderColor: theme.border }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor: isPracticing ? theme.accent : theme.border,
                      boxShadow: isPracticing ? `0 0 6px ${theme.accent}` : 'none',
                    }}
                  />
                  <span
                    className="text-[10px] font-mono font-bold tracking-wider uppercase"
                    style={{ color: theme.textSecondary }}
                  >
                    PRACTICE RECORDER // {isPracticing ? 'ACTIVE' : 'READY'}
                  </span>
                </div>

                {/* Drag Grip Handle */}
                <div className="flex items-center gap-1">
                  {renderGripHandle(index)}
                </div>
              </div>

              {/* Target Input (Direct Typing & Stepper) */}
              <div
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-[2px] border mb-1.5"
                style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-mono font-semibold" style={{ color: theme.textSecondary }}>
                    TARGET DURATION:
                  </span>
                  <div className="flex items-center">
                    <input
                      type="number"
                      min="1"
                      max="600"
                      value={targetMins}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        onUpdateTargetMins(isNaN(val) || val <= 0 ? 1 : Math.min(600, val));
                      }}
                      className="w-12 border text-center font-mono font-bold text-xs rounded-[2px] py-0.5 focus:outline-none"
                      style={{
                        backgroundColor: theme.bgPanel,
                        borderColor: theme.border,
                        color: theme.textPrimary,
                      }}
                    />
                    <span className="text-[10px] font-mono ml-1" style={{ color: theme.textSecondary }}>MIN</span>
                  </div>
                </div>

                {/* Preset Chips */}
                <div className="flex items-center gap-1">
                  {[15, 30, 45, 60, 90].map((mins) => (
                    <button
                      key={mins}
                      onClick={() => onUpdateTargetMins(mins)}
                      className="px-1.5 py-0.5 text-[9px] font-mono font-bold rounded-[2px] transition-colors border"
                      style={
                        targetMins === mins
                          ? { backgroundColor: theme.accent, color: '#000', borderColor: theme.accent }
                          : { backgroundColor: theme.bgPanel, color: theme.textSecondary, borderColor: theme.border }
                      }
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Circular Progress Gauge */}
              <div className="my-0.5">
                <CircularGauge
                  progress={progressRatio}
                  size={152}
                  strokeWidth={6}
                  isActive={isPracticing}
                  accentColor={theme.accent}
                >
                  <div className="flex flex-col items-center">
                    <span
                      className="text-[8px] font-mono tracking-widest uppercase mb-0.5"
                      style={{ color: theme.textSecondary }}
                    >
                      SESSION TIME
                    </span>
                    <span
                      className="text-[26px] leading-none font-black font-mono tracking-tight tabular-nums"
                      style={{ color: isPracticing ? theme.textPrimary : theme.textSecondary }}
                    >
                      {formatTime(practiceDurationSec)}
                    </span>
                    <div className="flex items-center gap-1 mt-1 font-mono text-[10px]">
                      <span className="font-bold" style={{ color: theme.accent }}>
                        {progressPercent}%
                      </span>
                      <span style={{ color: theme.border }}>/</span>
                      <span style={{ color: theme.textSecondary }}>{targetMins}m</span>
                    </div>
                  </div>
                </CircularGauge>
              </div>

              {/* Hang Time Indicator */}
              <div className="w-full max-w-[190px] mt-1 mb-2">
                <div className="flex justify-between text-[9px] font-mono mb-0.5" style={{ color: theme.textSecondary }}>
                  <span>PAUSE BUFFER ({hangTimeTotal}S)</span>
                  <span className="font-bold" style={{ color: theme.textPrimary }}>{hangTimeRemaining.toFixed(1)}s</span>
                </div>
                <div
                  className="h-1 w-full rounded-full overflow-hidden border"
                  style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
                >
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${(hangTimeRemaining / Math.max(1, hangTimeTotal)) * 100}%`,
                      backgroundColor: theme.accent,
                    }}
                  />
                </div>
              </div>

              {/* Session Controls */}
              <div
                className="w-full flex items-center gap-1.5 pt-1.5 border-t"
                style={{ borderColor: theme.border }}
              >
                <div
                  className="flex-1 py-1.5 px-3 rounded-[3px] border flex items-center justify-between text-xs font-mono select-none"
                  style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
                  title="연습 시간이 지정된 간격마다 디스크에 자동 저장됩니다."
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${isPracticing ? 'animate-pulse' : ''}`}
                      style={{
                        backgroundColor: isPracticing ? theme.accent : '#10b981',
                        boxShadow: isPracticing ? `0 0 6px ${theme.accent}` : '0 0 4px #10b981',
                      }}
                    />
                    <span
                      className="font-bold text-[10px] tracking-wider uppercase"
                      style={{ color: theme.textPrimary }}
                    >
                      {isPracticing ? 'AUTO-SAVING' : 'AUTO-SAVED'}
                    </span>
                  </div>
                  <span className="text-[9px] font-mono" style={{ color: theme.textSecondary }}>
                    {audioSettings.autoSaveIntervalSec || 30}초 단위 저장
                  </span>
                </div>

                <button
                  onClick={onResetTimer}
                  className="py-1.5 px-3 rounded-[3px] border font-mono text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: theme.bgCard,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  }}
                  title="타이머 초기화 (새 세션 시작)"
                >
                  RESET
                </button>

                <button
                  onClick={() => setShowQuickAudio(!showQuickAudio)}
                  className="py-1.5 px-2.5 rounded-[3px] border font-mono text-xs transition-colors"
                  style={
                    showQuickAudio
                      ? { backgroundColor: `${theme.accent}20`, borderColor: theme.accent, color: theme.accent }
                      : { backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textSecondary }
                  }
                  title="오디오 인풋 게인 및 감도 조절"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Quick Audio Settings */}
              {showQuickAudio && (
                <div
                  className="w-full mt-3 p-3 rounded-[3px] border space-y-2.5"
                  style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
                >
                  <div
                    className="flex justify-between items-center text-[10px] font-mono"
                    style={{ color: theme.textSecondary }}
                  >
                    <span>AUDIO INPUT LEVEL (AUDIO INTERFACE / MIC)</span>
                    <span className="font-bold" style={{ color: theme.accent }}>
                      {currentAudioLevel}%
                    </span>
                  </div>

                  <HardwareVuMeter
                    level={currentAudioLevel}
                    threshold={audioSettings.sensitivityThreshold}
                    isDetected={isSoundDetected}
                    segmentsCount={22}
                  />

                  <div className="grid grid-cols-4 gap-2 pt-1">
                    <div>
                      <div className="flex justify-between text-[9px] font-mono mb-1" style={{ color: theme.textSecondary }}>
                        <span>THRESHOLD</span>
                        <span className="text-rose-400 font-bold">{audioSettings.sensitivityThreshold}%</span>
                      </div>
                      <input
                        type="range"
                        min="3"
                        max="60"
                        value={audioSettings.sensitivityThreshold}
                        onChange={(e) => onUpdateAudioSettings({ sensitivityThreshold: Number(e.target.value) })}
                        className="w-full h-1 rounded appearance-none cursor-pointer accent-rose-500"
                        style={{ backgroundColor: theme.border }}
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[9px] font-mono mb-1" style={{ color: theme.textSecondary }}>
                        <span>GAIN</span>
                        <span className="font-bold" style={{ color: theme.accent }}>
                          {(audioSettings.inputGain ?? 1.2).toFixed(1)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.3"
                        max="3.5"
                        step="0.1"
                        value={audioSettings.inputGain ?? 1.2}
                        onChange={(e) => onUpdateAudioSettings({ inputGain: Number(e.target.value) })}
                        className="w-full h-1 rounded appearance-none cursor-pointer"
                        style={{ accentColor: theme.accent, backgroundColor: theme.border }}
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[9px] font-mono mb-1" style={{ color: theme.textSecondary }}>
                        <span>PAUSE BUFFER</span>
                        <span className="font-bold" style={{ color: theme.accent }}>
                          {audioSettings.hangTimeSec}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="60"
                        step="1"
                        value={audioSettings.hangTimeSec}
                        onChange={(e) => onUpdateAudioSettings({ hangTimeSec: Number(e.target.value) })}
                        className="w-full h-1 rounded appearance-none cursor-pointer"
                        style={{ accentColor: theme.accent, backgroundColor: theme.border }}
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[9px] font-mono mb-1" style={{ color: theme.textSecondary }}>
                        <span>AUTO-SAVE</span>
                        <span className="font-bold" style={{ color: theme.accent }}>
                          {audioSettings.autoSaveIntervalSec || 30}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="300"
                        step="5"
                        value={audioSettings.autoSaveIntervalSec || 30}
                        onChange={(e) => onUpdateAudioSettings({ autoSaveIntervalSec: Number(e.target.value) })}
                        className="w-full h-1 rounded appearance-none cursor-pointer"
                        style={{ accentColor: theme.accent, backgroundColor: theme.border }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        }

        if (widgetId === 'metronome') {
          return (
            <div
              key="metronome"
              data-widget-card="true"
              draggable={dragEnabledIndex === index}
              onDragStart={() => handleDragStart(index)}
              onDragEnter={() => handleDragEnter(index)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => e.preventDefault()}
              className={`transition-all duration-150 ${
                isBeingDragged ? 'opacity-40 scale-[0.98]' : ''
              }`}
            >
              <MetronomeControl
                metronome={metronome}
                theme={theme}
                dragHandle={renderGripHandle(index)}
              />
            </div>
          );
        }

        if (widgetId === 'pomodoro') {
          return (
            <div
              key="pomodoro"
              data-widget-card="true"
              draggable={dragEnabledIndex === index}
              onDragStart={() => handleDragStart(index)}
              onDragEnter={() => handleDragEnter(index)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => e.preventDefault()}
              className={`transition-all duration-150 ${
                isBeingDragged ? 'opacity-40 scale-[0.98]' : ''
              }`}
            >
              <PomodoroTimer
                pomodoro={pomodoro}
                theme={theme}
                dragHandle={renderGripHandle(index)}
              />
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};
