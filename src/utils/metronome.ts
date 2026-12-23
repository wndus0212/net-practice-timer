import type { MetronomeSettings, MetronomeSoundId } from '../types';

export interface MetronomeSoundOption {
  id: MetronomeSoundId;
  label: string;
}

export const METRONOME_SOUND_OPTIONS: readonly MetronomeSoundOption[] = [
  { id: 'classic', label: '클래식 디지털 (Click)' },
  { id: 'mechanical', label: '기계식 메트로놈 (Wood Pendulum)' },
  { id: 'woodblock', label: '우드블록 (Woodblock)' },
  { id: 'rimshot', label: '림샷 / 스틱 (Rimshot)' },
  { id: 'hihat', label: '하이햇 (Hi-Hat)' },
  { id: 'snare', label: '스네어 (Snare)' },
] as const;

type SampleKind = 'accent' | 'normal';

export class Metronome {
  private audioCtx: AudioContext | null = null;
  private isRunning: boolean = false;
  private bpm: number = 100;
  private numerator: number = 4; // Beats per measure (분자: 1 ~ 16)
  private denominator: number = 4; // Beat unit (분모: 2, 4, 8, 16)
  private currentBeat: number = 0;
  private nextNoteTime: number = 0.0;
  private timerWorkerId: number | null = null;
  private lookahead: number = 25.0; // milliseconds
  private scheduleAheadTime: number = 0.1; // seconds

  private soundId: MetronomeSoundId = 'classic';
  private volume: number = 0.8;
  private accentEnabled: boolean = true;

  private bufferCache = new Map<string, AudioBuffer>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | null>>();

  private onBeatCallback?: (beat: number, totalBeats: number, denominator: number) => void;

  constructor(initialSettings?: Partial<MetronomeSettings>) {
    this.bpm = 100;
    this.numerator = 4;
    this.denominator = 4;
    if (initialSettings?.soundId) this.soundId = initialSettings.soundId;
    if (typeof initialSettings?.volume === 'number' && Number.isFinite(initialSettings.volume)) {
      this.volume = Math.max(0, Math.min(1, initialSettings.volume));
    }
    if (typeof initialSettings?.accentEnabled === 'boolean') {
      this.accentEnabled = initialSettings.accentEnabled;
    }
  }

