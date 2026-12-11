import React, { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { FaFilePdf, FaBrain, FaHandshake, FaPaperPlane } from "react-icons/fa";

const STEPS = [
  {
    icon: FaFilePdf,
    title: "Upload a résumé",
    body: "Add one PDF. No endless forms. It is stored on your profile for every future application.",
    tint: "text-[var(--cb-brand-500)]",
  },
  {
    icon: FaBrain,
    title: "AI reads it",
    body: "Groq extracts your skills and experience level so the match is based on what you can do.",
    tint: "text-[var(--cb-accent-500)]",
  },
  {
    icon: FaHandshake,
    title: "See the match",
    body: "Each job gets a score from your skills and its required skills, with the gaps listed.",
    tint: "text-[var(--cb-success)]",
  },
  {
    icon: FaPaperPlane,
    title: "Apply",
    body: "Apply sends your profile and résumé once. Employers see the AI match score beside it.",
    tint: "text-[var(--cb-warning)]",
  },
];

const HowItWorks = () => {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 70%", "end 40%"],
  });
  const lineLength = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <section
      ref={ref}
      aria-labelledby="how-heading"
      className="relative overflow-hidden border-t border-[var(--cb-border)] bg-[var(--cb-bg)] py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          className="text-center"
        >
          <p className="text-sm font-semibold uppercase tracking-wide text-[var(--cb-brand-500)]">
            The workflow
          </p>
          <h2 id="how-heading" className="mt-2 text-3xl font-bold tracking-tight text-[var(--cb-text)] sm:text-4xl">
            How it works
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-[var(--cb-text-muted)]">
            Four steps from a résumé to a real conversation with an employer.
          </p>
        </motion.div>

        <div className="relative mt-16">
          {/* The line draws itself as the section scrolls. */}
          <svg
            className="pointer-events-none absolute left-0 right-0 top-10 hidden h-2 w-full md:block"
            viewBox="0 0 100 2"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <line x1="0" y1="1" x2="100" y2="1" stroke="var(--cb-border)" strokeWidth="0.5" strokeDasharray="1 1" />
            <motion.line
              x1="0"
              y1="1"
              x2="100"
              y2="1"
              stroke="var(--cb-brand-500)"
              strokeWidth="0.6"
              style={{ pathLength: reduced ? 1 : lineLength }}
            />
          </svg>

          <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.title}
                  initial={reduced ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ delay: index * 0.1, duration: 0.4 }}
                  className="relative text-center"
                >
                  <div className="relative z-10 mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] shadow-sm">
                    <Icon size={30} className={step.tint} aria-hidden="true" />
                  </div>
                  <h3 className="mt-6 text-lg font-bold text-[var(--cb-text)]">
                    {index + 1}. {step.title}
                  </h3>
                  <p className="mt-2 text-sm text-[var(--cb-text-muted)]">{step.body}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default HowItWorks;
