import React from "react";
import { motion } from "framer-motion";
import { Quote } from "lucide-react";
import { fadeIn, staggerContainer } from "../../utils/animations";

// Static sample content, clearly labelled as such (master prompt §8 F4).
// These are NOT real users — replace with live testimonials when available.
const TESTIMONIALS = [
  {
    quote:
      "The match score told me exactly which of my projects to lead with. I stopped guessing and started interviewing.",
    name: "Sample User",
    role: "Frontend Engineer",
    initials: "SU",
  },
  {
    quote:
      "Posting a role and seeing candidates sorted by fit saved our team hours of screening every week.",
    name: "Sample Recruiter",
    role: "Talent Lead",
    initials: "SR",
  },
  {
    quote:
      "The skill-gap panel gave me a concrete learning plan for the role I actually wanted next.",
    name: "Sample Candidate",
    role: "Product Designer",
    initials: "SC",
  },
];

const Testimonials = () => (
  <section
    aria-labelledby="testimonials-heading"
    className="py-20 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 transition-colors duration-300"
  >
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <motion.div
        variants={fadeIn("up")}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.3 }}
        className="text-center mb-12"
      >
        <span className="inline-flex items-center rounded-full bg-gray-100 dark:bg-gray-800 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Sample testimonials
        </span>
        <h2
          id="testimonials-heading"
          className="mt-4 text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white sm:text-4xl"
        >
          Built for both sides of the hire
        </h2>
        <p className="mt-3 text-lg text-gray-500 dark:text-gray-400">
          Illustrative quotes showing how the workflow is meant to feel.
        </p>
      </motion.div>

      <motion.div
        variants={staggerContainer(0.08)}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.2 }}
        className="grid grid-cols-1 gap-6 md:grid-cols-3"
      >
        {TESTIMONIALS.map((item) => (
          <motion.figure
            key={item.name}
            variants={fadeIn("up")}
            className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 p-6 h-full"
          >
            <Quote size={22} className="text-blue-500 dark:text-blue-400" aria-hidden="true" />
            <blockquote className="mt-3 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
              {item.quote}
            </blockquote>
            <figcaption className="mt-5 flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-violet-600 text-xs font-bold text-white">
                {item.initials}
              </span>
              <span>
                <span className="block text-sm font-semibold text-gray-900 dark:text-white">
                  {item.name}
                </span>
                <span className="block text-xs text-gray-500 dark:text-gray-400">
                  {item.role}
                </span>
              </span>
            </figcaption>
          </motion.figure>
        ))}
      </motion.div>
    </div>
  </section>
);

export default Testimonials;
