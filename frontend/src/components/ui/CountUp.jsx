import React, { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

/** Counts a number up from 0 when it first appears. */
const CountUp = ({ value = 0, duration = 900, className = "" }) => {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);
  const started = useRef(false);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return undefined;
    }
    let frame;
    const start = performance.now();
    started.current = true;
    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduced]);

  return <span className={className}>{display.toLocaleString("en-US")}</span>;
};

export default CountUp;
