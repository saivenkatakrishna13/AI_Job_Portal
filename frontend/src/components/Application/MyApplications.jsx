import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Context } from "../../main";
import api from "../../utils/api";
import toast from "react-hot-toast";
import { useSearchParams, Link } from "react-router-dom";
import ResumeModal from "./ResumeModal";
import { FaFilePdf, FaEye, FaRobot, FaChevronDown } from "react-icons/fa";
import { Search, Inbox, AlertTriangle } from "lucide-react";
import Modal from "../ui/Modal";
import { motion } from "framer-motion";
import { fadeIn, staggerContainer } from "../../utils/animations";
import {
  STAGES,
  stageLabel,
  stageTone,
  nextStages,
  formatDate,
  formatDateTime,
} from "../../utils/format";
import { MatchBadge } from "../ui/MatchMeter";
import InterviewCard from "../Interview/InterviewCard";
import ScheduleInterview from "../Interview/ScheduleInterview";
import { formatLocal as formatInterviewTime } from "../Interview/interviewTime";
import { CalendarClock } from "lucide-react";

const TONE_CLASS = {
  success: "border-emerald-300/60 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  danger: "border-red-300/60 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300",
  neutral: "border-gray-300 bg-gray-100 text-gray-700 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300",
  brand: "border-indigo-300/60 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300",
  accent: "border-purple-300/60 bg-purple-50 text-purple-800 dark:border-purple-800 dark:bg-purple-900/30 dark:text-purple-300",
  warning: "border-amber-300/60 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  info: "border-blue-300/60 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
};

