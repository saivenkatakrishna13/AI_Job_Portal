import React, { useEffect, useMemo, useState } from "react";
import api from "../../utils/api";
import toast from "react-hot-toast";
import Modal from "../ui/Modal";
import { CalendarClock, Video, MapPin, Phone, Link2 } from "lucide-react";
import {
  browserTimezone,
  timezoneOptions,
  zonedWallClockToInstant,
  instantToZonedParts,
} from "./interviewTime";

const MODES = [
  { value: "Video call", icon: Video },
  { value: "Phone call", icon: Phone },
  { value: "On-site", icon: MapPin },
];

const DETAILS_LABEL = {
  "Video call": "Meeting link",
  "Phone call": "Phone number",
  "On-site": "Address",
};

const DETAILS_PLACEHOLDER = {
  "Video call": "https://meet.example.com/abc-defg-hij",
  "Phone call": "+91 98765 43210",
  "On-site": "Bridge Labs, Hitec City, Hyderabad",
};

/**
 * Employer form for a first proposal and for a new time on an existing
 * interview. One component, so both paths validate the same way.
 */
const ScheduleInterview = ({ open, onClose, application, interview, onSaved }) => {
  const isReschedule = Boolean(interview?._id);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState(45);
  const [timezone, setTimezone] = useState(browserTimezone());
  const [mode, setMode] = useState("Video call");
  const [meetingDetails, setMeetingDetails] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const zones = useMemo(() => timezoneOptions(), []);

  useEffect(() => {
    if (!open) return;
    setError("");
    if (isReschedule) {
      const zone = interview.timezone || browserTimezone();
      const parts = instantToZonedParts(interview.scheduledAt, zone);
      setDate(parts.date);
      setTime(parts.time);
      setDuration(interview.durationMinutes || 45);
      setTimezone(zone);
      setMode(interview.mode || "Video call");
      setMeetingDetails(interview.meetingDetails || "");
      setNote(interview.note || "");
      return;
    }
    // A sensible default: tomorrow at 10:00 in the browser zone.
    const tomorrow = new Date(Date.now() + 86400000);
    const parts = instantToZonedParts(tomorrow, browserTimezone());
    setDate(parts.date);
    setTime("10:00");
    setDuration(45);
    setTimezone(browserTimezone());
    setMode("Video call");
    setMeetingDetails("");
    setNote("");
  }, [open, isReschedule, interview]);

  const submit = async (event) => {
    event.preventDefault();
    setError("");

    if (!date || !time) {
      setError("Choose a date and a time.");
      return;
    }
    const instant = zonedWallClockToInstant(date, time, timezone);
    if (!instant) {
      setError("That date and time cannot be read. Choose another one.");
      return;
    }
    if (instant.getTime() < Date.now() + 60000) {
      setError("Choose a time in the future.");
      return;
    }
    if (mode === "Video call" && !/^https?:\/\//i.test(meetingDetails.trim())) {
      setError("A video interview needs a meeting link that starts with http.");
      return;
    }
    if (mode === "On-site" && meetingDetails.trim().length < 5) {
      setError("An on-site interview needs an address.");
      return;
    }
    if (mode === "Phone call" && !/[\d+]/.test(meetingDetails)) {
      setError("A phone interview needs a phone number.");
      return;
    }

    const body = {
      scheduledAt: instant.toISOString(),
      durationMinutes: Number(duration),
      timezone,
      mode,
      meetingDetails: meetingDetails.trim(),
      note: note.trim(),
    };

    setSaving(true);
    try {
      const response = isReschedule
        ? await api.put(`/interview/${interview._id}/reschedule`, {
            ...body,
            expectedVersion: interview.version,
          })
        : await api.post("/interview/propose", { ...body, applicationId: application._id });
      toast.success(response.data.message);
      onSaved?.(response.data);
      onClose();
    } catch (err) {
      // Keep the typed values so a retry costs nothing.
      const message =
        err.response?.data?.message || "The interview could not be saved. Please try again.";
      setError(message);
      if (err.response?.status === 409) {
        toast.error(message);
        onSaved?.(null);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={saving ? undefined : onClose}
      title={isReschedule ? "Propose a new time" : "Schedule an interview"}
    >
      <form onSubmit={submit} className="space-y-4 text-sm">
        <div className="rounded-xl border border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--cb-text-muted)]">
            {isReschedule ? "Changing the interview for" : "Interview with"}
          </p>
          <p className="mt-1 font-semibold text-[var(--cb-text)]">
            {application?.name || interview?.candidateName || "Candidate"}
          </p>
          <p className="text-[var(--cb-text-muted)]">
            {application?.jobId?.title || interview?.jobTitle || "Role"}
            {application?.jobId?.companyName ? ` · ${application.jobId.companyName}` : ""}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-[var(--cb-text)]">Date</span>
            <input
              type="date"
              value={date}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(event) => setDate(event.target.value)}
              className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
              required
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-[var(--cb-text)]">Start time</span>
            <input
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
              required
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-[var(--cb-text)]">Time zone</span>
            <select
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
              className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
            >
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-[var(--cb-text-muted)]">
              The time above is read in this zone. The candidate sees it in theirs.
            </span>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-[var(--cb-text)]">Duration</span>
            <select
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value))}
              className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
            >
              {[15, 20, 30, 45, 60, 90, 120].map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} minutes
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset>
          <legend className="mb-2 block font-medium text-[var(--cb-text)]">Interview mode</legend>
          <div className="flex flex-wrap gap-2">
            {MODES.map(({ value, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                aria-pressed={mode === value}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)] ${
                  mode === value
                    ? "border-[var(--cb-brand-500)] bg-[var(--cb-brand-500)]/10 text-[var(--cb-brand-500)]"
                    : "border-[var(--cb-border)] text-[var(--cb-text)]"
                }`}
              >
                <Icon size={15} aria-hidden="true" /> {value}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[var(--cb-text)]">
            {DETAILS_LABEL[mode]} <span className="font-normal text-[var(--cb-text-muted)]">(required)</span>
          </span>
          <input
            value={meetingDetails}
            onChange={(event) => setMeetingDetails(event.target.value)}
            placeholder={DETAILS_PLACEHOLDER[mode]}
            className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[var(--cb-text)]">
            Note for the candidate <span className="font-normal text-[var(--cb-text-muted)]">(optional)</span>
          </span>
          <textarea
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Who they will meet, what to prepare, and anything else they need to know."
            className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
          />
        </label>

        {time && date && (
          <p className="flex items-start gap-2 rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] px-3 py-2 text-xs text-[var(--cb-text-muted)]">
            <CalendarClock size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              The candidate will see this time in their own local zone. The invitation keeps
              the zone you choose here: {timezone}.
            </span>
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-[var(--cb-border)] px-4 py-2.5 font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 font-bold text-white hover:bg-[var(--cb-brand-600)] disabled:opacity-60"
          >
            <Link2 size={15} aria-hidden="true" />
            {saving ? "Saving…" : isReschedule ? "Send the new time" : "Send invitation"}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default ScheduleInterview;
