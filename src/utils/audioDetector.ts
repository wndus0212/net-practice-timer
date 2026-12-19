import type { TunerResult, AudioSettings } from '../types';

const NOTE_STRINGS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function frequencyToNote(frequency: number): TunerResult | null {
  if (frequency <= 0 || isNaN(frequency)) return null;

  const noteNum = 12 * (Math.log(frequency / 440) / Math.log(2)) + 69;
  const roundedNote = Math.round(noteNum);
  const cents = Math.floor((noteNum - roundedNote) * 100);

  const noteName = NOTE_STRINGS[((roundedNote % 12) + 12) % 12];
  const octave = Math.floor(roundedNote / 12) - 1;

  return {
    note: noteName || '-',
    octave: octave >= 0 ? octave : 0,
    cents,
    frequency: Math.round(frequency * 10) / 10,
    clarity: 1
  };
}

function autoCorrelate(buffer: Float32Array, sampleRate: number): { freq: number; clarity: number } {
  const SIZE = buffer.length;
  let rms = 0;

  for (let i = 0; i < SIZE; i++) {
    const val = buffer[i];
    rms += val * val;
  }
  rms = Math.sqrt(rms / SIZE);

  if (rms < 0.008) {
    return { freq: -1, clarity: 0 };
  }

  let r1 = 0;
  let r2 = SIZE - 1;
  const thres = 0.2;
  for (let i = 0; i < SIZE / 2; i++) {
    if (Math.abs(buffer[i]) < thres) {
      r1 = i;
      break;
    }
  }
  for (let i = 1; i < SIZE / 2; i++) {
    if (Math.abs(buffer[SIZE - i]) < thres) {
      r2 = SIZE - i;
      break;
    }
  }

  const trimmedLength = Math.max(0, r2 - r1);
  const c = new Float32Array(trimmedLength);

  for (let i = 0; i < trimmedLength; i++) {
    for (let j = 0; j < trimmedLength - i; j++) {
      c[i] = c[i] + buffer[r1 + j] * buffer[r1 + j + i];
    }
  }

  let d = 0;
  while (d + 1 < c.length && c[d] > c[d + 1]) d++;
  let maxval = -1;
  let maxpos = -1;
  for (let i = d; i < c.length; i++) {
    if (c[i] > maxval) {
      maxval = c[i];
      maxpos = i;
    }
  }

  if (maxpos <= 0) {
    return { freq: -1, clarity: 0 };
  }

  let T0 = maxpos;
  const x1 = c[T0 - 1] || 0;
  const x2 = c[T0] || 0;
  const x3 = c[T0 + 1] || 0;

  const a = (x1 + x3 - 2 * x2) / 2;
  const b = (x3 - x1) / 2;
  if (a !== 0) {
    T0 = T0 - b / (2 * a);
  }

  if (T0 <= 0) {
    return { freq: -1, clarity: 0 };
  }

  const freq = sampleRate / T0;
  const clarity = c[0] > 0 ? maxval / c[0] : 0;

  return { freq, clarity: isNaN(clarity) ? 0 : Math.min(1, Math.max(0, clarity)) };
}

export class AudioEngine {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null; // Right channel analyser for audio interfaces
  private gainNodeL: GainNode | null = null;
  private gainNodeR: GainNode | null = null;
  private micStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private splitterNode: ChannelSplitterNode | null = null;
  private animationFrameId: number | null = null;
  private timerId: number | null = null;
  private isRunning = false;
  private buffer: Float32Array = new Float32Array(2048);
  private bufferR: Float32Array = new Float32Array(2048);
  private lastUiEmitTime = 0;
  private lastPitchTime = 0;
  private lastDetectedState = false;
  private startGeneration = 0;

  private onVolumeChange?: (volumePercent: number, isSoundDetected: boolean, rawRms: number) => void;
  private onPitchDetected?: (result: TunerResult | null) => void;
  private onDevicesChange?: (devices: MediaDeviceInfo[]) => void;

  public sensitivityThreshold = 15;
  public inputGain = 1.2;
  public channelMode: 'both' | 'left' | 'right' = 'both';
  public enablePitchDetection = false;

