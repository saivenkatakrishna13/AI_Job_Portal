#!/usr/bin/env node
/**
 * Creates the two fake accounts used for manual UI testing (Section 2 of the
 * audit brief): one Job Seeker and one Employer, plus one job and one
 * application so the dashboards have real data on first load.
 *
 * Idempotent: re-running it logs the existing accounts in instead of failing.
 * All data is fictional. Run with the backend up:
 *
 *   node backend/scripts/seed-demo-users.mjs
 *
 * The credentials it prints are for local testing only.
 */
import { readFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.API_BASE || "http://localhost:4000/api/v1";

const CANDIDATE = {
  name: "Demo Candidate",
  email: "demo.candidate@example.com",
  phone: 9111111111,
  password: "DemoPass123",
  role: "Job Seeker",
};
const EMPLOYER = {
  name: "Demo Recruiter",
  email: "demo.recruiter@example.com",
  phone: 9222222222,
  password: "DemoPass123",
  role: "Employer",
};

const cookieOf = (res) => {
  const all =
    typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  return (all.find((c) => c.startsWith("token=")) || "").split(";")[0];
};

const call = async (method, pathName, { body, cookie, form } = {}) => {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + pathName, { method, headers, body: payload });
  const data = await res.json().catch(() => null);
  return { status: res.status, data, cookie: cookieOf(res) };
};

// Register when new, otherwise log in. Returns a live session cookie.
const ensureUser = async (user) => {
  const register = await call("POST", "/user/register", { body: user });
  if (register.status === 201 && register.cookie) {
    return { cookie: register.cookie, created: true };
  }
  const login = await call("POST", "/user/login", {
    body: { email: user.email, password: user.password, role: user.role },
  });
  if (login.status !== 201 || !login.cookie) {
    throw new Error(`Could not sign in ${user.email}: ${JSON.stringify(login.data)}`);
  }
  return { cookie: login.cookie, created: false };
};

const main = async () => {
  const candidate = await ensureUser(CANDIDATE);
  const employer = await ensureUser(EMPLOYER);

  // Resume for the candidate (skipped if one is already attached).
  const me = await call("GET", "/user/getuser", { cookie: candidate.cookie });
  const hasResume = Boolean(me.data?.user?.resume?.url);
  if (!hasResume) {
    const bytes = await readFile(path.join(here, "fixtures", "fake-resume.pdf"));
    const form = new FormData();
    form.append("resume", new Blob([bytes], { type: "application/pdf" }), "demo-resume.pdf");
    const upload = await call("POST", "/user/upload-resume", { cookie: candidate.cookie, form });
    console.log(upload.status === 200 ? "resume: uploaded" : `resume: FAILED (${upload.status})`);
    const analysed = await call("POST", "/ai/analyze-resume", { cookie: candidate.cookie });
    console.log(analysed.status === 200 ? "resume analysis: ready" : `resume analysis: FAILED (${analysed.status})`);
  } else {
    console.log("resume: already on file");
  }

  // One open job for the recruiter.
  const myJobs = await call("GET", "/job/getmyjobs", { cookie: employer.cookie });
  let jobId = (myJobs.data?.myJobs || [])[0]?._id;
  if (!jobId) {
    const created = await call("POST", "/job/post", {
      cookie: employer.cookie,
      body: {
        title: "Frontend Engineer (Demo)",
        description:
          "Demo posting created by the seed script: build accessible React interfaces against a REST API, in a team that reviews every pull request.",
        category: "MERN Stack Development",
        country: "India",
        city: "Bengaluru",
        location: "Bengaluru, Karnataka, India (hybrid, 3 days in office)",
        salaryFrom: 60000,
        salaryTo: 85000,
        requiredSkills: ["React", "Node.js", "MongoDB", "Docker"],
        jobType: "Full-time",
        experienceLevel: "Entry",
      },
    });
    jobId = created.data?.job?._id;
    console.log(created.status === 200 ? "job: created" : `job: FAILED (${created.status})`);
  } else {
    console.log("job: already exists");
  }

  // One application so both dashboards show a row.
  const applied = await call("POST", "/application/post", { cookie: candidate.cookie, body: { jobId } });
  console.log(
    applied.status === 200
      ? "application: created"
      : `application: ${applied.status === 400 ? "already applied" : `FAILED (${applied.status})`}`
  );

  console.log("\nLocal test accounts (fake data only):");
  console.log(`  candidate  ${CANDIDATE.email}  /  ${CANDIDATE.password}`);
  console.log(`  recruiter  ${EMPLOYER.email}  /  ${EMPLOYER.password}`);
  console.log(`\n  job id: ${jobId}`);
};

main().catch((error) => {
  console.error(`Seed failed: ${error.message}`);
  process.exit(1);
});
