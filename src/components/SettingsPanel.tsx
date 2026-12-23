import React, { useState, useEffect, useRef } from 'react';
import type { AudioSettings, MidiSettings, InstrumentCategory, AudioChannelMode, FullTheme, AppUpdateState } from '../types';
import { AudioEngine } from '../utils/audioDetector';
import type { MidiDeviceInfo } from '../utils/midiDetector';
import { FULL_THEMES } from '../utils/theme';
import { Storage } from '../utils/storage';
import { HardwareVuMeter } from './HardwareVuMeter';
import { Mic, Radio, Plus, Trash2, RefreshCw, Palette, ChevronDown, HelpCircle, Download, Upload, ArrowUpCircle, ExternalLink, CheckCircle2 } from 'lucide-react';

interface SettingsPanelProps {
  audioSettings: AudioSettings;
  onUpdateAudioSettings: (newSettings: Partial<AudioSettings>) => void;
  midiSettings: MidiSettings;
  onUpdateMidiSettings: (newSettings: Partial<MidiSettings>) => void;
  categories: InstrumentCategory[];
  onAddCategory: (category: InstrumentCategory) => void;
  onDeleteCategory: (id: string) => void;
  currentAudioLevel: number;
  isSoundDetected: boolean;
  midiDevices: MidiDeviceInfo[];
  onRefreshDevices: () => void;
  theme: FullTheme;
  onSelectTheme: (themeId: string) => void;
  onUpdateCustomAccent: (color: string) => void;
  onDataRestored?: () => void;
  updateState?: AppUpdateState;
  onCheckForUpdates?: () => void;
  onDownloadAndInstallUpdate?: () => void;
}