export const StageBadge = ({ status }) => (
  <span
    className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONE_CLASS[stageTone(status)]}`}
  >
    {stageLabel(status)}
  </span>
);

const MyApplications = () => {
  const { user, authLoading } = useContext(Context);
  const [applications, setApplications] = useState([]);
  const [state, setState] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [resumeModal, setResumeModal] = useState({ open: false, url: "", label: "" });
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [jobFilter, setJobFilter] = useState("all");
  const [expanded, setExpanded] = useState(null);
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [pendingStatus, setPendingStatus] = useState(null);
  // Employer schedule form: first proposal or a new time on an existing one.
  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [searchParams] = useSearchParams();
  const targetJobId = searchParams.get("jobId");
  const targetApplicationId = searchParams.get("application");
  const isEmployer = user?.role === "Employer";

  const load = useCallback(async () => {
    setState("loading");
    setLoadError("");
    try {
      const res = await api.get(
        isEmployer ? "/application/employer/getall" : "/application/jobseeker/getall"
      );
      const list = res.data.applications || [];
      setApplications(
        targetJobId
          ? list.filter((app) => {
              const id = typeof app.jobId === "object" ? app.jobId?._id : app.jobId;
              return id === targetJobId;
            })
          : list
      );
      setState("ready");
    } catch (error) {
      setApplications([]);
      setState("error");
      setLoadError(error.response?.data?.message || "Failed to load applications.");
    }
  }, [isEmployer, targetJobId]);

  useEffect(() => {
    if (authLoading || !user?.role) return;
    load();
  }, [authLoading, user, load, reloadKey]);

  // A notification for one application opens that exact row, not the whole list.
  useEffect(() => {
    if (!targetApplicationId) return;
    setExpanded(targetApplicationId);
  }, [targetApplicationId]);

  const refresh = () => setReloadKey((key) => key + 1);

  // ---- Candidate: withdraw -------------------------------------------------
  // Withdrawal keeps the record. It is a status change with a history entry,
  // never a delete.
  const confirmWithdraw = async () => {
    if (!withdrawTarget || withdrawing) return;
    setWithdrawing(true);
    try {
      const res = await api.post(`/application/withdraw/${withdrawTarget._id}`, {
        expectedStatus: withdrawTarget.status || "Applied",
      });
      setApplications((prev) =>
        prev.map((app) => (app._id === withdrawTarget._id ? res.data.application : app))
      );
      toast.success(res.data.message || "Application withdrawn.");
      setWithdrawTarget(null);
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not withdraw the application.");
      // The last confirmed state stays visible.
      setReloadKey((key) => key + 1);
    } finally {
      setWithdrawing(false);
    }
  };

  // ---- Employer: change stage ---------------------------------------------
  const updateStatus = async (application, status) => {
    if (pendingStatus) return;
    setPendingStatus(application._id);
    try {
      const res = await api.put(`/application/status/${application._id}`, {
        status,
        expectedStatus: application.status || "Applied",
        expectedVersion: application.statusVersion,
      });
      setApplications((prev) =>
        prev.map((app) => (app._id === application._id ? res.data.application : app))
      );
      toast.success(res.data.message || "Application status updated.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not change the stage.");
      setReloadKey((key) => key + 1);
    } finally {
      setPendingStatus(null);
    }
  };

  // ---- Filtering -----------------------------------------------------------
  const jobs = useMemo(() => {
    const map = new Map();
    for (const app of applications) {
      const id = typeof app.jobId === "object" ? app.jobId?._id : app.jobId;
      const title = app.jobId?.title || app.jobTitle;
      if (id && title) map.set(id, title);
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [applications]);

  // Counts are scoped to the visible list, and Withdrawn never counts as active.
  const counts = useMemo(() => {
    const result = { All: applications.length, Active: 0 };
    for (const stage of [...STAGES, "Rejected", "Withdrawn"]) result[stage] = 0;
    for (const app of applications) {
      const status = app.status || "Applied";
      result[status] = (result[status] || 0) + 1;
      if (!["Rejected", "Withdrawn"].includes(status)) result.Active += 1;
    }
    return result;
  }, [applications]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return applications.filter((app) => {
      const status = app.status || "Applied";
      if (statusFilter === "Active" && ["Rejected", "Withdrawn"].includes(status)) return false;
      if (statusFilter !== "All" && statusFilter !== "Active" && status !== statusFilter) return false;
      if (jobFilter !== "all") {
        const id = typeof app.jobId === "object" ? app.jobId?._id : app.jobId;
        if (id !== jobFilter) return false;
      }
      if (needle && !`${app.name || ""} ${app.email || ""}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [applications, statusFilter, jobFilter, search]);

  const openResume = async (application) => {
    try {
      const res = await api.get(`/application/${application._id}/resume`);
      const url = res.data.resume?.url;
      if (!url) {
        toast.error("This application has no résumé file.");
        return;
      }
      if (url.toLowerCase().endsWith(".pdf")) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        setResumeModal({ open: true, url, label: `${application.name}'s résumé` });
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not open the résumé.");
    }
  };

  const hasActiveFilters = statusFilter !== "All" || jobFilter !== "all" || search.trim() !== "";
  const employerDetail = isEmployer
    ? applications.find((application) => application._id === expanded) || null
    : null;

  return (
    <section className="min-h-screen bg-[var(--cb-bg)] py-12 px-4 sm:px-6 lg:px-8 mt-16 transition-colors duration-300">
      <div className="max-w-6xl mx-auto">
        <motion.header variants={fadeIn("up")} initial="hidden" animate="show" className="mb-8">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--cb-text)] sm:text-4xl">
            {isEmployer ? "Applicants" : "My applications"}
          </h1>
          <p className="mt-2 text-[var(--cb-text-muted)]">
            {isEmployer
              ? "Review every applicant, newest first. Open one to read the evidence before you change its stage."
              : "Every stage change is recorded. Withdrawing keeps the record instead of deleting it."}
          </p>
        </motion.header>

        {state === "loading" && (
          <div className="flex h-48 items-center justify-center" role="status" aria-label="Loading applications">
            <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-[var(--cb-brand-500)]" />
          </div>
        )}

        {state === "error" && (
          <div role="alert" className="rounded-2xl border border-red-300 bg-[var(--cb-surface)] p-8 text-center dark:border-red-800">
            <AlertTriangle className="mx-auto mb-2 h-8 w-8 text-red-500" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-red-700 dark:text-red-400">Could not load applications</h2>
            <p className="mt-1 text-sm text-[var(--cb-text-muted)]">{loadError}</p>
            <button
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-5 rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)]"
            >
              Try again
            </button>
          </div>
        )}

        {state === "ready" && applications.length === 0 && (
          <div className="rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-10 text-center">
            <Inbox className="mx-auto mb-3 h-10 w-10 text-[var(--cb-text-faint)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[var(--cb-text)]">
              {isEmployer ? "No applicants yet" : "No applications yet"}
            </h2>
            <p className="mt-1 text-sm text-[var(--cb-text-muted)]">
              {isEmployer
                ? targetJobId
                  ? "No candidate has applied to this job yet."
                  : "Publish a job and candidates will appear here."
                : "Browse open roles and apply. Your applications appear here with every recorded update."}
            </p>
            {isEmployer ? (
              !targetJobId && (
                <Link to="/job/post" className="mt-5 inline-flex rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)]">
                  Post a job
                </Link>
              )
            ) : (
              <Link to="/job/getall" className="mt-5 inline-flex rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)]">
                Browse jobs
              </Link>
            )}
          </div>
        )}

        {state === "ready" && applications.length > 0 && (
          <>
            <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by stage">
                {["All", "Active", ...STAGES, "Rejected", "Withdrawn"].map((stage) => {
                  const count = counts[stage] ?? 0;
                  if (stage !== "All" && stage !== "Active" && count === 0) return null;
                  return (
                    <button
                      key={stage}
                      onClick={() => setStatusFilter(stage)}
                      aria-pressed={statusFilter === stage}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)] ${
                        statusFilter === stage
                          ? "border-[var(--cb-brand-500)] bg-[var(--cb-brand-500)] text-white"
                          : "border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-text-muted)] hover:text-[var(--cb-text)]"
                      }`}
                    >
                      {stage} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                {isEmployer && jobs.length > 0 && (
                  <>
                    <label htmlFor="applicant-job-filter" className="sr-only">Filter by job</label>
                    <select
                      id="applicant-job-filter"
                      value={jobFilter}
                      onChange={(event) => setJobFilter(event.target.value)}
                      className="rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-sm text-[var(--cb-text)]"
                    >
                      <option value="all">All jobs</option>
                      {jobs.map((job) => (
                        <option key={job.id} value={job.id}>{job.title}</option>
                      ))}
                    </select>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cb-text-faint)]" aria-hidden="true" />
                      <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search name or email"
                        aria-label="Search applicants by name or email"
                        className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] py-2 pl-9 pr-3 text-sm text-[var(--cb-text)] sm:w-56"
                      />
                    </div>
                  </>
                )}
                {hasActiveFilters && (
                  <button
                    onClick={() => {
                      setStatusFilter("All");
                      setJobFilter("all");
                      setSearch("");
                    }}
                    className="text-xs font-semibold text-[var(--cb-text-muted)] underline hover:text-[var(--cb-text)]"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-8 text-center">
                <p className="font-medium text-[var(--cb-text)]">No application matches these filters</p>
                <p className="mt-1 text-sm text-[var(--cb-text-muted)]">Remove a filter to see the rest.</p>
              </div>
            ) : isEmployer ? (
              <EmployerList
                applications={visible}
                onOpenResume={openResume}
                onOpenDetail={setExpanded}
                pendingStatus={pendingStatus}
                onChangeStatus={updateStatus}
                onSchedule={setScheduleTarget}
              />
            ) : (
              <motion.ul variants={staggerContainer(0.05)} initial="hidden" animate="show" className="space-y-3">
                {visible.map((application) => (
                  <CandidateRow
                    key={application._id}
                    application={application}
                    expanded={expanded === application._id}
                    onToggle={() => setExpanded(expanded === application._id ? null : application._id)}
                    onWithdraw={() => setWithdrawTarget(application)}
                    onOpenResume={() => openResume(application)}
                    onRefresh={refresh}
                  />
                ))}
              </motion.ul>
            )}
          </>
        )}
      </div>

      {/* Withdrawal confirmation: names the job, explains what happens next. */}
      <Modal
        isOpen={Boolean(withdrawTarget)}
        onClose={() => (withdrawing ? undefined : setWithdrawTarget(null))}
        title="Withdraw this application?"
      >
        {withdrawTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--cb-text)]">
              <span className="font-semibold">{withdrawTarget.jobId?.title || withdrawTarget.jobTitle || "This role"}</span>
              {withdrawTarget.jobId?.companyName ? ` at ${withdrawTarget.jobId.companyName}` : ""}
            </p>
            <ul className="list-disc space-y-1 pl-5 text-[var(--cb-text-muted)]">
              <li>The employer is told that you withdrew, and the stage becomes Withdrawn.</li>
              <li>The application and its history stay on record. Nothing is deleted.</li>
              <li>CareerBridge allows one application per job, so you cannot apply again to this job.</li>
            </ul>
            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setWithdrawTarget(null)}
                disabled={withdrawing}
                className="rounded-lg border border-[var(--cb-border)] px-4 py-2.5 font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)] disabled:opacity-60"
              >
                Keep application
              </button>
              <button
                type="button"
                onClick={confirmWithdraw}
                disabled={withdrawing}
                className="rounded-lg bg-red-600 px-4 py-2.5 font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {withdrawing ? "Withdrawing…" : "Withdraw application"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ScheduleInterview
        open={Boolean(scheduleTarget)}
        onClose={() => setScheduleTarget(null)}
        application={scheduleTarget}
        interview={scheduleTarget?.interview || null}
        onSaved={refresh}
      />

      {resumeModal.open && (
        <ResumeModal
          imageUrl={resumeModal.url}
          onClose={() => setResumeModal({ open: false, url: "", label: "" })}
        />
      )}

      {/* Employer detail: the reviewer sees the evidence without losing the
          list because the modal opens over the current scroll position. */}
      <Modal
        isOpen={isEmployer && Boolean(employerDetail)}
        onClose={() => setExpanded(null)}
        title="Applicant detail"
      >
        {employerDetail && (
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-lg font-bold text-[var(--cb-text)]">{employerDetail.name}</p>
              <p className="text-[var(--cb-text-muted)]">
                {employerDetail.jobId?.title || employerDetail.jobTitle || "Job"}
                {employerDetail.jobId?.companyName ? ` · ${employerDetail.jobId.companyName}` : ""}
              </p>
              <p className="text-[var(--cb-text-muted)]">
                {employerDetail.email} · {employerDetail.phone}
              </p>
              {employerDetail.address && (
                <p className="text-[var(--cb-text-muted)]">{employerDetail.address}</p>
              )}
            </div>

            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">Stage</p>
              <div className="flex flex-wrap items-center gap-2">
                <StageBadge status={employerDetail.status || "Applied"} />
                {nextStages(employerDetail.status).map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    disabled={pendingStatus === employerDetail._id}
                    onClick={() => updateStatus(employerDetail, stage)}
                    className="rounded-lg border border-[var(--cb-border)] px-3 py-1.5 text-xs font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)] disabled:opacity-60"
                  >
                    Move to {stage}
                  </button>
                ))}
                {employerDetail.status === "Withdrawn" && (
                  <p className="text-xs text-[var(--cb-text-muted)]">
                    The candidate withdrew this application. It cannot be changed.
                  </p>
                )}
              </div>
            </div>

            {employerDetail.match ? (
              <div>
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">
                  Required skill coverage at submission
                </p>
                <MatchBadge match={employerDetail.match} />
                {employerDetail.match.missingSkills?.length > 0 && (
                  <p className="mt-2 text-[var(--cb-text-muted)]">
                    No evidence found in this résumé: {employerDetail.match.missingSkills.join(", ")}
                  </p>
                )}
              </div>
            ) : null}

            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">Cover letter</p>
              <p className="whitespace-pre-wrap text-[var(--cb-text)]">
                {employerDetail.coverLetter || "No cover letter was sent with this application."}
              </p>
            </div>

            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">Interview</p>
              {employerDetail.interview ? (
                <>
                  <InterviewCard
                    interview={employerDetail.interview}
                    role="employer"
                    jobId={typeof employerDetail.jobId === "object" ? employerDetail.jobId?._id : employerDetail.jobId}
                    onRefresh={refresh}
                  />
                  {employerDetail.interview.status !== "Cancelled" ? (
                    <button
                      type="button"
                      onClick={() => setScheduleTarget(employerDetail)}
                      className="mt-2 inline-flex items-center gap-2 rounded-lg border border-[var(--cb-border)] px-3 py-2 text-xs font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
                    >
                      <CalendarClock size={14} aria-hidden="true" /> Propose a new time
                    </button>
                  ) : ["Shortlisted", "Interview"].includes(employerDetail.status || "Applied") ? (
                    <button
                      type="button"
                      onClick={() => setScheduleTarget(employerDetail)}
                      className="mt-2 inline-flex items-center gap-2 rounded-lg bg-[var(--cb-brand-500)] px-3 py-2 text-xs font-bold text-white hover:bg-[var(--cb-brand-600)]"
                    >
                      <CalendarClock size={14} aria-hidden="true" /> Schedule a new interview
                    </button>
                  ) : null}
                </>
              ) : ["Shortlisted", "Interview"].includes(employerDetail.status || "Applied") ? (
                <button
                  type="button"
                  onClick={() => setScheduleTarget(employerDetail)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--cb-brand-500)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)]"
                >
                  <CalendarClock size={15} aria-hidden="true" /> Schedule interview
                </button>
              ) : (
                <p className="text-sm text-[var(--cb-text-muted)]">
                  Shortlist this applicant to schedule an interview.
                </p>
              )}
            </div>

            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">History</p>
              <ol className="space-y-1 text-[var(--cb-text-muted)]">
                {(employerDetail.timeline || []).map((entry, index) => (
                  <li key={`${entry.status}-${index}`}>
                    {stageLabel(entry.status)} · {formatDateTime(entry.changedAt)}
                    {entry.actor === "candidate" ? " · by the candidate" : ""}
                  </li>
                ))}
              </ol>
            </div>

            <button
              type="button"
              onClick={() => openResume(employerDetail)}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--cb-border)] px-3 py-2 font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
            >
              <FaFilePdf aria-hidden="true" /> Open résumé
            </button>
          </div>
        )}
      </Modal>
    </section>
  );
};

export default MyApplications;

// ---- Candidate row ---------------------------------------------------------
const CandidateRow = ({ application, expanded, onToggle, onWithdraw, onOpenResume, onRefresh }) => {
  const status = application.status || "Applied";
  const isActive = ["Applied", "Under Review", "Shortlisted", "Interview"].includes(status);
  const timeline = application.timeline || [];
  const jobId = typeof application.jobId === "object" ? application.jobId?._id : application.jobId;
  const match = application.match
    ? { ...application.match, status: application.match.status || "scored" }
    : null;

  return (
    <motion.li
      variants={fadeIn("up")}
      className="rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] transition-colors"
    >
      <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-[var(--cb-text)]">
              {application.jobId?.title || application.jobTitle || "Role no longer listed"}
            </h2>
            <StageBadge status={status} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-[var(--cb-text-muted)]">
            {application.jobId?.companyName && <span>{application.jobId.companyName}</span>}
            {application.jobId?.companyName && application.jobLocation && <span aria-hidden="true">·</span>}
            {application.jobLocation && <span>{application.jobLocation}</span>}
            {application.createdAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>Applied {formatDate(application.createdAt)}</span>
              </>
            )}
            {application.lastUpdateAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>Last update {formatDate(application.lastUpdateAt)}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {application.interview && application.interview.status !== "Cancelled" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] px-2.5 py-1 text-xs font-semibold text-[var(--cb-text)]">
              <CalendarClock size={13} aria-hidden="true" />
              {formatInterviewTime(application.interview.scheduledAt)}
            </span>
          )}
          {match && <MatchBadge match={match} />}
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cb-border)] px-3 py-2 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
          >
            {expanded ? "Hide details" : "Details"}
            <FaChevronDown className={`text-xs transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {jobId && (
            <Link
              to={`/job/${jobId}`}
              className="inline-flex items-center rounded-lg bg-[var(--cb-brand-500)] px-3 py-2 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)]"
            >
              View role
            </Link>
          )}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-[var(--cb-border)] px-5 py-4">
          {application.interview && (
            <InterviewCard
              interview={application.interview}
              role="candidate"
              jobId={jobId}
              onRefresh={onRefresh}
              className="mb-5"
            />
          )}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">Recorded updates</h3>
              {timeline.length > 0 ? (
                <ol className="mt-2 space-y-2">
                  {timeline.map((entry, index) => (
                    <li key={`${entry.status}-${index}`} className="flex items-start gap-2 text-sm">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--cb-brand-500)]" aria-hidden="true" />
                      <span className="text-[var(--cb-text)]">
                        {stageLabel(entry.status)}
                        <span className="ml-2 text-xs text-[var(--cb-text-muted)]">
                          {formatDateTime(entry.changedAt)}
                          {entry.actor === "candidate" ? " · by you" : entry.actor === "employer" ? " · by the employer" : ""}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-sm text-[var(--cb-text-muted)]">No update recorded yet.</p>
              )}
              <p className="mt-3 text-xs text-[var(--cb-text-muted)]">
                Only recorded events appear here. A stage the employer has not reached is not shown as done.
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">Your contact details</h3>
                <p className="mt-1 text-[var(--cb-text)]">{application.name}</p>
                <p className="text-[var(--cb-text-muted)]">{application.email}</p>
                <p className="text-[var(--cb-text-muted)]">{application.phone}</p>
                {application.address && <p className="text-[var(--cb-text-muted)]">{application.address}</p>}
              </div>
              {application.coverLetter ? (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">Cover letter</h3>
                  <p className="mt-1 whitespace-pre-wrap text-[var(--cb-text)]">{application.coverLetter}</p>
                </div>
              ) : (
                <p className="text-xs text-[var(--cb-text-muted)]">This application was sent without a cover letter.</p>
              )}
              {application.match?.missingSkills?.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">Gaps to prepare</h3>
                  <p className="mt-1 text-[var(--cb-text)]">{application.match.missingSkills.join(", ")}</p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--cb-border)] pt-4">
            {jobId && (
              <Link
                to={`/job/${jobId}#interview-prep`}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--cb-border)] px-3 py-2 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
              >
                <FaRobot aria-hidden="true" /> Interview preparation
              </Link>
            )}
            <button
              type="button"
              onClick={onOpenResume}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--cb-border)] px-3 py-2 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
            >
              <FaFilePdf aria-hidden="true" /> Résumé you sent
            </button>
            {isActive && (
              <button
                type="button"
                onClick={onWithdraw}
                className="ml-auto inline-flex items-center gap-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/20"
              >
                Withdraw
              </button>
            )}
            {status === "Withdrawn" && (
              <p className="ml-auto text-xs text-[var(--cb-text-muted)]">
                Withdrawn{application.withdrawnAt ? ` on ${formatDate(application.withdrawnAt)}` : ""}
              </p>
            )}
          </div>
        </div>
      )}
    </motion.li>
  );
};

