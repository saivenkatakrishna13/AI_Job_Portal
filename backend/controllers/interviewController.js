import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";
import ErrorHandler from "../middlewares/error.js";
import { Interview, INTERVIEW_MODES } from "../models/interviewSchema.js";
import { Application } from "../models/applicationSchema.js";
import { Job } from "../models/jobSchema.js";
import { Notification } from "../models/notificationSchema.js";

// Stages that may hold an interview. Applied is too early and the closed
// stages are final, so both are refused with a clear message.
const INTERVIEWABLE_STAGES = ["Shortlisted", "Interview"];

const timezoneIsValid = (zone) => {
  if (!zone || typeof zone !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

const parseSlot = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// Same validation on every path that sets a time.
const validateSlot = ({ scheduledAt, durationMinutes, timezone, mode, meetingDetails }) => {
  const date = parseSlot(scheduledAt);
  if (!date) return "Please choose a valid date and time.";
  if (date.getTime() < Date.now() + 60 * 1000) {
    return "Choose a time in the future.";
  }
  const duration = Number(durationMinutes);
  if (!Number.isFinite(duration) || duration < 15 || duration > 480) {
    return "Duration must be between 15 and 480 minutes.";
  }
  if (!timezoneIsValid(timezone)) {
    return "Please choose a valid time zone.";
  }
  if (!INTERVIEW_MODES.includes(mode)) {
    return `Choose an interview mode: ${INTERVIEW_MODES.join(", ")}.`;
  }
  const details = String(meetingDetails || "").trim();
  if (mode === "Video call" && !/^https?:\/\//i.test(details)) {
    return "A video interview needs a meeting link that starts with http.";
  }
  if (mode === "On-site" && details.length < 5) {
    return "An on-site interview needs an address.";
  }
  if (mode === "Phone call" && !/[\d+]/.test(details)) {
    return "A phone interview needs a phone number.";
  }
  return null;
};

const participantRole = (interview, userId) => {
  const id = String(userId);
  if (String(interview.candidate) === id) return "candidate";
  if (String(interview.employer) === id) return "employer";
  return null;
};

const notify = async (payload) => {
  try {
    await Notification.create({ type: "interview", ...payload });
  } catch (error) {
    // A notification hiccup must never undo a confirmed interview.
    console.error("Interview notification failed:", error.message);
  }
};

const localLabel = (date, timezone) => {
  try {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timezone,
    }).format(new Date(date));
  } catch {
    return new Date(date).toISOString();
  }
};

const withJob = async (interview) => {
  const doc = interview.toObject ? interview.toObject() : interview;
  const job = await Job.findById(doc.job).select("title companyName location");
  return {
    ...doc,
    jobTitle: job?.title || null,
    companyName: job?.companyName || null,
    jobLocation: job?.location || null,
    localTime: localLabel(doc.scheduledAt, doc.timezone),
  };
};

const interviewSummary = (interview) => {
  if (!interview) return null;
  const doc = interview.toObject ? interview.toObject() : interview;
  return {
    _id: doc._id,
    status: doc.status,
    scheduledAt: doc.scheduledAt,
    durationMinutes: doc.durationMinutes,
    timezone: doc.timezone,
    mode: doc.mode,
    meetingDetails: doc.meetingDetails,
    note: doc.note,
    changeRequest: doc.changeRequest,
    cancelledAt: doc.cancelledAt,
    cancelReason: doc.cancelReason,
    version: doc.version,
    localTime: localLabel(doc.scheduledAt, doc.timezone),
  };
};

// Attach the live interview to application rows, so every list shows the same
// meeting the interview record holds.
export const attachInterviews = async (applications) => {
  if (!applications.length) return applications;
  // Every interview is loaded, newest first, so a cancelled meeting still
  // appears with its reason and history. The live one wins when both exist.
  const interviews = await Interview.find({
    application: { $in: applications.map((app) => app._id) },
  })
    .sort({ active: -1, createdAt: -1 })
    .lean();
  const byApplication = new Map();
  for (const item of interviews) {
    const key = String(item.application);
    if (!byApplication.has(key)) byApplication.set(key, item);
  }
  return applications.map((app) => {
    const doc = typeof app.toObject === "function" ? app.toObject() : { ...app };
    return {
      ...doc,
      interview: interviewSummary(byApplication.get(String(doc._id))),
    };
  });
};

// Move the application to Interview when the stage allows it, and record the
// event once. A refused transition does not block the interview itself.
const moveApplicationToInterview = async (application, userId) => {
  if (!application.status || application.status === "Interview") return application;
  if (!INTERVIEWABLE_STAGES.includes(application.status)) return application;
  const updated = await Application.findOneAndUpdate(
    { _id: application._id, status: application.status },
    {
      $set: { status: "Interview" },
      $inc: { statusVersion: 1 },
      $push: {
        statusHistory: {
          status: "Interview",
          changedAt: new Date(),
          changedBy: userId,
          actor: "employer",
        },
      },
    },
    { new: true }
  );
  return updated || application;
};

