import type { InstrumentCategory, PracticeSession, AudioSettings, MidiSettings, MetronomeSettings, MetronomeSoundId } from '../types';
import { getLocalDateString } from './formatters';

export const DEFAULT_CATEGORIES: InstrumentCategory[] = [
  { id: 'guitar', name: '기타', color: '#f97316', icon: '🎸' },
  { id: 'piano', name: '피아노', color: '#3b82f6', icon: '🎹' },
  { id: 'drum', name: '드럼', color: '#ec4899', icon: '🥁' },
  { id: 'bass', name: '베이스', color: '#8b5cf6', icon: '🎸' },
  { id: 'vocal', name: '보컬', color: '#10b981', icon: '🎤' },
  { id: 'etc', name: '기타 악기', color: '#eab308', icon: '🎵' },
];

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  sensitivityThreshold: 15,
  hangTimeSec: 5.0,
  inputDeviceId: '',
  inputGain: 1.2,
  channelMode: 'both',
  rawInstrumentMode: true,
  autoSaveIntervalSec: 30,
};

export const DEFAULT_MIDI_SETTINGS: MidiSettings = {
  enabled: true,
  selectedDeviceId: 'all',
};

export const VALID_METRONOME_SOUND_IDS: readonly MetronomeSoundId[] = [
  'classic',
  'mechanical',
  'woodblock',
  'rimshot',
  'hihat',
  'snare',
] as const;

export const DEFAULT_METRONOME_SETTINGS: MetronomeSettings = {
  soundId: 'classic',
  volume: 0.8,
  accentEnabled: true,
};

const STORAGE_KEYS = {
  CATEGORIES: 'practice_app_categories',
  SESSIONS: 'practice_app_sessions',
  SETTINGS_AUDIO: 'practice_app_audio_settings',
  SETTINGS_MIDI: 'practice_app_midi_settings',
  SETTINGS_METRONOME: 'practice_app_metronome_settings',
  CURRENT_CATEGORY: 'practice_app_current_category',
  WIDGET_ORDER: 'practice_app_widget_order',
  TARGET_PRACTICE_MINS: 'practice_app_target_mins',
};

const VALID_WIDGET_IDS = ['timer', 'metronome', 'pomodoro'] as const;
type WidgetOrderId = (typeof VALID_WIDGET_IDS)[number];

function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.error(`Failed to write localStorage key "${key}":`, err);
    return false;
  }
}

function isValidWidgetOrder(order: unknown): order is WidgetOrderId[] {
  if (!Array.isArray(order) || order.length !== VALID_WIDGET_IDS.length) return false;
  const set = new Set(order);
  return VALID_WIDGET_IDS.every((id) => set.has(id));
}

function sanitizeAudioSettings(raw: unknown): AudioSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AUDIO_SETTINGS };
  const obj = raw as Record<string, unknown>;
  const clampNum = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : fallback;

  const channelMode =
    obj.channelMode === 'both' || obj.channelMode === 'left' || obj.channelMode === 'right'
      ? obj.channelMode
      : DEFAULT_AUDIO_SETTINGS.channelMode;

  return {
    sensitivityThreshold: Math.round(clampNum(obj.sensitivityThreshold, DEFAULT_AUDIO_SETTINGS.sensitivityThreshold, 1, 100)),
    hangTimeSec: clampNum(obj.hangTimeSec, DEFAULT_AUDIO_SETTINGS.hangTimeSec, 0, 60),
    inputDeviceId: typeof obj.inputDeviceId === 'string' ? obj.inputDeviceId : '',
    inputGain: clampNum(obj.inputGain, DEFAULT_AUDIO_SETTINGS.inputGain, 0.1, 5.0),
    channelMode,
    rawInstrumentMode: typeof obj.rawInstrumentMode === 'boolean' ? obj.rawInstrumentMode : DEFAULT_AUDIO_SETTINGS.rawInstrumentMode,
    autoSaveIntervalSec: Math.round(clampNum(obj.autoSaveIntervalSec, DEFAULT_AUDIO_SETTINGS.autoSaveIntervalSec || 30, 5, 600)),
  };
}

