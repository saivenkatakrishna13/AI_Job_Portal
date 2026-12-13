import { catchAsyncErrors } from "../middlewares/catchAsyncError.js";
import { Job, CURRENCIES, PAY_PERIODS } from "../models/jobSchema.js";
import { SavedJob } from "../models/savedJobSchema.js";
import { User } from "../models/userSchema.js";
import ErrorHandler from "../middlewares/error.js";
import { computeCoverage } from "../services/matchService.js";

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Sorting happens in MongoDB, before pagination, on the real publication date
// with a unique tie-breaker so no row can repeat or vanish between pages.
const SORTS = {
  newest: { publishedAt: -1, jobPostedOn: -1, _id: -1 },
  oldest: { publishedAt: 1, jobPostedOn: 1, _id: 1 },
  deadline: { deadline: 1, _id: 1 },
};

const salaryCeiling = (job) => Number(job.fixedSalary || job.salaryTo || 0);

const validateSalary = (body) => {
  const hasFixed = body.fixedSalary !== undefined && body.fixedSalary !== null && body.fixedSalary !== "";
  const hasFrom = body.salaryFrom !== undefined && body.salaryFrom !== null && body.salaryFrom !== "";
  const hasTo = body.salaryTo !== undefined && body.salaryTo !== null && body.salaryTo !== "";

  if (hasFixed && (hasFrom || hasTo)) {
    return "Enter either a fixed salary or a salary range, not both.";
  }
  const amounts = [hasFixed ? body.fixedSalary : null, hasFrom ? body.salaryFrom : null, hasTo ? body.salaryTo : null]
    .filter((value) => value !== null);
  for (const amount of amounts) {
    const number = Number(amount);
    if (!Number.isFinite(number) || number <= 0) {
      return "Salary amounts must be positive numbers.";
    }
  }
  if (hasFrom && hasTo && Number(body.salaryFrom) > Number(body.salaryTo)) {
    return "The minimum salary cannot be higher than the maximum.";
  }
  if (hasFrom !== hasTo) {
    return "Enter both the minimum and the maximum salary for a range.";
  }
  if (amounts.length > 0) {
    if (!body.currency || !CURRENCIES.includes(body.currency)) {
      return "Choose a currency for the salary.";
    }
    if (!body.payPeriod || !PAY_PERIODS.includes(body.payPeriod)) {
      return "Choose a pay period (year, month, day, hour or project).";
    }
  }
  return null;
};

// Every published job must be complete. Drafts may be incomplete and stay
// private. The same rule applies to a draft that becomes published.
const validatePublishable = (body, { requireSkills = true } = {}) => {
  if (!body.description || String(body.description).trim().length < 30) {
    return "Please write a description of at least 30 characters.";
  }
  for (const key of ["category", "country", "city"]) {
    if (!body[key] || !String(body[key]).trim()) {
      return `Please provide the ${key === "country" ? "country" : key}.`;
    }
  }
  if (requireSkills && (!body.requiredSkills || body.requiredSkills.length === 0)) {
    return "Please list at least one required skill.";
  }
  return null;
};

