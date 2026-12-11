import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

/** Thin scroll-progress bar for the landing page. */
const ScrollProgress = () => {
  const [progress, setProgress] = useState(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    const onScroll = () => {
      const height = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(height > 0 ? Math.min(window.scrollY / height, 1) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  if (reduced) return null;

  return (
    <motion.div
      className="cb-scroll-progress"
      style={{ scaleX: progress }}
      aria-hidden="true"
    />
  );
};

export default ScrollProgress;
