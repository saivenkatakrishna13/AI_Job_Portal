import React from "react";

/**
 * Accessible tabs (ARIA tablist + arrow-key navigation).
 * Controlled: pass `value` and `onChange(id)`.
 */
const Tabs = ({ tabs = [], value, onChange, className = "", size = "md" }) => {
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.id === value));
  const padding = size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm";

  const handleKeyDown = (event) => {
    if (!tabs.length) return;
    const delta =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (activeIndex + delta + tabs.length) % tabs.length;
    onChange?.(tabs[next].id);
  };

  return (
    <div
      role="tablist"
      aria-label="Sections"
      onKeyDown={handleKeyDown}
      className={`inline-flex items-center gap-1 rounded-xl bg-gray-100 dark:bg-gray-800 p-1 ${className}`}
    >
      {tabs.map((tab, index) => {
        const selected = index === activeIndex;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange?.(tab.id)}
            className={`inline-flex items-center gap-2 rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${padding} ${
              selected
                ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm"
                : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
            }`}
          >
            {tab.icon ? <span aria-hidden="true">{tab.icon}</span> : null}
            {tab.label}
            {typeof tab.count === "number" ? (
              <span className="rounded-full bg-blue-100 dark:bg-blue-900/40 px-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
};

export default Tabs;