  async start(
    settings: AudioSettings,
    callbacks?: {
      onVolume?: (volumePercent: number, isSoundDetected: boolean, rawRms: number) => void;
      onPitch?: (result: TunerResult | null) => void;
      onDevicesChange?: (devices: MediaDeviceInfo[]) => void;
    }
  ): Promise<boolean> {
    const gen = ++this.startGeneration;
    let localAudioCtx: AudioContext | null = null;
    let localStream: MediaStream | null = null;

    try {
      this.stopInternal();

      this.sensitivityThreshold = settings.sensitivityThreshold;
      this.inputGain = settings.inputGain ?? 1.2;
      this.channelMode = settings.channelMode || 'both';

      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      localAudioCtx = new AudioCtxClass({ latencyHint: 'interactive' });
      if (localAudioCtx.state === 'suspended') {
        await localAudioCtx.resume();
      }
      if (gen !== this.startGeneration) {
        if (localAudioCtx.state !== 'closed') void localAudioCtx.close();
        return false;
      }

      // High-compatibility constraints for USB Audio Interfaces & Microphones
      const audioConstraints: MediaTrackConstraints = {
        deviceId: settings.inputDeviceId ? { exact: settings.inputDeviceId } : undefined,
        channelCount: { ideal: 2, min: 1 }, // Explicitly request 2 channels so Ch1 & Ch2 are not collapsed
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      };

      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: false,
        });
      } catch (e) {
        // Fallback without deviceId if exact match fails
        console.warn("Exact constraints failed, attempting fallback:", e);
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: { ideal: 2 },
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
          video: false,
        });
      }

      if (gen !== this.startGeneration) {
        localStream.getTracks().forEach((track) => track.stop());
        if (localAudioCtx.state !== 'closed') void localAudioCtx.close();
        return false;
      }

      this.audioCtx = localAudioCtx;
      this.micStream = localStream;

      this.sourceNode = this.audioCtx.createMediaStreamSource(this.micStream);

      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 2048;

      this.analyserR = this.audioCtx.createAnalyser();
      this.analyserR.fftSize = 2048;

      // Create a splitter to independently analyze Left (Ch1) and Right (Ch2)
      this.splitterNode = this.audioCtx.createChannelSplitter(2);
      this.sourceNode.connect(this.splitterNode);

      // Connect channels to analysers through dedicated software gain nodes
      this.gainNodeL = this.audioCtx.createGain();
      this.gainNodeL.gain.setValueAtTime(this.inputGain, this.audioCtx.currentTime);
      this.splitterNode.connect(this.gainNodeL, 0);
      this.gainNodeL.connect(this.analyser);

      this.gainNodeR = this.audioCtx.createGain();
      this.gainNodeR.gain.setValueAtTime(this.inputGain, this.audioCtx.currentTime);
      this.splitterNode.connect(this.gainNodeR, 1);
      this.gainNodeR.connect(this.analyserR);

      this.buffer = new Float32Array(this.analyser.fftSize);
      this.bufferR = new Float32Array(this.analyserR.fftSize);

      if (callbacks?.onVolume) this.onVolumeChange = callbacks.onVolume;
      if (callbacks?.onPitch) this.onPitchDetected = callbacks.onPitch;
      if (callbacks?.onDevicesChange) {
        this.onDevicesChange = callbacks.onDevicesChange;
        navigator.mediaDevices.ondevicechange = async () => {
          const devs = await AudioEngine.getAudioInputDevices();
          this.onDevicesChange?.(devs);
        };
      }

      this.isRunning = true;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.processLoop();
      return true;
    } catch (err) {
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop());
      }
      if (localAudioCtx && localAudioCtx.state !== 'closed') {
        void localAudioCtx.close();
      }
      console.error("AudioEngine start error:", err);
      return false;
    }
  }

  setInputGain(gain: number) {
    this.inputGain = Math.max(0.1, Math.min(5.0, gain));
    if (this.audioCtx) {
      const now = this.audioCtx.currentTime;
      if (this.gainNodeL) {
        this.gainNodeL.gain.setValueAtTime(this.inputGain, now);
      }
      if (this.gainNodeR) {
        this.gainNodeR.gain.setValueAtTime(this.inputGain, now);
      }
    }
  }

  setPitchDetectionEnabled(enabled: boolean) {
    this.enablePitchDetection = enabled;
    if (!enabled && this.onPitchDetected) {
      this.onPitchDetected(null);
    }
  }

  private processLoop = () => {
    if (!this.analyser || !this.analyserR) return;

    this.analyser.getFloatTimeDomainData(this.buffer as any);
    this.analyserR.getFloatTimeDomainData(this.bufferR as any);

    // Calculate RMS for Left channel (Ch1)
    let sumL = 0;
    for (let i = 0; i < this.buffer.length; i++) {
      sumL += this.buffer[i] * this.buffer[i];
    }
    const rmsL = Math.sqrt(sumL / this.buffer.length);

    // Calculate RMS for Right channel (Ch2)
    let sumR = 0;
    for (let i = 0; i < this.bufferR.length; i++) {
      sumR += this.bufferR[i] * this.bufferR[i];
    }
    const rmsR = Math.sqrt(sumR / this.bufferR.length);

    // Determine target RMS based on user routing mode
    let effectiveRms = 0;
    let targetBuffer = this.buffer;

    if (this.channelMode === 'left') {
      effectiveRms = rmsL;
      targetBuffer = this.buffer;
    } else if (this.channelMode === 'right') {
      effectiveRms = rmsR;
      targetBuffer = this.bufferR;
    } else {
      // 'both': use the louder channel so either Ch1 or Ch2 triggers detection
      if (rmsR > rmsL) {
        effectiveRms = rmsR;
        targetBuffer = this.bufferR;
      } else {
        effectiveRms = rmsL;
        targetBuffer = this.buffer;
      }
    }

    // Natural dB / RMS curve mapped to 0 ~ 100
    const normalizedVol = Math.min(100, Math.round(Math.pow(effectiveRms * 14, 0.7) * 22));

    const isSoundDetected = normalizedVol >= this.sensitivityThreshold;
    const now = performance.now();

    // Emit immediately on gate state transition, otherwise throttle UI updates to ~20fps
    if (this.onVolumeChange && (isSoundDetected !== this.lastDetectedState || now - this.lastUiEmitTime >= 50)) {
      this.lastDetectedState = isSoundDetected;
      this.lastUiEmitTime = now;
      this.onVolumeChange(normalizedVol, isSoundDetected, effectiveRms);
    }

    // Pitch Detection for Tuner: only run O(N^2) autocorrelation when tuner is active (~15fps)
    if (this.enablePitchDetection && this.onPitchDetected && this.audioCtx && now - this.lastPitchTime >= 65) {
      this.lastPitchTime = now;
      if (isSoundDetected && effectiveRms > 0.012) {
        const { freq, clarity } = autoCorrelate(targetBuffer, this.audioCtx.sampleRate);
        if (freq > 20 && freq < 4500 && clarity > 0.6) {
          const noteInfo = frequencyToNote(freq);
          if (noteInfo) {
            noteInfo.clarity = clarity;
            this.onPitchDetected(noteInfo);
          } else {
            this.onPitchDetected(null);
          }
        } else {
          this.onPitchDetected(null);
        }
      } else {
        this.onPitchDetected(null);
      }
    }

    // Continuous Processing: Use requestAnimationFrame when visible for smooth VU meter,
    // fallback to setTimeout in background/minimized mode so Chromium never suspends audio detection
    if (this.isRunning) {
      if (document.hidden) {
        this.timerId = window.setTimeout(this.processLoop, 25);
      } else {
        this.animationFrameId = requestAnimationFrame(this.processLoop);
      }
    }
  };

  private handleVisibilityChange = () => {
    if (!this.isRunning) return;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.processLoop();
  };

  stop() {
    this.startGeneration++;
    this.stopInternal();
  }

  private stopInternal() {
    this.isRunning = false;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => track.stop());
      this.micStream = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.splitterNode) {
      this.splitterNode.disconnect();
      this.splitterNode = null;
    }
    if (this.gainNodeL) {
      this.gainNodeL.disconnect();
      this.gainNodeL = null;
    }
    if (this.gainNodeR) {
      this.gainNodeR.disconnect();
      this.gainNodeR = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.analyserR) {
      this.analyserR.disconnect();
      this.analyserR = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close();
      this.audioCtx = null;
    }
    navigator.mediaDevices.ondevicechange = null;
  }

  static async getAudioInputDevices(): Promise<MediaDeviceInfo[]> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter(d => d.kind === 'audioinput');
    } catch {
      return [];
    }
  }
}
