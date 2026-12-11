import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import api from "../../utils/api";

// Every number here is read from the public job board on load. There are no
// user, company or hire counts, because the app cannot verify them.
const StatsStrip = () => {
  const reduced = useReducedMotion();
  const [stats, setStats] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/job/getall?limit=1000")
      .then((res) => {
        if (cancelled) return;
        const jobs = res.data.jobs || [];
        const categories = new Set(jobs.map((job) => job.category).filter(Boolean));
        setStats({ openJobs: jobs.length, categories: categories.size });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed || (stats && stats.openJobs === 0)) return null;

  const items = stats
    ? [
        { value: stats.openJobs, label: "Open jobs", note: "live on the job board" },
        { value: stats.categories, label: "Categories hiring", note: "with at least one open job" },
      ]
    : [];

  return (
    <section aria-label="CareerBridge by the numbers" className="border-b border-[var(--cb-border)] bg-[var(--cb-surface-muted)]">
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8"
      >
        <p className="text-center text-xs font-semibold uppercase tracking-wider text-[var(--cb-text-muted)]">
          Live counts from the public job board
        </p>
        <div className="mt-6 grid grid-cols-2 gap-8">
          {items.length === 0
            ? Array.from({ length: 2 }).map((_, index) => (
                <div key={index} className="text-center" aria-hidden="true">
                  <div className="mx-auto h-9 w-20 rounded bg-[var(--cb-border)]" />
                  <div className="mx-auto mt-2 h-4 w-28 rounded bg-[var(--cb-border)]" />
                </div>
              ))
            : items.map((stat) => (
                <div key={stat.label} className="text-center">
                  <p className="text-3xl font-bold tabular-nums text-[var(--cb-text)] sm:text-4xl">
                    {stat.value.toLocaleString("en-US")}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--cb-brand-500)]">{stat.label}</p>
                  <p className="text-xs text-[var(--cb-text-muted)]">{stat.note}</p>
                </div>
              ))}
        </div>
        <p className="mt-6 text-center text-xs text-[var(--cb-text-muted)]">
          <Link to="/job/getall" className="rounded underline hover:text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]">
            See the current openings
          </Link>
        </p>
      </motion.div>
    </section>
  );
};

export default StatsStrip;
