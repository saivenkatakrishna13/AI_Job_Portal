// Seeds synthetic data for a visual check of the Phase 1 screens.
// Isolated database only: never run against production.
//
//   MONGO_URI=mongodb://127.0.0.1:27017/Job_Portal_Phase1_Test \
//   node backend/scripts/phase1-seed.mjs
import mongoose from "mongoose";
import { User } from "../models/userSchema.js";
import { Job } from "../models/jobSchema.js";
import { Application } from "../models/applicationSchema.js";
import { computeCoverage, toStoredMatch } from "../services/matchService.js";

const DB = process.env.MONGO_DB_NAME || "Job_Portal_Phase1_Test";
const password = "DemoPass123";

const resumeText =
  "Asha Rao — Frontend Engineer with four years of experience.\n" +
  "Built dashboards with React and Node.js, wrote SQL reports, shipped on AWS.";

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI || `mongodb://127.0.0.1:27017/${DB}`, { dbName: DB });
  // A test database only: start from an empty state so the seed is repeatable.
  if (!/test/i.test(DB)) {
    throw new Error(`Refusing to reset a database that is not clearly a test database: ${DB}`);
  }
  await mongoose.connection.db.dropDatabase();
  await mongoose.connection.db.collection("users").insertOne({});
  await mongoose.connection.db.collection("users").deleteMany({});

  const employer = await User.create({
    name: "Bridge Labs",
    email: "employer.demo@example.com",
    phone: 9876500011,
    password,
    role: "Employer",
  });

  const candidate = await User.create({
    name: "Asha Rao",
    email: "candidate.demo@example.com",
    phone: 9876500012,
    password,
    role: "Job Seeker",
    resumeText,
    resumeAnalysis: { experienceYears: 4, technicalSkills: ["React", "Node.js", "SQL"] },
    resume: { public_id: "phase1/demo", url: "https://example.com/demo-resume.pdf" },
  });

  const job = await Job.create({
    title: "Frontend Engineer",
    companyName: "Bridge Labs",
    description:
      "You will build candidate-facing product surfaces with React and Node.js.\n\nYou will own delivery from design review to production release, working with design and backend engineers.",
    category: "Frontend Web Development",
    country: "India",
    city: "Hyderabad",
    location: "Hitec City, Hyderabad",
    requiredSkills: ["React", "Node.js", "SQL", "Docker"],
    jobType: "Full-time",
    workMode: "Hybrid",
    experienceLevel: "Mid",
    currency: "INR",
    payPeriod: "Year",
    salaryFrom: 800000,
    salaryTo: 1200000,
    deadline: new Date(Date.now() + 10 * 86400000),
    status: "Published",
    publishedAt: new Date(),
    postedBy: employer._id,
  });

  // A legacy-shaped job: amount only, no currency or pay period.
  await Job.create({
    title: "Data Entry Operator",
    description: "Enter and check records in the internal operations system every working day.",
    category: "Data Entry Operator",
    country: "India",
    city: "Pune",
    location: "Baner Road",
    requiredSkills: ["Excel"],
    fixedSalary: 234,
    jobType: "Full-time",
    experienceLevel: "Entry",
    status: "Published",
    publishedAt: new Date(Date.now() - 86400000),
    postedBy: employer._id,
  });

  const coverage = computeCoverage(job.requiredSkills, resumeText, {
    candidateYears: 4,
    experienceLevel: job.experienceLevel,
  });

  await Application.create({
    name: candidate.name,
    email: candidate.email,
    phone: String(candidate.phone),
    coverLetter: "",
    address: "",
    resume: candidate.resume,
    applicantID: { user: candidate._id, role: "Job Seeker" },
    employerID: { user: employer._id, role: "Employer" },
    jobId: job._id,
    status: "Shortlisted",
    statusVersion: 1,
    statusHistory: [
      { status: "Applied", changedAt: new Date(Date.now() - 3 * 3600000), actor: "candidate" },
      { status: "Shortlisted", changedAt: new Date(Date.now() - 3600000), actor: "employer", changedBy: employer._id },
    ],
    match: toStoredMatch(coverage),
    aiMatchScore: coverage.percent,
    matchingSkills: coverage.matchedSkills,
    missingSkills: coverage.missingSkills,
  });

  console.log("Seeded:", { employer: employer.email, candidate: candidate.email, job: job._id.toString() });
  await mongoose.disconnect();
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