export const getAllJobs = catchAsyncErrors(async (req, res, next) => {
  const {
    search,
    category,
    city,
    location,
    jobType,
    workMode,
    experienceLevel,
    salaryMin,
    salaryMax,
    currency,
    skills,
    sort = "newest",
    page = 1,
    limit = 10,
  } = req.query;

  const pageNumber = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(limit) || 10));

  const filters = [];

  // Drafts are private, closed jobs are hidden, and a passed deadline counts
  // as closed everywhere.
  const query = { expired: { $ne: true }, status: { $nin: ["Draft", "Closed"] } };
  filters.push({ $or: [{ deadline: null }, { deadline: { $gte: new Date() } }] });

  if (search) {
    const searchRegex = escapeRegex(search);
    filters.push({
      $or: [
        { title: { $regex: searchRegex, $options: "i" } },
        { companyName: { $regex: searchRegex, $options: "i" } },
        { description: { $regex: searchRegex, $options: "i" } },
        { requiredSkills: { $regex: searchRegex, $options: "i" } },
      ],
    });
  }

  if (category) query.category = category;
  if (jobType) query.jobType = jobType;
  if (workMode) query.workMode = workMode;
  if (experienceLevel) query.experienceLevel = experienceLevel;
  if (city) query.city = { $regex: escapeRegex(city), $options: "i" };
  if (location) {
    filters.push({
      $or: [
        { city: { $regex: escapeRegex(location), $options: "i" } },
        { country: { $regex: escapeRegex(location), $options: "i" } },
        { location: { $regex: escapeRegex(location), $options: "i" } },
      ],
    });
  }

  // Salary filtering only compares like units: same currency, same pay period.
  if (salaryMin || salaryMax) {
    if (!currency) {
      return next(
        new ErrorHandler("Choose a currency before filtering by salary.", 400)
      );
    }
    const min = salaryMin ? Number(salaryMin) : 0;
    const max = salaryMax ? Number(salaryMax) : Number.MAX_SAFE_INTEGER;
    query.currency = currency;
    filters.push({
      $or: [
        { fixedSalary: { $gte: min, $lte: max } },
        { salaryFrom: { $lte: max }, salaryTo: { $gte: min } },
      ],
    });
  }

  if (skills) {
    const skillsArray = String(skills)
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean);
    if (skillsArray.length) query.requiredSkills = { $in: skillsArray };
  }

  if (filters.length) query.$and = filters;

  const sortKey = SORTS[sort] ? sort : "newest";
  const sortSpec = { ...SORTS[sortKey] };

  const [jobs, totalJobs] = await Promise.all([
    Job.find(query)
      .sort(sortSpec)
      .skip((pageNumber - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Job.countDocuments(query),
  ]);

  // Facet counts come from their own aggregation, so a category outside the
  // current page is still countable.
  const facets = await Job.aggregate([
    { $match: query },
    {
      $facet: {
        categories: [{ $group: { _id: "$category", count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }],
        workModes: [{ $group: { _id: "$workMode", count: { $sum: 1 } } }],
      },
    },
  ]);

  const categoryFacets = (facets[0]?.categories || [])
    .filter((row) => row._id)
    .map((row) => ({ name: row._id, count: row.count }));

  // Candidate-only: attach the same coverage contract the rest of the product
  // uses. One résumé read, no AI call per result.
  let matchByJob = null;
  if (req.user && req.user.role === "Job Seeker" && req.user.resumeText) {
    const candidate = await User.findById(req.user._id).select("resumeText resumeAnalysis");
    if (candidate?.resumeText) {
      matchByJob = new Map();
      for (const job of jobs) {
        matchByJob.set(
          String(job._id),
          computeCoverage(job.requiredSkills, candidate.resumeText, {
            candidateYears: candidate.resumeAnalysis?.experienceYears,
            experienceLevel: job.experienceLevel,
          })
        );
      }
    }
  }

  const payload = jobs.map((job) => {
    const status = job.status || (job.expired ? "Closed" : "Published");
    return {
      ...job,
      status,
      // Legacy rows have no currency or pay period: flag it, never guess.
      salaryIsSpecified: Boolean(job.currency && job.payPeriod),
      match: matchByJob ? matchByJob.get(String(job._id)) : null,
    };
  });

  if (sortKey === "salary") {
    // Only same-unit amounts were compared, so this ordering is honest.
    payload.sort((a, b) => salaryCeiling(b) - salaryCeiling(a));
  }

  res.status(200).json({
    success: true,
    jobs: payload,
    totalJobs,
    totalPages: Math.max(1, Math.ceil(totalJobs / pageSize)),
    currentPage: pageNumber,
    pageSize,
    sort: sortKey,
    facets: { categories: categoryFacets },
  });
});

export const postJob = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Job Seeker") {
    return next(new ErrorHandler("Job Seeker not allowed to access this resource.", 400));
  }
  const {
    title,
    companyName,
    description,
    category,
    country,
    city,
    location,
    fixedSalary,
    salaryFrom,
    salaryTo,
    currency,
    payPeriod,
    requiredSkills,
    jobType,
    workMode,
    experienceLevel,
    deadline,
    status,
  } = req.body;

  const isDraft = status === "Draft";

  if (!title || String(title).trim().length < 3) {
    return next(new ErrorHandler("Please provide a job title of at least 3 characters.", 400));
  }

  const body = {
    description,
    category,
    country,
    city,
    requiredSkills: Array.isArray(requiredSkills)
      ? requiredSkills.map((skill) => String(skill).trim()).filter(Boolean)
      : [],
    fixedSalary,
    salaryFrom,
    salaryTo,
    currency,
    payPeriod,
  };

  if (!isDraft) {
    const publishError = validatePublishable(body);
    if (publishError) return next(new ErrorHandler(publishError, 400));
    const salaryError = validateSalary(body);
    if (salaryError) return next(new ErrorHandler(salaryError, 400));
    if (!companyName || !String(companyName).trim()) {
      return next(new ErrorHandler("Please provide your company name.", 400));
    }
  } else {
    const salaryError = validateSalary(body);
    if (salaryError) return next(new ErrorHandler(salaryError, 400));
  }

  const job = await Job.create({
    title: String(title).trim(),
    companyName: companyName ? String(companyName).trim() : undefined,
    description,
    category,
    country,
    city,
    location,
    fixedSalary: fixedSalary || undefined,
    salaryFrom: salaryFrom || undefined,
    salaryTo: salaryTo || undefined,
    currency: currency || null,
    payPeriod: payPeriod || null,
    requiredSkills: body.requiredSkills,
    jobType,
    workMode: workMode || null,
    experienceLevel,
    deadline,
    status: isDraft ? "Draft" : "Published",
    publishedAt: isDraft ? null : new Date(),
    expired: false,
    postedBy: req.user._id,
  });

  res.status(200).json({
    success: true,
    message: isDraft ? "Draft saved." : "Job posted.",
    job,
  });
});

