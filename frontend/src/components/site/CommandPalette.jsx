import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Search,
  Home,
  Briefcase,
  LayoutDashboard,
  FileText,
  Bookmark,
  User,
  PlusCircle,
  Sun,
  Moon,
  Command,
  Keyboard,
} from "lucide-react";
import { Context } from "../../main";
import { ThemeContext } from "../../context/ThemeContext";

const SHORTCUTS = [
  ["⌘ / Ctrl + K", "Open the command palette"],
  ["?", "Show this shortcut list"],
  ["Esc", "Close a dialog or the menu"],
  ["Tab / Shift + Tab", "Move between controls"],
  ["↑ / ↓", "Move through palette results"],
  ["Enter", "Run the selected result"],
];

const CommandPalette = () => {
  const navigate = useNavigate();
  const { isAuthorized, user } = useContext(Context);
  const { theme, toggleTheme } = useContext(ThemeContext);
  const reduced = useReducedMotion();

  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const dialogRef = useRef(null);

  const commands = useMemo(() => {
    const base = [
      { id: "home", label: "Go to Home", icon: Home, run: () => navigate("/") },
      { id: "jobs", label: "Browse all jobs", icon: Briefcase, run: () => navigate("/job/getall") },
      {
        id: "theme",
        label: `Switch to ${theme === "dark" ? "light" : "dark"} mode`,
        icon: theme === "dark" ? Sun : Moon,
        run: toggleTheme,
      },
      { id: "help", label: "Keyboard shortcuts", icon: Keyboard, run: () => setHelpOpen(true) },
    ];

    if (isAuthorized) {
      const isEmployer = user?.role === "Employer";
      base.push(
        {
          id: "dashboard",
          label: isEmployer ? "Recruiter dashboard" : "Candidate dashboard",
          icon: LayoutDashboard,
          run: () => navigate(isEmployer ? "/recruiter/dashboard" : "/candidate/dashboard"),
        },
        {
          id: "applications",
          label: isEmployer ? "View applicants" : "My applications",
          icon: FileText,
          run: () => navigate("/applications/me"),
        },
        { id: "profile", label: "My profile", icon: User, run: () => navigate("/profile") }
      );
      if (isEmployer) {
        base.push(
          { id: "post", label: "Post a job", icon: PlusCircle, run: () => navigate("/job/post") },
          { id: "myjobs", label: "My jobs", icon: Briefcase, run: () => navigate("/job/me") }
        );
      } else {
        base.push({ id: "saved", label: "Saved jobs", icon: Bookmark, run: () => navigate("/job/saved") });
      }
    }

    return base;
  }, [isAuthorized, user, theme, navigate, toggleTheme]);

  const trimmed = query.trim();
  const results = useMemo(() => {
    const lower = trimmed.toLowerCase();
    const matches = commands.filter((command) => command.label.toLowerCase().includes(lower));
    if (trimmed) {
      matches.push({
        id: "search",
        label: `Search jobs for “${trimmed}”`,
        icon: Search,
        run: () => navigate(`/job/getall?search=${encodeURIComponent(trimmed)}`),
      });
    }
    return matches;
  }, [commands, trimmed, navigate]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        setQuery("");
        return;
      }
      if (event.key === "?" && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        setHelpOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      const id = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [open]);

  // Keep focus inside the dialog while it is open.
  useEffect(() => {
    if (!open && !helpOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        setHelpOpen(false);
        return;
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll(
          'input, button, a[href], [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, helpOpen]);

  const runCommand = (command) => {
    setOpen(false);
    setHelpOpen(false);
    setQuery("");
    command?.run?.();
  };

  const onInputKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((value) => Math.min(value + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((value) => Math.max(value - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      runCommand(results[active]);
    }
  };

  const dialog = (
    <div className="fixed inset-0 z-[var(--cb-z-palette)] flex items-start justify-center p-4 pt-[12vh]">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        initial={{ opacity: 0, y: -12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.98 }}
        transition={{ duration: reduced ? 0 : 0.18 }}
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface-elevated)] shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[var(--cb-border)] px-4">
          <Search size={18} className="text-[var(--cb-text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search pages, actions or jobs…"
            aria-label="Search commands"
            className="w-full bg-transparent py-4 text-sm text-[var(--cb-text)] outline-none placeholder:text-[var(--cb-text-faint)]"
          />
          <kbd className="hidden rounded border border-[var(--cb-border)] px-1.5 py-0.5 text-[10px] text-[var(--cb-text-muted)] sm:block">
            Esc
          </kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-2" role="listbox" aria-label="Results">
          {results.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-[var(--cb-text-muted)]">
              No results.
            </li>
          ) : (
            results.map((command, index) => {
              const Icon = command.icon;
              return (
                <li key={command.id} role="option" aria-selected={index === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => runCommand(command)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                      index === active
                        ? "bg-[var(--cb-brand-500)]/10 text-[var(--cb-brand-500)]"
                        : "text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]"
                    }`}
                  >
                    <Icon size={17} aria-hidden="true" />
                    {command.label}
                  </button>
                </li>
              );
            })
          )}
        </ul>
        <div className="flex items-center gap-2 border-t border-[var(--cb-border)] px-4 py-2 text-[11px] text-[var(--cb-text-faint)]">
          <Command size={12} /> Tip: press <kbd className="rounded border border-[var(--cb-border)] px-1">?</kbd> for shortcuts
        </div>
      </motion.div>
    </div>
  );

  const helpDialog = (
    <div className="fixed inset-0 z-[var(--cb-z-palette)] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={() => setHelpOpen(false)}
        aria-hidden="true"
      />
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ duration: reduced ? 0 : 0.18 }}
        className="relative w-full max-w-md rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface-elevated)] p-6 shadow-2xl"
      >
        <h2 className="text-lg font-bold text-[var(--cb-text)]">Keyboard shortcuts</h2>
        <dl className="mt-4 space-y-2">
          {SHORTCUTS.map(([key, label]) => (
            <div key={key} className="flex items-center justify-between gap-4 text-sm">
              <dt>
                <kbd className="rounded border border-[var(--cb-border)] bg-[var(--cb-surface-muted)] px-2 py-0.5 text-xs text-[var(--cb-text)]">
                  {key}
                </kbd>
              </dt>
              <dd className="text-[var(--cb-text-muted)]">{label}</dd>
            </div>
          ))}
        </dl>
        <button
          type="button"
          onClick={() => setHelpOpen(false)}
          className="mt-6 w-full rounded-lg bg-[var(--cb-brand-500)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--cb-brand-600)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
        >
          Close
        </button>
      </motion.div>
    </div>
  );

  return createPortal(
    <AnimatePresence>
      {open ? dialog : null}
      {helpOpen ? helpDialog : null}
    </AnimatePresence>,
    document.body
  );
};

export default CommandPalette;
