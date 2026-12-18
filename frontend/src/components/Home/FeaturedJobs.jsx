import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Context } from "../../main";
import { motion, useReducedMotion } from "framer-motion";
import api from "../../utils/api";
import Skeleton from "../ui/Skeleton";
import EmptyState from "../ui/EmptyState";
import { MapPin, CalendarDays, ArrowRight, RefreshCw } from "lucide-react";

import { formatSalary } from "../../utils/format";

// The same formatter as search, details and the employer views. A legacy job
// with no currency is labelled as such instead of being shown in rupees.
export const salaryLabel = (job) => formatSalary(job);

const postedLabel = (iso) => {
  if (!iso) return "";
  const days = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
  if (days === 0) return "Posted today";
  if (days === 1) return "Posted yesterday";
  if (days < 30) return `Posted ${days} days ago`;
  return `Posted on ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
};

const JobCard = ({ job }) => (
  <article
    onMouseMove={(event) => {
      const rect = event.currentTarget.getBoundingClientRect();
      event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
    }}
    className="cb-spotlight flex h-full flex-col rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-6 hover:border-[var(--cb-brand-500)]/50"
  >
    <div className="mb-3 flex items-start justify-between gap-3">
      <h3 className="text-lg font-bold leading-snug text-[var(--cb-text)]">{job.title}</h3>
      <span className="shrink-0 rounded-full bg-[var(--cb-brand-500)]/10 px-2.5 py-0.5 text-xs font-semibold text-[var(--cb-brand-500)]">
        {job.jobType}
      </span>
    </div>
    <p className="mb-3 flex items-center gap-1.5 text-sm text-[var(--cb-text-muted)]">
      <MapPin size={14} aria-hidden="true" />
      {[job.city, job.country].filter(Boolean).join(", ")} · {job.category}
    </p>
    <p className="mb-4 text-sm font-semibold text-[var(--cb-text)]">{salaryLabel(job)}</p>
    <div className="mt-auto flex items-center justify-between text-sm">
      <span className="flex items-center gap-1.5 text-[var(--cb-text-faint)]">
        <CalendarDays size={14} aria-hidden="true" />
        {postedLabel(job.jobPostedOn)}
      </span>
      <Link
        to={`/job/${job._id}`}
        className="inline-flex items-center gap-1 rounded font-semibold text-[var(--cb-brand-500)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
      >
        View <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </div>
  </article>
);

const FeaturedJobs = () => {
  const { isAuthorized, user } = useContext(Context);
  const reduced = useReducedMotion();
  const isEmployer = isAuthorized && user?.role === "Employer";
  const isCandidate = isAuthorized && user?.role === "Job Seeker";
  const hasResume = Boolean(user?.resume?.url);
  const [jobs, setJobs] = useState([]);
  const [state, setState] = useState("loading");

  const load = async () => {
    setState("loading");
    try {
      const { data } = await api.get("/job/getall?limit=6");
      setJobs(data.jobs || []);
      setState("ready");
    } catch {
      setState("error");
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <section id="latest-jobs" tabIndex={-1} aria-labelledby="featured-jobs-heading" className="border-t border-[var(--cb-border)] bg-[var(--cb-surface)] py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          className="text-center"
        >
          <h2 id="featured-jobs-heading" className="text-3xl font-bold tracking-tight text-[var(--cb-text)] sm:text-4xl">
            Latest jobs
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-[var(--cb-text-muted)]">
            Explore recent openings from employers on CareerBridge.
          </p>
        </motion.div>

        {state === "loading" && (
          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-4 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-6">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-1/3" />
              </div>
            ))}
          </div>
        )}

        {state === "error" && (
          <div className="mx-auto mt-12 max-w-xl">
            <EmptyState
              title="We couldn't load jobs right now"
              description="Something went wrong while fetching the latest openings. Please try again in a moment."
              action={
                <button
                  onClick={load}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 font-medium text-white hover:bg-[var(--cb-brand-600)]"
                >
                  <RefreshCw size={16} aria-hidden="true" /> Try again
                </button>
              }
            />
          </div>
        )}

        {state === "ready" && jobs.length === 0 && (
          <div className="mx-auto mt-12 max-w-xl">
            <EmptyState
              title="No jobs posted yet"
              description="Be the first — employers can post a job in minutes and start receiving AI-scored applicants."
              action={
                <Link
                  to={isEmployer ? "/job/post" : "/login"}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 font-medium text-white hover:bg-[var(--cb-brand-600)]"
                >
                  {isEmployer ? "Post the first job" : "Sign in to post the first job"}
                </Link>
              }
            />
          </div>
        )}

        {state === "ready" && jobs.length > 0 && (
          <>
            <div className={`mt-8 grid gap-6 ${jobs.length === 1 ? "mx-auto max-w-2xl" : jobs.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
              {jobs.map((job, index) => (
                <motion.div
                  key={job._id}
                  initial={reduced ? false : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ delay: index * 0.05, duration: 0.35 }}
                  className="h-full"
                >
                  <JobCard job={job} />
                </motion.div>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Link
                to="/job/getall"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--cb-border)] px-6 py-3 font-semibold text-[var(--cb-text)] hover:border-[var(--cb-brand-500)] hover:text-[var(--cb-brand-500)]"
              >
                Browse all jobs <ArrowRight size={18} aria-hidden="true" />
              </Link>
              {isEmployer ? (
                <Link to="/job/post" className="inline-flex items-center gap-2 rounded-xl bg-[var(--cb-brand-500)] px-6 py-3 font-semibold text-white hover:bg-[var(--cb-brand-600)]">
                  Post a job
                </Link>
              ) : isCandidate ? (
                <Link to={hasResume ? "/applications/me" : "/candidate/dashboard"} className="inline-flex items-center gap-2 rounded-xl bg-[var(--cb-brand-500)] px-6 py-3 font-semibold text-white hover:bg-[var(--cb-brand-600)]">
                  {hasResume ? "My applications" : "Upload a résumé"}
                </Link>
              ) : (
                <Link to="/login" className="inline-flex items-center gap-2 rounded-xl bg-[var(--cb-brand-500)] px-6 py-3 font-semibold text-white hover:bg-[var(--cb-brand-600)]">
                  Sign in to apply
                </Link>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
};

export default FeaturedJobs;
