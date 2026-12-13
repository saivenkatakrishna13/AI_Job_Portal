import React, { useEffect, useState } from "react";
import api from "../../utils/api";
import toast from "react-hot-toast";
import {
  CalendarClock,
  Video,
  MapPin,
  Phone,
  Check,
  Clock,
  X,
  RefreshCw,
  Sparkles,
  Lock,
  ChevronDown,
} from "lucide-react";
import {
  formatLocal,
  formatInZone,
  durationLabel,
  countdownLabel,
} from "./interviewTime";

const MODE_ICON = { "Video call": Video, "Phone call": Phone, "On-site": MapPin };

const STATUS_STYLE = {
  Proposed: "border-amber-300/60 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/25 dark:text-amber-300",
  Confirmed: "border-emerald-300/60 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/25 dark:text-emerald-300",
  "Change requested": "border-indigo-300/60 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-900/25 dark:text-indigo-300",
  Cancelled: "border-gray-300 bg-gray-100 text-gray-700 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300",
};

// A candidate's practice answers stay in this browser. They are never sent to
// the server, so no employer can read them.
const practiceKey = (interviewId) => `cb-interview-practice-${interviewId}`;

const InterviewCard = ({ interview, role, jobId, onRefresh, className = "" }) => {
  const [busy, setBusy] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeMessage, setChangeMessage] = useState("");
  const [preferredDate, setPreferredDate] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [questions, setQuestions] = useState(null);
  const [practiceError, setPracticeError] = useState("");
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [notes, setNotes] = useState("");

  const isCandidate = role === "candidate";
  const cancelled = interview?.status === "Cancelled";
  const confirmed = interview?.status === "Confirmed";
  const changeRequested = interview?.status === "Change requested";

  useEffect(() => {
    if (!practiceOpen || !interview?._id) return;
    try {
      setNotes(localStorage.getItem(practiceKey(interview._id)) || "");
    } catch {
      setNotes("");
    }
  }, [practiceOpen, interview?._id]);

  if (!interview) return null;

  const ModeIcon = MODE_ICON[interview.mode] || Video;
  const link = /^https?:\/\//i.test(interview.meetingDetails || "") ? interview.meetingDetails : null;

  const act = async (key, request, successFallback) => {
    if (busy) return false;
    setBusy(key);
    try {
      const response = await request();
      toast.success(response.data.message || successFallback);
      onRefresh?.();
      return true;
    } catch (error) {
      toast.error(error.response?.data?.message || "That change did not go through.");
      // A 409 means the other side changed the record first; reload it.
      if (error.response?.status === 409) onRefresh?.();
      return false;
    } finally {
      setBusy("");
    }
  };

  const confirm = () =>
    act(
      "confirm",
      () => api.put(`/interview/${interview._id}/confirm`, { expectedVersion: interview.version }),
      "Interview confirmed."
    );

  const submitCancel = async () => {
    if (cancelReason.trim().length < 5) {
      toast.error("Please give a short reason for cancelling.");
      return;
    }
    const done = await act(
      "cancel",
      () =>
        api.put(`/interview/${interview._id}/cancel`, {
          reason: cancelReason.trim(),
          expectedVersion: interview.version,
        }),
      "Interview cancelled."
    );
    if (done) {
      setCancelOpen(false);
      setCancelReason("");
    }
  };

  const submitChange = async () => {
    if (changeMessage.trim().length < 10) {
      toast.error("Please say which times suit you, in at least 10 characters.");
      return;
    }
    let preferredAt;
    if (preferredDate && preferredTime) {
      preferredAt = new Date(`${preferredDate}T${preferredTime}:00`).toISOString();
    }
    const done = await act(
      "change",
      () =>
        api.post(`/interview/${interview._id}/request-change`, {
          message: changeMessage.trim(),
          preferredAt,
          expectedVersion: interview.version,
        }),
      "Your request was sent."
    );
    if (done) {
      setChangeOpen(false);
      setChangeMessage("");
    }
  };

  const generateQuestions = async () => {
    if (!jobId) return;
    setLoadingQuestions(true);
    setPracticeError("");
    try {
      const response = await api.post("/ai/interview-questions", { jobId });
      setQuestions(response.data.questions || []);
    } catch (error) {
      setQuestions(null);
      setPracticeError(
        error.response?.data?.message ||
          "Practice questions are unavailable right now. The interview itself is unaffected."
      );
    } finally {
      setLoadingQuestions(false);
    }
  };

  const saveNotes = (value) => {
    setNotes(value);
    try {
      localStorage.setItem(practiceKey(interview._id), value);
    } catch {
      /* storage may be full or blocked; the answer is still on screen */
    }
  };

  return (
    <div
      className={`rounded-xl border p-4 ${cancelled ? "border-[var(--cb-border)] bg-[var(--cb-surface-sunken)]" : "border-[var(--cb-border)] bg-[var(--cb-surface)]"} ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--cb-text-muted)]">
            Interview
            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold normal-case ${STATUS_STYLE[interview.status] || STATUS_STYLE.Cancelled}`}>
              {interview.status}
            </span>
            {!cancelled && interview.status !== "Cancelled" && (
              <span className="text-[11px] font-medium normal-case text-[var(--cb-text-faint)]">
                {countdownLabel(interview.scheduledAt)}
              </span>
            )}
          </p>

          <p className="mt-1.5 flex items-start gap-2 text-base font-bold text-[var(--cb-text)]">
            <CalendarClock size={17} className="mt-0.5 shrink-0 text-[var(--cb-brand-500)]" aria-hidden="true" />
            <span>{formatLocal(interview.scheduledAt)}</span>
          </p>
          <p className="mt-0.5 pl-6 text-xs text-[var(--cb-text-muted)]">
            {interview.timezone && interview.timezone !== Intl.DateTimeFormat().resolvedOptions().timeZone
              ? `Proposed as ${formatInZone(interview.scheduledAt, interview.timezone)} · `
              : ""}
            {durationLabel(interview.durationMinutes)} · {interview.mode}
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-1.5 pl-6 text-sm">
        {interview.meetingDetails && (
          <p className="flex items-start gap-2 text-[var(--cb-text)]">
            <ModeIcon size={15} className="mt-0.5 shrink-0 text-[var(--cb-text-muted)]" aria-hidden="true" />
            {link ? (
              <a
                href={interview.meetingDetails}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all font-medium text-[var(--cb-brand-500)] hover:underline"
              >
                {interview.meetingDetails}
              </a>
            ) : (
              <span className="break-words">{interview.meetingDetails}</span>
            )}
          </p>
        )}
        {interview.note && (
          <p className="whitespace-pre-wrap text-[var(--cb-text-muted)]">{interview.note}</p>
        )}
        {changeRequested && interview.changeRequest?.message && (
          <div className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs dark:border-indigo-800 dark:bg-indigo-900/20">
            <p className="font-semibold text-indigo-800 dark:text-indigo-300">
              The candidate asked for another time
            </p>
            <p className="mt-0.5 text-indigo-700 dark:text-indigo-300">
              {interview.changeRequest.message}
            </p>
            {interview.changeRequest.preferredAt && (
              <p className="mt-1 text-indigo-700 dark:text-indigo-300">
                Preferred: {formatLocal(interview.changeRequest.preferredAt)}
              </p>
            )}
          </div>
        )}
        {cancelled && interview.cancelReason && (
          <p className="mt-2 rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] px-3 py-2 text-xs text-[var(--cb-text-muted)]">
            Cancelled: {interview.cancelReason}
          </p>
        )}
      </div>

      {/* Actions: one primary action per state. */}
      {!cancelled && (
        <div className="mt-4 flex flex-wrap gap-2 pl-6">
          {isCandidate && !confirmed && (
            <button
              type="button"
              onClick={confirm}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Check size={15} aria-hidden="true" /> {busy === "confirm" ? "Confirming…" : "Confirm interview"}
            </button>
          )}
          {isCandidate && (
            <button
              type="button"
              onClick={() => setChangeOpen((value) => !value)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cb-border)] px-3 py-2 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
            >
              <Clock size={15} aria-hidden="true" /> Request another time
            </button>
          )}
          <button
            type="button"
            onClick={() => setCancelOpen((value) => !value)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cb-border)] px-3 py-2 text-sm font-semibold text-[var(--cb-text-muted)] hover:text-[var(--cb-text)]"
          >
            <X size={15} aria-hidden="true" /> Cancel
          </button>
        </div>
      )}

      {changeOpen && !cancelled && (
        <div className="mt-3 ml-6 space-y-2 rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] p-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-[var(--cb-text)]">What does not work, and what does?</span>
            <textarea
              rows={3}
              value={changeMessage}
              onChange={(event) => setChangeMessage(event.target.value)}
              placeholder="I have another meeting at that time. Any time after 3 pm this week is fine."
              className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)]"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium text-[var(--cb-text-muted)]">Preferred date (optional)</span>
              <input
                type="date"
                value={preferredDate}
                onChange={(event) => setPreferredDate(event.target.value)}
                className="rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-2 py-1.5 text-sm text-[var(--cb-text)]"
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium text-[var(--cb-text-muted)]">Preferred time (optional)</span>
              <input
                type="time"
                value={preferredTime}
                onChange={(event) => setPreferredTime(event.target.value)}
                className="rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-2 py-1.5 text-sm text-[var(--cb-text)]"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={submitChange}
              disabled={Boolean(busy)}
              className="rounded-lg bg-[var(--cb-brand-500)] px-3 py-2 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)] disabled:opacity-60"
            >
              {busy === "change" ? "Sending…" : "Send request"}
            </button>
            <button
              type="button"
              onClick={() => setChangeOpen(false)}
              className="rounded-lg border border-[var(--cb-border)] px-3 py-2 text-sm font-semibold text-[var(--cb-text)]"
            >
              Keep the time
            </button>
          </div>
        </div>
      )}

      {cancelOpen && !cancelled && (
        <div className="mt-3 ml-6 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-900/20">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-red-800 dark:text-red-300">
              Why is the interview cancelled?
            </span>
            <input
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="A short reason both sides will see."
              className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-red-800 dark:bg-gray-900 dark:text-gray-100"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={submitCancel}
              disabled={Boolean(busy)}
              className="rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {busy === "cancel" ? "Cancelling…" : "Cancel the interview"}
            </button>
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-800 dark:border-red-800 dark:text-red-300"
            >
              Keep it
            </button>
          </div>
        </div>
      )}

      {/* Private practice for the candidate only. */}
      {isCandidate && !cancelled && jobId && (
        <div className="mt-4 border-t border-[var(--cb-border)] pt-3 pl-6">
          <button
            type="button"
            onClick={() => {
              setPracticeOpen((value) => !value);
              if (!practiceOpen && !questions && !loadingQuestions) generateQuestions();
            }}
            aria-expanded={practiceOpen}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--cb-brand-500)] hover:underline"
          >
            <Sparkles size={15} aria-hidden="true" />
            {practiceOpen ? "Hide practice" : "Practice for this interview"}
            <ChevronDown size={14} className={practiceOpen ? "rotate-180" : ""} aria-hidden="true" />
          </button>

          {practiceOpen && (
            <div className="mt-3 rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] p-3">
              <p className="flex items-start gap-2 text-xs text-[var(--cb-text-muted)]">
                <Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                Private. Your notes stay in this browser and are never sent to the employer.
              </p>

              {loadingQuestions && (
                <p className="mt-3 flex items-center gap-2 text-sm text-[var(--cb-text-muted)]">
                  <RefreshCw size={14} className="animate-spin" aria-hidden="true" />
                  Preparing questions for this role…
                </p>
              )}
              {practiceError && (
                <div className="mt-3 text-sm">
                  <p role="alert" className="text-red-600 dark:text-red-400">{practiceError}</p>
                  <button
                    type="button"
                    onClick={generateQuestions}
                    className="mt-2 rounded-lg border border-[var(--cb-border)] px-3 py-1.5 text-xs font-semibold text-[var(--cb-text)]"
                  >
                    Try again
                  </button>
                </div>
              )}
              {questions?.length > 0 && (
                <ol className="mt-3 space-y-3">
                  {questions.map((question, index) => (
                    <li key={index} className="text-sm">
                      <p className="font-medium text-[var(--cb-text)]">
                        {index + 1}. {question.question}
                      </p>
                      {question.tip && (
                        <p className="mt-0.5 text-xs italic text-[var(--cb-text-muted)]">Tip: {question.tip}</p>
                      )}
                    </li>
                  ))}
                </ol>
              )}

              <label className="mt-3 block text-sm">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--cb-text-muted)]">
                  Your notes
                </span>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(event) => saveNotes(event.target.value)}
                  placeholder="Write the points you want to make. Only you can read this."
                  className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)]"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {interview.history?.length > 0 && (
        <div className="mt-4 border-t border-[var(--cb-border)] pt-3 pl-6">
          <button
            type="button"
            onClick={() => setShowHistory((value) => !value)}
            aria-expanded={showHistory}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cb-text-muted)] hover:text-[var(--cb-text)]"
          >
            {showHistory ? "Hide history" : "Interview history"}
            <ChevronDown size={13} className={showHistory ? "rotate-180" : ""} aria-hidden="true" />
          </button>
          {showHistory && (
            <ol className="mt-2 space-y-1 text-xs text-[var(--cb-text-muted)]">
              {interview.history.map((entry, index) => (
                <li key={index}>
                  <span className="font-semibold text-[var(--cb-text)]">{entry.action}</span>
                  {" · "}
                  {new Date(entry.at).toLocaleString()}
                  {entry.actor === "candidate" ? " · by the candidate" : entry.actor === "employer" ? " · by the employer" : " · automatic"}
                  {entry.note ? ` · ${entry.note}` : ""}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
};

export default InterviewCard;
