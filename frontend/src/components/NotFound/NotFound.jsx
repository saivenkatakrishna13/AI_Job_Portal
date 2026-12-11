import React from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Home, ArrowLeft } from "lucide-react";

// Branded 404 with a broken-bridge illustration.
const NotFound = () => {
  const reduced = useReducedMotion();

  return (
    <section className="relative flex min-h-[70vh] items-center justify-center overflow-hidden bg-[var(--cb-bg)] px-4 py-24">
      <div className="cb-aurora" aria-hidden="true" />
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative mx-auto max-w-lg text-center"
      >
        <svg viewBox="0 0 420 180" className="mx-auto w-full max-w-sm" role="img" aria-label="A broken bridge illustration">
          <defs>
            <linearGradient id="nfGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#4f7cff" />
              <stop offset="100%" stopColor="#8b5cf6" />
            </linearGradient>
          </defs>
          <path d="M40 130 Q 140 60 200 118" fill="none" stroke="url(#nfGradient)" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 10" />
          <path d="M240 118 Q 300 60 380 130" fill="none" stroke="url(#nfGradient)" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 10" />
          <circle cx="40" cy="130" r="6" fill="#4f7cff" />
          <circle cx="380" cy="130" r="6" fill="#8b5cf6" />
          <path d="M196 110 l10 12 l-10 12" fill="none" stroke="var(--cb-danger)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M244 110 l-10 12 l10 12" fill="none" stroke="var(--cb-danger)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>

        <p className="mt-6 text-sm font-semibold uppercase tracking-widest text-[var(--cb-brand-500)]">Error 404</p>
        <h1 className="mt-2 text-4xl font-bold text-[var(--cb-text)]">This bridge is broken</h1>
        <p className="mt-3 text-[var(--cb-text-muted)]">
          The page you asked for does not exist, or it moved. The jobs are still on the other side.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--cb-brand-500)] px-6 py-3 font-semibold text-white hover:bg-[var(--cb-brand-600)]"
          >
            <Home size={17} /> Back to home
          </Link>
          <Link
            to="/job/getall"
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--cb-border)] px-6 py-3 font-semibold text-[var(--cb-text)] hover:border-[var(--cb-brand-500)] hover:text-[var(--cb-brand-500)]"
          >
            <ArrowLeft size={17} /> Browse jobs
          </Link>
        </div>
      </motion.div>
    </section>
  );
};

export default NotFound;
