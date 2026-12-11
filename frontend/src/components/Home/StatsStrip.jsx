import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { fadeIn } from "../../utils/animations";
import api from "../../utils/api";

// Every number here is read from the public job board on load. There are no
// user, company or hire counts, because the app cannot verify them.
const StatsStrip = () => {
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

  // No verified data means no strip: an empty or failed request must not turn
  // into an invented number.
  if (failed || (stats && stats.openJobs === 0)) return null;

  const items = stats
    ? [
        { value: stats.openJobs, label: "Open jobs", note: "live on the job board" },
        { value: stats.categories, label: "Categories hiring", note: "with at least one open job" },
      ]
    : [];

  return (
    <section
      aria-label="CareerBridge by the numbers"
      className="bg-slate-950 border-y border-slate-800"
    >
      <motion.div
        variants={fadeIn("up")}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.3 }}
        className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10"
      >
        <p className="text-center text-xs font-semibold uppercase tracking-wider text-gray-400">
          Live counts from the public job board
        </p>
        <div className="mt-6 grid grid-cols-2 gap-8">
          {items.length === 0
            ? Array.from({ length: 2 }).map((_, index) => (
                <div key={index} className="text-center" aria-hidden="true">
                  <div className="mx-auto h-9 w-20 rounded bg-slate-800" />
                  <div className="mx-auto mt-2 h-4 w-28 rounded bg-slate-800" />
                </div>
              ))
            : items.map((stat) => (
                <div key={stat.label} className="text-center">
                  <p className="text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
                    {stat.value.toLocaleString("en-US")}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-blue-300">{stat.label}</p>
                  <p className="text-xs text-gray-400">{stat.note}</p>
                </div>
              ))}
        </div>
        <p className="mt-6 text-center text-xs text-gray-400">
          <Link
            to="/job/getall"
            className="underline hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded"
          >
            See the current openings
          </Link>
        </p>
      </motion.div>
    </section>
  );
};

export default StatsStrip;
