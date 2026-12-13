import React from "react";
import { CheckCircle2, XCircle, AlertCircle, MinusCircle } from "lucide-react";

// ONE display for required-skill coverage. Every screen uses this component so
// a score can never mean two different things.
//
// Input is the shared contract from the API:
// { status, requiredCount, matchedCount, percent, matchedSkills, missingSkills,
//   requiredSkills, experience }
const TONE = {
  scored: {
    full: "border-[var(--cb-success)]/40 bg-[var(--cb-success-soft)] text-[var(--cb-success)]",
    partial: "border-[var(--cb-border-strong)] bg-[var(--cb-surface-sunken)] text-[var(--cb-text)]",
    none: "border-[var(--cb-border-strong)] bg-[var(--cb-surface-sunken)] text-[var(--cb-text-muted)]",
  },
  muted: "border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] text-[var(--cb-text-muted)]",
};

const coverageTone = (match) => {
  if (!match || match.status !== "scored") return TONE.muted;
  if (match.matchedCount === match.requiredCount && match.requiredCount > 0) return TONE.scored.full;
  if (match.matchedCount === 0) return TONE.scored.none;
  return TONE.scored.partial;
};

const summaryText = (match) => {
  if (!match) return "Match unavailable";
  if (match.status === "no-requirements") return "No required skills listed";
  if (match.status === "no-resume") return "Upload a résumé to see coverage";
  if (match.status === "pending") return "Analysis pending";
  return `${match.matchedCount} of ${match.requiredCount} required skills found`;
};

/**
 * Compact badge for lists.
 */
export function MatchBadge({ match, className = "" }) {
  const tone = coverageTone(match);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${tone} ${className}`}
      title={match?.summary || summaryText(match)}
    >
      {match?.status === "scored" && (
        <span className="tabular-nums">
          {match.matchedCount}/{match.requiredCount}
        </span>
      )}
      <span>{match?.status === "scored" ? `${match.percent}%` : summaryText(match)}</span>
    </span>
  );
}

/**
 * Full panel for job details and application detail.
 */
export function MatchMeter({ match, className = "", showExperience = true, onMissingSkill }) {
  if (!match) {
    return (
      <div className={`rounded-xl border border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] p-4 text-sm text-[var(--cb-text-muted)] ${className}`}>
        <p className="flex items-center gap-2 font-medium">
          <AlertCircle size={16} /> Match unavailable
        </p>
        <p className="mt-1 text-xs">The match could not be calculated for this view.</p>
      </div>
    );
  }

  const percent = match.status === "scored" ? match.percent : null;
  const tone = coverageTone(match);

  return (
    <div className={className}>
      <div className={`rounded-xl border p-4 ${tone}`}>
        <p className="text-xs font-semibold uppercase tracking-wide opacity-80">Required skill coverage</p>
        <p className="mt-1 text-lg font-bold">
          {summaryText(match)}
          {percent !== null && <span className="ml-2 tabular-nums">· {percent}%</span>}
        </p>
        {match.status === "scored" && (
          <div
            className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={match.requiredCount}
            aria-valuenow={match.matchedCount}
            aria-label={`${match.matchedCount} of ${match.requiredCount} required skills found`}
          >
            <div
              className="h-full rounded-full bg-current transition-[width] duration-500"
              style={{ width: `${Math.max(percent, 0)}%` }}
            />
          </div>
        )}
        {match.status === "no-resume" && (
          <p className="mt-2 text-xs opacity-80">Upload a PDF résumé to compare it with this role.</p>
        )}
        {match.status === "no-requirements" && (
          <p className="mt-2 text-xs opacity-80">This employer listed no required skills, so no percentage is shown.</p>
        )}
      </div>

      {match.status === "scored" && (match.requiredCount > 0) && (
        <ul className="mt-4 space-y-2">
          {match.matchedSkills.map((skill) => (
            <li key={`have-${skill}`} className="flex items-start gap-2 text-sm text-[var(--cb-text)]">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[var(--cb-success)]" aria-hidden="true" />
              <span>{skill}</span>
            </li>
          ))}
          {match.missingSkills.map((skill) => (
            <li key={`miss-${skill}`} className="flex items-start gap-2 text-sm text-[var(--cb-text-muted)]">
              <XCircle size={16} className="mt-0.5 shrink-0 text-[var(--cb-danger)]" aria-hidden="true" />
              <span>
                {skill}
                <span className="ml-1 text-xs">— no evidence found in this résumé</span>
              </span>
              {onMissingSkill && (
                <button
                  type="button"
                  onClick={() => onMissingSkill(skill)}
                  className="ml-auto shrink-0 rounded-md border border-[var(--cb-border)] px-2 py-0.5 text-xs font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
                >
                  Practice
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {showExperience && match.experience && (
        <p className="mt-4 flex items-start gap-2 text-xs text-[var(--cb-text-muted)]">
          <MinusCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Experience is reported separately:{" "}
            {match.experience.candidateYears === null
              ? "unknown from the résumé"
              : `${match.experience.candidateYears} year${match.experience.candidateYears === 1 ? "" : "s"} in the résumé`}
            {match.experience.requiredYears !== null
              ? ` · role asks for ${match.experience.requiredYears}+ years`
              : ""}
          </span>
        </p>
      )}
    </div>
  );
}

export default MatchMeter;
