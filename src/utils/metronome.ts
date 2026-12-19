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

  private onBeatCallback?: (beat: number, totalBeats: number, denominator: number) => void;

  constructor() {
    this.bpm = 100;
    this.numerator = 4;
    this.denominator = 4;
  }

  private initAudio() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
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

  private nextNote() {
    // 1 beat interval based on current BPM (BPM applies to the specified denominator note)
    const secondsPerBeat = 60.0 / this.bpm;
    this.nextNoteTime += secondsPerBeat;
    this.currentBeat = (this.currentBeat + 1) % this.numerator;
  }

  private scheduleNote(beatNumber: number, time: number) {
    if (!this.audioCtx) return;

    const osc = this.audioCtx.createOscillator();
    const gainNode = this.audioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(this.audioCtx.destination);

    // Accent logic:
    // Beat 0 is primary accent (Downbeat)
    // In compound meters (like 6/8, 9/8, 12/8), secondary accent on sub-beats
    const isPrimaryAccent = beatNumber === 0;
    const isSecondaryAccent =
      (this.numerator === 6 && beatNumber === 3) ||
      (this.numerator === 9 && (beatNumber === 3 || beatNumber === 6)) ||
      (this.numerator === 12 && (beatNumber === 3 || beatNumber === 6 || beatNumber === 9));

    if (isPrimaryAccent) {
      osc.frequency.value = 1400; // High crisp click
      gainNode.gain.setValueAtTime(0.9, time);
      gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    } else if (isSecondaryAccent) {
      osc.frequency.value = 1050; // Mid accent click
      gainNode.gain.setValueAtTime(0.7, time);
      gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
    } else {
      osc.frequency.value = 800; // Standard click
      gainNode.gain.setValueAtTime(0.5, time);
      gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.03);
    }

    osc.start(time);
    osc.stop(time + 0.05);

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
    this.initAudio();
    if (this.audioCtx?.state === 'suspended') {
      this.audioCtx.resume();
    }

    this.isRunning = true;
    this.currentBeat = 0;
    this.nextNoteTime = (this.audioCtx?.currentTime || 0) + 0.05;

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
