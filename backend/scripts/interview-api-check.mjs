// End-to-end API check for interview scheduling.
//
// Isolated database only:
//   MONGO_URI=mongodb://127.0.0.1:27017/Job_Portal_Interview_Test \
//   MONGO_DB_NAME=Job_Portal_Interview_Test AI_MOCK_MODE=true node backend/server.js
//
// Usage: node backend/scripts/interview-api-check.mjs
import axios from "axios";
import mongoose from "mongoose";

const BASE = process.env.PHASE1_API_BASE || "http://127.0.0.1:4000/api/v1";
const DB = process.env.MONGO_DB_NAME || "Job_Portal_Interview_Test";

let failures = 0;
const check = (label, condition, detail = "") => {
  if (condition) console.log(`  PASS  ${label}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
};

const client = () => {
  const jar = new Map();
  const instance = axios.create({ baseURL: BASE, validateStatus: () => true });
  instance.interceptors.request.use((config) => {
    if (jar.size) config.headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    return config;
  });
  instance.interceptors.response.use((response) => {
    for (const cookie of response.headers["set-cookie"] || []) {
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
const HOUR = 3600 * 1000;

const main = async () => {
  const employer = client();
  const candidate = client();
  const otherEmployer = client();
  const otherCandidate = client();

  console.log("Database:", DB);
  await mongoose.connect(`mongodb://127.0.0.1:27017/${DB}`, { dbName: DB });
  await mongoose.connection.db.dropDatabase();

  const register = async (clientRef, payload) =>
    clientRef.post("/user/register", { password, ...payload });

  await register(employer, { name: "Bridge Labs", email: `emp.${unique}@example.com`, phone: "9876500101", role: "Employer" });
  await register(candidate, { name: "Asha Rao", email: `cand.${unique}@example.com`, phone: "9876500102", role: "Job Seeker" });
  await register(otherEmployer, { name: "Other Corp", email: `emp2.${unique}@example.com`, phone: "9876500103", role: "Employer" });
  await register(otherCandidate, { name: "Ravi Kumar", email: `cand2.${unique}@example.com`, phone: "9876500104", role: "Job Seeker" });

  // A résumé is needed to apply.
  await mongoose.connection.db.collection("users").updateOne(
    { email: `cand.${unique}@example.com` },
    {
      $set: {
        resumeText: "Asha Rao. Frontend engineer. React, Node.js, SQL.",
        resume: { public_id: "interview/resume", url: "https://example.com/resume.pdf" },
        resumeAnalysis: { experienceYears: 4, technicalSkills: ["React", "Node.js", "SQL"] },
      },
    }
  );

  let res = await employer.post("/job/post", {
    title: "Frontend Engineer",
    companyName: "Bridge Labs",
    description: "Build candidate-facing surfaces with React and Node.js.\n\nOwn delivery end to end.",
    category: "Frontend Web Development",
    country: "India",
    city: "Hyderabad",
    location: "Hitec City",
    requiredSkills: ["React", "Node.js", "Docker"],
    jobType: "Full-time",
    workMode: "Hybrid",
    experienceLevel: "Mid",
    currency: "INR",
    payPeriod: "Year",
    salaryFrom: "800000",
    salaryTo: "1200000",
  });
  const job = res.data.job;
  check("job is published", res.status === 200 && Boolean(job?._id), JSON.stringify(res.data));

  res = await candidate.post("/application/post", { jobId: job._id });
  const application = res.data.application;
  check("candidate applies", res.status === 200 && Boolean(application?._id));
  check("no interview exists yet", application?.interview === null);

  // ---- Authorization and stage rules -------------------------------------
  res = await employer.post("/interview/propose", {
    applicationId: application._id,
    scheduledAt: new Date(Date.now() + 48 * HOUR).toISOString(),
    durationMinutes: 45,
    timezone: "Asia/Kolkata",
    mode: "Video call",
    meetingDetails: "https://meet.example.com/abc",
  });
  check("an Applied application cannot be scheduled", res.status === 409, res.data?.message);

  res = await employer.put(`/application/status/${application._id}`, {
    status: "Shortlisted",
    expectedStatus: "Applied",
  });
  check("employer shortlists the applicant", res.status === 200, res.data?.message);

  res = await otherEmployer.post("/interview/propose", {
    applicationId: application._id,
    scheduledAt: new Date(Date.now() + 48 * HOUR).toISOString(),
    durationMinutes: 45,
    timezone: "Asia/Kolkata",
    mode: "Video call",
    meetingDetails: "https://meet.example.com/abc",
  });
  check("another employer cannot schedule this interview", res.status === 403, res.data?.message);

  res = await candidate.post("/interview/propose", {
    applicationId: application._id,
    scheduledAt: new Date(Date.now() + 48 * HOUR).toISOString(),
    durationMinutes: 45,
    timezone: "Asia/Kolkata",
    mode: "Video call",
    meetingDetails: "https://meet.example.com/abc",
  });
  check("a candidate cannot propose an interview", res.status === 403, res.data?.message);

  // ---- Validation ---------------------------------------------------------
  const goodSlot = {
    applicationId: application._id,
    scheduledAt: new Date(Date.now() + 48 * HOUR).toISOString(),
    durationMinutes: 45,
    timezone: "Asia/Kolkata",
    mode: "Video call",
    meetingDetails: "https://meet.example.com/abc",
  };

  res = await employer.post("/interview/propose", { ...goodSlot, scheduledAt: new Date(Date.now() - HOUR).toISOString() });
  check("a past time is refused", res.status === 400, res.data?.message);

  res = await employer.post("/interview/propose", { ...goodSlot, timezone: "Mars/Olympus" });
  check("an unknown time zone is refused", res.status === 400, res.data?.message);

  res = await employer.post("/interview/propose", { ...goodSlot, mode: "Video call", meetingDetails: "call me" });
  check("a video interview needs a link", res.status === 400, res.data?.message);

  res = await employer.post("/interview/propose", { ...goodSlot, durationMinutes: 5 });
  check("a 5 minute interview is refused", res.status === 400, res.data?.message);

  // ---- Propose ------------------------------------------------------------
  res = await employer.post("/interview/propose", goodSlot);
  check("employer proposes an interview", res.status === 201, JSON.stringify(res.data));
  const interview = res.data.interview;
  check("status is Proposed", interview?.status === "Proposed");
  check("the zone is stored", interview?.timezone === "Asia/Kolkata");
  check("duration is stored", interview?.durationMinutes === 45);
  check("one history entry is recorded", interview?.history?.length === 1, String(interview?.history?.length));
  check("the application moved to Interview", res.data.application?.status === "Interview", res.data.application?.status);
  check(
    "the stage is recorded once",
    res.data.application?.statusHistory?.filter((entry) => entry.status === "Interview").length === 1
  );

  res = await employer.post("/interview/propose", goodSlot);
  check("a second interview for the same application is refused", res.status === 409, res.data?.message);

  const activeCount = await mongoose.connection.db
    .collection("interviews")
    .countDocuments({ application: new mongoose.Types.ObjectId(application._id), active: true });
  check("the database holds exactly one live interview", activeCount === 1, String(activeCount));

  // ---- Both sides read the same record -----------------------------------
  res = await candidate.get(`/interview/application/${application._id}`);
  check("candidate can read the interview", res.status === 200 && res.data.interview?._id === interview._id);
  check("candidate sees the same instant", res.data.interview?.scheduledAt === interview.scheduledAt);

  res = await otherCandidate.get(`/interview/application/${application._id}`);
  check("another candidate cannot read it", res.status === 403);

  res = await otherEmployer.get(`/interview/${interview._id}`);
  check("another employer cannot read it", res.status === 403);

  res = await candidate.get("/application/jobseeker/getall");
  check(
    "the candidate dashboard list carries the interview",
    res.data.applications?.[0]?.interview?.scheduledAt === interview.scheduledAt
  );
  res = await employer.get("/application/employer/getall");
  check(
    "the employer dashboard list carries the interview",
    res.data.applications?.[0]?.interview?._id === interview._id
  );

  let notifications = await mongoose.connection.db
    .collection("notifications")
    .countDocuments({ type: "interview" });
  check("the candidate was notified once", notifications === 1, String(notifications));

  // ---- Candidate asks for another time -----------------------------------
  res = await candidate.post(`/interview/${interview._id}/request-change`, {
    message: "That time clashes with my current job. Any time after 4 pm works.",
    preferredAt: new Date(Date.now() + 72 * HOUR).toISOString(),
    expectedVersion: interview.version,
  });
  check("candidate requests another time", res.status === 200, res.data?.message);
  check("status becomes Change requested", res.data.interview?.status === "Change requested");
  check("the request is stored", Boolean(res.data.interview?.changeRequest?.message));

  res = await employer.get(`/interview/${interview._id}`);
  check("the employer sees the request", res.data.interview?.changeRequest?.message?.startsWith("That time clashes"));

  // ---- Employer reschedules ----------------------------------------------
  const newTime = new Date(Date.now() + 96 * HOUR).toISOString();
  res = await employer.put(`/interview/${interview._id}/reschedule`, {
    scheduledAt: newTime,
    durationMinutes: 60,
    timezone: "Asia/Kolkata",
    mode: "Video call",
    meetingDetails: "https://meet.example.com/xyz",
    note: "Second round with the engineering lead.",
    expectedVersion: res.data.interview.version,
  });
  check("employer proposes a new time", res.status === 200, res.data?.message);
  check("status returns to Proposed", res.data.interview?.status === "Proposed");
  check("the new instant is stored", res.data.interview?.scheduledAt === newTime);
  check("the change request is cleared", !res.data.interview?.changeRequest?.message);

  // A stale tab must not overwrite the newer time.
  res = await employer.put(`/interview/${interview._id}/reschedule`, {
    ...goodSlot,
    expectedVersion: 1,
  });
  check("a stale reschedule is refused", res.status === 409, res.data?.message);

  // ---- Confirm ------------------------------------------------------------
  res = await employer.put(`/interview/${interview._id}/confirm`, { expectedVersion: 4 });
  check("the employer cannot confirm for the candidate", res.status === 403, res.data?.message);

  const beforeConfirm = await employer.get(`/interview/${interview._id}`);
  res = await candidate.put(`/interview/${interview._id}/confirm`, {
    expectedVersion: beforeConfirm.data.interview.version,
  });
  check("candidate confirms", res.status === 200, res.data?.message);
  check("status is Confirmed", res.data.interview?.status === "Confirmed");

  const confirmedVersion = res.data.interview.version;
  res = await candidate.put(`/interview/${interview._id}/confirm`, { expectedVersion: confirmedVersion });
  check("a repeat confirmation is a no-op", res.status === 200 && res.data.unchanged === true);

  const confirmedNotifications = await mongoose.connection.db
    .collection("notifications")
    .countDocuments({ type: "interviewBusiness" });
  check("no unknown notification type was written", confirmedNotifications === 0);

  // propose → candidate, change request → employer, reschedule → candidate,
  // confirm → employer. One notification per change, none duplicated.
  notifications = await mongoose.connection.db
    .collection("notifications")
    .countDocuments({ type: "interview" });
  check("every change sent exactly one notification to the right side", notifications === 4, String(notifications));

  const candidateInterviewNotifications = await mongoose.connection.db
    .collection("notifications")
    .countDocuments({ type: "interview", application: new mongoose.Types.ObjectId(application._id) });
  check(
    "all interview notifications point at the exact application",
    candidateInterviewNotifications === 4,
    String(candidateInterviewNotifications)
  );

  res = await employer.get("/interview/mine");
  const mineForEmployer = (res.data.interviews || []).find((item) => String(item._id) === String(interview._id));
  check("the employer list shows the confirmed interview", mineForEmployer?.status === "Confirmed");
  check("the employer list carries the candidate name", mineForEmployer?.candidateName === "Asha Rao");

  res = await candidate.get("/interview/mine");
  const mineForCandidate = (res.data.interviews || []).find((item) => String(item._id) === String(interview._id));
  check("the candidate list shows the confirmed interview", mineForCandidate?.status === "Confirmed");
  check("the candidate list carries the job title", mineForCandidate?.jobTitle === "Frontend Engineer");

  // ---- Cancellation -------------------------------------------------------
  res = await candidate.put(`/interview/${interview._id}/cancel`, {
    reason: "I accepted another offer.",
    expectedVersion: res.data.interviews.find((item) => String(item._id) === String(interview._id))?.version,
  });
  check("candidate cancels", res.status === 200, res.data?.message);
  check("status is Cancelled", res.data.interview?.status === "Cancelled");

  res = await candidate.put(`/interview/${interview._id}/cancel`, { reason: "Again" });
  check("a repeat cancellation is a no-op", res.status === 200 && res.data.unchanged === true);

  const liveAfterCancel = await mongoose.connection.db
    .collection("interviews")
    .countDocuments({ application: new mongoose.Types.ObjectId(application._id), active: true });
  check("the cancelled interview no longer blocks a new one", liveAfterCancel === 0);

  res = await candidate.get("/application/jobseeker/getall");
  check(
    "the application list keeps the cancelled interview",
    res.data.applications?.[0]?.interview?.status === "Cancelled",
    res.data.applications?.[0]?.interview?.status
  );

  res = await employer.post("/interview/propose", goodSlot);
  check("a new interview can be proposed after a cancellation", res.status === 201, res.data?.message);
  const secondInterview = res.data.interview;

  res = await employer.get(`/interview/${interview._id}`);
  check("the cancelled record is kept with its history", res.data.interview?.history?.length >= 4);

  // ---- Withdrawal closes a live interview --------------------------------
  res = await candidate.post(`/application/withdraw/${application._id}`, {
    expectedStatus: "Interview",
  });
  check("candidate withdraws the application", res.status === 200, res.data?.message);

  const afterWithdraw = await mongoose.connection.db
    .collection("interviews")
    .findOne({ _id: new mongoose.Types.ObjectId(secondInterview._id) });
  check("the live interview is cancelled automatically", afterWithdraw?.status === "Cancelled");
  check("the automatic cancellation is recorded", afterWithdraw?.history?.at(-1)?.action === "Cancelled");

  // ---- Employer closes the interview through a rejection -----------------
  await mongoose.connection.db.collection("users").updateOne(
    { email: `cand2.${unique}@example.com` },
    {
      $set: {
        resumeText: "Ravi Kumar. Backend engineer. Node.js and SQL.",
        resume: { public_id: "interview/resume2", url: "https://example.com/resume2.pdf" },
      },
    }
  );
  res = await otherCandidate.post("/application/post", { jobId: job._id });
  const secondApplicationId = res.data.application?._id;
  check("a second candidate applies", res.status === 200 && Boolean(secondApplicationId), JSON.stringify(res.data));
  res = await employer.put(`/application/status/${secondApplicationId}`, { status: "Shortlisted" });
  check("the second applicant is shortlisted", res.status === 200, res.data?.message);
  res = await employer.post("/interview/propose", { ...goodSlot, applicationId: secondApplicationId });
  check("a second applicant can be scheduled", res.status === 201, res.data?.message);
  const thirdId = res.data.interview._id;

  await employer.put(`/application/status/${secondApplicationId}`, { status: "Rejected" });
  const rejectedInterview = await mongoose.connection.db
    .collection("interviews")
    .findOne({ _id: new mongoose.Types.ObjectId(thirdId) });
  check("a rejection closes the interview", rejectedInterview?.status === "Cancelled");

  // ---- A withdrawn application cannot hold an interview ------------------
  res = await employer.post("/interview/propose", goodSlot);
  check("a withdrawn application cannot be scheduled again", res.status === 409, res.data?.message);

  // ---- Cancel needs a reason ---------------------------------------------
  res = await employer.post("/job/post", {
    title: "Backend Engineer",
    companyName: "Bridge Labs",
    description: "Build the services behind the candidate experience.\n\nOwn reliability.",
    category: "MERN Stack Development",
    country: "India",
    city: "Hyderabad",
    location: "Hitec City",
    requiredSkills: ["Node.js"],
    jobType: "Full-time",
    workMode: "Hybrid",
    experienceLevel: "Mid",
    currency: "INR",
    payPeriod: "Year",
    fixedSalary: 900000,
  });
  const job2 = res.data.job;
  res = await otherCandidate.post("/application/post", { jobId: job2._id });
  const thirdApplicationId = res.data.application?._id;
  await employer.put(`/application/status/${thirdApplicationId}`, { status: "Shortlisted" });
  res = await employer.post("/interview/propose", { ...goodSlot, applicationId: thirdApplicationId });
  check("a third interview is proposed on another job", res.status === 201, res.data?.message);
  const fourth = res.data.interview;
  res = await employer.put(`/interview/${fourth._id}/cancel`, { reason: "no" });
  check("a cancellation needs a real reason", res.status === 400, res.data?.message);
  res = await employer.put(`/interview/${fourth._id}/cancel`, {
    reason: "The role was put on hold.",
    expectedVersion: fourth.version,
  });
  check("the employer can cancel with a reason", res.status === 200, res.data?.message);

  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();

  console.log(failures === 0 ? "\nAll interview checks passed." : `\n${failures} check(s) failed.`);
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
