import React, { useEffect, useRef, useState } from "react";

/**
 * Click-to-open dropdown with outside-click + Escape handling.
 * `trigger` may be a node or a render function receiving { open, toggle }.
 */
const Dropdown = ({ trigger, children, align = "right", className = "" }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const toggle = () => setOpen((value) => !value);

  return (
    <div ref={ref} className={`relative ${className}`}>
      {typeof trigger === "function" ? trigger({ open, toggle }) : (
        <button type="button" onClick={toggle} aria-expanded={open} aria-haspopup="menu">
          {trigger}
        </button>
      )}
      {open ? (
        <div
          role="menu"
          className={`absolute z-50 mt-2 min-w-[12rem] overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl ${
            align === "left" ? "left-0" : "right-0"
          }`}
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
};

export default Dropdown;
