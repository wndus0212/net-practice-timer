import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { InstrumentCategory, PracticeSession, TunerResult, AudioSettings, MidiSettings, ViewMode, ActiveTab, FullTheme, AppUpdateState } from './types';
import { AudioEngine } from './utils/audioDetector';
import { MidiEngine, type MidiDeviceInfo } from './utils/midiDetector';
import { Metronome } from './utils/metronome';
import { Storage } from './utils/storage';
import { ThemeManager } from './utils/theme';
import { getLocalDateString } from './utils/formatters';
import { usePomodoro } from './hooks/usePomodoro';
import { Header } from './components/Header';
import { MiniWidget } from './components/MiniWidget';
import { PracticePanel } from './components/PracticePanel';
import { TunerPanel } from './components/TunerPanel';
import { StatsPanel } from './components/StatsPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { Activity, Disc, BarChart2, Settings, ArrowUpCircle, X } from 'lucide-react';

export function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('full');
  const [activeTab, setActiveTab] = useState<ActiveTab>('practice');
  const [isAlwaysOnTop, setIsAlwaysOnTop] = useState(false);

  // Full Theme State (Theme preset with full color scheme)
  const [theme, setTheme] = useState<FullTheme>(() => ThemeManager.getCurrentTheme());

  // Target Practice Time in Minutes (persisted)
  const [targetMins, setTargetMins] = useState<number>(() => Storage.getTargetPracticeMins());

  // Categories & Session
  const [categories, setCategories] = useState<InstrumentCategory[]>(() => Storage.getCategories());
  const [currentCategory, setCurrentCategory] = useState<InstrumentCategory>(() => categories[0] || { id: 'guitar', name: '기타', color: '#f97316', icon: '🎸' });
  const [practiceDurationSec, setPracticeDurationSec] = useState<number>(() => Storage.getTodayStats().totalSec);
  const [statsUpdateKey, setStatsUpdateKey] = useState<number>(0);

  const activeSessionRef = useRef<PracticeSession | null>(null);
  const lastSavedDurationRef = useRef<number>(0);
  const currentDateRef = useRef<string>(getLocalDateString());
  const inactiveCounterRef = useRef<number>(0);
  const lastTickTimeRef = useRef<number>(performance.now());
  const fractionalSecRef = useRef<number>(0);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // App Update State (Electron desktop only)
  const [updateState, setUpdateState] = useState<AppUpdateState>({
    supported: Boolean(typeof window !== 'undefined' && window.electronAPI?.checkForUpdates),
    status: 'idle',
    currentVersion: '1.1.2',
    latestVersion: '1.1.2',
    releaseNotes: '',
    releaseUrl: 'https://github.com/wndus0212/net-practice-timer/releases/latest',
    installerName: null,
    installerSize: 0,
    downloadPercent: 0,
  });
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  // Audio Settings (Default hangTimeSec: 5.0)
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => Storage.getAudioSettings());

  const [midiSettings, setMidiSettings] = useState<MidiSettings>(() => Storage.getMidiSettings());

  // Detection Realtime States
  const [currentAudioLevel, setCurrentAudioLevel] = useState<number>(0);
  const [isSoundDetected, setIsSoundDetected] = useState<boolean>(false);
  const [isMidiActive, setIsMidiActive] = useState<boolean>(false);
  const [tunerResult, setTunerResult] = useState<TunerResult | null>(null);
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [hangTimeRemaining, setHangTimeRemaining] = useState<number>(0);
  const [isAudioRunning, setIsAudioRunning] = useState<boolean>(false);

  const audioEngine = useRef<AudioEngine>(new AudioEngine());
  const midiEngine = useRef<MidiEngine>(new MidiEngine());
  const metronome = useRef<Metronome>(new Metronome(Storage.getMetronomeSettings()));

  const lastActiveTimestampRef = useRef<number>(0);
  const midiTimeoutRef = useRef<number | null>(null);

  const toggleViewMode = (mode?: ViewMode) => {
    const nextMode = mode || (viewMode === 'full' ? 'mini' : 'full');
    setViewMode(nextMode);
    if (window.electronAPI) {
      window.electronAPI.setMiniMode(nextMode === 'mini');
    }
  };

  const toggleAlwaysOnTop = () => {
    const next = !isAlwaysOnTop;
    setIsAlwaysOnTop(next);
    if (window.electronAPI) {
      window.electronAPI.setAlwaysOnTop(next);
    }
  };

  const handleSelectTheme = (themeId: string) => {
    const updated = ThemeManager.setTheme(themeId);
    setTheme(updated);
  };

  const handleUpdateCustomAccent = (color: string) => {
    const updated = ThemeManager.setCustomAccent(color);
    setTheme(updated);
  };

  const handleUpdateTargetMins = (mins: number) => {
    setTargetMins(mins);
    Storage.saveTargetPracticeMins(mins);
  };

  const startAudio = useCallback(async (settingsToUse?: AudioSettings) => {
    const settings = settingsToUse || audioSettings;
    const ok = await audioEngine.current.start(settings, {
      onVolume: (vol, detected) => {
        setCurrentAudioLevel(vol);
        setIsSoundDetected(detected);
        if (detected) {
          lastActiveTimestampRef.current = performance.now();
        }
      },
      onPitch: (pitch) => {
        setTunerResult(pitch);
      },
    });
    setIsAudioRunning(ok);
  }, [audioSettings]);

  const handleUpdateAudioSettings = (newPartial: Partial<AudioSettings>) => {
    const updated = { ...audioSettings, ...newPartial };
    setAudioSettings(updated);
    Storage.saveAudioSettings(updated);

    if (newPartial.sensitivityThreshold !== undefined) {
      audioEngine.current.sensitivityThreshold = newPartial.sensitivityThreshold;
    }
    if (newPartial.inputGain !== undefined) {
      audioEngine.current.setInputGain(newPartial.inputGain);
    }

    if (
      newPartial.inputDeviceId !== undefined ||
      newPartial.channelMode !== undefined ||
      newPartial.rawInstrumentMode !== undefined
    ) {
      void startAudio(updated);
    }
  };

  // Sync pitch detection with Tuner tab visibility to avoid unnecessary CPU load
  useEffect(() => {
    audioEngine.current.setPitchDetectionEnabled(viewMode === 'full' && activeTab === 'tuner');
  }, [viewMode, activeTab]);

  useEffect(() => {
    ThemeManager.applyCssVariables(theme);
    startAudio();

    midiEngine.current
      .init(
        () => {
          setIsMidiActive(true);
          lastActiveTimestampRef.current = performance.now();

          if (midiTimeoutRef.current) clearTimeout(midiTimeoutRef.current);
          midiTimeoutRef.current = window.setTimeout(() => {
            setIsMidiActive(false);
          }, 1200);
        },
        (devices) => {
          setMidiDevices(devices);
        }
      )
      .then((ok) => {
        if (ok) {
          const savedMidi = Storage.getMidiSettings();
          midiEngine.current.setListening(savedMidi.enabled);
          midiEngine.current.setSelectedDevice(savedMidi.selectedDeviceId);
          setMidiDevices(midiEngine.current.getDevices());
        }
      });

    return () => {
      audioEngine.current.stop();
      midiEngine.current.destroy();
      metronome.current.destroy();
      if (midiTimeoutRef.current) clearTimeout(midiTimeoutRef.current);
    };
  }, []);

  // Precision Practice Accumulator Loop (Delta time-based to prevent timer drift, with KST timezone support)
  useEffect(() => {
    lastTickTimeRef.current = performance.now();

    const timerInterval = setInterval(() => {
      const now = performance.now();
      const deltaSec = Math.min(2.0, Math.max(0, (now - lastTickTimeRef.current) / 1000));
      lastTickTimeRef.current = now;

      // Handle midnight date rollover cleanly
      const todayStr = getLocalDateString();
      if (todayStr !== currentDateRef.current) {
        if (activeSessionRef.current && activeSessionRef.current.durationSec >= 3) {
          Storage.upsertSession(activeSessionRef.current);
        }
        activeSessionRef.current = null;
        lastSavedDurationRef.current = 0;
        inactiveCounterRef.current = 0;
        fractionalSecRef.current = 0;
        currentDateRef.current = todayStr;
        setPracticeDurationSec(0);
        setStatsUpdateKey((k) => k + 1);
      }

      const elapsedSinceActiveSec = (now - lastActiveTimestampRef.current) / 1000;
      const isWithinHangTime = lastActiveTimestampRef.current > 0 && elapsedSinceActiveSec <= audioSettings.hangTimeSec;

      if (isWithinHangTime) {
        inactiveCounterRef.current = 0;
        setHangTimeRemaining(Math.max(0, audioSettings.hangTimeSec - elapsedSinceActiveSec));

        fractionalSecRef.current += deltaSec;
        const wholeSecs = Math.floor(fractionalSecRef.current);

        if (wholeSecs > 0) {
          fractionalSecRef.current -= wholeSecs;
          setPracticeDurationSec((prev) => prev + wholeSecs);

          // Auto-save session tracking
          if (!activeSessionRef.current) {
            activeSessionRef.current = {
              id: 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
              date: todayStr,
              durationSec: wholeSecs,
              categoryId: currentCategory.id,
              categoryName: currentCategory.name,
              timestamp: Date.now(),
            };
            lastSavedDurationRef.current = 0;
          } else {
            activeSessionRef.current.durationSec += wholeSecs;
          }

          // Auto-commit to localStorage whenever elapsed unsaved duration reaches saveInterval
          const saveInterval = Math.max(5, audioSettings.autoSaveIntervalSec || 30);
          if (activeSessionRef.current.durationSec - lastSavedDurationRef.current >= saveInterval) {
            Storage.upsertSession(activeSessionRef.current);
            lastSavedDurationRef.current = activeSessionRef.current.durationSec;
            setStatsUpdateKey((k) => k + 1);
          }
        }
      } else {
        fractionalSecRef.current = 0;
        setHangTimeRemaining(0);
        // If inactive for > 60s after hang time, commit final remaining seconds and conclude sitting
        if (activeSessionRef.current) {
          inactiveCounterRef.current += deltaSec;
          if (inactiveCounterRef.current > 60) {
            if (activeSessionRef.current.durationSec >= 3) {
              Storage.upsertSession(activeSessionRef.current);
              setStatsUpdateKey((k) => k + 1);
            }
            activeSessionRef.current = null;
            lastSavedDurationRef.current = 0;
            inactiveCounterRef.current = 0;
          }
        }
      }
    }, 500);

    return () => clearInterval(timerInterval);
  }, [audioSettings.hangTimeSec, audioSettings.autoSaveIntervalSec, currentCategory]);

  // Commit on window close / unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (activeSessionRef.current && activeSessionRef.current.durationSec >= 3) {
        Storage.upsertSession(activeSessionRef.current);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const handleSelectCategory = (category: InstrumentCategory) => {
    if (activeSessionRef.current && activeSessionRef.current.durationSec >= 3) {
      Storage.upsertSession(activeSessionRef.current);
    }
    activeSessionRef.current = null;
    lastSavedDurationRef.current = 0;
    inactiveCounterRef.current = 0;
    setCurrentCategory(category);
  };

  const handleSaveSession = useCallback(() => {
    if (activeSessionRef.current && activeSessionRef.current.durationSec >= 3) {
      Storage.upsertSession(activeSessionRef.current);
      lastSavedDurationRef.current = activeSessionRef.current.durationSec;
    }
    setStatsUpdateKey((k) => k + 1);
  }, []);

  const handleCheckForUpdates = useCallback(async (silent = false) => {
    const api = window.electronAPI;
    if (!api?.checkForUpdates) return;

    if (!silent) {
      setUpdateState((prev) => ({ ...prev, status: 'checking', error: undefined }));
    }

    const res = await api.checkForUpdates();
    if (!res.ok) {
      if (silent) {
        setUpdateState((prev) => ({ ...prev, currentVersion: res.currentVersion || prev.currentVersion }));
      } else {
        setUpdateState((prev) => ({
          ...prev,
          status: 'error',
          currentVersion: res.currentVersion || prev.currentVersion,
          releaseUrl: res.releaseUrl || prev.releaseUrl,
          error: res.error || '업데이트 확인에 실패했습니다.',
        }));
      }
      return;
    }

    if (res.hasUpdate) {
      setUpdateBannerDismissed(false);
      setUpdateState((prev) => ({
        ...prev,
        status: 'available',
        currentVersion: res.currentVersion,
        latestVersion: res.latestVersion,
        releaseNotes: res.releaseNotes,
        releaseUrl: res.releaseUrl,
        installerName: res.installerName,
        installerSize: res.installerSize,
        downloadPercent: 0,
        error: undefined,
      }));
    } else {
      setUpdateState((prev) => ({
        ...prev,
        status: silent ? 'idle' : 'up-to-date',
        currentVersion: res.currentVersion,
        latestVersion: res.latestVersion,
        releaseNotes: res.releaseNotes,
        releaseUrl: res.releaseUrl,
        installerName: res.installerName,
        installerSize: res.installerSize,
        error: undefined,
      }));
    }
  }, []);

  const handleDownloadAndInstallUpdate = useCallback(async () => {
    const api = window.electronAPI;
    if (!api?.downloadUpdate || !api?.installUpdate) return;

    setUpdateBannerDismissed(false);
    setUpdateState((prev) => ({ ...prev, status: 'downloading', downloadPercent: 0, error: undefined }));

    const unsubscribe = api.onUpdateDownloadProgress?.((progress) => {
      setUpdateState((prev) => ({
        ...prev,
        status: 'downloading',
        downloadPercent: progress.percent,
      }));
    });

    try {
      const dlResult = await api.downloadUpdate();
      if (!dlResult.ok) {
        setUpdateState((prev) => ({
          ...prev,
          status: 'error',
          error: dlResult.error || '설치 파일 다운로드에 실패했습니다.',
        }));
        return;
      }

      // Safely persist any active practice session before launching installer & quitting
      handleSaveSession();
      setUpdateState((prev) => ({ ...prev, status: 'installing', downloadPercent: 100 }));

      const installResult = await api.installUpdate();
      if (!installResult.ok) {
        setUpdateState((prev) => ({
          ...prev,
          status: 'error',
          error: installResult.error || '설치 프로그램을 실행할 수 없습니다.',
        }));
      }
    } finally {
      unsubscribe?.();
    }
  }, [handleSaveSession]);

  // Fetch current version and silently check for updates once on startup
  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.getAppVersion) return;

    void api.getAppVersion().then((ver) => {
      if (ver) {
        setUpdateState((prev) => ({ ...prev, currentVersion: ver, latestVersion: ver }));
      }
    });

    const timer = window.setTimeout(() => {
      void handleCheckForUpdates(true);
    }, 2000);

    return () => clearTimeout(timer);
  }, [handleCheckForUpdates]);

  const handleResetTimer = () => {
    setShowResetConfirm(true);
  };

  const confirmResetTimer = () => {
    if (activeSessionRef.current && activeSessionRef.current.durationSec >= 3) {
      Storage.upsertSession(activeSessionRef.current);
      setStatsUpdateKey((k) => k + 1);
    }
    setPracticeDurationSec(0);
    activeSessionRef.current = null;
    lastSavedDurationRef.current = 0;
    inactiveCounterRef.current = 0;
    setShowResetConfirm(false);
  };

  const handleRestoreData = () => {
    activeSessionRef.current = null;
    lastSavedDurationRef.current = 0;
    inactiveCounterRef.current = 0;
    fractionalSecRef.current = 0;

    const nextCategories = Storage.getCategories();
    setCategories(nextCategories);
    if (nextCategories.length > 0) {
      setCurrentCategory(nextCategories[0]);
    }
    const nextAudio = Storage.getAudioSettings();
    setAudioSettings(nextAudio);
    const nextMidi = Storage.getMidiSettings();
    setMidiSettings(nextMidi);
    midiEngine.current.setListening(nextMidi.enabled);
    midiEngine.current.setSelectedDevice(nextMidi.selectedDeviceId);
    metronome.current.applySettings(Storage.getMetronomeSettings());
    setTargetMins(Storage.getTargetPracticeMins());
    setPracticeDurationSec(Storage.getTodayStats().totalSec);
    setStatsUpdateKey((k) => k + 1);
  };

  const isPracticing = isSoundDetected || isMidiActive || hangTimeRemaining > 0;
  const pomodoro = usePomodoro(isPracticing, true);

  // Mini Widget View
  if (viewMode === 'mini') {
    return (
      <MiniWidget
        currentCategory={currentCategory}
        practiceDurationSec={practiceDurationSec}
        isPracticing={isPracticing}
        isSoundDetected={isSoundDetected}
        isMidiActive={isMidiActive}
        currentAudioLevel={currentAudioLevel}
        hangTimeRemaining={hangTimeRemaining}
        metronome={metronome.current}
        pomodoro={pomodoro}
        tunerResult={tunerResult}
        isAudioEngineRunning={isAudioRunning}
        onStartAudioEngine={() => startAudio()}
        onExpand={() => toggleViewMode('full')}
        isAlwaysOnTop={isAlwaysOnTop}
        onToggleAlwaysOnTop={toggleAlwaysOnTop}
        theme={theme}
        targetMins={targetMins}
      />
    );
  }

  // Full Dashboard View
  return (
    <div
      className="flex flex-col h-screen select-none overflow-hidden"
      style={{
        backgroundColor: theme.bgMain,
        color: theme.textPrimary,
      }}
    >
      <Header
        viewMode={viewMode}
        onToggleViewMode={() => toggleViewMode()}
        isAlwaysOnTop={isAlwaysOnTop}
        onToggleAlwaysOnTop={toggleAlwaysOnTop}
        isSoundDetected={isSoundDetected}
        isMidiActive={isMidiActive}
        theme={theme}
      />

      {/* Compact Top Update Notification Banner */}
      {!updateBannerDismissed &&
        (updateState.status === 'available' ||
          updateState.status === 'downloading' ||
          updateState.status === 'installing') && (
          <div
            className="px-3 py-2 border-b text-xs font-mono space-y-1.5"
            style={{
              backgroundColor: `${theme.accent}15`,
              borderColor: `${theme.accent}50`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accent }} />
                <span className="truncate font-bold" style={{ color: theme.textPrimary }}>
                  {updateState.status === 'downloading'
                    ? `v${updateState.latestVersion} 다운로드 중... (${updateState.downloadPercent}%)`
                    : updateState.status === 'installing'
                      ? '세션 저장 완료 · 설치 마법사 실행 중...'
                      : `새 버전 v${updateState.latestVersion} 출시`}
                </span>
              </div>

              {updateState.status === 'available' && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleDownloadAndInstallUpdate()}
                    className="px-2 py-0.5 rounded-[2px] text-[10px] font-bold text-black transition-opacity hover:opacity-90"
                    style={{ backgroundColor: theme.accent }}
                  >
                    업데이트
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpdateBannerDismissed(true)}
                    className="p-0.5 rounded transition-colors"
                    style={{ color: theme.textSecondary }}
                    title="닫기"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {(updateState.status === 'downloading' || updateState.status === 'installing') && (
              <div className="h-1 w-full rounded-full overflow-hidden" style={{ backgroundColor: theme.border }}>
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${updateState.downloadPercent}%`,
                    backgroundColor: theme.accent,
                  }}
                />
              </div>
            )}
          </div>
        )}

      <main className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        {activeTab === 'practice' && (
          <PracticePanel
            categories={categories}
            currentCategory={currentCategory}
            onSelectCategory={handleSelectCategory}
            practiceDurationSec={practiceDurationSec}
            isPracticing={isPracticing}
            isSoundDetected={isSoundDetected}
            isMidiActive={isMidiActive}
            currentAudioLevel={currentAudioLevel}
            hangTimeRemaining={hangTimeRemaining}
            hangTimeTotal={audioSettings.hangTimeSec}
            onSaveSession={handleSaveSession}
            onResetTimer={handleResetTimer}
            metronome={metronome.current}
            pomodoro={pomodoro}
            audioSettings={audioSettings}
            onUpdateAudioSettings={handleUpdateAudioSettings}
            theme={theme}
            targetMins={targetMins}
            onUpdateTargetMins={handleUpdateTargetMins}
          />
        )}

        {activeTab === 'tuner' && (
          <div className="space-y-4">
            <TunerPanel
              tunerResult={tunerResult}
              isListening={isAudioRunning}
              onStartListening={() => startAudio()}
              currentAudioLevel={currentAudioLevel}
              theme={theme}
            />
          </div>
        )}

        {activeTab === 'stats' && (
          <StatsPanel
            categories={categories}
            lastUpdateKey={statsUpdateKey}
            theme={theme}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPanel
            audioSettings={audioSettings}
            onUpdateAudioSettings={handleUpdateAudioSettings}
            midiSettings={midiSettings}
            onUpdateMidiSettings={(newSet) => {
              setMidiSettings((prev) => {
                const updated = { ...prev, ...newSet };
                Storage.saveMidiSettings(updated);
                return updated;
              });
              if (newSet.enabled !== undefined) {
                midiEngine.current.setListening(newSet.enabled);
              }
              if (newSet.selectedDeviceId) {
                midiEngine.current.setSelectedDevice(newSet.selectedDeviceId);
              }
            }}
            categories={categories}
            onAddCategory={(newCat) => {
              const updated = [...categories, newCat];
              setCategories(updated);
              Storage.saveCategories(updated);
            }}
            onDeleteCategory={(id) => {
              const updated = categories.filter((c) => c.id !== id);
              setCategories(updated);
              Storage.saveCategories(updated);
              if (currentCategory.id === id && updated.length > 0) {
                setCurrentCategory(updated[0]);
              }
            }}
            currentAudioLevel={currentAudioLevel}
            isSoundDetected={isSoundDetected}
            midiDevices={midiDevices}
            onRefreshDevices={() => startAudio()}
            theme={theme}
            onSelectTheme={handleSelectTheme}
            onUpdateCustomAccent={handleUpdateCustomAccent}
            onDataRestored={handleRestoreData}
            updateState={updateState}
            onCheckForUpdates={() => void handleCheckForUpdates(false)}
            onDownloadAndInstallUpdate={() => void handleDownloadAndInstallUpdate()}
          />
        )}
      </main>

      {/* Custom Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className="w-full max-w-xs rounded-lg border p-4 shadow-2xl space-y-3"
            style={{
              backgroundColor: theme.bgPanel,
              borderColor: theme.border,
              color: theme.textPrimary,
            }}
          >
            <h3 className="text-sm font-bold">타이머 초기화</h3>
            <p className="text-xs leading-relaxed" style={{ color: theme.textSecondary }}>
              오늘의 화면 타이머를 0으로 초기화할까요? 이미 기록된 통계 세션 데이터는 그대로 유지됩니다.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setShowResetConfirm(false)}
                className="px-3 py-1.5 rounded text-xs font-medium border transition-colors"
                style={{
                  backgroundColor: theme.bgCard,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                }}
              >
                취소
              </button>
              <button
                onClick={confirmResetTimer}
                className="px-3 py-1.5 rounded text-xs font-bold text-black transition-colors"
                style={{ backgroundColor: theme.accent }}
              >
                초기화
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation */}
      <nav
        className="px-4 py-2 flex items-center justify-around text-xs border-t select-none"
        style={{
          backgroundColor: theme.bgPanel,
          borderColor: theme.border,
        }}
      >
        <button
          onClick={() => setActiveTab('practice')}
          className="flex flex-col items-center gap-1 transition-colors text-[#71717a] hover:text-[#d4d4d8]"
          style={activeTab === 'practice' ? { color: theme.accent, fontWeight: 'bold' } : {}}
        >
          <Activity className="w-4 h-4" />
          <span className="font-mono text-[10px] tracking-wider uppercase">연습실</span>
        </button>

        <button
          onClick={() => setActiveTab('tuner')}
          className="flex flex-col items-center gap-1 transition-colors text-[#71717a] hover:text-[#d4d4d8]"
          style={activeTab === 'tuner' ? { color: theme.accent, fontWeight: 'bold' } : {}}
        >
          <Disc className="w-4 h-4" />
          <span className="font-mono text-[10px] tracking-wider uppercase">튜너</span>
        </button>

        <button
          onClick={() => setActiveTab('stats')}
          className="flex flex-col items-center gap-1 transition-colors text-[#71717a] hover:text-[#d4d4d8]"
          style={activeTab === 'stats' ? { color: theme.accent, fontWeight: 'bold' } : {}}
        >
          <BarChart2 className="w-4 h-4" />
          <span className="font-mono text-[10px] tracking-wider uppercase">통계</span>
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className="flex flex-col items-center gap-1 transition-colors text-[#71717a] hover:text-[#d4d4d8]"
          style={activeTab === 'settings' ? { color: theme.accent, fontWeight: 'bold' } : {}}
        >
          <Settings className="w-4 h-4" />
          <span className="font-mono text-[10px] tracking-wider uppercase">설정</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
