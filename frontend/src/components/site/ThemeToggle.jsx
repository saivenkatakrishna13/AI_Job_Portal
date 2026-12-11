import React, { useContext } from "react";
import { motion } from "framer-motion";
import { Sun, Moon } from "lucide-react";
import { ThemeContext } from "../../context/ThemeContext";

/** Animated light/dark toggle. */
const ThemeToggle = ({ className = "" }) => {
  const { theme, toggleTheme } = useContext(ThemeContext);
  const dark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={dark}
      className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--cb-border)] text-[var(--cb-text-muted)] transition-colors hover:text-[var(--cb-brand-500)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)] ${className}`}
    >
      <motion.span
        key={dark ? "moon" : "sun"}
        initial={{ rotate: -90, opacity: 0, scale: 0.6 }}
        animate={{ rotate: 0, opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 22 }}
        className="inline-flex"
      >
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </motion.span>
    </button>
  );
};

export default ThemeToggle;
