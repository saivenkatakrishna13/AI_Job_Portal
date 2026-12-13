// One formatter for money and one vocabulary for application stages, used by
// every screen. A legacy job with no currency or pay period is labelled as
// such instead of being shown with a guessed symbol.

const FRACTION_DIGITS = { maximumFractionDigits: 0 };

const numberFormatter = (currency) => {
  if (currency) {
    try {
      return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
        style: "currency",
        currency,
        ...FRACTION_DIGITS,
      });
    } catch {
      // Unknown currency code: fall through to a plain number.
    }
  }
  return new Intl.NumberFormat("en-US", FRACTION_DIGITS);
};

export const formatAmount = (amount, currency) =>
  amount === null || amount === undefined || amount === ""
    ? null
    : numberFormatter(currency).format(Number(amount));

/**
 * The one salary string in the product.
 *
 * @param {object} job a job document from the API
 * @returns {string} e.g. "₹8,00,000 – ₹12,00,000 per year"
 *                   or "234 · currency and pay period unspecified"
 */
export const formatSalary = (job) => {
  if (!job) return "Salary not disclosed";
  const currency = job.currency || null;
  const period = job.payPeriod || null;
  const hasFixed = job.fixedSalary !== null && job.fixedSalary !== undefined;
  const hasRange =
    job.salaryFrom !== null && job.salaryFrom !== undefined &&
    job.salaryTo !== null && job.salaryTo !== undefined;

  if (!hasFixed && !hasRange) return "Salary not disclosed";

  const amount = hasFixed
    ? formatAmount(job.fixedSalary, currency)
    : `${formatAmount(job.salaryFrom, currency)} – ${formatAmount(job.salaryTo, currency)}`;

  if (!currency || !period) {
    return `${amount} · currency and pay period unspecified`;
  }
  return `${amount} per ${period.toLowerCase()}`;
};

// Shorter form for list rows, where space is tight.
export const formatSalaryShort = (job) => {
  if (!job) return "—";
  const hasFixed = job.fixedSalary !== null && job.fixedSalary !== undefined;
  const hasRange =
    job.salaryFrom !== null && job.salaryFrom !== undefined &&
    job.salaryTo !== null && job.salaryTo !== undefined;
  if (!hasFixed && !hasRange) return "Not disclosed";
  const amount = hasFixed
    ? formatAmount(job.fixedSalary, job.currency)
    : `${formatAmount(job.salaryFrom, job.currency)}–${formatAmount(job.salaryTo, job.currency)}`;
  return job.payPeriod ? `${amount}/${job.payPeriod.toLowerCase()}` : `${amount} · units unspecified`;
};

// ---- Application stages -----------------------------------------------------
// One spelling everywhere: "Under Review", never "Reviewing" or "In Review".
export const STAGES = ["Applied", "Under Review", "Shortlisted", "Interview", "Selected"];
export const TERMINAL_STAGES = ["Rejected", "Withdrawn"];

export const stageLabel = (status) => status || "Applied";

export const isClosedStage = (status) => TERMINAL_STAGES.includes(status);

// Real next steps an employer may take, mirrored from the server rules.
export const nextStages = (status) => {
  const allowed = {
    Applied: ["Under Review", "Shortlisted", "Rejected"],
    "Under Review": ["Shortlisted", "Interview", "Rejected"],
    Shortlisted: ["Interview", "Selected", "Rejected"],
    Interview: ["Selected", "Rejected"],
    Selected: ["Under Review"],
    Rejected: ["Under Review"],
    Withdrawn: [],
  };
  return allowed[status || "Applied"] || [];
};

export const stageTone = (status) => {
  switch (status) {
    case "Selected":
      return "success";
    case "Rejected":
      return "danger";
    case "Withdrawn":
      return "neutral";
    case "Interview":
      return "brand";
    case "Shortlisted":
      return "accent";
    case "Under Review":
      return "warning";
    default:
      return "info";
  }
};

export const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

export const formatDateTime = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

// Locale-aware deadline label, including the zone so two viewers agree.
export const formatDeadline = (value) => {
  const date = formatDate(value);
  if (!date) return null;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `${date} (${zone})`;
};
