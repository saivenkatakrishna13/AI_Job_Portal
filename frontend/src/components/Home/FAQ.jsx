import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";

// Native <details> keeps the accordion accessible with zero JavaScript.
// Every answer describes a feature that exists today.
const FAQS = [
  {
    q: "How does the AI match score work?",
    a: "Your résumé is analysed into skills and experience, then compared with each job's required skills and level. The score is how much of the requirement set you already cover.",
  },
  {
    q: "Do I need a résumé to apply?",
    a: "Yes. Upload one on the application form, or save one to your profile once and every future application attaches it automatically.",
  },
  {
    q: "Is my résumé shared with employers?",
    a: "Only with the employer whose job you apply to. It is never published publicly, and your analysis is used to compute matches for you.",
  },
  {
    q: "What happens when a job passes its deadline?",
    a: "The role stops appearing in search results, and its detail page shows the closing date while it is still open.",
  },
  {
    q: "Can employers edit a job after posting?",
    a: "Yes. Employers can save a draft, preview it, publish it, update it or close it. They can only change their own postings.",
  },
];

const FAQ = () => {
  const reduced = useReducedMotion();

  return (
    <section aria-labelledby="faq-heading" className="border-t border-[var(--cb-border)] bg-[var(--cb-surface-muted)] py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          className="text-center"
        >
          <h2 id="faq-heading" className="text-3xl font-bold tracking-tight text-[var(--cb-text)] sm:text-4xl">
            Frequently asked questions
          </h2>
          <p className="mt-3 text-lg text-[var(--cb-text-muted)]">The short answers to what people ask most.</p>
        </motion.div>

        <div className="mt-10 space-y-3">
          {FAQS.map((item) => (
            <details
              key={item.q}
              className="group rounded-xl border border-[var(--cb-border)] bg-[var(--cb-surface)] px-5 py-4"
            >
              <summary className="flex cursor-pointer items-center justify-between gap-3 rounded text-sm font-semibold text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]">
                {item.q}
                <ChevronDown
                  size={18}
                  className="shrink-0 text-[var(--cb-text-muted)] transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-[var(--cb-text-muted)]">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FAQ;
