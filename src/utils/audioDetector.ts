import type { TunerResult, AudioSettings } from '../types';

const NOTE_STRINGS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function frequencyToNote(frequency: number): TunerResult | null {
  if (frequency <= 0 || !Number.isFinite(frequency)) return null;

  const noteNum = 12 * (Math.log(frequency / 440) / Math.log(2)) + 69;
  const roundedNote = Math.round(noteNum);
  const cents = Math.round((noteNum - roundedNote) * 100);

  const noteName = NOTE_STRINGS[((roundedNote % 12) + 12) % 12];
  const octave = Math.floor(roundedNote / 12) - 1;

  return {
    note: noteName || '-',
    octave: octave >= 0 ? octave : 0,
    cents,
    frequency: Math.round(frequency * 10) / 10,
    clarity: 1,
  };
}

/**
 * YIN pitch detection (Cumulative Mean Normalized Difference Function)
 * - Removes DC offset for USB mics / audio interfaces
 * - Handles low frequencies (bass E1 ~41Hz, guitar E2 ~82Hz) and high harmonics accurately
 * - Avoids lag-length bias and octave errors common in raw autocorrelation
 */
export function detectPitchYIN(buffer: Float32Array, sampleRate: number): { freq: number; clarity: number } {
  const size = buffer.length;
  const halfSize = Math.floor(size / 2);

  // Remove DC offset and compute RMS
  let mean = 0;
  for (let i = 0; i < size; i++) {
    mean += buffer[i];
  }
  mean /= size;

  let rms = 0;
  const centered = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const v = buffer[i] - mean;
    centered[i] = v;
    rms += v * v;
  }
  rms = Math.sqrt(rms / size);

  if (rms < 0.0025) {
    return { freq: -1, clarity: 0 };
  }

  // Frequency bounds: 30Hz (low B0/E1 bass) ~ 2400Hz (covers guitar, bass, piano, vocal, violin)
  const minLag = Math.max(2, Math.floor(sampleRate / 2400));
  const maxLag = Math.min(halfSize - 1, Math.floor(sampleRate / 30));
  if (maxLag <= minLag) {
    return { freq: -1, clarity: 0 };
  }

  // Step 1 & 2: Difference function d(tau) & Cumulative Mean Normalized Difference d'(tau)
  const cmndf = new Float32Array(maxLag + 1);
  cmndf[0] = 1;
  let runningSum = 0;

  // Compute d(tau) for 1..maxLag (for accurate cumulative mean from tau=1)
  for (let tau = 1; tau <= maxLag; tau++) {
    let diff = 0;
    for (let j = 0; j < halfSize; j++) {
      const delta = centered[j] - centered[j + tau];
      diff += delta * delta;
    }
    runningSum += diff;
    cmndf[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
  }

  // Step 3: Absolute threshold search (first local minimum below threshold avoids octave errors)
  const threshold = 0.22;
  let tauEstimate = -1;
  for (let tau = minLag; tau <= maxLag; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxLag && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // Fallback: if no dip crossed strict threshold, accept a clear global minimum (< 0.35)
  if (tauEstimate === -1) {
    let bestVal = 0.35;
    for (let tau = minLag; tau <= maxLag; tau++) {
      if (cmndf[tau] < bestVal) {
        bestVal = cmndf[tau];
        tauEstimate = tau;
      }
    }
  }

  if (tauEstimate <= 0) {
    return { freq: -1, clarity: 0 };
  }

  // Step 4: Parabolic interpolation around tauEstimate for sub-sample cent precision
  let betterTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate < maxLag) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-9) {
      const shift = (s2 - s0) / denom;
      if (Math.abs(shift) < 1) {
        betterTau = tauEstimate + shift;
      }
    }
  }

  if (betterTau <= 0) {
    return { freq: -1, clarity: 0 };
  }

  const freq = sampleRate / betterTau;
  const clarity = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));

  return { freq, clarity };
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
  private buffer: Float32Array = new Float32Array(4096);
  private bufferR: Float32Array = new Float32Array(4096);
  private lastUiEmitTime = 0;
  private lastPitchTime = 0;
  private lastValidPitchTime = 0;
  private pitchHistory: number[] = [];
  private smoothedFreq: number | null = null;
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
      this.analyser.fftSize = 4096;

      this.analyserR = this.audioCtx.createAnalyser();
      this.analyserR.fftSize = 4096;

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
    if (!enabled) {
      this.pitchHistory = [];
      this.smoothedFreq = null;
      this.lastValidPitchTime = 0;
      if (this.onPitchDetected) {
        this.onPitchDetected(null);
      }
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

    // Pitch Detection for Tuner: independent of practice sensitivity gate so quiet notes & sustain work smoothly
    if (this.enablePitchDetection && this.onPitchDetected && this.audioCtx && now - this.lastPitchTime >= 50) {
      this.lastPitchTime = now;
      if (effectiveRms > 0.0025) {
        const { freq, clarity } = detectPitchYIN(targetBuffer, this.audioCtx.sampleRate);
        if (freq > 30 && freq < 2400 && clarity > 0.55) {
          this.pitchHistory.push(freq);
          if (this.pitchHistory.length > 3) {
            this.pitchHistory.shift();
          }

          // Median filter across recent frames to reject single-frame octave glitches
          const sorted = [...this.pitchHistory].sort((a, b) => a - b);
          const medianFreq = sorted[Math.floor(sorted.length / 2)];

          // Smooth minor jitter within the same note; snap immediately on large note jumps
          if (this.smoothedFreq !== null && Math.abs(medianFreq - this.smoothedFreq) / this.smoothedFreq < 0.04) {
            this.smoothedFreq = this.smoothedFreq * 0.65 + medianFreq * 0.35;
          } else {
            this.smoothedFreq = medianFreq;
          }

          this.lastValidPitchTime = now;
          const noteInfo = frequencyToNote(this.smoothedFreq);
          if (noteInfo) {
            noteInfo.clarity = clarity;
            this.onPitchDetected(noteInfo);
          }
        } else if (now - this.lastValidPitchTime > 500) {
          this.pitchHistory = [];
          this.smoothedFreq = null;
          this.onPitchDetected(null);
        }
      } else if (now - this.lastValidPitchTime > 500) {
        this.pitchHistory = [];
        this.smoothedFreq = null;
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