export const Storage = {
  getWidgetOrder(): WidgetOrderId[] {
    const raw = localStorage.getItem(STORAGE_KEYS.WIDGET_ORDER);
    if (!raw) return [...VALID_WIDGET_IDS];
    try {
      const parsed = JSON.parse(raw);
      if (isValidWidgetOrder(parsed)) return parsed;
      return [...VALID_WIDGET_IDS];
    } catch {
      return [...VALID_WIDGET_IDS];
    }
  },

  saveWidgetOrder(order: WidgetOrderId[]) {
    if (!isValidWidgetOrder(order)) return;
    safeSetItem(STORAGE_KEYS.WIDGET_ORDER, JSON.stringify(order));
  },

  getTargetPracticeMins(): number {
    const raw = localStorage.getItem(STORAGE_KEYS.TARGET_PRACTICE_MINS);
    if (!raw) return 30;
    const val = parseInt(raw, 10);
    return isNaN(val) || val <= 0 ? 30 : val;
  },

  saveTargetPracticeMins(mins: number) {
    safeSetItem(STORAGE_KEYS.TARGET_PRACTICE_MINS, mins.toString());
  },

  getAudioSettings(): AudioSettings {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS_AUDIO);
    if (!raw) return DEFAULT_AUDIO_SETTINGS;
    try {
      return sanitizeAudioSettings(JSON.parse(raw));
    } catch {
      return DEFAULT_AUDIO_SETTINGS;
    }
  },

  saveAudioSettings(settings: AudioSettings) {
    safeSetItem(STORAGE_KEYS.SETTINGS_AUDIO, JSON.stringify(sanitizeAudioSettings(settings)));
  },

  getMidiSettings(): MidiSettings {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS_MIDI);
    if (!raw) return { ...DEFAULT_MIDI_SETTINGS };
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_MIDI_SETTINGS };
      return {
        enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_MIDI_SETTINGS.enabled,
        selectedDeviceId: typeof parsed.selectedDeviceId === 'string' && parsed.selectedDeviceId ? parsed.selectedDeviceId : 'all',
      };
    } catch {
      return { ...DEFAULT_MIDI_SETTINGS };
    }
  },

  saveMidiSettings(settings: MidiSettings) {
    safeSetItem(
      STORAGE_KEYS.SETTINGS_MIDI,
      JSON.stringify({
        enabled: Boolean(settings.enabled),
        selectedDeviceId: typeof settings.selectedDeviceId === 'string' && settings.selectedDeviceId ? settings.selectedDeviceId : 'all',
      })
    );
  },

  getMetronomeSettings(): MetronomeSettings {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS_METRONOME);
    if (!raw) return { ...DEFAULT_METRONOME_SETTINGS };
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_METRONOME_SETTINGS };
      const soundId: MetronomeSoundId = VALID_METRONOME_SOUND_IDS.includes(parsed.soundId)
        ? parsed.soundId
        : DEFAULT_METRONOME_SETTINGS.soundId;
      const volume =
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_METRONOME_SETTINGS.volume;
      const accentEnabled =
        typeof parsed.accentEnabled === 'boolean' ? parsed.accentEnabled : DEFAULT_METRONOME_SETTINGS.accentEnabled;
      return { soundId, volume, accentEnabled };
    } catch {
      return { ...DEFAULT_METRONOME_SETTINGS };
    }
  },

  saveMetronomeSettings(settings: MetronomeSettings) {
    const soundId: MetronomeSoundId = VALID_METRONOME_SOUND_IDS.includes(settings.soundId)
      ? settings.soundId
      : DEFAULT_METRONOME_SETTINGS.soundId;
    const volume =
      typeof settings.volume === 'number' && Number.isFinite(settings.volume)
        ? Math.max(0, Math.min(1, settings.volume))
        : DEFAULT_METRONOME_SETTINGS.volume;
    safeSetItem(
      STORAGE_KEYS.SETTINGS_METRONOME,
      JSON.stringify({
        soundId,
        volume,
        accentEnabled: Boolean(settings.accentEnabled),
      })
    );
  },

  getCategories(): InstrumentCategory[] {
    const raw = localStorage.getItem(STORAGE_KEYS.CATEGORIES);
    if (!raw) {
      safeSetItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(DEFAULT_CATEGORIES));
      return DEFAULT_CATEGORIES;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CATEGORIES;
      const iconMap: Record<string, string> = {
        guitar: '🎸',
        piano: '🎹',
        drum: '🥁',
        bass: '🎸',
        vocal: '🎤',
        etc: '🎵',
      };
      const cleaned = parsed
        .filter((c: any) => c && typeof c === 'object' && typeof c.id === 'string' && typeof c.name === 'string' && c.name.trim().length > 0)
        .map((c: InstrumentCategory) => ({
          ...c,
          name: c.name.trim(),
          icon: c.icon || iconMap[c.id] || '🎵',
        }));
      return cleaned.length > 0 ? cleaned : DEFAULT_CATEGORIES;
    } catch {
      return DEFAULT_CATEGORIES;
    }
  },

  saveCategories(categories: InstrumentCategory[]) {
    safeSetItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
  },

  getSessions(): PracticeSession[] {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    if (!raw) return [];
    try {
      return JSON.parse(raw);
    } catch {
      return [];
    }
  },

  saveSession(session: Omit<PracticeSession, 'id' | 'timestamp'>): PracticeSession {
    const sessions = this.getSessions();
    const newSession: PracticeSession = {
      ...session,
      id: 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      timestamp: Date.now()
    };
    sessions.unshift(newSession);
    safeSetItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
    return newSession;
  },

  upsertSession(session: PracticeSession): PracticeSession {
    const sessions = this.getSessions();
    const index = sessions.findIndex(s => s.id === session.id);
    if (index >= 0) {
      sessions[index] = session;
    } else {
      sessions.unshift(session);
    }
    safeSetItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
    return session;
  },

  deleteSession(id: string) {
    const sessions = this.getSessions().filter(s => s.id !== id);
    safeSetItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
  },

  updateSessionCategory(id: string, category: InstrumentCategory) {
    const sessions = this.getSessions().map((s) =>
      s.id === id
        ? { ...s, categoryId: category.id, categoryName: category.name }
        : s
    );
    safeSetItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
  },

  // Calculate stats for today (Local Timezone)
  getTodayStats() {
    const todayStr = getLocalDateString();
    const sessions = this.getSessions().filter(s => s.date === todayStr);
    const totalSec = sessions.reduce((acc, s) => acc + s.durationSec, 0);
    return {
      totalSec,
      sessionCount: sessions.length
    };
  },

  // Calculate stats for last N days (for bar chart, preserving exact totalSec)
  getLastNDaysData(days = 7) {
    const sessions = this.getSessions();
    const categories = this.getCategories();
    const result: Array<{ date: string; displayDate: string; totalMinutes: number; totalSec: number; [key: string]: any }> = [];

    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const dateStr = getLocalDateString(d);
      const displayDate = `${d.getMonth() + 1}/${d.getDate()}`;

      const daySessions = sessions.filter(s => s.date === dateStr);
      const dayTotalSec = daySessions.reduce((acc, s) => acc + s.durationSec, 0);

      const item: { date: string; displayDate: string; totalMinutes: number; totalSec: number; [key: string]: any } = {
        date: dateStr,
        displayDate,
        totalSec: dayTotalSec,
        totalMinutes: Math.round((dayTotalSec / 60) * 10) / 10,
      };

      // Breakdown per category
      categories.forEach(cat => {
        const catDuration = daySessions
          .filter(s => s.categoryId === cat.id)
          .reduce((acc, s) => acc + s.durationSec, 0);
        item[cat.id] = Math.round((catDuration / 60) * 10) / 10;
      });

      result.push(item);
    }

    return result;
  },

  // Calculate category distribution for pie/donut chart (including deleted categories)
  getCategoryDistribution() {
    const sessions = this.getSessions();
    const categories = this.getCategories();

    const categoryMeta = new Map<string, { name: string; color: string }>();
    categories.forEach(c => categoryMeta.set(c.id, { name: c.name, color: c.color }));

    const categoryTotals = new Map<string, { name: string; value: number; color: string }>();
    sessions.forEach(s => {
      const meta = categoryMeta.get(s.categoryId);
      const existing = categoryTotals.get(s.categoryId);
      if (existing) {
        existing.value += s.durationSec;
      } else {
        categoryTotals.set(s.categoryId, {
          name: meta?.name || s.categoryName || '삭제된 악기',
          value: s.durationSec,
          color: meta?.color || '#64748b',
        });
      }
    });

    const data: Array<{ name: string; value: number; color: string; minutes: number }> = [];
    categoryTotals.forEach((entry) => {
      if (entry.value > 0) {
        data.push({
          name: entry.name,
          value: entry.value,
          minutes: Math.round((entry.value / 60) * 10) / 10,
          color: entry.color,
        });
      }
    });

    return data;
  },

  exportBackupJson(): string {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: this.getCategories(),
      sessions: this.getSessions(),
      audioSettings: this.getAudioSettings(),
      midiSettings: this.getMidiSettings(),
      metronomeSettings: this.getMetronomeSettings(),
      targetPracticeMins: this.getTargetPracticeMins(),
      widgetOrder: this.getWidgetOrder(),
    };
    return JSON.stringify(payload, null, 2);
  },

  importBackupJson(rawJson: string): { ok: boolean; sessionCount?: number; error?: string } {
    try {
      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: '올바른 백업 파일 형식이 아닙니다.' };
      }
      if (!Array.isArray(parsed.sessions) || !Array.isArray(parsed.categories)) {
        return { ok: false, error: '세션 또는 카테고리 데이터가 누락되었습니다.' };
      }

      const validCategories: InstrumentCategory[] = parsed.categories
        .filter(
          (c: any) =>
            c &&
            typeof c === 'object' &&
            typeof c.id === 'string' &&
            c.id.trim().length > 0 &&
            typeof c.name === 'string' &&
            c.name.trim().length > 0 &&
            typeof c.color === 'string'
        )
        .map((c: any) => ({
          id: c.id.trim(),
          name: c.name.trim(),
          color: c.color,
          icon: typeof c.icon === 'string' && c.icon ? c.icon : '🎵',
        }));
      if (validCategories.length === 0) {
        return { ok: false, error: '유효한 악기 카테고리 데이터가 없습니다.' };
      }

      const validSessions: PracticeSession[] = parsed.sessions.filter(
        (s: any) =>
          s &&
          typeof s === 'object' &&
          typeof s.id === 'string' &&
          typeof s.date === 'string' &&
          typeof s.durationSec === 'number' &&
          Number.isFinite(s.durationSec) &&
          s.durationSec >= 0 &&
          typeof s.categoryId === 'string' &&
          typeof s.categoryName === 'string' &&
          typeof s.timestamp === 'number' &&
          Number.isFinite(s.timestamp)
      );

      this.saveCategories(validCategories);
      if (!safeSetItem(STORAGE_KEYS.SESSIONS, JSON.stringify(validSessions))) {
        return { ok: false, error: '저장 공간이 부족하여 복원에 실패했습니다.' };
      }

      if (parsed.audioSettings && typeof parsed.audioSettings === 'object') {
        this.saveAudioSettings(sanitizeAudioSettings(parsed.audioSettings));
      }
      if (parsed.midiSettings && typeof parsed.midiSettings === 'object') {
        this.saveMidiSettings({
          enabled: typeof parsed.midiSettings.enabled === 'boolean' ? parsed.midiSettings.enabled : true,
          selectedDeviceId:
            typeof parsed.midiSettings.selectedDeviceId === 'string' && parsed.midiSettings.selectedDeviceId
              ? parsed.midiSettings.selectedDeviceId
              : 'all',
        });
      }
      if (parsed.metronomeSettings && typeof parsed.metronomeSettings === 'object') {
        this.saveMetronomeSettings({
          soundId: VALID_METRONOME_SOUND_IDS.includes(parsed.metronomeSettings.soundId)
            ? parsed.metronomeSettings.soundId
            : DEFAULT_METRONOME_SETTINGS.soundId,
          volume:
            typeof parsed.metronomeSettings.volume === 'number' && Number.isFinite(parsed.metronomeSettings.volume)
              ? Math.max(0, Math.min(1, parsed.metronomeSettings.volume))
              : DEFAULT_METRONOME_SETTINGS.volume,
          accentEnabled:
            typeof parsed.metronomeSettings.accentEnabled === 'boolean'
              ? parsed.metronomeSettings.accentEnabled
              : DEFAULT_METRONOME_SETTINGS.accentEnabled,
        });
      }
      if (typeof parsed.targetPracticeMins === 'number' && Number.isFinite(parsed.targetPracticeMins) && parsed.targetPracticeMins > 0) {
        this.saveTargetPracticeMins(Math.min(600, Math.round(parsed.targetPracticeMins)));
      }
      if (isValidWidgetOrder(parsed.widgetOrder)) {
        this.saveWidgetOrder(parsed.widgetOrder);
      }

      return { ok: true, sessionCount: validSessions.length };
    } catch {
      return { ok: false, error: 'JSON 파일을 읽을 수 없습니다.' };
    }
  },
};
