// Phase 1 API check against an isolated local database.
//
// Isolated setup required (never production):
//   MONGO_URI=mongodb://127.0.0.1:27017/Job_Portal_Phase1_Test \
//   MONGO_DB_NAME=Job_Portal_Phase1_Test AI_MOCK_MODE=true node server.js
//
// Usage: node backend/scripts/phase1-api-check.mjs
import axios from "axios";
import mongoose from "mongoose";

const BASE = process.env.PHASE1_API_BASE || "http://127.0.0.1:4000/api/v1";
const DB = "Job_Portal_Phase1_Test";

let failures = 0;
const check = (label, condition, detail = "") => {
  if (condition) {
    console.log(`  PASS  ${label}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
};

// Minimal cookie jar: the session is an httpOnly cookie.
const client = () => {
  const jar = new Map();
  const instance = axios.create({ baseURL: BASE, validateStatus: () => true });
  instance.interceptors.request.use((config) => {
    if (jar.size) config.headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    return config;
  });
  instance.interceptors.response.use((response) => {
    const cookies = response.headers["set-cookie"] || [];
    for (const cookie of cookies) {
      const [pair] = cookie.split(";");
      const index = pair.indexOf("=");
      jar.set(pair.slice(0, index), pair.slice(index + 1));
    }
    return response;
  });
  return instance;
};

const unique = Date.now().toString(36);
const password = "DemoPass123";

const main = async () => {
  const employer = client();
  const candidate = client();
  const other = client();

  console.log("Setup: isolated database", DB);
  await mongoose.connect(`mongodb://127.0.0.1:27017/${DB}`, { dbName: DB });
  await mongoose.connection.db.dropDatabase();

  // ---- Accounts -----------------------------------------------------------
  const employerEmail = `employer.${unique}@example.com`;
  const candidateEmail = `candidate.${unique}@example.com`;
  const otherEmail = `other.${unique}@example.com`;

  let res = await employer.post("/user/register", {
    name: "Bridge Labs",
    email: employerEmail,
    phone: "9876500001",
    password,
    role: "Employer",
  });
  check("employer registers", res.status === 201, JSON.stringify(res.data));

  res = await candidate.post("/user/register", {
    name: "Asha Rao",
    email: candidateEmail,
    phone: "9876500002",
    password,
    role: "Job Seeker",
  });
  check("candidate registers", res.status === 201, JSON.stringify(res.data));

  res = await other.post("/user/register", {
    name: "Other Employer",
    email: otherEmail,
    phone: "9876500003",
    password,
    role: "Employer",
  });
  check("second employer registers", res.status === 201, JSON.stringify(res.data));

  // A résumé with React, Node.js and SQL but no Docker.
  const resumeText =
    "Asha Rao — Frontend Engineer.\nBuilt dashboards with React and Node.js. Wrote SQL reports. Four years of experience.";
  await mongoose.connection.db.collection("users").updateOne(
    { email: candidateEmail },
    {
      $set: {
        resumeText,
        resume: { public_id: "phase1/resume", url: "https://example.com/resume.pdf" },
        resumeAnalysis: { experienceYears: 4, technicalSkills: ["React", "Node.js", "SQL"] },
      },
    }
  );

  // ---- Job with explicit currency, pay period and workplace --------------
  const description =
    "You will build candidate-facing product surfaces with React and Node.js.\n\nYou will own delivery from design review to production release.";
  res = await employer.post("/job/post", {
    title: "Senior Frontend Engineer",
    companyName: "Bridge Labs",
    description,
    category: "Frontend Web Development",
    country: "India",
    city: "Hyderabad",
    location: "Hitec City, Hyderabad",
    requiredSkills: ["React", "Node.js", "SQL", "Docker"],
    jobType: "Full-time",
    workMode: "Hybrid",
    experienceLevel: "Senior",
    currency: "INR",
    payPeriod: "Year",
    salaryFrom: "800000",
    salaryTo: "1200000",
    deadline: new Date(Date.now() + 7 * 86400000).toISOString(),
  });
  check("job posts with company, currency and pay period", res.status === 200, JSON.stringify(res.data));
  const job = res.data.job;
  check("job stores companyName", job?.companyName === "Bridge Labs");
  check("job stores workMode Hybrid", job?.workMode === "Hybrid");
  check("description round-trips both paragraphs", String(job?.description).includes("\n\n"));

  res = await employer.post("/job/post", {
    title: "Unpriced Legacy Role",
    description: "A role created without a currency on purpose, to check the unspecified label.",
    category: "Frontend Web Development",
    country: "India",
    city: "Pune",
    location: "Baner",
    requiredSkills: ["CSS"],
    companyName: "Bridge Labs",
    jobType: "Full-time",
    experienceLevel: "Entry",
  });
  check("a published job without salary is accepted", res.status === 200, JSON.stringify(res.data));

  // ---- Salary validation --------------------------------------------------
  res = await employer.post("/job/post", {
    title: "Bad Salary Range",
    companyName: "Bridge Labs",
    description: "This description is long enough to satisfy the minimum length rule.",
    category: "Frontend Web Development",
    country: "India",
    city: "Pune",
    location: "Baner",
    requiredSkills: ["CSS"],
    currency: "INR",
    payPeriod: "Year",
    salaryFrom: "1200000",
    salaryTo: "800000",
  });
  check("an unordered salary range is rejected", res.status === 400, res.data?.message);

  res = await employer.post("/job/post", {
    title: "No Currency Salary",
    companyName: "Bridge Labs",
    description: "This description is long enough to satisfy the minimum length rule.",
    category: "Frontend Web Development",
    country: "India",
    city: "Pune",
    location: "Baner",
    requiredSkills: ["CSS"],
    fixedSalary: "50000",
  });
  check("a salary without currency is rejected", res.status === 400, res.data?.message);

  // ---- Coverage contract on the detail page -------------------------------
  res = await candidate.get(`/job/${job._id}`);
  const covered = res.data.job;
  check("detail returns a coverage contract", covered?.match?.status === "scored", JSON.stringify(covered?.match));
  check(
    "coverage is 3 of 4 required skills",
    covered?.match?.matchedCount === 3 && covered?.match?.requiredCount === 4,
    JSON.stringify(covered?.match)
  );
  check("coverage is 75 percent", covered?.match?.percent === 75, String(covered?.match?.percent));
  check("Docker is the missing skill", JSON.stringify(covered?.match?.missingSkills) === '["Docker"]');
  check(
    "experience is reported separately",
    covered?.match?.experience?.requiredYears === 5 && covered?.match?.experience?.candidateYears === 4
  );

  // ---- Search: server pagination, facets, coverage ------------------------
  res = await candidate.get("/job/getall?limit=1&page=1&sort=newest");
  check("search pages on the server", res.data.jobs?.length === 1 && res.data.totalPages === 2, JSON.stringify({
    jobs: res.data.jobs?.length,
    totalPages: res.data.totalPages,
    totalJobs: res.data.totalJobs,
  }));
  check(
    "newest first uses the real publication order",
    res.data.jobs?.[0]?.title === "Unpriced Legacy Role",
    String(res.data.jobs?.[0]?.title)
  );
  check("search returns category facets", Array.isArray(res.data.facets?.categories));
  const pageOneId = res.data.jobs?.[0]?._id;

  res = await candidate.get("/job/getall?search=Senior%20Frontend");
  check(
    "search attaches the same coverage as the detail page",
    res.data.jobs?.[0]?.match?.percent === 75,
    JSON.stringify(res.data.jobs?.[0]?.match)
  );
  check(
    "a job without currency is labelled unspecified",
    (await candidate.get("/job/getall?search=Unpriced")).data.jobs?.[0]?.salaryIsSpecified === false
  );

  res = await candidate.get("/job/getall?limit=1&page=2&sort=newest");
  check("page 2 is a different record", res.data.jobs?.[0]?._id !== pageOneId);

  res = await candidate.get("/job/getall?search=Bridge%20Labs");
  check("search matches the company name", res.data.jobs?.length === 2, String(res.data.jobs?.length));

  res = await candidate.get("/job/getall?salaryMin=900000&currency=INR");
  check("salary filter needs the same currency and compares like units", res.data.jobs?.length === 1);

  res = await candidate.get("/job/getall?salaryMin=900000");
  check("salary filter without a currency is refused", res.status === 400);

  // ---- Apply --------------------------------------------------------------
  res = await candidate.post("/application/post", { jobId: job._id });
  check("candidate applies", res.status === 200, JSON.stringify(res.data));
  const application = res.data.application;
  check("application records Applied first", application?.timeline?.[0]?.status === "Applied");
  check("application stores the coverage snapshot", application?.match?.percent === 75);
  check("no cover letter is invented", application?.coverLetter === "");
  check("no placeholder address is invented", application?.address === "");
  check("legacy score mirrors coverage", application?.aiMatchScore === 75);

  res = await candidate.post("/application/post", { jobId: job._id });
  check("a second application is refused", res.status === 400);

  // ---- Employer stage change + idempotency -------------------------------
  res = await employer.put(`/application/status/${application._id}`, {
    status: "Shortlisted",
    expectedStatus: "Applied",
  });
  check("employer shortlists directly from Applied", res.status === 200, JSON.stringify(res.data));
  check(
    "history holds Applied then Shortlisted, with no invented step",
    JSON.stringify(res.data.application?.timeline?.map((e) => e.status)) === '["Applied","Shortlisted"]',
    JSON.stringify(res.data.application?.timeline?.map((e) => e.status))
  );

  res = await employer.put(`/application/status/${application._id}`, { status: "Shortlisted" });
  check("repeating the same stage is a no-op", res.status === 200 && res.data.unchanged === true);
  check("no duplicate history item", res.data.application?.timeline?.length === 2);

  res = await employer.put(`/application/status/${application._id}`, { status: "Applied" });
  check("an invalid backwards transition is refused", res.status === 400);

  // ---- Cross-account access ----------------------------------------------
  res = await other.put(`/application/status/${application._id}`, { status: "Rejected" });
  check("another employer cannot change the stage", res.status === 403);

  const otherCandidate = client();
  res = await otherCandidate.post("/user/register", {
    name: "Second Candidate",
    email: `candidate2.${unique}@example.com`,
    phone: "9876500004",
    password,
    role: "Job Seeker",
  });
  check("second candidate registers", res.status === 201);
  res = await otherCandidate.get(`/application/${application._id}/resume`);
  check("another candidate cannot open the résumé", res.status === 403);

  res = await employer.get(`/application/${application._id}/resume`);
  check("the owning employer can open the résumé", res.status === 200);

  // ---- Withdrawal keeps the record ---------------------------------------
  res = await candidate.delete(`/application/delete/${application._id}`);
  check("the old delete route performs a withdrawal", res.status === 200 && res.data.application?.status === "Withdrawn", JSON.stringify(res.data));

  const withdrawn = res.data.application;
  check("withdrawal adds one recorded event", withdrawn?.timeline?.length === 3, JSON.stringify(withdrawn?.timeline));
  check("withdrawal keeps the applied event", withdrawn?.timeline?.[0]?.status === "Applied");
  check("withdrawal stamps a time", Boolean(withdrawn?.withdrawnAt));

  const stillThere = await mongoose.connection.db
    .collection("applications")
    .countDocuments({ _id: new mongoose.Types.ObjectId(application._id) });
  check("the application row still exists", stillThere === 1);

  res = await candidate.post(`/application/withdraw/${application._id}`);
  check("retrying the withdrawal does not duplicate it", res.status === 200 && res.data.unchanged === true);
  check("history still has three events", res.data.application?.timeline?.length === 3);

  res = await employer.put(`/application/status/${application._id}`, { status: "Interview" });
  check("a withdrawn application cannot be changed by the employer", res.status === 409, res.data?.message);

  res = await candidate.post("/application/post", { jobId: job._id });
  check("a withdrawn application cannot be resent", res.status === 409, res.data?.message);

  // ---- Stale tab ----------------------------------------------------------
  res = await employer.put(`/application/status/${application._id}`, {
    status: "Interview",
    expectedStatus: "Shortlisted",
  });
  check("a stale status update is refused", res.status === 409, res.data?.message);

  // ---- Candidate view excludes withdrawn from active counts -------------
  res = await candidate.get("/application/jobseeker/getall");
  const mine = res.data.applications?.[0];
  check("candidate list shows the withdrawn stage", mine?.status === "Withdrawn");
  check("candidate list marks it inactive", mine?.isActive === false);

  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();

  console.log(failures === 0 ? "\nAll Phase 1 checks passed." : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
};

main().catch(async (error) => {
  console.error(error.response?.data || error);
  try {
    await mongoose.disconnect();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
