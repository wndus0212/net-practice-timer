import { useState, useEffect, useRef, useCallback } from 'react';

export interface PomodoroController {
  mode: 'focus' | 'break';
  isRunning: boolean;
  focusDurationMins: number;
  breakDurationMins: number;
  timeLeftSec: number;
  roundsCompleted: number;
  toggle: () => void;
  reset: () => void;
  setPreset: (focus: number, rest: number) => void;
}

export function usePomodoro(
  isPracticing: boolean,
  onlyCountWhenPlaying: boolean = true,
  onSessionComplete?: (type: 'focus' | 'break', durationMins: number) => void
): PomodoroController {
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [focusDurationMins, setFocusDurationMins] = useState<number>(25);
  const [breakDurationMins, setBreakDurationMins] = useState<number>(5);
  const [timeLeftSec, setTimeLeftSec] = useState<number>(25 * 60);
  const [roundsCompleted, setRoundsCompleted] = useState<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const isPracticingRef = useRef<boolean>(isPracticing);
  const lastTickRef = useRef<number>(performance.now());
  const fractionalSecRef = useRef<number>(0);

  useEffect(() => {
    isPracticingRef.current = isPracticing;
  }, [isPracticing]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  const playChime = useCallback(() => {
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880.0, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.6);
    } catch {
      // Ignore audio output errors when no output device is available
    }
  }, []);

  // Delta-time countdown loop with sleep/stall clamp (max 2.0s per tick)
  useEffect(() => {
    if (!isRunning) {
      fractionalSecRef.current = 0;
      return;
    }

    lastTickRef.current = performance.now();

    const interval = setInterval(() => {
      const now = performance.now();
      const deltaSec = Math.min(2.0, Math.max(0, (now - lastTickRef.current) / 1000));
      lastTickRef.current = now;

      if (mode === 'focus' && onlyCountWhenPlaying && !isPracticingRef.current) {
        return;
      }

      fractionalSecRef.current += deltaSec;
      const wholeSecs = Math.floor(fractionalSecRef.current);
      if (wholeSecs > 0) {
        fractionalSecRef.current -= wholeSecs;
        setTimeLeftSec((prev) => Math.max(0, prev - wholeSecs));
      }
    }, 250);

    return () => clearInterval(interval);
  }, [isRunning, mode, onlyCountWhenPlaying]);

  useEffect(() => {
    if (!isRunning || timeLeftSec > 0) return;

    playChime();
    if (mode === 'focus') {
      setMode('break');
      setRoundsCompleted((r) => r + 1);
      setTimeLeftSec(breakDurationMins * 60);
      if (onSessionComplete) onSessionComplete('focus', focusDurationMins);
    } else {
      setMode('focus');
      setTimeLeftSec(focusDurationMins * 60);
      if (onSessionComplete) onSessionComplete('break', breakDurationMins);
    }
  }, [timeLeftSec, isRunning, mode, focusDurationMins, breakDurationMins, onSessionComplete, playChime]);

  const toggle = useCallback(() => {
    setIsRunning((prev) => !prev);
  }, []);

  const reset = useCallback(() => {
    setIsRunning(false);
    setTimeLeftSec(mode === 'focus' ? focusDurationMins * 60 : breakDurationMins * 60);
  }, [mode, focusDurationMins, breakDurationMins]);

  const setPreset = useCallback((focus: number, rest: number) => {
    setFocusDurationMins(focus);
    setBreakDurationMins(rest);
    setMode('focus');
    setIsRunning(false);
    setTimeLeftSec(focus * 60);
  }, []);

  return {
    mode,
    isRunning,
    focusDurationMins,
    breakDurationMins,
    timeLeftSec,
    roundsCompleted,
    toggle,
    reset,
    setPreset,
  };
}