export const proposeInterview = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Job Seeker") {
    return next(new ErrorHandler("Only the employer can propose an interview.", 403));
  }
  const { applicationId } = req.body;
  if (!applicationId) {
    return next(new ErrorHandler("Please provide the application.", 400));
  }
  const application = await Application.findById(applicationId);
  if (!application) {
    return next(new ErrorHandler("Application not found.", 404));
  }
  if (application.employerID.user.toString() !== req.user._id.toString()) {
    return next(new ErrorHandler("You are not authorized to schedule this interview.", 403));
  }
  if (!INTERVIEWABLE_STAGES.includes(application.status)) {
    return next(
      new ErrorHandler(
        `An interview can be scheduled only after an application is Shortlisted. This one is ${application.status}.`,
        409
      )
    );
  }

  const problem = validateSlot(req.body);
  if (problem) return next(new ErrorHandler(problem, 400));

  const existing = await Interview.findOne({ application: application._id, active: true });
  if (existing) {
    return next(
      new ErrorHandler(
        "An interview is already scheduled for this application. Change that time instead of adding a second one.",
        409
      )
    );
  }

  let interview;
  try {
    interview = await Interview.create({
      application: application._id,
      job: application.jobId,
      employer: application.employerID.user,
      candidate: application.applicantID.user,
      status: "Proposed",
      scheduledAt: new Date(req.body.scheduledAt),
      durationMinutes: Number(req.body.durationMinutes),
      timezone: req.body.timezone,
      mode: req.body.mode,
      meetingDetails: String(req.body.meetingDetails || "").trim(),
      note: String(req.body.note || "").trim(),
      proposedBy: req.user._id,
      version: 1,
      active: true,
      history: [
        {
          action: "Proposed",
          by: req.user._id,
          actor: "employer",
          note: String(req.body.note || "").trim(),
          scheduledAt: new Date(req.body.scheduledAt),
          status: "Proposed",
        },
      ],
    });
  } catch (error) {
    if (error.code === 11000) {
      return next(
        new ErrorHandler("An interview is already scheduled for this application.", 409)
      );
    }
    throw error;
  }

  const updatedApplication = await moveApplicationToInterview(application, req.user._id);

  const job = await Job.findById(application.jobId).select("title companyName");
  await notify({
    user: application.applicantID.user,
    message: `${job?.companyName || "The employer"} proposed an interview for "${job?.title || "a job"}" on ${localLabel(interview.scheduledAt, interview.timezone)} (${interview.timezone}). Confirm it or request another time.`,
    application: application._id,
    job: application.jobId,
  });

  res.status(201).json({
    success: true,
    message: "Interview proposed. The candidate can confirm it.",
    interview: await withJob(interview),
    application: updatedApplication,
  });
});

export const getInterviewForApplication = catchAsyncErrors(async (req, res, next) => {
  const { applicationId } = req.params;
  const application = await Application.findById(applicationId);
  if (!application) return next(new ErrorHandler("Application not found.", 404));
  const viewer = String(req.user._id);
  const allowed =
    application.applicantID.user.toString() === viewer ||
    application.employerID.user.toString() === viewer;
  if (!allowed) {
    return next(new ErrorHandler("You are not authorized to view this interview.", 403));
  }
  const interview = await Interview.findOne({ application: applicationId, active: true });
  res.status(200).json({
    success: true,
    interview: interview ? await withJob(interview) : null,
  });
});

export const getInterview = catchAsyncErrors(async (req, res, next) => {
  const interview = await Interview.findById(req.params.id);
  if (!interview) return next(new ErrorHandler("Interview not found.", 404));
  if (!participantRole(interview, req.user._id)) {
    return next(new ErrorHandler("You are not authorized to view this interview.", 403));
  }
  res.status(200).json({ success: true, interview: await withJob(interview) });
});

export const listMyInterviews = catchAsyncErrors(async (req, res, next) => {
  const role = req.user.role === "Employer" ? "employer" : "candidate";
  const interviews = await Interview.find({ [role]: req.user._id })
    .sort({ scheduledAt: 1 })
    .populate("application", "name email status jobId")
    .lean();

  const jobIds = [...new Set(interviews.map((item) => String(item.job)))];
  const jobs = await Job.find({ _id: { $in: jobIds } }).select("title companyName location").lean();
  const jobsById = new Map(jobs.map((job) => [String(job._id), job]));

  res.status(200).json({
    success: true,
    interviews: interviews.map((item) => {
      const job = jobsById.get(String(item.job));
      return {
        ...item,
        jobTitle: job?.title || null,
        companyName: job?.companyName || null,
        jobLocation: job?.location || null,
        candidateName: item.application?.name || null,
        applicationStatus: item.application?.status || null,
        localTime: localLabel(item.scheduledAt, item.timezone),
      };
    }),
  });
});

