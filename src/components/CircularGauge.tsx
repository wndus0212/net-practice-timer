import React from 'react';

interface CircularGaugeProps {
  progress: number; // 0 to 1
  size?: number;
  strokeWidth?: number;
  isActive?: boolean;
  children?: React.ReactNode;
  accentColor?: string; // default amber/orange hardware accent
  showTicks?: boolean;
}

export const CircularGauge: React.FC<CircularGaugeProps> = ({
  progress,
  size = 200,
  strokeWidth = 7,
  isActive = false,
  children,
  accentColor = '#f59e0b', // Studio Amber
  showTicks = true,
}) => {
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedProgress = Math.min(1, Math.max(0, progress));
  const strokeDashoffset = circumference - clampedProgress * circumference;
  const center = size / 2;

  // 60 perimeter tick marks
  const tickCount = 48;
  const tickRadius = radius + 9;

  return (
    <div className="relative flex items-center justify-center select-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="overflow-visible">
        {/* Tick Marks */}
        {showTicks &&
          Array.from({ length: tickCount }).map((_, i) => {
            const angle = (i * 360) / tickCount - 90;
            const rad = (angle * Math.PI) / 180;
            const isMajor = i % 4 === 0;
            const tickLength = isMajor ? 6 : 3;
            const x1 = center + (tickRadius - tickLength) * Math.cos(rad);
            const y1 = center + (tickRadius - tickLength) * Math.sin(rad);
            const x2 = center + tickRadius * Math.cos(rad);
            const y2 = center + tickRadius * Math.sin(rad);

            const isPassed = i / tickCount <= clampedProgress;

            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isPassed && isActive ? accentColor : 'var(--border-color, #2f3946)'}
                strokeOpacity={isPassed && isActive ? 1 : isMajor ? 0.9 : 0.45}
                strokeWidth={isMajor ? 1.5 : 1}
                strokeLinecap="round"
                className="transition-colors duration-150"
              />
            );
          })}

        {/* Track Circle */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="var(--border-color, #2f3946)"
          strokeOpacity={0.55}
          strokeWidth={strokeWidth}
        />

        {/* Progress Arc */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={accentColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className="transition-all duration-300 ease-out -rotate-90 origin-center"
          style={{
            filter: isActive ? `drop-shadow(0 0 6px ${accentColor}80)` : 'none',
          }}
        />
      </svg>

      {/* Center Display */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-auto">
        {children}
      </div>
    </div>
  );
};
