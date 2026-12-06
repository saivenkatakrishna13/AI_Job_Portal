import React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

const Sparkline = ({ points = [] }) => {
  if (points.length < 2) return null;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const span = max - min || 1;
  const width = 96;
  const height = 28;
  const path = points
    .map((point, index) => {
      const x = (index / (points.length - 1)) * width;
      const y = height - ((point - min) / span) * height;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={width} height={height} className="overflow-visible" aria-hidden="true">
      <path d={path} fill="none" strokeWidth="2" className="stroke-blue-500 dark:stroke-blue-400" strokeLinecap="round" />
    </svg>
  );
};

/**
 * KPI tile: value, optional trend delta and an inline sparkline (no chart
 * library, so it adds nothing to the charts chunk).
 */
const StatCard = ({
  label,
  value,
  delta,
  deltaLabel = "vs last period",
  icon,
  points,
  className = "",
}) => {
  const positive = typeof delta === "number" ? delta >= 0 : null;
  return (
    <div
      className={`rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 shadow-sm ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</p>
          <p className="mt-1 text-2xl font-extrabold text-gray-900 dark:text-white tabular-nums">
            {value}
          </p>
        </div>
        {icon ? (
          <span className="rounded-xl bg-blue-50 dark:bg-blue-900/30 p-2 text-blue-600 dark:text-blue-300" aria-hidden="true">
            {icon}
          </span>
        ) : null}
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        {typeof delta === "number" ? (
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold ${
              positive ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
            }`}
          >
            {positive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
            {Math.abs(delta)}% {deltaLabel}
          </span>
        ) : (
          <span />
        )}
        <Sparkline points={points} />
      </div>
    </div>
  );
};

export default StatCard;