  private initAudio(): AudioContext {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      this.bufferCache.clear();
      this.loadingPromises.clear();
    }
    return this.audioCtx;
  }

  private async loadSample(soundId: MetronomeSoundId, kind: SampleKind): Promise<AudioBuffer | null> {
    const key = `${soundId}:${kind}`;
    const cached = this.bufferCache.get(key);
    if (cached) return cached;

    const inflight = this.loadingPromises.get(key);
    if (inflight) return inflight;

    const task = (async () => {
      try {
        const ctx = this.initAudio();
        let arrayBuffer: ArrayBuffer | null = null;

        if (window.electronAPI?.readMetronomeSound) {
          const bytes = await window.electronAPI.readMetronomeSound(soundId, kind);
          if (bytes && bytes.byteLength > 0) {
            arrayBuffer = bytes.slice().buffer;
          }
        }

        if (!arrayBuffer) {
          const res = await fetch(`./sounds/metronome/${soundId}/${kind}.wav`);
          if (res.ok) {
            arrayBuffer = await res.arrayBuffer();
          }
        }

        if (!arrayBuffer) return null;

        const decoded = await ctx.decodeAudioData(arrayBuffer);
        this.bufferCache.set(key, decoded);
        return decoded;
      } catch (err) {
        console.warn(`Failed to load metronome sample ${key}:`, err);
        return null;
      } finally {
        this.loadingPromises.delete(key);
      }
    })();

    this.loadingPromises.set(key, task);
    return task;
  }

  preloadSound(soundId: MetronomeSoundId = this.soundId) {
    void this.loadSample(soundId, 'accent');
    void this.loadSample(soundId, 'normal');
  }

  applySettings(settings: Partial<MetronomeSettings>) {
    if (settings.soundId) {
      this.soundId = settings.soundId;
      if (this.audioCtx) {
        this.preloadSound(this.soundId);
      }
    }
    if (typeof settings.volume === 'number' && Number.isFinite(settings.volume)) {
      this.volume = Math.max(0, Math.min(1, settings.volume));
    }
    if (typeof settings.accentEnabled === 'boolean') {
      this.accentEnabled = settings.accentEnabled;
    }
  }

  getSettings(): MetronomeSettings {
    return {
      soundId: this.soundId,
      volume: this.volume,
      accentEnabled: this.accentEnabled,
    };
  }

  setSoundId(soundId: MetronomeSoundId) {
    this.soundId = soundId;
    if (this.audioCtx) {
      this.preloadSound(soundId);
    }
  }

  getSoundId(): MetronomeSoundId {
    return this.soundId;
  }

  setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  getVolume(): number {
    return this.volume;
  }

  setAccentEnabled(enabled: boolean) {
    this.accentEnabled = enabled;
  }

  getAccentEnabled(): boolean {
    return this.accentEnabled;
  }

  async previewSound(soundId: MetronomeSoundId = this.soundId) {
    const ctx = this.initAudio();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const kind: SampleKind = this.accentEnabled ? 'accent' : 'normal';
    const buffer = await this.loadSample(soundId, kind);
    const now = ctx.currentTime + 0.01;
    const gainLevel = Math.max(0.001, this.volume);

    if (buffer) {
      this.playBuffer(ctx, buffer, now, gainLevel);
    } else {
      this.playFallbackOsc(ctx, this.accentEnabled, false, now, gainLevel);
    }
  }

  setBpm(bpm: number) {
    this.bpm = Math.max(30, Math.min(280, bpm));
  }

  getBpm(): number {
    return this.bpm;
  }

  setTimeSignature(numerator: number, denominator: number) {
    this.numerator = Math.max(1, Math.min(16, numerator));
    this.denominator = [2, 4, 8, 16].includes(denominator) ? denominator : 4;
    if (this.currentBeat >= this.numerator) {
      this.currentBeat = 0;
    }
  }

  getNumerator(): number {
    return this.numerator;
  }

  getDenominator(): number {
    return this.denominator;
  }

  setOnBeat(callback: (beat: number, totalBeats: number, denominator: number) => void) {
    this.onBeatCallback = callback;
  }

  private playBuffer(ctx: AudioContext, buffer: AudioBuffer, time: number, gainLevel: number) {
    const source = ctx.createBufferSource();
    const gainNode = ctx.createGain();
    source.buffer = buffer;
    gainNode.gain.setValueAtTime(gainLevel, time);
    source.connect(gainNode);
    gainNode.connect(ctx.destination);
    source.start(time);
  }

  private playFallbackOsc(
    ctx: AudioContext,
    isPrimaryAccent: boolean,
    isSecondaryAccent: boolean,
    time: number,
    masterVolume: number
  ) {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    if (isPrimaryAccent) {
      osc.frequency.value = 1400;
      gainNode.gain.setValueAtTime(Math.max(0.001, 0.9 * masterVolume), time);
      gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    } else if (isSecondaryAccent) {
      osc.frequency.value = 1050;
      gainNode.gain.setValueAtTime(Math.max(0.001, 0.7 * masterVolume), time);
      gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
    } else {
      osc.frequency.value = 800;
      gainNode.gain.setValueAtTime(Math.max(0.001, 0.55 * masterVolume), time);
      gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.03);
    }

    osc.start(time);
    osc.stop(time + 0.05);
  }

  private nextNote() {
    const secondsPerBeat = 60.0 / this.bpm;
    this.nextNoteTime += secondsPerBeat;
    this.currentBeat = (this.currentBeat + 1) % this.numerator;
  }

  private scheduleNote(beatNumber: number, time: number) {
    if (!this.audioCtx) return;

    const isPrimaryAccent = this.accentEnabled && beatNumber === 0;
    const isSecondaryAccent =
      this.accentEnabled &&
      ((this.numerator === 6 && beatNumber === 3) ||
        (this.numerator === 9 && (beatNumber === 3 || beatNumber === 6)) ||
        (this.numerator === 12 && (beatNumber === 3 || beatNumber === 6 || beatNumber === 9)));

    const sampleKind: SampleKind = isPrimaryAccent || isSecondaryAccent ? 'accent' : 'normal';
    const relativeGain = isPrimaryAccent ? 1.0 : isSecondaryAccent ? 0.74 : this.accentEnabled ? 0.78 : 0.85;
    const finalGain = this.volume * relativeGain;

    if (finalGain > 0.001) {
      const buffer = this.bufferCache.get(`${this.soundId}:${sampleKind}`);
      if (buffer) {
        this.playBuffer(this.audioCtx, buffer, time, finalGain);
      } else {
        void this.loadSample(this.soundId, sampleKind);
        this.playFallbackOsc(this.audioCtx, isPrimaryAccent, isSecondaryAccent, time, this.volume);
      }
    }

    const delayMs = Math.max(0, (time - this.audioCtx.currentTime) * 1000);
    setTimeout(() => {
      if (this.isRunning && this.onBeatCallback) {
        this.onBeatCallback(beatNumber, this.numerator, this.denominator);
      }
    }, delayMs);
  }

  private scheduler = () => {
    if (!this.audioCtx || !this.isRunning) return;

    // Guard against audio burst after OS sleep or long main-thread pause
    if (this.nextNoteTime < this.audioCtx.currentTime - 0.5) {
      this.nextNoteTime = this.audioCtx.currentTime + 0.05;
    }

    while (this.nextNoteTime < this.audioCtx.currentTime + this.scheduleAheadTime) {
      this.scheduleNote(this.currentBeat, this.nextNoteTime);
      this.nextNote();
    }
  };

  start() {
    if (this.isRunning) return;
    const ctx = this.initAudio();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    this.preloadSound(this.soundId);

    this.isRunning = true;
    this.currentBeat = 0;
    this.nextNoteTime = ctx.currentTime + 0.05;

    this.timerWorkerId = window.setInterval(this.scheduler, this.lookahead);
  }

  stop() {
    this.isRunning = false;
    if (this.timerWorkerId !== null) {
      clearInterval(this.timerWorkerId);
      this.timerWorkerId = null;
    }
  }

  destroy() {
    this.stop();
    this.bufferCache.clear();
    this.loadingPromises.clear();
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
  }

  toggle(): boolean {
    if (this.isRunning) {
      this.stop();
    } else {
      this.start();
    }
    return this.isRunning;
  }

  isActive(): boolean {
    return this.isRunning;
  }
}
