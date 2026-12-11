import React from "react";
import { Link } from "react-router-dom";
import { Clock } from "lucide-react";
import { useRecentlyViewed } from "../../hooks/useRecentlyViewed";

/** Compact strip of recently viewed jobs (localStorage). Hidden when empty. */
const RecentlyViewed = () => {
  const { items } = useRecentlyViewed();
  if (!items.length) return null;

  return (
    <section aria-labelledby="recent-heading" className="border-t border-[var(--cb-border)] bg-[var(--cb-bg)] py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <h2 id="recent-heading" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-[var(--cb-text-muted)]">
          <Clock size={15} aria-hidden="true" /> Recently viewed
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {items.map((job) => (
            <Link
              key={job._id}
              to={`/job/${job._id}`}
              className="rounded-full border border-[var(--cb-border)] bg-[var(--cb-surface)] px-4 py-2 text-sm text-[var(--cb-text)] transition-colors hover:border-[var(--cb-brand-500)] hover:text-[var(--cb-brand-500)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
            >
              {job.title}
              {job.location ? <span className="text-[var(--cb-text-faint)]"> · {job.location}</span> : null}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};

export default RecentlyViewed;
