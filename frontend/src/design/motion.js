/*
  Shared motion variants (master prompt §8 F1).

  This EXTENDS utils/animations.js — it does not replace it, so every existing
  import of fadeIn / staggerContainer / scaleUp keeps working exactly as before.
  All new variants are short (150–320 ms) and every consumer can pass the
  reduced-motion flag so animation is skipped for users who ask for it.
*/
import { useReducedMotion } from "framer-motion";

export const DURATION = { fast: 0.15, base: 0.2, slow: 0.32 };
export const EASE_OUT = [0.25, 0.25, 0.25, 0.75];

export const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE_OUT } },
};

export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};

export const scaleIn = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: { duration: DURATION.fast, ease: EASE_OUT } },
};

export const slideInRight = {
  hidden: { opacity: 0, x: 24 },
  show: { opacity: 1, x: 0, transition: { duration: DURATION.base, ease: EASE_OUT } },
};

/** Collapse any variant set to a no-op when the user prefers reduced motion. */
export const withReducedMotion = (variants, reduced) => {
  if (!reduced) return variants;
  return {
    hidden: { opacity: 1, x: 0, y: 0, scale: 1 },
    show: { opacity: 1, x: 0, y: 0, scale: 1, transition: { duration: 0 } },
  };
};

/** Convenience hook: returns the variants already reduced when needed. */
export const useMotionVariants = () => {
  const reduced = useReducedMotion();
  return (variants) => withReducedMotion(variants, reduced);
};