const loadForParticipant = async (id, userId) => {
  const interview = await Interview.findById(id);
  if (!interview) {
    const error = new ErrorHandler("Interview not found.", 404);
    return { error };
  }
  const role = participantRole(interview, userId);
  if (!role) {
    return { error: new ErrorHandler("You are not authorized to change this interview.", 403) };
  }
  return { interview, role };
};

const staleCheck = (interview, req, next) => {
  const expected = req.body.expectedVersion;
  if (expected !== undefined && Number(expected) !== interview.version) {
    next(
      new ErrorHandler(
        "This interview changed since you loaded it. Reload before trying again.",
        409
      )
    );
    return true;
  }
  return false;
};

const inactiveCheck = (interview, next) => {
  if (interview.status === "Cancelled" || interview.active === false) {
    next(new ErrorHandler("This interview was cancelled. Propose a new time instead.", 409));
    return true;
  }
  return false;
};

export const confirmInterview = catchAsyncErrors(async (req, res, next) => {
  const { interview, role, error } = await loadForParticipant(req.params.id, req.user._id);
  if (error) return next(error);
  if (role !== "candidate") {
    return next(new ErrorHandler("Only the candidate can confirm an interview.", 403));
  }
  if (inactiveCheck(interview, next)) return undefined;
  if (staleCheck(interview, req, next)) return undefined;
  if (interview.status === "Confirmed") {
    return res.status(200).json({
      success: true,
      message: "This interview is already confirmed.",
      unchanged: true,
      interview: await withJob(interview),
    });
  }

  const updated = await Interview.findOneAndUpdate(
    { _id: interview._id, version: interview.version },
    {
      $set: { status: "Confirmed" },
      $inc: { version: 1 },
      $push: {
        history: {
          action: "Confirmed",
          by: req.user._id,
          actor: "candidate",
          scheduledAt: interview.scheduledAt,
          status: "Confirmed",
        },
      },
    },
    { new: true }
  );
  if (!updated) {
    return next(
      new ErrorHandler("This interview changed since you loaded it. Reload and try again.", 409)
    );
  }

  const job = await Job.findById(updated.job).select("title companyName");
  await notify({
    user: updated.employer,
    message: `The interview for "${job?.title || "a job"}" on ${localLabel(updated.scheduledAt, updated.timezone)} (${updated.timezone}) is confirmed.`,
    application: updated.application,
    job: updated.job,
  });

  res.status(200).json({
    success: true,
    message: "Interview confirmed.",
    interview: await withJob(updated),
  });
});

export const requestInterviewChange = catchAsyncErrors(async (req, res, next) => {
  const { interview, role, error } = await loadForParticipant(req.params.id, req.user._id);
  if (error) return next(error);
  if (role !== "candidate") {
    return next(new ErrorHandler("Only the candidate can request another time.", 403));
  }
  if (inactiveCheck(interview, next)) return undefined;
  if (staleCheck(interview, req, next)) return undefined;

  const message = String(req.body.message || "").trim();
  if (message.length < 10) {
    return next(
      new ErrorHandler("Please say which times suit you, in at least 10 characters.", 400)
    );
  }
  let preferredAt = null;
  if (req.body.preferredAt) {
    preferredAt = parseSlot(req.body.preferredAt);
    if (!preferredAt) {
      return next(new ErrorHandler("Please provide a valid preferred date and time.", 400));
    }
    if (preferredAt.getTime() < Date.now()) {
      return next(new ErrorHandler("The preferred time must be in the future.", 400));
    }
  }

  const updated = await Interview.findOneAndUpdate(
    { _id: interview._id, version: interview.version },
    {
      $set: {
        status: "Change requested",
        changeRequest: {
          preferredAt,
          message,
          requestedBy: req.user._id,
          requestedAt: new Date(),
        },
      },
      $inc: { version: 1 },
      $push: {
        history: {
          action: "Change requested",
          by: req.user._id,
          actor: "candidate",
          note: message,
          scheduledAt: interview.scheduledAt,
          status: "Change requested",
        },
      },
    },
    { new: true }
  );
  if (!updated) {
    return next(
      new ErrorHandler("This interview changed since you loaded it. Reload and try again.", 409)
    );
  }

  const job = await Job.findById(updated.job).select("title companyName");
  await notify({
    user: updated.employer,
    message: `The candidate asked for another time for "${job?.title || "a job"}". They wrote: ${message}`,
    application: updated.application,
    job: updated.job,
  });

  res.status(200).json({
    success: true,
    message: "Your request was sent to the employer.",
    interview: await withJob(updated),
  });
});