// ---- Employer table --------------------------------------------------------
const EmployerList = ({ applications, onOpenResume, onOpenDetail, pendingStatus, onChangeStatus, onSchedule }) => (
  <div className="overflow-hidden rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)]">
    <div className="hidden grid-cols-12 gap-3 border-b border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)] lg:grid">
      <div className="col-span-3">Applicant</div>
      <div className="col-span-3">Job</div>
      <div className="col-span-2">Coverage</div>
      <div className="col-span-2">Stage</div>
      <div className="col-span-2 text-right">Actions</div>
    </div>
    <ul className="divide-y divide-[var(--cb-border)]">
      {applications.map((application) => {
        const status = application.status || "Applied";
        const locked = status === "Withdrawn";
        const match = application.match || null;
        return (
          <li key={application._id} className="grid grid-cols-1 gap-3 px-4 py-4 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-3">
              <button
                type="button"
                onClick={() => onOpenDetail(application._id)}
                className="text-left text-sm font-bold text-[var(--cb-text)] hover:text-[var(--cb-brand-500)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
              >
                {application.name}
              </button>
              <p className="truncate text-xs text-[var(--cb-text-muted)]">{application.email}</p>
              <p className="text-xs text-[var(--cb-text-muted)]">
                Applied {formatDate(application.createdAt)}
              </p>
            </div>
            <div className="text-sm text-[var(--cb-text)] lg:col-span-3">
              {application.jobId?.title || application.jobTitle || "—"}
              <p className="text-xs text-[var(--cb-text-muted)]">
                {application.jobId?.companyName || application.jobLocation || ""}
              </p>
              {application.interview && application.interview.status !== "Cancelled" && (
                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-[var(--cb-brand-500)]">
                  <CalendarClock size={12} aria-hidden="true" />
                  {formatInterviewTime(application.interview.scheduledAt)}
                  {application.interview.status === "Confirmed" ? " · confirmed" : " · waiting"}
                </p>
              )}
            </div>
            <div className="lg:col-span-2">
              {match ? (
                <MatchBadge match={match} />
              ) : (
                <span className="text-xs text-[var(--cb-text-muted)]">No analysis recorded</span>
              )}
            </div>
            <div className="lg:col-span-2">
              {locked ? (
                <StageBadge status={status} />
              ) : (
                <>
                  <label className="sr-only" htmlFor={`stage-${application._id}`}>
                    Stage for {application.name}
                  </label>
                  <select
                    id={`stage-${application._id}`}
                    value={status}
                    disabled={pendingStatus === application._id}
                    onChange={(event) => onChangeStatus(application, event.target.value)}
                    className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-2 py-1.5 text-sm text-[var(--cb-text)] disabled:opacity-60"
                  >
                    <option value={status}>{status}</option>
                    {nextStages(status).map((stage) => (
                      <option key={stage} value={stage}>{stage}</option>
                    ))}
                  </select>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:col-span-2 lg:justify-end">
              {["Shortlisted", "Interview"].includes(status) && !locked && (
                <button
                  type="button"
                  onClick={() => onSchedule(application)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--cb-brand-500)] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[var(--cb-brand-600)]"
                >
                  <CalendarClock size={13} aria-hidden="true" />
                  {application.interview && application.interview.status !== "Cancelled"
                    ? "Change time"
                    : "Schedule"}
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenResume(application)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cb-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
              >
                <FaFilePdf aria-hidden="true" /> Résumé
              </button>
              <button
                type="button"
                onClick={() => onOpenDetail(application._id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cb-border)] px-2.5 py-1.5 text-xs font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
                aria-label={`Open details for ${application.name}`}
              >
                <FaEye aria-hidden="true" /> Details
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  </div>
);
