import { createHash } from "crypto";
import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";
import ErrorHandler from "../middlewares/error.js";
import { Application } from "../models/applicationSchema.js";
import { Job } from "../models/jobSchema.js";
import { User } from "../models/userSchema.js";
import cloudinary from "cloudinary";
import fs from "fs";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");
import { Notification } from "../models/notificationSchema.js";
import { matchJobToCandidate } from "../services/aiService.js";
import { computeCoverage, toStoredMatch } from "../services/matchService.js";
import {
  attachInterviews,
  cancelInterviewForApplication,
} from "./interviewController.js";

export const APPLICATION_STATUSES = [
  "Applied",
  "Under Review",
  "Shortlisted",
  "Interview",
  "Selected",
  "Rejected",
  "Withdrawn",
];

// The stages an employer can set. Withdrawn is candidate-owned only.
export const EMPLOYER_STATUSES = APPLICATION_STATUSES.filter((status) => status !== "Withdrawn");

// Selected and Rejected are terminal; they leave only through an explicit
// re-open to Under Review. Same-status updates are idempotent no-ops.
const ALLOWED_TRANSITIONS = {
  Applied: ["Under Review", "Shortlisted", "Rejected"],
  "Under Review": ["Shortlisted", "Interview", "Rejected"],
  Shortlisted: ["Interview", "Selected", "Rejected"],
  Interview: ["Selected", "Rejected"],
  Selected: ["Under Review"],
  Rejected: ["Under Review"],
  Withdrawn: [],
};

// A candidate can withdraw while the application is still in play. Selected
// means the employer already made an offer, so it leaves by talking to them,
// and Rejected/Withdrawn are already closed.
const WITHDRAWABLE = ["Applied", "Under Review", "Shortlisted", "Interview"];

export const isActiveStatus = (status) => WITHDRAWABLE.includes(status);

const resumeVersionOf = (resumeText, resume) => {
  if (resumeText) return createHash("sha256").update(String(resumeText)).digest("hex").slice(0, 16);
  if (resume?.public_id) return `asset:${resume.public_id}`;
  return null;
};

// The timeline is built only from events the server actually recorded.
// Possible future steps stay in the UI, never in the data.
const withTimeline = (application, job) => {
  const doc = typeof application.toObject === "function" ? application.toObject() : { ...application };
  const history = (doc.statusHistory || [])
    .filter((entry) => entry && entry.status)
    .map((entry) => ({
      status: entry.status,
      changedAt: entry.changedAt || doc.createdAt,
      actor: entry.actor || "employer",
    }))
    .sort((a, b) => new Date(a.changedAt) - new Date(b.changedAt));

  // Legacy rows recorded no events at all. Use the real creation timestamp and
  // say plainly that the earlier steps were not recorded.
  const hasApplied = history.some((entry) => entry.status === "Applied");
  if (!hasApplied && doc.createdAt) {
    history.unshift({ status: "Applied", changedAt: doc.createdAt, actor: "candidate" });
  }

  const lastUpdate = history.length ? history[history.length - 1] : null;
  return {
    ...doc,
    jobTitle: doc.jobId?.title || job?.title || null,
    companyName: doc.jobId?.companyName || job?.companyName || null,
    jobLocation: doc.jobId?.location || job?.location || null,
    timeline: history,
    lastUpdateStatus: doc.status || "Applied",
    lastUpdateAt: lastUpdate?.changedAt || doc.updatedAt || doc.createdAt,
    isActive: isActiveStatus(doc.status || "Applied"),
    // A score whose résumé version differs from the stored snapshot is
    // historical; the viewer must not treat it as current.
    matchIsHistorical: Boolean(doc.match?.scoringVersion && !doc.match?.computedAt),
  };
};

