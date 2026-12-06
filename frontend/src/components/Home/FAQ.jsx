import React from "react";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { fadeIn } from "../../utils/animations";

// Native <details> keeps the accordion accessible with zero JavaScript.
const FAQS = [
  {
    q: "How does the AI match score work?",
    a: "Your resume is analysed into structured skills and experience, then compared with each job's required skills and experience level. The score reflects how much of the requirement set you already cover.",
  },
  {
    q: "Do I need to upload a resume to apply?",
    a: "Yes — either upload one on the application form or save a resume to your profile once and every future application attaches it automatically.",
  },
  {
    q: "Is my resume shared with employers?",
    a: "Only with the employer whose job you apply to. It is never published publicly, and your analysis is used to compute matches for you.",
  },
  {
    q: "What happens when a job passes its deadline?",
    a: "The role stops appearing in search results automatically, and its detail page shows the closing date while it is still open.",
  },
  {
    q: "Can employers edit a job after posting?",
    a: "Yes. Employers can update or delete only their own postings; attempting to change another employer's job returns a permission error.",
  },
];

const FAQ = () => (
  <section
    aria-labelledby="faq-heading"
    className="py-20 bg-gray-50 dark:bg-gray-800 border-t border-gray-100 dark:border-gray-700 transition-colors duration-300"
  >
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
      <motion.div
        variants={fadeIn("up")}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.3 }}
        className="text-center mb-10"
      >
        <h2
          id="faq-heading"
          className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white sm:text-4xl"
        >
          Frequently asked questions
        </h2>
        <p className="mt-3 text-lg text-gray-500 dark:text-gray-400">
          The short answers to what people ask most.
        </p>
      </motion.div>

      <div className="space-y-3">
        {FAQS.map((item) => (
          <details
            key={item.q}
            className="group rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-5 py-4"
          >
            <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-gray-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded">
              {item.q}
              <ChevronDown
                size={18}
                className="flex-shrink-0 text-gray-400 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
              {item.a}
            </p>
          </details>
        ))}
      </div>
    </div>
  </section>
);

export default FAQ;
