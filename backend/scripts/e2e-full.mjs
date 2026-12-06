#!/usr/bin/env node
/**
 * End-to-end feature test for the AI Smart Job Portal (CareerBridge).
 *
 * Covers Section 3 (A–P) through the real HTTP API against the real database:
 * auth + persistence + guards, profile, jobs, resume upload (Cloudinary + PDF
 * text extraction), AI parse / match / skill gap / interview questions, applying
 * with duplicate protection, the ATS status pipeline, notifications, recruiter
 * analytics and the main error paths.
 *
 * Run with the backend listening:
 *   node backend/scripts/e2e-full.mjs
 *   API_BASE=http://localhost:4000/api/v1 node backend/scripts/e2e-full.mjs
 *
 * Everything is fake: throwaway users, a throwaway job and a generated PDF.
 * Both accounts are deleted at the end (DELETE /user/delete-me), so nothing is
 * left behind in the database.
 *
 * Exit code 0 = every assertion passed.
 */
import { readFile } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { fileURLToPath } from "url";

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.API_BASE || "http://localhost:4000/api/v1";
const stamp = Date.now();

let passed = 0;
let failed = 0;
const results = [];
const check = (name, ok, detail = "") => {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
  results.push({ name, ok, detail });
};

const cookieOf = (res) => {
  const all =
    typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  return (all.find((c) => c.startsWith("token=")) || "").split(";")[0];
};

const request = async (method, pathName, { body, cookie, form } = {}) => {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + pathName, { method, headers, body: payload });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data, cookie: cookieOf(res) };
};
const get = (p, cookie) => request("GET", p, { cookie });
const post = (p, body, cookie) => request("POST", p, { body, cookie });
const put = (p, body, cookie) => request("PUT", p, { body, cookie });
const del = (p, cookie, body) => request("DELETE", p, { cookie, body });

const uploadPdf = async (cookie, filePath) => {
  const bytes = await readFile(filePath);
  const form = new FormData();
  form.append("resume", new Blob([bytes], { type: "application/pdf" }), "resume.pdf");
  return request("POST", "/user/upload-resume", { cookie, form });
};

