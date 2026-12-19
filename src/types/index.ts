export interface InstrumentCategory {
  id: string;
  name: string;
  color: string;
  icon?: string;
}

export interface PracticeSession {
  id: string;
  date: string;
  timestamp: number;
  durationSec: number;
  categoryId: string;
  categoryName: string;
  notes?: string;
}

export interface TunerResult {
  note: string;
  octave: number;
  cents: number;
  frequency: number;
  clarity: number;
}

export type AudioChannelMode = 'both' | 'left' | 'right';

export interface AudioSettings {
  sensitivityThreshold: number;
  hangTimeSec: number;
  inputDeviceId: string;
  inputGain: number;
  channelMode: AudioChannelMode;
  rawInstrumentMode: boolean;
  autoSaveIntervalSec?: number;
}

export interface MidiSettings {
  enabled: boolean;
  selectedDeviceId: string;
}

export interface FullTheme {
  id: string;
  name: string;
  description: string;
  bgMain: string;
  bgPanel: string;
  bgCard: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentGlow: string;
}

export type ViewMode = 'full' | 'mini';
export type ActiveTab = 'practice' | 'tuner' | 'stats' | 'settings';
export type PracticeWidgetId = 'timer' | 'metronome' | 'pomodoro' | 'quickAudio';
