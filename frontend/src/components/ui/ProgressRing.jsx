import React from "react";

const TONES = {
  high: "stroke-green-500",
  mid: "stroke-amber-500",
  low: "stroke-red-500",
  brand: "stroke-blue-600 dark:stroke-blue-400",
};

const toneFor = (value) => {
  if (value >= 75) return "high";
  if (value >= 40) return "mid";
  return "low";
};

/**
 * SVG match-score ring. Inherits no global state and needs no dependency.
 * `value` is clamped to 0–100.
 */
const ProgressRing = ({
  value = 0,
  size = 96,
  strokeWidth = 8,
  label,
  tone,
  showValue = true,
  className = "",
}) => {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const strokeClass = TONES[tone || toneFor(clamped)] || TONES.brand;

  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ? `${label}: ${clamped}%` : `${clamped}%`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          className="fill-none stroke-gray-200 dark:stroke-gray-700"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`fill-none transition-[stroke-dashoffset] duration-700 ${strokeClass}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {showValue ? (
          <span className="text-lg font-extrabold text-gray-900 dark:text-white tabular-nums">
            {Math.round(clamped)}%
          </span>
        ) : null}
        {label ? (
          <span className="text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {label}
          </span>
        ) : null}
      </div>
    </div>
  );
};

export default ProgressRing;
