#!/usr/bin/env node
/**
 * Seed for the employer job-publishing walkthrough.
 *
 * Creates three fictional accounts on the TEST database only:
 *   employer.one  – publishes the fixture job through the browser
 *   employer.two  – owns one separate job and no applications
 *   candidate.one – has a résumé so the fixture can be applied to
 *
 * The script never posts the fixture job itself: the browser test must do
 * that. Re-running it is safe (it logs in instead of registering again).
 *
 *   node scripts/seed-employer-flow.mjs
 */
import { readFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.API_BASE || "http://127.0.0.1:4000/api/v1";
const PASSWORD = "DemoPass123";

const PEOPLE = {
  employerOne: {
    name: "Priya Menon",
    email: "employer.one@example.com",
    phone: 9333333333,
    password: PASSWORD,
    role: "Employer",
  },
  employerTwo: {
    name: "Rahul Rao",
    email: "employer.two@example.com",
    phone: 9444444444,
    password: PASSWORD,
    role: "Employer",
  },
  employerThree: {
    name: "Meera Nair",
    email: "employer.three@example.com",
    phone: 9666666666,
    password: PASSWORD,
    role: "Employer",
  },
  candidate: {
    name: "Asha Iyer",
    email: "candidate.one@example.com",
    phone: 9555555555,
    password: PASSWORD,
    role: "Job Seeker",
  },
  candidateTwo: {
    name: "Ravi Kumar",
    email: "candidate.two@example.com",
    phone: 9777777777,
    password: PASSWORD,
    role: "Job Seeker",
  },
  candidateThree: {
    name: "Nisha Pillai",
    email: "candidate.three@example.com",
    phone: 9888888888,
    password: PASSWORD,
    role: "Job Seeker",
  },
};

const cookieOf = (res) => {
  const all = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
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

const ensureUser = async (user) => {
  const register = await call("POST", "/user/register", { body: user });
  if (register.status === 201 && register.cookie) {
    console.log(`created ${user.email}`);
    return register.cookie;
  }
  const login = await call("POST", "/user/login", {
    body: { email: user.email, password: user.password, role: user.role },
  });
  if (login.status !== 201 || !login.cookie) {
    throw new Error(`Could not sign in ${user.email}: ${JSON.stringify(login.data)}`);
  }
  console.log(`signed in ${user.email}`);
  return login.cookie;
};

const main = async () => {
  const employerOne = await ensureUser(PEOPLE.employerOne);
  const employerTwo = await ensureUser(PEOPLE.employerTwo);
  await ensureUser(PEOPLE.employerThree);
  // Two more candidates: one starts with no résumé, one has no applications.
  await ensureUser(PEOPLE.candidateTwo);
  await ensureUser(PEOPLE.candidateThree);
  const candidate = await ensureUser(PEOPLE.candidate);

  // Résumé for the candidate (skipped when one is already on file).
  const me = await call("GET", "/user/getuser", { cookie: candidate });
  if (!me.data?.user?.resume?.url) {
    const bytes = await readFile(path.join(here, "..", "backend", "scripts", "fixtures", "fake-resume.pdf"));
    const form = new FormData();
    form.append("resume", new Blob([bytes], { type: "application/pdf" }), "asha-iyer-resume.pdf");
    const upload = await call("POST", "/user/upload-resume", { cookie: candidate, form });
    console.log(upload.status === 200 ? "resume: uploaded" : `resume: FAILED ${upload.status} ${upload.data?.message || ""}`);
    const analysed = await call("POST", "/ai/analyze-resume", { cookie: candidate });
    console.log(analysed.status === 200 ? "resume analysis: ready" : `resume analysis: FAILED ${analysed.status} ${analysed.data?.message || ""}`);
  } else {
    console.log("resume: already on file");
  }

  // Employer B owns exactly one job, so isolation is easy to see.
  const jobsB = await call("GET", "/job/getmyjobs", { cookie: employerTwo });
  if (!(jobsB.data?.myJobs || []).length) {
    const created = await call("POST", "/job/post", {
      cookie: employerTwo,
      body: {
        title: "Backend Engineer (B)",
        description:
          "Employer B's own posting. It tests that each employer only sees their own records in My Jobs and Applicants.",
        category: "MERN Stack Development",
        country: "India",
        city: "Pune",
        location: "Pune, Maharashtra, India (on site, five days a week)",
        fixedSalary: 90000,
        requiredSkills: ["Node.js", "MongoDB"],
        jobType: "Full-time",
        experienceLevel: "Mid",
      },
    });
    console.log(created.status === 200 ? "employer two job: created" : `employer two job: FAILED ${created.status}`);
  } else {
    console.log("employer two job: already exists");
  }

  const jobsA = await call("GET", "/job/getmyjobs", { cookie: employerOne });
  console.log(`employer one jobs before the browser run: ${(jobsA.data?.myJobs || []).length}`);

  console.log("\nTest accounts (test database only):");
  for (const key of Object.keys(PEOPLE)) {
    console.log(`  ${key.padEnd(12)} ${PEOPLE[key].email} / ${PASSWORD}`);
  }
};

main().catch((error) => {
  console.error(`Seed failed: ${error.message}`);
  process.exit(1);
});