const INSTRUMENT_ICONS = ['🎸', '🎹', '🥁', '🎻', '🎤', '🎷', '🎺', '🪕', '🎧', '🪗', '🪈', '🎵'];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  audioSettings,
  onUpdateAudioSettings,
  midiSettings,
  onUpdateMidiSettings,
  categories,
  onAddCategory,
  onDeleteCategory,
  currentAudioLevel,
  isSoundDetected,
  midiDevices,
  onRefreshDevices,
  theme,
  onSelectTheme,
  onUpdateCustomAccent,
  onDataRestored,
  updateState,
  onCheckForUpdates,
  onDownloadAndInstallUpdate,
}) => {
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('🎸');
  const [showDawGuide, setShowDawGuide] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAudioDevices = async () => {
    const devices = await AudioEngine.getAudioInputDevices();
    setAudioDevices(devices);
  };

  useEffect(() => {
    loadAudioDevices();
  }, []);

  const handleRefresh = async () => {
    await loadAudioDevices();
    onRefreshDevices();
  };

  const handleAddCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCatName.trim();
    if (!cleanName) return;

    const newCategory: InstrumentCategory = {
      id: 'cat_' + Date.now(),
      name: cleanName,
      color: theme.accent,
      icon: newCatIcon,
    };
    onAddCategory(newCategory);
    setNewCatName('');
  };

  const handleExportBackup = () => {
    const json = Storage.exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `net-practice-timer-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('백업 파일을 저장했습니다.');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = Storage.importBackupJson(String(reader.result || ''));
      if (result.ok) {
        setBackupNotice(`복원 완료 (${result.sessionCount ?? 0}개 세션)`);
        onDataRestored?.();
      } else {
        setBackupNotice(result.error || '복원에 실패했습니다.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-3">
      {/* 1. Theme Presets */}
      <div
        className="rounded-[4px] p-3 space-y-2 border"
        style={{ backgroundColor: theme.bgPanel, borderColor: theme.border }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono tracking-wider font-bold text-[#71717a] uppercase flex items-center gap-1.5">
            <Palette className="w-3 h-3 text-[#71717a]" /> COLOR THEME
          </span>
          <span
            className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border"
            style={{ color: theme.accent, borderColor: `${theme.accent}40`, backgroundColor: `${theme.accent}15` }}
          >
            {theme.name}
          </span>
        </div>

        {/* Theme Dropdown Selector */}
        <div className="relative">
          <select
            value={theme.id}
            onChange={(e) => onSelectTheme(e.target.value)}
            className="w-full text-xs font-mono font-bold rounded-[2px] py-2 pl-3 pr-8 border focus:outline-none appearance-none cursor-pointer"
            style={{
              color: theme.textPrimary,
              borderColor: theme.border,
              backgroundColor: theme.bgCard,
            }}
          >
            {FULL_THEMES.map((t) => (
              <option
                key={t.id}
                value={t.id}
                style={{ backgroundColor: theme.bgPanel, color: theme.textPrimary }}
              >
                {t.name} ({t.accent})
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: theme.textSecondary }}
          />
        </div>

        {/* Custom Accent Color Picker */}
        <div
          className="p-1.5 px-2.5 rounded-[2px] border flex items-center justify-between"
          style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
        >
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={theme.accent}
              onChange={(e) => onUpdateCustomAccent(e.target.value)}
              className="w-5 h-5 rounded cursor-pointer border border-[#2e313b] bg-transparent p-0"
              title="커스텀 액센트 컬러"
            />
            <span className="text-[11px] font-mono" style={{ color: theme.textSecondary }}>
              CUSTOM ACCENT:
            </span>
          </div>
          <span className="text-xs font-mono font-bold uppercase" style={{ color: theme.accent }}>
            {theme.accent}
          </span>
        </div>
      </div>

      {/* 2. Audio Input Device & Routing */}
      <div
        className="rounded-[4px] p-3 space-y-3 border"
        style={{ backgroundColor: theme.bgPanel, borderColor: theme.border }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono tracking-wider font-bold text-[#71717a] uppercase flex items-center gap-1.5">
            <Mic className="w-3 h-3 text-[#71717a]" /> AUDIO INPUT
          </span>
          <button
            onClick={handleRefresh}
            className="flex items-center gap-1 text-[9px] font-mono px-2 py-0.5 rounded border transition-colors"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textPrimary }}
          >
            <RefreshCw className="w-2.5 h-2.5" /> RESCAN
          </button>
        </div>

        {/* Device selector */}
        <div>
          <select
            value={audioSettings.inputDeviceId}
            onChange={(e) => onUpdateAudioSettings({ inputDeviceId: e.target.value })}
            className="w-full border text-xs font-mono rounded-[2px] p-1.5 focus:outline-none"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textPrimary }}
          >
            <option value="" style={{ backgroundColor: theme.bgPanel, color: theme.textPrimary }}>기본 입력 장치 (DEFAULT)</option>
            {audioDevices.map((d, index) => (
              <option
                key={d.deviceId || index}
                value={d.deviceId}
                style={{ backgroundColor: theme.bgPanel, color: theme.textPrimary }}
              >
                {d.label || `DEVICE ${index + 1}`}
              </option>
            ))}
          </select>
        </div>

        {/* Channel Routing */}
        <div className="grid grid-cols-3 gap-1">
          {[
            { id: 'both', label: 'BOTH (피크 자동)' },
            { id: 'left', label: 'CH 1 (L)' },
            { id: 'right', label: 'CH 2 (R)' },
          ].map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onUpdateAudioSettings({ channelMode: mode.id as AudioChannelMode })}
              className={`py-1.5 px-2 rounded-[2px] text-[10px] font-mono font-bold border transition-colors ${
                audioSettings.channelMode === mode.id
                  ? 'text-black'
                  : 'hover:opacity-80'
              }`}
              style={
                audioSettings.channelMode === mode.id
                  ? { backgroundColor: theme.accent, borderColor: theme.accent }
                  : { backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textSecondary }
              }
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Live VU Meter */}
        <div
          className="p-2 rounded-[2px] border space-y-1"
          style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
        >
          <div className="flex justify-between items-center text-[10px] font-mono">
            <span style={{ color: theme.textSecondary }}>SIGNAL LEVEL</span>
            <span className="font-bold" style={{ color: isSoundDetected ? theme.accent : '#71717a' }}>
              {currentAudioLevel}% {isSoundDetected ? '[GATE ON]' : '[IDLE]'}
            </span>
          </div>

          <HardwareVuMeter
            level={currentAudioLevel}
            threshold={audioSettings.sensitivityThreshold}
            isDetected={isSoundDetected}
            segmentsCount={24}
          />

          <div className="flex justify-between text-[9px] font-mono text-[#71717a] pt-1">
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

        {/* Gain & Pause Buffer (5s) */}
        <div className="grid grid-cols-2 gap-2">
          <div
            className="p-2 rounded-[2px] border"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
          >
            <div className="flex justify-between text-[10px] font-mono mb-1">
              <span style={{ color: theme.textSecondary }}>GAIN</span>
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

          <div
            className="p-2 rounded-[2px] border"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
          >
            <div className="flex justify-between text-[10px] font-mono mb-1">
              <span style={{ color: theme.textSecondary }}>PAUSE BUFFER</span>
              <span className="font-bold" style={{ color: theme.accent }}>{audioSettings.hangTimeSec}s</span>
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
        </div>

        {/* Auto-Save Interval Configuration */}
        <div
          className="p-2.5 rounded-[2px] border space-y-1.5"
          style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
        >
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span style={{ color: theme.textSecondary }}>AUTO-SAVE INTERVAL (자동 저장 간격)</span>
            <span className="font-bold text-xs" style={{ color: theme.accent }}>
              {(audioSettings.autoSaveIntervalSec || 30) >= 60
                ? `${Math.floor((audioSettings.autoSaveIntervalSec || 30) / 60)}분 ${
                    (audioSettings.autoSaveIntervalSec || 30) % 60 ? `${(audioSettings.autoSaveIntervalSec || 30) % 60}초` : ''
                  }`
                : `${audioSettings.autoSaveIntervalSec || 30}초`}
            </span>
          </div>

          {/* Quick Preset Chips */}
          <div className="flex items-center gap-1">
            {[10, 30, 60, 120, 300].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onUpdateAudioSettings({ autoSaveIntervalSec: sec })}
                className="flex-1 py-1 text-[9px] font-mono font-bold rounded-[2px] transition-colors border"
                style={
                  (audioSettings.autoSaveIntervalSec || 30) === sec
                    ? { backgroundColor: theme.accent, color: '#000', borderColor: theme.accent }
                    : { backgroundColor: theme.bgPanel, color: theme.textSecondary, borderColor: theme.border }
                }
              >
                {sec >= 60 ? `${sec / 60}분` : `${sec}초`}
              </button>
            ))}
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

      {/* 3. MIDI & DAW Configuration */}
      <div
        className="rounded-[4px] p-3 space-y-2.5 border"
        style={{ backgroundColor: theme.bgPanel, borderColor: theme.border }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono tracking-wider font-bold text-[#71717a] uppercase flex items-center gap-1.5">
            <Radio className="w-3 h-3 text-[#71717a]" /> MIDI / DAW SHARING
          </span>

          <button
            onClick={() => setShowDawGuide(!showDawGuide)}
            className="flex items-center gap-1 text-[9px] font-mono text-[#a1a1aa] hover:text-white"
          >
            <HelpCircle className="w-3 h-3" />
            <span>{showDawGuide ? '가이드 닫기' : 'DAW 연동 안내'}</span>
          </button>
        </div>

        {/* DAW Setup Guide Accordion */}
        {showDawGuide && (
          <div
            className="p-2.5 rounded-[2px] border space-y-1.5 text-xs font-mono"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
          >
            <div className="font-bold text-[10px]" style={{ color: theme.accent }}>
              🎹 DAW(Ableton, Cubase, FL Studio) MIDI 동시 연동
            </div>
            <ul className="text-[9px] space-y-1 list-disc pl-3" style={{ color: theme.textSecondary }}>
              <li>
                <strong>WinRT MIDI 내장</strong>: 동일한 USB 건반을 DAW와 Net Practice Timer에서 동시 수신 가능.
              </li>
              <li>
                <strong>가상 케이블 연동</strong>: <code>loopMIDI</code> 설치 후 DAW 트랙의 MIDI Output으로 지정하면 DAW 내부 연주가 100% 동시 전달됩니다.
              </li>
            </ul>
          </div>
        )}

        {/* Device selector */}
        <div>
          <select
            value={midiSettings.selectedDeviceId}
            onChange={(e) => onUpdateMidiSettings({ selectedDeviceId: e.target.value })}
            className="w-full border text-xs font-mono rounded-[2px] p-1.5 focus:outline-none"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textPrimary }}
          >
            <option value="all" style={{ backgroundColor: theme.bgPanel, color: theme.textPrimary }}>모든 MIDI 포트 감지 (ALL)</option>
            {midiDevices.map((d) => (
              <option
                key={d.id}
                value={d.id}
                style={{ backgroundColor: theme.bgPanel, color: theme.textPrimary }}
              >
                {d.isVirtual ? `[DAW] ${d.name}` : d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4. Track Presets Management */}
      <div
        className="rounded-[4px] p-3 border space-y-2"
        style={{ backgroundColor: theme.bgPanel, borderColor: theme.border }}
      >
        <span className="text-[10px] font-mono tracking-wider font-bold text-[#71717a] uppercase block">
          TRACK PRESETS
        </span>

        <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between p-1.5 px-2.5 rounded-[2px] border"
              style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
            >
              <div className="flex items-center gap-2">
                <span className="text-sm select-none">{cat.icon || '🎵'}</span>
                <span className="text-xs font-mono font-bold" style={{ color: theme.textPrimary }}>
                  {cat.name}
                </span>
              </div>
              {categories.length > 1 && (
                <button
                  onClick={() => onDeleteCategory(cat.id)}
                  className="text-[#52525b] hover:text-rose-400 p-1 transition-colors"
                  title="악기 삭제"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddCategorySubmit} className="space-y-1.5 pt-1">
          {/* Quick Icon Selector Chips */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 select-none">
            <span className="text-[9px] font-mono text-[#71717a] shrink-0 mr-0.5">ICON:</span>
            {INSTRUMENT_ICONS.map((icon) => (
              <button
                key={icon}
                type="button"
                onClick={() => setNewCatIcon(icon)}
                className={`w-6 h-6 rounded flex items-center justify-center text-xs transition-all border ${
                  newCatIcon === icon ? 'scale-105' : ''
                }`}
                style={
                  newCatIcon === icon
                    ? { borderColor: theme.accent, backgroundColor: `${theme.accent}25` }
                    : { borderColor: theme.border, backgroundColor: theme.bgCard }
                }
              >
                {icon}
              </button>
            ))}
          </div>

        <div className="flex gap-1.5">
            <span
              className="flex items-center justify-center w-7 border rounded-[2px] text-sm select-none"
              style={{ backgroundColor: theme.bgCard, borderColor: theme.border }}
            >
              {newCatIcon}
            </span>
            <input
              type="text"
              placeholder="새 악기명 입력"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="flex-1 border text-xs font-mono rounded-[2px] px-2 py-1 focus:outline-none"
              style={{ backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textPrimary }}
            />
            <button
              type="submit"
              disabled={!newCatName.trim()}
              className="px-3 py-1 rounded-[2px] text-xs font-mono font-bold text-black uppercase transition-colors disabled:opacity-40"
              style={{ backgroundColor: theme.accent }}
            >
              <Plus className="w-3 h-3 inline mr-0.5" /> 추가
            </button>
          </div>
        </form>
      </div>

      {/* 5. Data Backup & Restore */}
      <div
        className="rounded-[4px] p-3 border space-y-2"
        style={{ backgroundColor: theme.bgPanel, borderColor: theme.border }}
      >
        <span className="text-[10px] font-mono tracking-wider font-bold uppercase block" style={{ color: theme.textSecondary }}>
          데이터 백업 및 복원
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportBackup}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[2px] border text-xs font-mono transition-colors"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textPrimary }}
          >
            <Download className="w-3.5 h-3.5" /> JSON 백업
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[2px] border text-xs font-mono transition-colors"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textPrimary }}
          >
            <Upload className="w-3.5 h-3.5" /> 백업 복원
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportBackup}
            className="hidden"
          />
        </div>
        {backupNotice && (
          <p className="text-[11px] font-mono" style={{ color: theme.accent }}>
            {backupNotice}
          </p>
        )}
      </div>

      {/* 6. App Version & Auto Update */}
      {updateState && (
        <div
          className="rounded-[4px] p-3 border space-y-2.5"
          style={{ backgroundColor: theme.bgPanel, borderColor: theme.border }}
        >
          <div className="flex items-center justify-between">
            <span
              className="text-[10px] font-mono tracking-wider font-bold uppercase flex items-center gap-1.5"
              style={{ color: theme.textSecondary }}
            >
              <ArrowUpCircle className="w-3 h-3" /> 소프트웨어 업데이트
            </span>
            <span
              className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border"
              style={{
                backgroundColor: theme.bgCard,
                borderColor: theme.border,
                color: theme.textPrimary,
              }}
            >
              v{updateState.currentVersion}
            </span>
          </div>

          {!updateState.supported ? (
            <p className="text-[11px] font-mono" style={{ color: theme.textSecondary }}>
              웹 브라우저 실행 모드입니다. Windows 데스크톱 설치 앱에서 인앱 업데이트를 지원합니다.
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-mono min-w-0">
                  {updateState.status === 'checking' && (
                    <span style={{ color: theme.textSecondary }}>최신 버전을 확인하는 중...</span>
                  )}
                  {updateState.status === 'idle' && (
                    <span style={{ color: theme.textSecondary }}>GitHub Releases에서 최신 버전을 확인합니다.</span>
                  )}
                  {updateState.status === 'up-to-date' && (
                    <span className="flex items-center gap-1 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> 최신 버전입니다 (v{updateState.currentVersion})
                    </span>
                  )}
                  {updateState.status === 'available' && (
                    <span className="font-bold" style={{ color: theme.accent }}>
                      새 버전 v{updateState.latestVersion} 사용 가능
                      {updateState.installerSize > 0
                        ? ` (${(updateState.installerSize / (1024 * 1024)).toFixed(1)}MB)`
                        : ''}
                    </span>
                  )}
                  {updateState.status === 'downloading' && (
                    <span className="font-bold" style={{ color: theme.accent }}>
                      설치 파일 다운로드 중... {updateState.downloadPercent}%
                    </span>
                  )}
                  {updateState.status === 'installing' && (
                    <span className="font-bold" style={{ color: theme.accent }}>
                      세션 저장 완료 · 설치 마법사를 실행합니다...
                    </span>
                  )}
                  {updateState.status === 'error' && (
                    <span className="text-rose-400">{updateState.error || '업데이트 확인 실패'}</span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={
                    updateState.status === 'checking' ||
                    updateState.status === 'downloading' ||
                    updateState.status === 'installing'
                  }
                  onClick={onCheckForUpdates}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-[2px] border text-[10px] font-mono font-bold shrink-0 transition-opacity disabled:opacity-40"
                  style={{ backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textPrimary }}
                >
                  <RefreshCw className={`w-3 h-3 ${updateState.status === 'checking' ? 'animate-spin' : ''}`} />
                  확인
                </button>
              </div>

              {(updateState.status === 'downloading' || updateState.status === 'installing') && (
                <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: theme.border }}>
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${updateState.downloadPercent}%`,
                      backgroundColor: theme.accent,
                    }}
                  />
                </div>
              )}

              {updateState.status === 'available' && (
                <div className="space-y-2 pt-1">
                  {updateState.releaseNotes && (
                    <div
                      className="p-2 rounded-[2px] border max-h-28 overflow-y-auto text-[10px] font-mono whitespace-pre-wrap leading-relaxed"
                      style={{
                        backgroundColor: theme.bgCard,
                        borderColor: theme.border,
                        color: theme.textSecondary,
                      }}
                    >
                      {updateState.releaseNotes}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onDownloadAndInstallUpdate}
                      className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-[2px] text-xs font-mono font-bold text-black transition-opacity hover:opacity-90"
                      style={{ backgroundColor: theme.accent }}
                    >
                      <Download className="w-3.5 h-3.5" /> v{updateState.latestVersion} 지금 업데이트
                    </button>
                    <button
                      type="button"
                      onClick={() => void window.electronAPI?.openExternalUrl?.(updateState.releaseUrl)}
                      className="py-1.5 px-2.5 rounded-[2px] border text-[10px] font-mono flex items-center gap-1"
                      style={{ backgroundColor: theme.bgCard, borderColor: theme.border, color: theme.textSecondary }}
                      title="GitHub 릴리즈 페이지 열기"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}

              {updateState.status === 'error' && (
                <button
                  type="button"
                  onClick={() => void window.electronAPI?.openExternalUrl?.(updateState.releaseUrl)}
                  className="inline-flex items-center gap-1 text-[10px] font-mono underline"
                  style={{ color: theme.textSecondary }}
                >
                  <ExternalLink className="w-3 h-3" /> GitHub에서 수동으로 확인하기
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
