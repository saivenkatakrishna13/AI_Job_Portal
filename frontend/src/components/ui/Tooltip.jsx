import React, { useId, useState } from "react";

const SIDES = {
  top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
  bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
  left: "right-full top-1/2 -translate-y-1/2 mr-2",
  right: "left-full top-1/2 -translate-y-1/2 ml-2",
};

/**
 * Dependency-free tooltip: shows on hover AND keyboard focus, hides on Escape.
 * The label is wired with aria-describedby.
 */
const Tooltip = ({ label, children, side = "top", className = "" }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!label) return children;

  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {open ? (
        <span
          id={id}
          role="tooltip"
          className={`absolute z-50 whitespace-nowrap rounded-md bg-gray-900 dark:bg-gray-700 px-2 py-1 text-xs font-medium text-white shadow-lg pointer-events-none ${SIDES[side] || SIDES.top}`}
        >
          {label}
        </span>
      ) : null}
    </span>
  );
};

export default Tooltip;