export const rescheduleInterview = catchAsyncErrors(async (req, res, next) => {
  const { interview, role, error } = await loadForParticipant(req.params.id, req.user._id);
  if (error) return next(error);
  if (role !== "employer") {
    return next(new ErrorHandler("Only the employer can set a new interview time.", 403));
  }
  if (inactiveCheck(interview, next)) return undefined;
  if (staleCheck(interview, req, next)) return undefined;

  const problem = validateSlot(req.body);
  if (problem) return next(new ErrorHandler(problem, 400));

  const updated = await Interview.findOneAndUpdate(
    { _id: interview._id, version: interview.version },
    {
      $set: {
        status: "Proposed",
        scheduledAt: new Date(req.body.scheduledAt),
        durationMinutes: Number(req.body.durationMinutes),
        timezone: req.body.timezone,
        mode: req.body.mode,
        meetingDetails: String(req.body.meetingDetails || "").trim(),
        note: String(req.body.note || "").trim(),
        changeRequest: { preferredAt: null, message: "", requestedAt: null },
      },
      $inc: { version: 1 },
      $push: {
        history: {
          action: "Rescheduled",
          by: req.user._id,
          actor: "employer",
          note: String(req.body.note || "").trim(),
          scheduledAt: new Date(req.body.scheduledAt),
          status: "Proposed",
        },
      },
    },
    { new: true }
  );
  if (!updated) {
    return next(
      new ErrorHandler("This interview changed since you loaded it. Reload and try again.", 409)
    );
  }

  const job = await Job.findById(updated.job).select("title companyName");
  await notify({
    user: updated.candidate,
    message: `A new interview time was proposed for "${job?.title || "a job"}": ${localLabel(updated.scheduledAt, updated.timezone)} (${updated.timezone}).`,
    application: updated.application,
    job: updated.job,
  });

  res.status(200).json({
    success: true,
    message: "New time proposed. The candidate can confirm it.",
    interview: await withJob(updated),
  });
});

export const cancelInterview = catchAsyncErrors(async (req, res, next) => {
  const { interview, role, error } = await loadForParticipant(req.params.id, req.user._id);
  if (error) return next(error);
  if (interview.status === "Cancelled" || interview.active === false) {
    return res.status(200).json({
      success: true,
      message: "This interview is already cancelled.",
      unchanged: true,
      interview: await withJob(interview),
    });
  }
  if (staleCheck(interview, req, next)) return undefined;

  const reason = String(req.body.reason || "").trim();
  if (reason.length < 5) {
    return next(new ErrorHandler("Please give a short reason for cancelling.", 400));
  }

  const updated = await Interview.findOneAndUpdate(
    { _id: interview._id, version: interview.version },
    {
      $set: {
        status: "Cancelled",
        active: false,
        cancelledBy: req.user._id,
        cancelledAt: new Date(),
        cancelReason: reason,
      },
      $inc: { version: 1 },
      $push: {
        history: {
          action: "Cancelled",
          by: req.user._id,
          actor: role,
          note: reason,
          scheduledAt: interview.scheduledAt,
          status: "Cancelled",
        },
      },
    },
    { new: true }
  );
  if (!updated) {
    return next(
      new ErrorHandler("This interview changed since you loaded it. Reload and try again.", 409)
    );
  }

  const recipient = role === "candidate" ? updated.employer : updated.candidate;
  const job = await Job.findById(updated.job).select("title companyName");
  await notify({
    user: recipient,
    message:
      role === "candidate"
        ? `The candidate cancelled the interview for "${job?.title || "a job"}". Reason: ${reason}`
        : `The employer cancelled the interview for "${job?.title || "a job"}". Reason: ${reason}`,
    application: updated.application,
    job: updated.job,
  });

  res.status(200).json({
    success: true,
    message: "Interview cancelled.",
    interview: await withJob(updated),
  });
});

// Called when an application is withdrawn or rejected: the meeting is over, so
// the live interview is closed with a recorded reason instead of dangling.
export const cancelInterviewForApplication = async (application, reason, actorId) => {
  const interview = await Interview.findOne({ application: application._id, active: true });
  if (!interview) return null;
  interview.status = "Cancelled";
  interview.active = false;
  interview.cancelledBy = actorId;
  interview.cancelledAt = new Date();
  interview.cancelReason = reason;
  interview.version += 1;
  interview.history.push({
    action: "Cancelled",
    by: actorId,
    actor: "system",
    note: reason,
    scheduledAt: interview.scheduledAt,
    status: "Cancelled",
  });
  await interview.save();
  return interview;
};
