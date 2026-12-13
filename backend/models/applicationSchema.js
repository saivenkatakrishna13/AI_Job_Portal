import mongoose from "mongoose";
import validator from "validator";

const applicationSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, "Please enter your Name!"],
    minLength: [3, "Name must contain at least 3 Characters!"],
    maxLength: [80, "Name cannot exceed 80 Characters!"],
  },
  email: {
    type: String,
    required: [true, "Please enter your Email!"],
    validate: [validator.isEmail, "Please provide a valid Email!"],
  },
  // Optional: a candidate may apply without a cover letter. An empty string is
  // a real value; no text is ever invented on the candidate's behalf.
  coverLetter: {
    type: String,
    default: "",
    maxLength: [5000, "Cover letter cannot exceed 5000 Characters!"],
  },
  phone: {
    type: String,
    required: [true, "Please enter your Phone Number!"],
  },
  // Optional. The stored value is exactly what the candidate provided.
  address: {
    type: String,
    default: "",
    maxLength: [200, "Address cannot exceed 200 Characters!"],
  },
  resume: {
    public_id: {
      type: String,
      required: true,
    },
    url: {
      type: String,
      required: true,
    },
  },
  // Which résumé document was scored, so an older score can be labelled
  // historical instead of being shown as current.
  resumeVersion: {
    type: String,
    default: null,
  },
  applicantID: {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ["Job Seeker"],
      required: true,
    },
  },
  employerID: {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ["Employer"],
      required: true,
    },
  },
  jobId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Job",
    required: true,
  },
  status: {
    type: String,
    enum: [
      "Applied",
      "Under Review",
      "Shortlisted",
      "Interview",
      "Selected",
      "Rejected",
      "Withdrawn",
    ],
    default: "Applied",
  },
  // Bumped on every accepted status change. A stale tab that sends an old
  // version is rejected instead of overwriting newer data.
  statusVersion: {
    type: Number,
    default: 0,
  },
  statusHistory: [
    {
      status: String,
      changedAt: { type: Date, default: Date.now },
      changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      // "candidate" for a withdrawal, "employer" for a stage change.
      actor: { type: String, enum: ["candidate", "employer", "system"], default: "employer" },
    },
  ],
  withdrawnAt: {
    type: Date,
    default: null,
  },
  // Required skill coverage at submission. Immutable: later résumé edits do
  // not rewrite this record.
  match: {
    scoringVersion: { type: String },
    status: { type: String },
    requiredSkills: { type: [String], default: [] },
    requiredCount: { type: Number },
    matchedCount: { type: Number },
    matchedSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    percent: { type: Number, default: null },
    resumeVersion: { type: String, default: null },
    computedAt: { type: Date },
  },
  // Kept for existing clients: mirrors match.percent when a coverage score
  // exists, and stays undefined when no requirements were listed.
  aiMatchScore: {
    type: Number,
  },
  matchingSkills: {
    type: [String],
    default: [],
  },
  missingSkills: {
    type: [String],
    default: [],
  },
  // Optional AI sentence. Coverage never depends on it.
  aiExplanation: {
    type: String,
    default: "",
  },
  aiStatus: {
    type: String,
    enum: ["pending", "done", "failed", "skipped"],
    default: "skipped",
  },
}, { timestamps: true });

// One application per candidate per job — enforced at the database level.
applicationSchema.index(
  { jobId: 1, "applicantID.user": 1 },
  { unique: true, name: "job_applicant_unique" }
);

export const Application = mongoose.model("Application", applicationSchema);
