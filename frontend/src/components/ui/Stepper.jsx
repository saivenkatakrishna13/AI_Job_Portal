import React from "react";
import { Check } from "lucide-react";

/**
 * Progress stepper. `steps` is an array of { id, label }.
 * Purely presentational: the caller owns the current step.
 */
const Stepper = ({ steps = [], current = 0, orientation = "horizontal" }) => {
  if (!steps.length) return null;
  const isVertical = orientation === "vertical";

  return (
    <ol
      className={`flex ${isVertical ? "flex-col gap-4" : "items-center gap-2 sm:gap-4"}`}
      aria-label="Progress"
    >
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={step.id || step.label} className={`flex ${isVertical ? "items-start gap-3" : "items-center gap-2 flex-1"}`}>
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                done
                  ? "bg-green-600 text-white"
                  : active
                    ? "bg-blue-600 text-white ring-4 ring-blue-100 dark:ring-blue-900/40"
                    : "bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
              }`}
              aria-current={active ? "step" : undefined}
            >
              {done ? <Check size={16} /> : index + 1}
            </span>
            <span
              className={`text-sm font-medium ${
                active
                  ? "text-gray-900 dark:text-white"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              {step.label}
            </span>
            {!isVertical && index < steps.length - 1 ? (
              <span
                className={`hidden sm:block h-0.5 flex-1 rounded ${
                  done ? "bg-green-500" : "bg-gray-200 dark:bg-gray-700"
                }`}
                aria-hidden="true"
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
};

export default Stepper;