export const getMyJobs = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Job Seeker") {
    return next(new ErrorHandler("Job Seeker not allowed to access this resource.", 400));
  }
  const myJobs = await Job.find({ postedBy: req.user._id }).sort({ jobPostedOn: -1, _id: -1 });
  res.status(200).json({
    success: true,
    myJobs: myJobs.map((job) => {
      const pastDeadline = job.deadline && new Date(job.deadline) < new Date();
      return {
        ...job.toObject(),
        status: job.status || (job.expired ? "Closed" : "Published"),
        isAcceptingApplications:
          !job.expired && job.status !== "Closed" && job.status !== "Draft" && !pastDeadline,
      };
    }),
  });
});

const jobUpdateFields = [
  "title",
  "companyName",
  "description",
  "category",
  "country",
  "city",
  "location",
  "fixedSalary",
  "salaryFrom",
  "salaryTo",
  "currency",
  "payPeriod",
  "expired",
  "deadline",
  "requiredSkills",
  "jobType",
  "workMode",
  "experienceLevel",
  "status",
];

export const updateJob = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Job Seeker") {
    return next(new ErrorHandler("Job Seeker not allowed to access this resource.", 400));
  }
  const { id } = req.params;
  const job = await Job.findById(id);
  if (!job) {
    return next(new ErrorHandler("OOPS! Job not found.", 404));
  }
  if (job.postedBy.toString() !== req.user._id.toString()) {
    return next(new ErrorHandler("You are not authorized to update this job.", 403));
  }

  const updates = {};
  for (const key of jobUpdateFields) {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  }

  // Validate the MERGED document, so publishing a draft cannot skip a field.
  const merged = { ...job.toObject(), ...updates };
  if (updates.status === "Draft") {
    updates.publishedAt = job.publishedAt || null;
    updates.expired = false;
  } else {
    // Only a draft becoming visible must be complete. Editing an older,
    // already-public job keeps its existing data readable and untouched.
    const publishing = job.status === "Draft";
    if (publishing) {
      const publishError = validatePublishable(merged, { requireSkills: false });
      if (publishError) return next(new ErrorHandler(publishError, 400));
      if (!merged.companyName) {
        return next(new ErrorHandler("Please provide your company name.", 400));
      }
    }
  }

  // Salary is checked only when the request touches it, or when the job is
  // being published. Legacy amounts without a currency stay editable.
  const touchesSalary = ["fixedSalary", "salaryFrom", "salaryTo", "currency", "payPeriod"].some(
    (key) => updates[key] !== undefined
  );
  if (touchesSalary || (job.status === "Draft" && updates.status === "Published")) {
    const salaryError = validateSalary({ ...merged, ...updates });
    if (salaryError) return next(new ErrorHandler(salaryError, 400));
  }

  if (updates.status === "Closed") updates.expired = true;
  if (updates.status === "Published") {
    updates.expired = false;
    // An old draft published today is the newest listing.
    if (!job.publishedAt) updates.publishedAt = new Date();
  }
  if (updates.expired === true && updates.status === undefined) updates.status = "Closed";
  if (updates.expired === false && updates.status === undefined) updates.status = "Published";

  const updated = await Job.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
    useFindAndModify: false,
  });
  res.status(200).json({
    success: true,
    message: "Job updated.",
    job: updated,
  });
});

