import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../utils/api";
import { CalendarClock, Video, Phone, MapPin, ChevronRight } from "lucide-react";
import { formatLocal, countdownLabel, durationLabel } from "./interviewTime";

const MODE_ICON = { "Video call": Video, "Phone call": Phone, "On-site": MapPin };

/**
 * The next interviews for one account. Shared by both dashboards so the two
 * sides always read the same record.
 */
const UpcomingInterviews = ({ role, limit = 3, className = "" }) => {
  const [state, setState] = useState("loading"); // loading | ready | error
  const [interviews, setInterviews] = useState([]);
  const [error, setError] = useState("");

  const load = async () => {
    setState("loading");
    setError("");
    try {
      const response = await api.get("/interview/mine");
      const now = Date.now();
      const upcoming = (response.data.interviews || [])
        .filter((item) => item.status !== "Cancelled" && new Date(item.scheduledAt).getTime() > now)
        .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
        .slice(0, limit);
      setInterviews(upcoming);
      setState("ready");
    } catch (err) {
      setState("error");
      setError(err.response?.data?.message || "Interviews could not be loaded.");
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state === "loading") {
    return (
      <div className={`rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-5 ${className}`}>
        <p className="text-sm text-[var(--cb-text-muted)]">Loading interviews…</p>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div role="alert" className={`rounded-2xl border border-red-300 bg-[var(--cb-surface)] p-5 dark:border-red-800 ${className}`}>
        <p className="text-sm font-semibold text-red-700 dark:text-red-400">Could not load interviews</p>
        <p className="mt-1 text-xs text-[var(--cb-text-muted)]">{error}</p>
        <button
          type="button"
          onClick={load}
          className="mt-3 rounded-lg border border-[var(--cb-border)] px-3 py-1.5 text-xs font-semibold text-[var(--cb-text)]"
        >
          Try again
        </button>
      </div>
    );
  }

  if (interviews.length === 0) return null;

  return (
    <section
      aria-label="Upcoming interviews"
      className={`rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-[var(--cb-text)]">
          <CalendarClock size={17} className="text-[var(--cb-brand-500)]" aria-hidden="true" />
          Upcoming interviews
        </h2>
        <Link to="/applications/me" className="text-xs font-semibold text-[var(--cb-brand-500)] hover:underline">
          All applications
        </Link>
      </div>
      <ul className="mt-3 divide-y divide-[var(--cb-border)]">
        {interviews.map((interview) => {
          const ModeIcon = MODE_ICON[interview.mode] || Video;
          return (
            <li key={interview._id} className="py-3 first:pt-0 last:pb-0">
              <Link
                to={`/applications/me?application=${interview.application?._id || interview.application}`}
                className="group flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--cb-text)] group-hover:text-[var(--cb-brand-500)]">
                    {role === "employer"
                      ? interview.candidateName || "Candidate"
                      : interview.jobTitle || "Interview"}
                  </p>
                  <p className="text-xs text-[var(--cb-text-muted)]">
                    {role === "employer" ? interview.jobTitle : interview.companyName || ""}
                    {" · "}
                    {formatLocal(interview.scheduledAt)} · {durationLabel(interview.durationMinutes)}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--cb-text-faint)]">
                    <ModeIcon size={12} aria-hidden="true" /> {interview.mode} ·{" "}
                    {interview.status === "Confirmed" ? "confirmed" : "waiting for the candidate"}
                    {countdownLabel(interview.scheduledAt) ? ` · ${countdownLabel(interview.scheduledAt)}` : ""}
                  </p>
                </div>
                <ChevronRight size={15} className="shrink-0 text-[var(--cb-text-faint)]" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default UpcomingInterviews;
