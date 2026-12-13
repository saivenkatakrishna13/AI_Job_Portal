import mongoose from "mongoose";

// One interview record per application, with its own history. The application
// keeps the hiring stage; the interview keeps the meeting itself.
export const INTERVIEW_STATUSES = ["Proposed", "Confirmed", "Change requested", "Cancelled"];
export const INTERVIEW_MODES = ["Video call", "Phone call", "On-site"];

const interviewSchema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
      required: true,
      index: true,
    },
    job: { type: mongoose.Schema.Types.ObjectId, ref: "Job", required: true },
    employer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: INTERVIEW_STATUSES,
      default: "Proposed",
    },
    // Stored as an absolute UTC instant. The zone below only records where the
    // proposal was written; every viewer sees their own local time.
    scheduledAt: { type: Date, required: [true, "Please choose a date and time."] },
    durationMinutes: {
      type: Number,
      required: true,
      min: [15, "An interview lasts at least 15 minutes."],
      max: [480, "An interview cannot last more than 8 hours."],
    },
    timezone: { type: String, required: true },
    mode: { type: String, enum: INTERVIEW_MODES, required: true },
    // A meeting link for video calls, an address for on-site interviews, or a
    // number for a phone call.
    meetingDetails: { type: String, default: "", maxLength: 500 },
    note: { type: String, default: "", maxLength: 1000 },

    proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    version: { type: Number, default: 1 },

    // Candidate's request for a different time.
    changeRequest: {
      preferredAt: { type: Date, default: null },
      message: { type: String, default: "" },
      requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      requestedAt: { type: Date, default: null },
    },

    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, default: "" },

    // True while the interview still holds the slot. Cancelled records stay in
    // the database and in the history, but free the application for a new one.
    active: { type: Boolean, default: true },

    history: [
      {
        action: { type: String, required: true },
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        actor: { type: String, enum: ["candidate", "employer", "system"], default: "employer" },
        note: { type: String, default: "" },
        scheduledAt: { type: Date },
        status: { type: String },
      },
    ],
  },
  { timestamps: true }
);

// Database-level duplicate prevention: an application can hold at most one
// live interview. Cancelled rows set active=false and no longer block.
interviewSchema.index(
  { application: 1 },
  { unique: true, partialFilterExpression: { active: true }, name: "one_active_interview" }
);

interviewSchema.index({ candidate: 1, scheduledAt: 1 });
interviewSchema.index({ employer: 1, scheduledAt: 1 });

export const Interview = mongoose.model("Interview", interviewSchema);