export const deleteJob = catchAsyncErrors(async (req, res, next) => {
  const { role } = req.user;
  if (role === "Job Seeker") {
    return next(new ErrorHandler("Job Seeker not allowed to access this resource.", 400));
  }
  const { id } = req.params;
  const job = await Job.findById(id);
  if (!job) {
    return next(new ErrorHandler("OOPS! Job not found.", 404));
  }
  if (job.postedBy.toString() !== req.user._id.toString()) {
    return next(new ErrorHandler("You are not authorized to delete this job.", 403));
  }
  await job.deleteOne();
  res.status(200).json({
    success: true,
    message: "Job deleted.",
  });
});

export const getSingleJob = catchAsyncErrors(async (req, res, next) => {
  const { id } = req.params;
  try {
    const job = await Job.findById(id);
    if (!job) {
      return next(new ErrorHandler("Job not found.", 404));
    }
    const isOwner = req.user && job.postedBy.toString() === req.user._id.toString();
    if (job.status === "Draft" && !isOwner) {
      return next(new ErrorHandler("Job not found.", 404));
    }
    const pastDeadline = job.deadline && new Date(job.deadline) < new Date();

    // Candidate-only coverage, from the same contract as search.
    let match = null;
    if (req.user && req.user.role === "Job Seeker" && req.user.resumeText) {
      const candidate = await User.findById(req.user._id).select("resumeText resumeAnalysis");
      if (candidate?.resumeText) {
        match = computeCoverage(job.requiredSkills, candidate.resumeText, {
          candidateYears: candidate.resumeAnalysis?.experienceYears,
          experienceLevel: job.experienceLevel,
        });
      }
    }

    res.status(200).json({
      success: true,
      job: {
        ...job.toObject(),
        status: job.status || (job.expired ? "Closed" : "Published"),
        salaryIsSpecified: Boolean(job.currency && job.payPeriod),
        isAcceptingApplications:
          !job.expired && job.status !== "Closed" && job.status !== "Draft" && !pastDeadline,
        match,
      },
    });
  } catch (error) {
    return next(new ErrorHandler("Invalid ID / CastError", 404));
  }
});

// ---- Saved jobs ----

export const saveJob = catchAsyncErrors(async (req, res, next) => {
  if (req.user.role === "Employer") {
    return next(new ErrorHandler("Employer not allowed to access this resource.", 400));
  }
  const { id } = req.params;
  const job = await Job.findById(id);
  if (!job) {
    return next(new ErrorHandler("OOPS! Job not found.", 404));
  }
  try {
    await SavedJob.create({ user: req.user._id, job: id });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  res.status(200).json({ success: true, message: "Job saved.", saved: true });
});

export const unsaveJob = catchAsyncErrors(async (req, res, next) => {
  if (req.user.role === "Employer") {
    return next(new ErrorHandler("Employer not allowed to access this resource.", 400));
  }
  await SavedJob.deleteMany({ user: req.user._id, job: req.params.id });
  res.status(200).json({ success: true, message: "Job removed from saved.", saved: false });
});

export const getSavedJobs = catchAsyncErrors(async (req, res, next) => {
  if (req.user.role === "Employer") {
    return next(new ErrorHandler("Employer not allowed to access this resource.", 400));
  }
  const rows = await SavedJob.find({ user: req.user._id }).sort({ createdAt: -1 });
  const ids = rows.map((row) => row.job);
  const jobs = ids.length
    ? await Job.find({ _id: { $in: ids }, status: { $ne: "Draft" } })
    : [];
  res.status(200).json({
    success: true,
    jobs: jobs.map((job) => {
      const pastDeadline = job.deadline && new Date(job.deadline) < new Date();
      return {
        ...job.toObject(),
        isClosed: Boolean(job.expired || job.status === "Closed" || pastDeadline),
        salaryIsSpecified: Boolean(job.currency && job.payPeriod),
      };
    }),
  });
});
