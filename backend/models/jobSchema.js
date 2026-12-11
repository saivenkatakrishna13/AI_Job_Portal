import mongoose from "mongoose";

const jobSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, "Please provide a title."],
    minLength: [3, "Title must contain at least 3 Characters!"],
    maxLength: [30, "Title cannot exceed 30 Characters!"],
  },
  // Drafts may be incomplete; a published job must have every field.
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
    maxLength: [500, "Description cannot exceed 500 Characters!"],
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
  location: {
    type: String,
    required: function () {
      return this.status !== "Draft";
    },
    minLength: [20, "Location must contian at least 20 characters!"],
  },
  fixedSalary: {
    type: Number,
    minLength: [4, "Salary must contain at least 4 digits"],
    maxLength: [9, "Salary cannot exceed 9 digits"],
  },
  salaryFrom: {
    type: Number,
    minLength: [4, "Salary must contain at least 4 digits"],
    maxLength: [9, "Salary cannot exceed 9 digits"],
  },
  salaryTo: {
    type: Number,
    minLength: [4, "Salary must contain at least 4 digits"],
    maxLength: [9, "Salary cannot exceed 9 digits"],
  },
  expired: {
    type: Boolean,
    default: false,
  },
  jobPostedOn: {
    type: Date,
    default: Date.now,
  },
  // Optional application deadline (Part A #11): jobs past it behave as
  // expired in queries; documents without a deadline stay open forever.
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
    enum: ["Full-time", "Part-time", "Contract", "Internship", "Remote"],
    default: "Full-time",
  },
  experienceLevel: {
    type: String,
    enum: ["Entry", "Mid", "Senior", "Lead"],
    default: "Entry",
  },
});

// Indexes (Part A #10): full-text search capability, the hot list query
// (getall filters on expired + sorts by jobPostedOn) and ownership lookups.
jobSchema.index({ title: "text", description: "text", requiredSkills: "text" });
jobSchema.index({ expired: 1, jobPostedOn: -1 });
jobSchema.index({ status: 1, jobPostedOn: -1 });
jobSchema.index({ postedBy: 1 });

export const Job = mongoose.model("Job", jobSchema);