export const postApplication = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Employer") {
    return next(new ErrorHandler("Employer not allowed to access this resource.", 400));
  }

  const jobId = req.body.jobId;
  if (!jobId) {
    return next(new ErrorHandler("Job ID is required.", 400));
  }

  const existingApplication = await Application.findOne({
    "applicantID.user": req.user._id,
    jobId,
  });

  if (existingApplication) {
    if (existingApplication.status === "Withdrawn") {
      return next(
        new ErrorHandler(
          "You withdrew this application. CareerBridge keeps one application per job, so it cannot be sent again.",
          409
        )
      );
    }
    return next(new ErrorHandler("You have already applied to this job.", 400));
  }

  const jobDetails = await Job.findById(jobId);
  if (!jobDetails) {
    return next(new ErrorHandler("Job not found!", 404));
  }

  const pastDeadline = jobDetails.deadline && new Date(jobDetails.deadline) < new Date();
  if (jobDetails.status === "Draft") {
    return next(new ErrorHandler("This job is not published yet.", 400));
  }
  if (jobDetails.expired || jobDetails.status === "Closed" || pastDeadline) {
    return next(
      new ErrorHandler("This job is closed and no longer accepting applications.", 400)
    );
  }

  // Contact details come from the profile unless the candidate reviewed and
  // edited them in the apply dialog. Nothing is invented.
  const name = String(req.body.name || req.user.name || "").trim();
  const email = String(req.body.email || req.user.email || "").trim();
  const phone = String(req.body.phone || req.user.phone || "").trim();
  const coverLetter = req.body.coverLetter ? String(req.body.coverLetter).trim() : "";
  const address = req.body.address ? String(req.body.address).trim() : "";

  if (!name || !email || !phone) {
    return next(
      new ErrorHandler(
        "Please add your name, email and phone number, or provide them with this application.",
        400
      )
    );
  }

  const applicantID = { user: req.user._id, role: "Job Seeker" };
  const employerID = { user: jobDetails.postedBy, role: "Employer" };

  let finalResume = null;
  let finalResumeText = null;

  if (req.files && Object.keys(req.files).length > 0 && req.files.resume) {
    const { resume } = req.files;
    const allowedFormats = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
    if (!allowedFormats.includes(resume.mimetype)) {
      return next(
        new ErrorHandler("Invalid file type. Please upload a PNG, JPEG, WEBP, or PDF file.", 400)
      );
    }

    try {
      const cloudinaryResponse = await cloudinary.uploader.upload(resume.tempFilePath, {
        resource_type: "auto",
      });
      finalResume = {
        public_id: cloudinaryResponse.public_id,
        url: cloudinaryResponse.secure_url,
      };
    } catch (error) {
      console.error("Cloudinary Error:", error.message);
      return next(
        new ErrorHandler("Failed to upload the résumé. Please try again.", 500)
      );
    }

    if (resume.mimetype === "application/pdf") {
      try {
        const dataBuffer = fs.readFileSync(resume.tempFilePath);
        const data = await pdfParse(dataBuffer);
        finalResumeText = data.text;
      } catch (parseError) {
        console.error(
          "PDF parse skipped (application continues, coverage stays pending):",
          parseError.message
        );
        finalResumeText = null;
      }
    }
  } else {
    const currentUser = await User.findById(req.user._id);
    if (!currentUser.resume || !currentUser.resume.url) {
      return next(
        new ErrorHandler("Please upload a résumé file or add one to your profile first.", 400)
      );
    }
    finalResume = currentUser.resume;
    finalResumeText = currentUser.resumeText;
  }

  try {
    const profileUser = await User.findById(req.user._id);
    const resumeVersion = resumeVersionOf(finalResumeText, finalResume);

    // Deterministic coverage: no provider call, no waiting.
    const coverage = computeCoverage(jobDetails.requiredSkills, finalResumeText, {
      candidateYears: profileUser?.resumeAnalysis?.experienceYears,
      experienceLevel: jobDetails.experienceLevel,
    });

    const statusHistory = [{ status: "Applied", changedAt: new Date(), actor: "candidate" }];

    const application = await Application.create({
      name,
      email,
      coverLetter,
      phone,
      address,
      applicantID,
      employerID,
      jobId,
      resume: finalResume,
      status: "Applied",
      statusVersion: 0,
      statusHistory,
      resumeVersion,
      match: toStoredMatch(coverage, { resumeVersion }),
      aiMatchScore: coverage.percent === null ? undefined : coverage.percent,
      matchingSkills: coverage.matchedSkills,
      missingSkills: coverage.missingSkills,
      aiStatus: finalResumeText ? "pending" : "skipped",
    });

    try {
      await Notification.create({
        user: employerID.user,
        type: "new-applicant",
        message: `New applicant ${name} applied for ${jobDetails.title}.`,
        application: application._id,
        job: jobDetails._id,
      });
    } catch (notifError) {
      console.error("Notification create failed:", notifError.message);
    }

    res.status(200).json({
      success: true,
      message: "Application submitted.",
      // A new application never has an interview yet; the key is present so
      // every list and detail response has the same shape.
      application: { ...withTimeline(application), interview: null },
    });

    // An optional AI sentence. It never changes the coverage number.
    if (finalResumeText && profileUser?.resumeAnalysis) {
      (async () => {
        try {
          const matchData = await matchJobToCandidate(profileUser.resumeAnalysis, finalResumeText, {
            title: jobDetails.title,
            description: jobDetails.description,
            requiredSkills: jobDetails.requiredSkills,
            experienceLevel: jobDetails.experienceLevel,
          });
          await Application.updateOne(
            { _id: application._id, "match.scoringVersion": coverage.scoringVersion },
            { $set: { aiExplanation: matchData.explanation || "", aiStatus: "done" } }
          );
        } catch (aiError) {
          console.error("AI explanation skipped:", aiError.message);
          await Application.updateOne({ _id: application._id }, { $set: { aiStatus: "failed" } });
        }
      })();
    }
  } catch (error) {
    if (error.code === 11000) {
      return next(new ErrorHandler("You have already applied to this job.", 400));
    }
    return next(error);
  }
});

