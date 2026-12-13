import mongoose from "mongoose";

// Money is stored as an amount plus an explicit currency and pay period.
// Legacy documents have the amount only; the UI shows them as
// "currency and pay period unspecified" instead of guessing from location.
export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD", "AED"];
export const PAY_PERIODS = ["Year", "Month", "Day", "Hour", "Project"];
export const WORK_MODES = ["On-site", "Hybrid", "Remote"];
export const JOB_TYPES = ["Full-time", "Part-time", "Contract", "Internship", "Remote"];

const positiveFinite = {
  validator: (value) =>
    value === undefined || value === null || value === "" ||
    (Number.isFinite(Number(value)) && Number(value) > 0),
  message: "Salary amounts must be positive numbers.",
};

const jobSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, "Please provide a title."],
    minLength: [3, "Title must contain at least 3 Characters!"],
    maxLength: [120, "Title cannot exceed 120 Characters!"],
  },
  // The employer's public company name. Not derived from the account.
  companyName: {
    type: String,
    maxLength: [120, "Company name cannot exceed 120 Characters!"],
  },
  status: {
    type: String,
    enum: ["Draft", "Published", "Closed"],
    default: "Published",
  },
  description: {
    type: String,
    required: function () {
      return this.status !== "Draft";
    },
    minLength: [30, "Description must contain at least 30 Characters!"],
    maxLength: [8000, "Description cannot exceed 8000 Characters!"],
  },
  category: {
    type: String,
    required: function () {
      return this.status !== "Draft";
    },
  },
  country: {
    type: String,
    required: function () {
      return this.status !== "Draft";
    },
  },
  city: {
    type: String,
    required: function () {
      return this.status !== "Draft";
    },
  },
  // Free-form workplace detail (office address, area, or "Remote"). The old
  // 20-character minimum rejected real places like "Pune, MH".
  location: {
    type: String,
    required: function () {
      return this.status !== "Draft";
    },
    maxLength: [160, "Location cannot exceed 160 Characters!"],
  },
  currency: {
    type: String,
    enum: [...CURRENCIES, null],
    default: null,
  },
  payPeriod: {
    type: String,
    enum: [...PAY_PERIODS, null],
    default: null,
  },
  fixedSalary: {
    type: Number,
    validate: positiveFinite,
  },
  salaryFrom: {
    type: Number,
    validate: positiveFinite,
  },
  salaryTo: {
    type: Number,
    validate: positiveFinite,
  },
  expired: {
    type: Boolean,
    default: false,
  },
  jobPostedOn: {
    type: Date,
    default: Date.now,
  },
  // Set when the job first became visible to candidates. Sorting uses this so
  // an old draft published today is genuinely the newest listing.
  publishedAt: {
    type: Date,
    default: null,
  },
  deadline: {
    type: Date,
  },
  postedBy: {
    type: mongoose.Schema.ObjectId,
    ref: "User",
    required: true,
  },
  requiredSkills: {
    type: [String],
    default: [],
  },
  jobType: {
    type: String,
    enum: JOB_TYPES,
    default: "Full-time",
  },
  workMode: {
    type: String,
    enum: [...WORK_MODES, null],
    default: null,
  },
  experienceLevel: {
    type: String,
    enum: ["Entry", "Mid", "Senior", "Lead"],
    default: "Entry",
  },
});

jobSchema.index({ title: "text", description: "text", requiredSkills: "text" });
jobSchema.index({ expired: 1, jobPostedOn: -1 });
jobSchema.index({ status: 1, publishedAt: -1, _id: -1 });
jobSchema.index({ postedBy: 1 });
jobSchema.index({ category: 1, status: 1 });

export const Job = mongoose.model("Job", jobSchema);
