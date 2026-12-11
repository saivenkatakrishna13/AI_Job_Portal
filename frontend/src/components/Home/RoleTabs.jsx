import React, { useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Check, ArrowRight } from "lucide-react";

const COPY = {
  candidates: {
    title: "For candidates",
    lead: "Turn one résumé into a clear, ranked shortlist.",
    points: [
      "Upload a PDF résumé and get a score with the skills the AI read.",
      "See a match percentage on each job, with the skills you already cover.",
      "Read the skill gap for a role and the reason for each missing skill.",
      "Save jobs, watch their closing dates and track every application.",
      "Practice interview questions built from the job and your résumé.",
    ],
    cta: { to: "/register", label: "Create a candidate account" },
    secondary: { to: "/job/getall", label: "Browse jobs first" },
  },
  recruiters: {
    title: "For recruiters",
    lead: "Post once and review candidates with AI context.",
    points: [
      "Save a draft, preview it, then publish when it is ready.",
      "Applicants arrive with an AI match score and matching skills.",
      "Move a candidate through Applied, Reviewing, Shortlisted and Interview.",
      "Close a listing when it is filled, and reopen it later.",
      "See real application trends on the recruiter dashboard.",
    ],
    cta: { to: "/register", label: "Create an employer account" },
    secondary: { to: "/job/post", label: "Post a job" },
  },
};

const RoleTabs = () => {
  const [active, setActive] = useState("candidates");
  const reduced = useReducedMotion();
  const copy = COPY[active];

  return (
    <section aria-labelledby="roles-heading" className="border-t border-[var(--cb-border)] bg-[var(--cb-bg)] py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 id="roles-heading" className="text-3xl font-bold tracking-tight text-[var(--cb-text)] sm:text-4xl">
            Two sides, one place
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-lg text-[var(--cb-text-muted)]">
            Pick the side you are on. The workspace changes with your role.
          </p>
        </div>

        <div className="mx-auto mt-8 flex w-full max-w-md rounded-xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-1" role="tablist" aria-label="Choose your role">
          {[
            ["candidates", "For candidates"],
            ["recruiters", "For recruiters"],
          ].map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={active === id}
              onClick={() => setActive(id)}
              className={`relative flex-1 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)] ${
                active === id ? "text-white" : "text-[var(--cb-text-muted)] hover:text-[var(--cb-text)]"
              }`}
            >
              {active === id && (
                <motion.span
                  layoutId="role-tab-pill"
                  className="absolute inset-0 rounded-lg bg-[var(--cb-brand-500)]"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          ))}
        </div>

        <motion.div
          key={active}
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mx-auto mt-10 grid max-w-4xl gap-8 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-6 sm:p-10 md:grid-cols-2"
        >
          <div>
            <h3 className="text-2xl font-bold text-[var(--cb-text)]">{copy.title}</h3>
            <p className="mt-2 text-[var(--cb-text-muted)]">{copy.lead}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to={copy.cta.to}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--cb-brand-500)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--cb-brand-600)]"
              >
                {copy.cta.label} <ArrowRight size={16} />
              </Link>
              <Link
                to={copy.secondary.to}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--cb-border)] px-5 py-2.5 text-sm font-semibold text-[var(--cb-text)] hover:border-[var(--cb-brand-500)] hover:text-[var(--cb-brand-500)]"
              >
                {copy.secondary.label}
              </Link>
            </div>
          </div>
          <ul className="space-y-3">
            {copy.points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-sm text-[var(--cb-text)]">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--cb-success)]/15 text-[var(--cb-success)]">
                  <Check size={13} />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </motion.div>
      </div>
    </section>
  );
};

export default RoleTabs;
