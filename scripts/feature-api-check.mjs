#!/usr/bin/env node
/**
 * Checks the new product rules against a running backend:
 * draft privacy, explicit publish, saved jobs, status update, close.
 *
 *   node scripts/feature-api-check.mjs
 *
 * Uses the test database only (backend must be started with
 * MONGO_DB_NAME=Job_Portal_Employer_Test).
 */
const API = (process.env.API || "http://127.0.0.1:4000").replace(/\/$/, "");
const PASSWORD = "DemoPass123";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const login = async (email, role) => {
  const res = await fetch(`${API}/api/v1/user/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD, role }),
  });
  const cookie = res.headers.getSetCookie?.().map((c) => c.split(";")[0]).join("; ");
  if (!res.ok || !cookie) throw new Error(`Login failed for ${email}: ${res.status}`);
  return cookie;
};

const call = async (cookie, method, path, body) => {
  const res = await fetch(`${API}/api/v1${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, json };
};

const main = async () => {
  const employer = await login("employer.two@example.com", "Employer");
  const candidate = await login("candidate.two@example.com", "Job Seeker");

  // 1. A draft needs only a title and stays out of the public list.
  const draftTitle = `Draft check ${Date.now()}`;
  const draft = await call(employer, "POST", "/job/post", { title: draftTitle, status: "Draft" });
  check("Employer can save an incomplete draft", draft.status === 200 && draft.json.job?.status === "Draft", `HTTP ${draft.status}`);
  const draftId = draft.json.job?._id;

  const publicList = await call(null, "GET", "/job/getall?limit=1000");
  const inPublic = (publicList.json.jobs || []).some((j) => j._id === draftId);
  check("A draft is not in the public job list", !inPublic);

  const guestRead = await call(null, "GET", `/job/${draftId}`);
  check("A guest cannot open a draft", guestRead.status === 404, `HTTP ${guestRead.status}`);

  const otherEmployer = await login("employer.three@example.com", "Employer");
  const otherRead = await call(otherEmployer, "GET", `/job/${draftId}`);
  check("Another employer cannot open a draft", otherRead.status === 404, `HTTP ${otherRead.status}`);

  const ownerRead = await call(employer, "GET", `/job/${draftId}`);
  check("The owner can preview a draft", ownerRead.status === 200 && ownerRead.json.job?.status === "Draft", `HTTP ${ownerRead.status}`);

  // 2. Explicit publish makes it public and complete.
  const publish = await call(employer, "PUT", `/job/update/${draftId}`, {
    status: "Published",
    description: "A published job used by the automated feature check. It tests draft to publish.",
    category: "MERN Stack Development",
    country: "India",
    city: "Pune",
    location: "Pune, Maharashtra, India (hybrid, three days a week)",
    fixedSalary: 85000,
    requiredSkills: ["React", "Node.js"],
    jobType: "Full-time",
    experienceLevel: "Mid",
  });
  check("Employer can publish the draft", publish.status === 200 && publish.json.job?.status === "Published", `HTTP ${publish.status}`);

  const afterPublish = await call(null, "GET", "/job/getall?limit=1000");
  const visible = (afterPublish.json.jobs || []).find((j) => j._id === draftId);
  check("A published job appears in the public list", Boolean(visible));

  // 3. Saved jobs survive a refresh.
  await call(candidate, "POST", `/job/save/${draftId}`);
  const saved = await call(candidate, "GET", "/job/saved");
  check("Saved job is stored on the server", (saved.json.jobs || []).some((j) => j._id === draftId));

  const savedAgain = await call(candidate, "POST", `/job/save/${draftId}`);
  check("Saving twice is safe", savedAgain.status === 200 && savedAgain.json.saved === true, `HTTP ${savedAgain.status}`);

  const savedAfterRefresh = await call(candidate, "GET", "/job/saved");
  check("Saved job survives a second request", (savedAfterRefresh.json.jobs || []).some((j) => j._id === draftId));

  const unsave = await call(candidate, "DELETE", `/job/save/${draftId}`);
  check("Candidate can remove a saved job", unsave.status === 200 && unsave.json.saved === false);
  await call(candidate, "POST", `/job/save/${draftId}`);

  // 4. Application, status update and notification.
  const profile = await call(candidate, "GET", "/user/getuser");
  const hasResume = Boolean(profile.json.user?.resume?.url);
  check("Candidate test account has a résumé", hasResume);

  const apply = await call(candidate, "POST", "/application/post", { jobId: draftId });
  check("Candidate can apply to the published job", apply.status === 200, `HTTP ${apply.status} ${apply.json.message || ""}`);
  const applicationId = apply.json.application?._id;

  const employerApps = await call(employer, "GET", "/application/employer/getall");
  const app = (employerApps.json.applications || []).find((a) => a._id === applicationId);
  check("Employer sees the application for the right job", Boolean(app), app?.jobId?.title);

  const move = await call(employer, "PUT", `/application/status/${applicationId}`, { status: "Under Review" });
  check("Employer can update the application status", move.status === 200 && move.json.application?.status === "Under Review", `HTTP ${move.status}`);
  check("Status change is written to history", (move.json.application?.statusHistory || []).some((h) => h.status === "Under Review"));

  const seekerApps = await call(candidate, "GET", "/application/jobseeker/getall");
  const seen = (seekerApps.json.applications || []).find((a) => a._id === applicationId);
  check("Candidate sees the new status", seen?.status === "Under Review", seen?.status);

  const notifications = await call(candidate, "GET", "/notifications");
  const linked = (notifications.json.notifications || []).find((n) => n.application === applicationId || n.application?._id === applicationId);
  check("Candidate notification links to the application", Boolean(linked), linked?.message);
  check("Notification count includes the update", notifications.json.unreadCount >= 1, String(notifications.json.unreadCount));

  // 5. Close the job: no new applications, tracker keeps the record.
  const close = await call(employer, "PUT", `/job/update/${draftId}`, { status: "Closed" });
  check("Employer can close the job", close.status === 200 && close.json.job?.status === "Closed" && close.json.job?.expired === true, `HTTP ${close.status}`);

  const stillThere = await call(candidate, "GET", "/application/jobseeker/getall");
  check("Candidate still has the application after the job closes", (stillThere.json.applications || []).some((a) => a._id === applicationId));

  // A second job is closed before anyone applies, so the duplicate rule cannot
  // hide the closed-job rule.
  const closingJob = await call(employer, "POST", "/job/post", {
    title: `Closing check ${Date.now()}`,
    description: "A job that is closed immediately, to test that applications stop.",
    category: "MERN Stack Development",
    country: "India",
    city: "Pune",
    location: "Pune, Maharashtra, India (on site)",
    fixedSalary: 70000,
    requiredSkills: ["React"],
    jobType: "Full-time",
    experienceLevel: "Entry",
    status: "Published",
  });
  const closingId = closingJob.json.job?._id;
  await call(employer, "PUT", `/job/update/${closingId}`, { status: "Closed" });
  const blocked = await call(candidate, "POST", "/application/post", { jobId: closingId });
  check(
    "A closed job rejects new applications",
    blocked.status === 400 && /closed/i.test(blocked.json.message || ""),
    `HTTP ${blocked.status} ${blocked.json.message || ""}`
  );
  await call(employer, "DELETE", `/job/delete/${closingId}`);

  const savedClosed = await call(candidate, "GET", "/job/saved");
  const savedJob = (savedClosed.json.jobs || []).find((j) => j._id === draftId);
  check("Saved view can label the closed job", savedJob?.expired === true || savedJob?.status === "Closed");

  // Clean up the fixture job.
  await call(employer, "DELETE", `/job/delete/${draftId}`);

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed === results.length ? "PASS" : "FAIL"}  ${passed}/${results.length} feature checks`);
  process.exit(passed === results.length ? 0 : 1);
};

main().catch((error) => {
  console.error(`feature check error: ${error.message}`);
  process.exit(2);
});