export const employerGetAllApplications = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Job Seeker") {
    return next(new ErrorHandler("Job Seeker not allowed to access this resource.", 400));
  }
  const applications = await Application.find({ "employerID.user": req.user._id })
    .populate("jobId", "title category location companyName deadline status expired")
    .sort({ createdAt: -1 });
  const rows = await attachInterviews(applications.map((app) => withTimeline(app)));
  res.status(200).json({ success: true, applications: rows });
});

export const jobseekerGetAllApplications = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Employer") {
    return next(new ErrorHandler("Employer not allowed to access this resource.", 400));
  }
  const applications = await Application.find({ "applicantID.user": req.user._id })
    .populate("jobId", "title category location companyName deadline status expired")
    .sort({ createdAt: -1 });
  const rows = await attachInterviews(applications.map((app) => withTimeline(app)));
  res.status(200).json({ success: true, applications: rows });
});

// Withdrawal is a status transition owned by the candidate. The old DELETE
// route maps here too, so a cached tab can no longer erase the record.
export const withdrawApplication = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Employer") {
    return next(new ErrorHandler("Employer not allowed to access this resource.", 400));
  }
  const { id } = req.params;
  const application = await Application.findById(id);
  if (!application) {
    return next(new ErrorHandler("Application not found!", 404));
  }
  if (application.applicantID.user.toString() !== req.user._id.toString()) {
    return next(new ErrorHandler("You are not authorized to withdraw this application.", 403));
  }

  // Already withdrawn: a retry is a no-op, not a second event.
  if (application.status === "Withdrawn") {
    return res.status(200).json({
      success: true,
      message: "This application is already withdrawn.",
      unchanged: true,
      application: withTimeline(application),
    });
  }
  if (!WITHDRAWABLE.includes(application.status || "Applied")) {
    return next(
      new ErrorHandler(
        `An application marked ${application.status} cannot be withdrawn. Contact the employer instead.`,
        409
      )
    );
  }

  const expected = req.body?.expectedStatus;
  if (expected && expected !== application.status) {
    return next(
      new ErrorHandler(
        "This application changed since you last loaded it. Reload the page and try again.",
        409
      )
    );
  }

  // Conditional update: only the version we read can be withdrawn, so a stale
  // tab cannot undo a newer employer change.
  const updated = await Application.findOneAndUpdate(
    { _id: application._id, status: application.status, statusVersion: application.statusVersion },
    {
      $set: { status: "Withdrawn", withdrawnAt: new Date() },
      $inc: { statusVersion: 1 },
      $push: {
        statusHistory: {
          status: "Withdrawn",
          changedAt: new Date(),
          changedBy: req.user._id,
          actor: "candidate",
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    return next(
      new ErrorHandler(
        "This application changed since you last loaded it. Reload the page and try again.",
        409
      )
    );
  }

  // A withdrawal ends the meeting too, so no interview stays live on a closed
  // application.
  const cancelledInterview = await cancelInterviewForApplication(
    updated,
    "The candidate withdrew the application.",
    req.user._id
  );

  try {
    const jobDoc = await Job.findById(updated.jobId).select("title");
    await Notification.create({
      user: updated.employerID.user,
      type: "status-changed",
      message: `${updated.name} withdrew their application for "${jobDoc ? jobDoc.title : "a job"}".${cancelledInterview ? " The scheduled interview was cancelled." : ""}`,
      application: updated._id,
      job: updated.jobId,
    });
  } catch (notifError) {
    console.error("Notification create failed:", notifError.message);
  }

  res.status(200).json({
    success: true,
    message: "Application withdrawn.",
    application: withTimeline(updated),
  });
});

export const updateApplicationStatus = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Job Seeker") {
    return next(new ErrorHandler("Job Seeker not allowed to access this resource.", 400));
  }
  const { id } = req.params;
  const { status, expectedStatus, expectedVersion } = req.body;
  if (!status) {
    return next(new ErrorHandler("Please provide a status.", 400));
  }
  if (status === "Withdrawn") {
    return next(
      new ErrorHandler("Only the candidate can withdraw an application.", 400)
    );
  }
  if (!EMPLOYER_STATUSES.includes(status)) {
    return next(
      new ErrorHandler(`Invalid status. Allowed values: ${EMPLOYER_STATUSES.join(", ")}.`, 400)
    );
  }

  const application = await Application.findById(id);
  if (!application) {
    return next(new ErrorHandler("Application not found!", 404));
  }
  if (application.employerID.user.toString() !== req.user._id.toString()) {
    return next(new ErrorHandler("You are not authorized to update this application.", 403));
  }
  if (application.status === "Withdrawn") {
    return next(
      new ErrorHandler("This application was withdrawn by the candidate and cannot be changed.", 409)
    );
  }

  // A retry or a repeated stage is a no-op: no duplicate history, no second
  // notification.
  if (status === application.status) {
    return res.status(200).json({
      success: true,
      message: `Status is already ${status}.`,
      unchanged: true,
      application: withTimeline(application),
    });
  }

  const allowedNext = ALLOWED_TRANSITIONS[application.status] || [];
  if (!allowedNext.includes(status)) {
    return next(
      new ErrorHandler(`Invalid status transition: ${application.status} → ${status}.`, 400)
    );
  }

  if (expectedStatus && expectedStatus !== application.status) {
    return next(
      new ErrorHandler(
        "This application changed since you loaded it. Reload the list before changing the stage.",
        409
      )
    );
  }
  if (expectedVersion !== undefined && Number(expectedVersion) !== application.statusVersion) {
    return next(
      new ErrorHandler(
        "This application changed since you loaded it. Reload the list before changing the stage.",
        409
      )
    );
  }

  const updated = await Application.findOneAndUpdate(
    { _id: application._id, status: application.status, statusVersion: application.statusVersion },
    {
      $set: { status },
      $inc: { statusVersion: 1 },
      $push: {
        statusHistory: {
          status,
          changedAt: new Date(),
          changedBy: req.user._id,
          actor: "employer",
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    return next(
      new ErrorHandler(
        "This application changed since you loaded it. Reload the list before changing the stage.",
        409
      )
    );
  }

  // A rejection closes the hiring conversation, so its interview is closed too.
  const cancelledInterview =
    status === "Rejected"
      ? await cancelInterviewForApplication(
          updated,
          "The employer closed the application.",
          req.user._id
        )
      : null;

  try {
    const jobDoc = await Job.findById(updated.jobId).select("title");
    await Notification.create({
      user: updated.applicantID.user,
      type: "status-changed",
      message: `Your application for "${jobDoc ? jobDoc.title : "a job"}" moved to ${status}.${cancelledInterview ? " The scheduled interview was cancelled." : ""}`,
      application: updated._id,
      job: updated.jobId,
    });
  } catch (notifError) {
    console.error("Notification create failed:", notifError.message);
  }

  res.status(200).json({
    success: true,
    message: "Application status updated.",
    application: withTimeline(updated),
  });
});

// Résumé access is checked per request: the candidate who owns the application
// or the employer who owns the job. Nothing else gets the file.
export const getApplicationResume = catchAsyncErrors(async (req, res, next) => {
  const { id } = req.params;
  const application = await Application.findById(id);
  if (!application) {
    return next(new ErrorHandler("Application not found!", 404));
  }
  const viewerId = req.user._id.toString();
  const isApplicant = application.applicantID.user.toString() === viewerId;
  const isEmployer = application.employerID.user.toString() === viewerId;
  if (!isApplicant && !isEmployer) {
    return next(new ErrorHandler("You are not authorized to open this résumé.", 403));
  }
  if (!application.resume?.url) {
    return next(new ErrorHandler("This application has no résumé file.", 404));
  }
  res.status(200).json({
    success: true,
    resume: application.resume,
  });
});
