import crypto from "crypto";
import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";
import ErrorHandler from "../middlewares/error.js";
import { Job } from "../models/jobSchema.js";
import {
  analyzeResume,
  getSkillGap,
  getInterviewQuestions as buildInterviewQuestions,
} from "../services/aiService.js";
import { computeCoverage } from "../services/matchService.js";

export const getResumeAnalysis = catchAsyncErrors(async (req, res, next) => {
  const user = req.user;
  if (!user.resumeText) {
    return next(new ErrorHandler("No resume text found. Please upload a PDF resume first.", 400));
  }

  // Assuming resumeText hasn't changed, we could cache this.
  // For now, we will compute it if not present.
  if (!user.resumeAnalysis) {
    const analysis = await analyzeResume(user.resumeText);
    user.resumeAnalysis = analysis;
    await user.save();
  }

  res.status(200).json({
    success: true,
    analysis: user.resumeAnalysis
  });
});

export const checkJobMatch = catchAsyncErrors(async (req, res, next) => {
  const { jobId } = req.body;
  if (!jobId) return next(new ErrorHandler("Job ID is required.", 400));

  const job = await Job.findById(jobId);
  if (!job) return next(new ErrorHandler("Job not found.", 404));

  const user = req.user;
  if (!user.resumeText) {
    return next(new ErrorHandler("No résumé text found to match against.", 400));
  }

  // Deterministic required-skill coverage: no provider call, no waiting, and
  // the same number the search list and the application record show.
  const matchData = computeCoverage(job.requiredSkills, user.resumeText, {
    candidateYears: user.resumeAnalysis?.experienceYears,
    experienceLevel: job.experienceLevel,
  });

  res.status(200).json({
    success: true,
    matchData,
  });
});

export const getJobSkillGap = catchAsyncErrors(async (req, res, next) => {
  const { jobId } = req.body;
  if (!jobId) return next(new ErrorHandler("Job ID is required.", 400));

  const job = await Job.findById(jobId);
  if (!job) return next(new ErrorHandler("Job not found.", 404));

  const user = req.user;
  if (!user.resumeText) {
    return next(new ErrorHandler("No resume text found.", 400));
  }

  const skillGapData = await getSkillGap(user.resumeText, job);

  res.status(200).json({
    success: true,
    skillGapData
  });
});

export const getInterviewQuestions = catchAsyncErrors(async (req, res, next) => {
  const { jobId } = req.body;
  if (!jobId) return next(new ErrorHandler("Job ID is required.", 400));

  const job = await Job.findById(jobId);
  if (!job) return next(new ErrorHandler("Job not found.", 404));

  const user = req.user;
  if (!user.resumeText) {
    return next(new ErrorHandler("No resume text found. Please upload a PDF resume first.", 400));
  }

  const data = await buildInterviewQuestions(user.resumeText, job);

  res.status(200).json({
    success: true,
    questions: data.questions,
  });
});