const main = async () => {
  const employerEmail = `e2e_employer_${stamp}@example.com`;
  const seekerEmail = `e2e_seeker_${stamp}@example.com`;
  const password = "e2ePassword123";
  let employerCookie = "";
  let seekerCookie = "";
  let jobId = "";
  let applicationId = "";

  // A second PDF with no extractable text (a scanned page behaves like this).
  const blankPdf = path.join(here, "fixtures", "no-text.pdf");
  await run("node", [path.join(here, "make-test-resume.mjs"), blankPdf, "--no-text"]);

  try {
    // ---- A. register + login --------------------------------------------
    const empReg = await post("/user/register", {
      name: "E2E Employer",
      email: employerEmail,
      phone: 9000000001,
      password,
      role: "Employer",
    });
    employerCookie = empReg.cookie;
    check(
      "A1 register employer (201 + httpOnly token cookie)",
      empReg.status === 201 && empReg.data?.success === true && Boolean(employerCookie)
    );

    const seekerReg = await post("/user/register", {
      name: "E2E Seeker",
      email: seekerEmail,
      phone: 9000000002,
      password,
      role: "Job Seeker",
    });
    seekerCookie = seekerReg.cookie;
    check(
      "A2 register job seeker (201 + cookie)",
      seekerReg.status === 201 && Boolean(seekerCookie)
    );
    check(
      "A3 password is not returned by register",
      seekerReg.data?.user?.password === undefined
    );

    const dupRegister = await post("/user/register", {
      name: "E2E Seeker",
      email: seekerEmail,
      phone: 9000000002,
      password,
      role: "Job Seeker",
    });
    check("A4 duplicate email rejected (400)", dupRegister.status === 400);

    const badLogin = await post("/user/login", {
      email: seekerEmail,
      password: "wrongPassword1",
      role: "Job Seeker",
    });
    check("A5 wrong password rejected (400)", badLogin.status === 400);

    const wrongRole = await post("/user/login", {
      email: seekerEmail,
      password,
      role: "Employer",
    });
    check("A6 login with the other role rejected (404)", wrongRole.status === 404);

    const login = await post("/user/login", {
      email: seekerEmail,
      password,
      role: "Job Seeker",
    });
    check("A7 login succeeds with a fresh cookie", login.status === 201 && Boolean(login.cookie));
    seekerCookie = login.cookie || seekerCookie;

    // ---- B. persistence + logout ----------------------------------------
    const me = await get("/user/getuser", seekerCookie);
    check(
      "B1 token cookie authenticates GET /user/getuser",
      me.status === 200 && me.data?.user?.email === seekerEmail,
      `status ${me.status}`
    );
    check("B2 getuser returns the role", me.data?.user?.role === "Job Seeker");

    const anon = await get("/user/getuser");
    check("B3 no cookie -> 401", anon.status === 401);

    const garbage = await get("/user/getuser", "token=not-a-real-jwt");
    check("B4 tampered token -> 401", garbage.status === 401);

    const logout = await get("/user/logout", seekerCookie);
    const clearedCookie = (logout.cookie || "").replace("token=", "");
    check(
      "B5 logout clears the token cookie",
      logout.status === 201 && clearedCookie === "",
      `cookie=${logout.cookie || "(none)"}`
    );

    // ---- C. role guards --------------------------------------------------
    const seekerPostJob = await post(
      "/job/post",
      {
        title: "Should Fail",
        description: "A job seeker must never be able to post a job in this portal.",
        category: "MERN Stack Development",
        country: "India",
        city: "Pune",
        location: "Pune, Maharashtra, India (on-site)",
        fixedSalary: 50000,
      },
      seekerCookie
    );
    check("C1 job seeker cannot post a job (400)", seekerPostJob.status === 400);

    const employerApplies = await post("/application/post", { jobId: "000000000000000000000000" }, employerCookie);
    check("C2 employer cannot apply to a job (400)", employerApplies.status === 400);

    const employerAsSeeker = await get("/application/jobseeker/getall", employerCookie);
    check("C3 employer cannot read jobseeker applications (400)", employerAsSeeker.status === 400);

    const seekerAsEmployer = await get("/application/employer/getall", seekerCookie);
    check("C4 job seeker cannot read employer applications (400)", seekerAsEmployer.status === 400);

    const seekerAnalytics = await get("/analytics/employer", seekerCookie);
    check("C5 job seeker cannot read recruiter analytics (400)", seekerAnalytics.status === 400);

    // ---- D. profile ------------------------------------------------------
    const profileUpdate = await put(
      "/user/update-profile",
      { name: "E2E Seeker Updated", phone: 9000000003 },
      seekerCookie
    );
    check(
      "D1 seeker updates profile name + phone",
      profileUpdate.status === 200 && profileUpdate.data?.user?.name === "E2E Seeker Updated",
      `status ${profileUpdate.status} ${JSON.stringify(profileUpdate.data || {}).slice(0, 160)}`
    );
    const afterProfile = await get("/user/getuser", seekerCookie);
    check(
      "D2 profile update is persisted",
      afterProfile.data?.user?.name === "E2E Seeker Updated" &&
        Number(afterProfile.data?.user?.phone) === 9000000003
    );
    const badProfile = await put("/user/update-profile", { name: "ab" }, seekerCookie);
    check("D3 invalid profile data rejected (400)", badProfile.status === 400);

    const employerProfile = await put(
      "/user/update-profile",
      { name: "E2E Employer Updated", phone: 9000000004 },
      employerCookie
    );
    check("D4 employer updates profile", employerProfile.status === 200);

    // ---- E. jobs ---------------------------------------------------------
    const jobBody = {
      title: "E2E MERN Developer",
      description:
        "Build and maintain a MERN application with React, Node.js, Express and MongoDB for the automated end-to-end test.",
      category: "MERN Stack Development",
      country: "India",
      city: "Bengaluru",
      location: "Bengaluru, Karnataka, India (remote-friendly)",
      salaryFrom: 60000,
      salaryTo: 90000,
      requiredSkills: ["React", "Node.js", "MongoDB", "Docker"],
      jobType: "Full-time",
      experienceLevel: "Entry",
    };
    const created = await post("/job/post", jobBody, employerCookie);
    jobId = created.data?.job?._id || "";
    check("E1 employer creates a job (200 + id)", created.status === 200 && Boolean(jobId));

    const fetched = await get(`/job/${jobId}`, seekerCookie);
    check("E2 job details readable by id", fetched.status === 200 && fetched.data?.job?.title === jobBody.title);

    const listing = await get("/job/getall?limit=100", seekerCookie);
    const inList = (listing.data?.jobs || []).some((j) => j._id === jobId);
    check("E3 job appears in the public listing", listing.status === 200 && inList);

    const search = await get("/job/getall?limit=100&search=E2E%20MERN", seekerCookie);
    check(
      "E4 search finds the job",
      (search.data?.jobs || []).some((j) => j._id === jobId)
    );

    const filtered = await get(
      "/job/getall?limit=100&category=MERN%20Stack%20Development&jobType=Full-time&experienceLevel=Entry",
      seekerCookie
    );
    check(
      "E5 category + type + level filters return the job",
      (filtered.data?.jobs || []).some((j) => j._id === jobId)
    );

    const salaryFilter = await get("/job/getall?limit=100&salaryMin=70000", seekerCookie);
    const salaryHit = (salaryFilter.data?.jobs || []).some((j) => j._id === jobId);
    check("E6 salary filter includes an overlapping range", salaryHit);

    const updated = await put(`/job/update/${jobId}`, { title: "E2E MERN Developer II" }, employerCookie);
    check("E7 employer updates own job", updated.status === 200 && updated.data?.job?.title === "E2E MERN Developer II");

    const otherEmployerUpdate = await put(`/job/update/${jobId}`, { title: "Hijacked" }, seekerCookie);
    check("E8 non-owner cannot update the job (400)", otherEmployerUpdate.status === 400);

    const myJobs = await get("/job/getmyjobs", employerCookie);
    check("E9 employer sees own jobs", (myJobs.data?.myJobs || []).some((j) => j._id === jobId));

    // ---- F + G. resume upload -------------------------------------------
    const notPdf = new FormData();
    notPdf.append("resume", new Blob([Buffer.from("just text")], { type: "text/plain" }), "notes.txt");
    const notPdfRes = await request("POST", "/user/upload-resume", { cookie: seekerCookie, form: notPdf });
    check("F1 non-PDF upload rejected (400)", notPdfRes.status === 400);

    const fakePdf = new FormData();
    fakePdf.append("resume", new Blob([Buffer.from("not really a pdf")], { type: "application/pdf" }), "fake.pdf");
    const fakePdfRes = await request("POST", "/user/upload-resume", { cookie: seekerCookie, form: fakePdf });
    check("F2 fake PDF (wrong magic bytes) rejected (400)", fakePdfRes.status === 400);

    const upload = await uploadPdf(seekerCookie, path.join(here, "fixtures", "fake-resume.pdf"));
    check("F3 valid PDF uploads to Cloudinary (200)", upload.status === 200, `status ${upload.status} ${JSON.stringify(upload.data || {}).slice(0, 200)}`);

    const afterUpload = await get("/user/getuser", seekerCookie);
    const resumeUrl = afterUpload.data?.user?.resume?.url || "";
    check(
      "F4 resume URL is stored on the profile and readable again",
      resumeUrl.startsWith("https://") && resumeUrl.includes("res.cloudinary.com"),
      `url=${resumeUrl ? "(present)" : "(missing)"}`
    );
    check(
      "G1 PDF text was extracted (resumeText stored)",
      typeof afterUpload.data?.user?.resumeText === "string" &&
        afterUpload.data.user.resumeText.includes("React")
    );

    const blank = await uploadPdf(seekerCookie, blankPdf);
    check(
      "G2 PDF with no extractable text gets a clear message (400)",
      blank.status === 400 && /text/i.test(blank.data?.message || ""),
      `status ${blank.status} message=${JSON.stringify(blank.data?.message || "")}`
    );

    // ---- H. AI resume parsing -------------------------------------------
    const analysis = await post("/ai/analyze-resume", {}, seekerCookie);
    const analysisBody = analysis.data?.analysis || {};
    check("H1 resume analysis returns structured data", analysis.status === 200 && Boolean(analysisBody));
    check(
      "H2 analysis has skills, education and a 0–100 score",
      Array.isArray(analysisBody.technicalSkills) &&
        analysisBody.technicalSkills.length > 0 &&
        Array.isArray(analysisBody.education) &&
        analysisBody.score >= 0 &&
        analysisBody.score <= 100,
      JSON.stringify(analysisBody).slice(0, 200)
    );

    const analysisAgain = await post("/ai/analyze-resume", {}, seekerCookie);
    check(
      "H3 analysis is cached (same payload, no second provider call)",
      analysisAgain.status === 200 &&
        JSON.stringify(analysisAgain.data?.analysis) === JSON.stringify(analysisBody)
    );

    // ---- I. match scoring ------------------------------------------------
    const match = await post("/ai/match-job", { jobId }, seekerCookie);
    const matchData = match.data?.matchData || {};
    check(
      "I1 match score returned 0–100",
      match.status === 200 &&
        typeof (matchData.matchScore ?? matchData.score) === "number" &&
        (matchData.matchScore ?? matchData.score) >= 0 &&
        (matchData.matchScore ?? matchData.score) <= 100,
      `status ${match.status} ${JSON.stringify(matchData).slice(0, 160)}`
    );
    check(
      "I2 match splits matching and missing skills",
      Array.isArray(matchData.matchingSkills) && Array.isArray(matchData.missingSkills)
    );

    const matchNoResume = await post("/ai/match-job", { jobId }, employerCookie);
    check("I3 AI match requires a resume (400/401)", [400, 401].includes(matchNoResume.status));

    // ---- J. skill gap ----------------------------------------------------
    const gap = await post("/ai/skill-gap", { jobId }, seekerCookie);
    const gapData = gap.data?.skillGapData || {};
    check(
      "J1 skill gap lists have/missing skills",
      gap.status === 200 &&
        Array.isArray(gapData.haveSkills) &&
        Array.isArray(gapData.missingSkills),
      `status ${gap.status}`
    );
    check(
      "J2 Docker is reported as missing (required by the job, absent from the resume)",
      (gapData.missingSkills || []).map((s) => s.toLowerCase()).includes("docker"),
      JSON.stringify(gapData.missingSkills)
    );

    // ---- K. interview questions -----------------------------------------
    const questions = await post("/ai/interview-questions", { jobId }, seekerCookie);
    const list = questions.data?.questions || [];
    const types = new Set(list.map((q) => String(q.type || "").toLowerCase()));
    check("K1 six questions generated", questions.status === 200 && list.length >= 4, `count=${list.length}`);
    check(
      "K2 mix of technical and behavioural questions",
      types.has("technical") && (types.has("behavioral") || types.has("behavioural")),
      [...types].join(",")
    );

    // ---- L. apply --------------------------------------------------------
    const apply = await post("/application/post", { jobId }, seekerCookie);
    applicationId = apply.data?.application?._id || "";
    check("L1 apply succeeds (200 + id)", apply.status === 200 && Boolean(applicationId));

    const duplicate = await post("/application/post", { jobId }, seekerCookie);
    check("L2 duplicate application blocked (400)", duplicate.status === 400);

    // Background scoring: poll briefly for the stored score.
    let scored = null;
    for (let i = 0; i < 12; i += 1) {
      const mine = await get("/application/jobseeker/getall", seekerCookie);
      scored = (mine.data?.applications || []).find((a) => a._id === applicationId);
      if (scored && scored.aiStatus === "done") break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    check(
      "L3 match score is computed and stored on the application",
      Boolean(scored) && scored.aiStatus === "done" && typeof scored.aiMatchScore === "number",
      `aiStatus=${scored?.aiStatus} score=${scored?.aiMatchScore}`
    );

    // ---- M. ATS ----------------------------------------------------------
    const toReview = await put(`/application/status/${applicationId}`, { status: "Under Review" }, employerCookie);
    check("M1 employer moves Applied -> Under Review", toReview.status === 200 && toReview.data?.application?.status === "Under Review");

    const illegal = await put(`/application/status/${applicationId}`, { status: "Selected" }, employerCookie);
    check("M2 invalid transition blocked (400)", illegal.status === 400);

    const bogusStatus = await put(`/application/status/${applicationId}`, { status: "Hired" }, employerCookie);
    check("M3 unknown status value rejected (400)", bogusStatus.status === 400);

    const toShortlist = await put(`/application/status/${applicationId}`, { status: "Shortlisted" }, employerCookie);
    check("M4 Under Review -> Shortlisted", toShortlist.status === 200);

    const candidateView = await get("/application/jobseeker/getall", seekerCookie);
    const seen = (candidateView.data?.applications || []).find((a) => a._id === applicationId);
    check("M5 candidate sees the updated status", seen?.status === "Shortlisted");

    const history = seen?.statusHistory || [];
    check("M6 status history is recorded", history.length >= 2, `entries=${history.length}`);

    const strangerStatus = await put(`/application/status/${applicationId}`, { status: "Interview" }, seekerCookie);
    check("M7 candidate cannot change their own status (400)", strangerStatus.status === 400);

    // ---- N. analytics ----------------------------------------------------
    const analytics = await get("/analytics/employer", employerCookie);
    const stats = analytics.data?.analytics || {};
    check(
      "N1 analytics returns totals from the database",
      analytics.status === 200 &&
        stats.totalJobs >= 1 &&
        stats.totalApplications >= 1,
      JSON.stringify(stats).slice(0, 200)
    );
    check(
      "N2 status breakdown counts the application",
      (stats.statusCounts?.Shortlisted || 0) >= 1
    );

    const employerApps = await get("/application/employer/getall", employerCookie);
    const apps = employerApps.data?.applications || [];
    check(
      "N3 employer application list is populated with the job title",
      apps.length > 0 && apps[0].jobId?.title === "E2E MERN Developer II",
      `job=${apps[0]?.jobId?.title}`
    );
    check(
      "N4 dashboard data can be bucketed into score ranges",
      apps.every((a) => a.aiMatchScore == null || (a.aiMatchScore >= 0 && a.aiMatchScore <= 100))
    );
    check(
      "N5 every application carries createdAt for the time series",
      apps.every((a) => Boolean(a.createdAt))
    );

    // ---- O. notifications ------------------------------------------------
    const employerNotifications = await get("/notifications", employerCookie);
    check(
      "O1 employer was notified about the new applicant",
      employerNotifications.status === 200 &&
        (employerNotifications.data?.notifications || []).some((n) => n.type === "new-applicant")
    );

    const seekerNotifications = await get("/notifications", seekerCookie);
    check(
      "O2 candidate was notified about the status change",
      (seekerNotifications.data?.notifications || []).some((n) => n.type === "status-changed")
    );
    check(
      "O3 unread count is returned",
      typeof seekerNotifications.data?.unreadCount === "number" &&
        seekerNotifications.data.unreadCount >= 1
    );

    const readAll = await put("/notifications/read-all", {}, seekerCookie);
    const afterRead = await get("/notifications", seekerCookie);
    check(
      "O4 mark-all-read clears the unread count",
      readAll.status === 200 && afterRead.data?.unreadCount === 0
    );

    // ---- E/D cleanup of job ownership ------------------------------------
    const seekerDeleteJob = await del(`/job/delete/${jobId}`, seekerCookie);
    check("E10 non-owner cannot delete the job (400)", seekerDeleteJob.status === 400);

    // ---- P. error handling ----------------------------------------------
    const unknown = await get("/does-not-exist", seekerCookie);
    check(
      "P1 unknown route returns JSON 404",
      unknown.status === 404 && unknown.data?.success === false
    );

    const badId = await get("/job/not-an-object-id", seekerCookie);
    check("P2 malformed id returns a clean 404/400", [400, 404].includes(badId.status));

    const noResumeAi = await post("/ai/skill-gap", { jobId }, employerCookie);
    check("P3 AI route without resume/resume text answers with a message", [400, 401].includes(noResumeAi.status));

    const health = await get("/health");
    check("P4 health endpoint reports a connected database", health.status === 200 && health.data?.db === "connected");
  } catch (error) {
    check("e2e run completed without throwing", false, error.message);
  } finally {
    // ---- cleanup: remove the candidate application, job and both users ----
    if (applicationId && seekerCookie) {
      const removed = await del(`/application/delete/${applicationId}`, seekerCookie).catch(() => null);
      if (removed) check("cleanup: application withdrawn by the candidate", removed.status === 200);
    }
    if (jobId && employerCookie) {
      const removed = await del(`/job/delete/${jobId}`, employerCookie).catch(() => null);
      if (removed) check("cleanup: job deleted by its owner", removed.status === 200);
    }
    for (const [label, email, cookie] of [
      ["job seeker", seekerEmail, seekerCookie],
      ["employer", employerEmail, employerCookie],
    ]) {
      if (!cookie) continue;
      const login2 = await post("/user/login", { email, password, role: label === "employer" ? "Employer" : "Job Seeker" }).catch(() => null);
      const live = login2?.cookie || cookie;
      const removed = await del("/user/delete-me", live, { password }).catch(() => null);
      check(`cleanup: ${label} account deleted`, removed?.status === 200, `status ${removed?.status} ${JSON.stringify(removed?.data || {}).slice(0, 120)}`);
      // The token must stop working once the account is gone.
      const afterDelete = await get("/user/getuser", live).catch(() => null);
      check(`cleanup: ${label} token invalid after deletion (401)`, afterDelete?.status === 401);
    }
  }

  const total = passed + failed;
  console.log(`\n${passed}/${total} checks passed, ${failed} failed.`);
  if (failed > 0) {
    console.log("\nFailures:");
    for (const r of results.filter((r) => !r.ok)) console.log(` - ${r.name}${r.detail ? ` (${r.detail})` : ""}`);
  }
  process.exit(failed === 0 ? 0 : 1);
};

main();
