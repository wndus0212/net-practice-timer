import React from 'react';

interface HardwareVuMeterProps {
  level: number; // 0 to 100
  threshold: number; // 0 to 100
  isDetected: boolean;
  segmentsCount?: number;
}

export const HardwareVuMeter: React.FC<HardwareVuMeterProps> = ({
  level,
  threshold,
  isDetected,
  segmentsCount = 18,
}) => {
  return (
    <div
      className="flex items-center gap-[2px] p-1 rounded border w-full select-none"
      style={{
        backgroundColor: 'var(--bg-card, #1c1e24)',
        borderColor: 'var(--border-color, #2f3946)',
      }}
    >
      {Array.from({ length: segmentsCount }).map((_, i) => {
        const segPercent = ((i + 1) / segmentsCount) * 100;
        const isLit = level >= segPercent;
        const isThresholdMarker =
          Math.abs(threshold - segPercent) < 100 / segmentsCount;

        // Color coding: bottom 60% green, next 25% amber/yellow, top 15% red (peak)
        let litColor = '#22c55e'; // green
        if (i >= segmentsCount * 0.82) {
          litColor = '#ef4444'; // red peak
        } else if (i >= segmentsCount * 0.58) {
          litColor = '#f59e0b'; // amber
        }

        return (
          <div
            key={i}
            className="flex-1 h-3 rounded-[1px] relative transition-all duration-75"
            style={{
              backgroundColor: isLit ? litColor : 'var(--border-color, #2f3946)',
              opacity: isLit ? 1 : 0.45,
              boxShadow: isLit ? `0 0 4px ${litColor}99` : 'none',
            }}
          >
            {isThresholdMarker && (
              <div className="absolute -top-[3px] left-1/2 -translate-x-1/2 w-[2px] h-[3px] bg-rose-500" />
            )}
          </div>
        );
      })}
    </div>
  );
};
