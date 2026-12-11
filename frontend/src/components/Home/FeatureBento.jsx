import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  FileSearch,
  Target,
  Sparkles,
  MessagesSquare,
  Bookmark,
  KanbanSquare,
} from "lucide-react";

// Each cell describes a feature that already exists in the product. No counts
// or claims that the app cannot verify.
const FEATURES = [
  {
    icon: FileSearch,
    title: "Résumé score",
    body: "One PDF gives you a score and the skill list the AI reads from it.",
    size: "sm:col-span-2",
  },
  {
    icon: Target,
    title: "Match for every job",
    body: "See how much of a role you already cover before you apply.",
    size: "",
  },
  {
    icon: Sparkles,
    title: "Skill gap",
    body: "The exact skills to learn for the role you want, with a reason for each.",
    size: "",
  },
  {
    icon: MessagesSquare,
    title: "Interview practice",
    body: "Practice questions built from the job and your own résumé.",
    size: "sm:col-span-2",
  },
  {
    icon: Bookmark,
    title: "Saved jobs",
    body: "Keep roles and their closing dates in one list, across sessions.",
    size: "sm:col-span-2",
  },
  {
    icon: KanbanSquare,
    title: "Application tracking",
    body: "Follow every application from applied to decision, with a status history.",
    size: "sm:col-span-2",
  },
];

const FeatureBento = () => {
  const reduced = useReducedMotion();

  return (
    <section
      aria-labelledby="features-heading"
      className="border-t border-[var(--cb-border)] bg-[var(--cb-surface-muted)] py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          className="max-w-2xl"
        >
          <p className="text-sm font-semibold uppercase tracking-wide text-[var(--cb-accent-500)]">
            Built into the product
          </p>
          <h2 id="features-heading" className="mt-2 text-3xl font-bold tracking-tight text-[var(--cb-text)] sm:text-4xl">
            Everything on both sides of the bridge
          </h2>
          <p className="mt-4 text-lg text-[var(--cb-text-muted)]">
            The same account holds your résumé, your matches and the status of
            every application.
          </p>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-4">
          {FEATURES.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <motion.div
                key={feature.title}
                initial={reduced ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: index * 0.05, duration: 0.35 }}
                className={`cb-spotlight cb-gradient-border rounded-2xl p-6 ${feature.size}`}
                onMouseMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
                  event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
                }}
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--cb-brand-500)]/10 text-[var(--cb-brand-500)]">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-bold text-[var(--cb-text)]">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--cb-text-muted)]">{feature.body}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default FeatureBento;
