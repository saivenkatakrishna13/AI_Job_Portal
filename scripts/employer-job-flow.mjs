#!/usr/bin/env node
/**
 * Browser walkthrough for the employer job flow.
 *
 * Drives real Chrome instances through the DevTools Protocol against the TEST
 * stack (Vite on 5173, API on 4000, database Job_Portal_Employer_Test).
 *
 *   node scripts/employer-job-flow.mjs
 *
 * It publishes the fixture job as employer.one, checks the confirmation link,
 * refresh, public search and edit, tests a deadline of today, checks that
 * employer.two sees only its own records, walks the loading/failed/empty/
 * populated states, applies as candidate.one, and saves screenshots.
 *
 * Output: a JSON report plus PNG files in /tmp/cb-employer-shots.
 */
import { spawn } from "child_process";
import { mkdtemp, mkdir, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";

const FRONTEND = (process.env.FRONTEND || "http://127.0.0.1:5173").replace(/\/$/, "");
const SHOTS = "/tmp/cb-employer-shots";
const PASSWORD = "DemoPass123";
const CHROME =
  process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const FIXTURE = {
  title: "Senior Full Stack Engineer",
  category: "MERN Stack Development",
  country: "India",
  city: "Bengaluru",
  location: "Bengaluru, Karnataka, India (hybrid, 3 days in office)",
  skills: "React, Node.js, MongoDB, Express",
  salaryFrom: "120000",
  salaryTo: "180000",
  jobType: "Full-time",
  experienceLevel: "Senior",
  description:
    "Build and run the CareerBridge web application. You will design React screens, write Node.js APIs and keep MongoDB queries fast.",
};

const CHECK = [];
const check = (name, ok, detail = "") => {
  CHECK.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = [];
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners) fn(msg);
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.ws.send(JSON.stringify(payload));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  on(fn) {
    this.listeners.push(fn);
  }
}

async function openBrowser(tag) {
  const profile = await mkdtemp(path.join(os.tmpdir(), `cb-${tag}-`));
  const port = 9300 + Math.floor(Math.random() * 600);
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      "--window-size=1440,1100",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let wsUrl = "";
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      wsUrl = (await res.json()).webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch {
      /* not ready */
    }
    await sleep(250);
  }
  if (!wsUrl) throw new Error(`Chrome for ${tag} did not start`);

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  const cdp = new Cdp(ws);
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });

  const responses = [];
  const errors = [];
  cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === "Network.responseReceived") {
      const { response } = msg.params;
      if (/\/api\/v1\//.test(response.url)) {
        responses.push({ path: new URL(response.url).pathname, status: response.status });
      }
    }
    if (msg.method === "Runtime.exceptionThrown") {
      errors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text);
    }
  });
  await cdp.send("Network.enable", {}, sessionId);
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  }, sessionId);

  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await cdp.send(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
      sessionId
    );
    if (exceptionDetails) throw new Error(exceptionDetails.text || "evaluate failed");
    return result.value;
  };

  const text = () => evaluate("document.body.innerText.replace(/\\s+/g,' ')");

  const waitFor = async (expression, timeout = 20000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (await evaluate(expression)) return true;
      await sleep(250);
    }
    return false;
  };

  const goto = async (url) => {
    await cdp.send("Page.navigate", { url }, sessionId);
    await waitFor("document.readyState === 'complete'", 20000);
    await sleep(900);
  };

  const reload = async () => {
    await cdp.send("Page.reload", {}, sessionId);
    await waitFor("document.readyState === 'complete'", 20000);
    await sleep(1400);
  };

  const shot = async (name) => {
    await mkdir(SHOTS, { recursive: true });
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
    const file = path.join(SHOTS, `${name}.png`);
    await writeFile(file, Buffer.from(data, "base64"));
    return file;
  };

  const close = async () => {
    try {
      ws.close();
    } catch {
      /* closed */
    }
    chrome.kill("SIGKILL");
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  };

  return { cdp, sessionId, evaluate, text, waitFor, goto, reload, shot, close, responses, errors };
}

const login = async (s, email, role) => {
  await s.goto(`${FRONTEND}/login`);
  await s.waitFor("!!document.querySelector('input[type=email]')");
  await s.evaluate(`(() => {
    const roleBtn = [...document.querySelectorAll('button[aria-pressed]')]
      .find(b => b.textContent.includes(${JSON.stringify(role)}));
    roleBtn?.click();
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    const email = document.querySelector('input[type=email]');
    const pass = document.querySelector('input[type=password]');
    setter.call(email, ${JSON.stringify(email)}); email.dispatchEvent(new Event('input', { bubbles: true }));
    setter.call(pass, ${JSON.stringify(PASSWORD)}); pass.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(400);
  await s.evaluate("document.querySelector('form').requestSubmit(); true");
  const ok = await s.waitFor("location.pathname !== '/login'", 15000);
  if (!ok) throw new Error(`Sign-in failed for ${email}`);
  await sleep(1200);
};

const setValue = (s, selector, value, kind = "input") =>
  s.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return 'missing';
    const proto = ${kind === "select" ? "window.HTMLSelectElement.prototype" : kind === "textarea" ? "window.HTMLTextAreaElement.prototype" : "window.HTMLInputElement.prototype"};
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event(${kind === "select" ? "'change'" : "'input'"}, { bubbles: true }));
    return 'ok';
  })()`);

const chooseCountry = async (s, countryName) => {
  await s.evaluate(`document.querySelector('#job-field-country-input')?.focus(); true`);
  await s.evaluate(`(() => {
    const input = document.querySelector('#job-field-country-input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, ${JSON.stringify(countryName)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(700);
  const how = await s.evaluate(`(() => {
    const option = [...document.querySelectorAll('.react-select__option')]
      .find(o => o.textContent.trim() === ${JSON.stringify(countryName)});
    if (option) { option.click(); return 'click'; }
    const input = document.querySelector('#job-field-country-input');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    return 'enter';
  })()`);
  await sleep(500);
  const selected = await s.evaluate(
    "document.querySelector('.react-select__single-value')?.textContent.trim() || ''"
  );
  return { how, selected };
};

const fillJob = async (s, job, deadline) => {
  await setValue(s, "#job-field-title", job.title);
  await setValue(s, "#job-field-category", job.category, "select");
  const countryResult = await chooseCountry(s, job.country);
  await setValue(s, "#job-field-city", job.city);
  await setValue(s, "#job-field-location", job.location);
  await setValue(s, "#job-field-requiredSkills", job.skills);
  await setValue(s, "#job-field-job-type", job.jobType, "select");
  await setValue(s, "#job-field-experience-level", job.experienceLevel, "select");
  await setValue(s, "#job-field-salaryType", job.salaryType || "Ranged Salary", "select");
  await sleep(300);
  if ((job.salaryType || "Ranged Salary") === "Fixed Salary") {
    await setValue(s, "#job-field-fixed-salary", job.fixedSalary);
  } else {
    await setValue(s, "#job-field-salary-from", job.salaryFrom);
    await setValue(s, "#job-field-salary-to", job.salaryTo);
  }
  await setValue(s, "#job-field-description", job.description, "textarea");
  if (deadline) await setValue(s, "#job-field-deadline", deadline);
  await sleep(300);
  return countryResult;
};

const readConfirmation = async (s) =>
  s.evaluate(`(() => {
    const link = [...document.querySelectorAll('a')]
      .find(a => a.textContent.includes('Open the public job page'));
    return {
      shown: document.body.innerText.includes('Job published'),
      href: link ? link.getAttribute('href') : null,
    };
  })()`);

const todayISO = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const futureISO = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const main = async () => {
  const employer = await openBrowser("employer-one");
  const employerTwo = await openBrowser("employer-two");
  const employerThree = await openBrowser("employer-three");
  const candidate = await openBrowser("candidate");
  const report = {
    startedAt: new Date().toISOString(),
    frontend: FRONTEND,
    fixture: FIXTURE,
    screenshots: [],
  };

  try {
    // ---- 1. Sign in as employer one and open Post Job ---------------------
    await login(employer, "employer.one@example.com", "Employer");
    await employer.goto(`${FRONTEND}/job/post`);
    check("Post Job page loads", await employer.waitFor("!!document.querySelector('#job-field-title')"));

    // ---- 2. Empty submit shows errors beside the fields ------------------
    await employer.evaluate(`(() => {
      const b = document.querySelector('form button[type="submit"]');
      b.click(); return true;
    })()`);
    await sleep(600);
    const fieldErrors = await employer.evaluate(`(() => {
      const alerts = [...document.querySelectorAll('[role="alert"]')].map(e => e.textContent.trim());
      return { count: alerts.length, sample: alerts.slice(0, 4), onPostPage: location.pathname === '/job/post' };
    })()`);
    check(
      "Validation appears beside the fields",
      fieldErrors.count >= 4 && fieldErrors.onPostPage,
      `${fieldErrors.count} field messages: ${fieldErrors.sample.join(" / ")}`
    );
    const noPostOnInvalid = employer.responses.filter((r) => r.path === "/api/v1/job/post").length === 0;
    check("Invalid form sends no request", noPostOnInvalid);

    // ---- 3. Fill and submit the fixture ----------------------------------
    const country = await fillJob(employer, FIXTURE, futureISO(14));
    check(
      "Country is selected and readable",
      country.selected === FIXTURE.country,
      `via ${country.how}, selected “${country.selected}”`
    );

    const postsBefore = employer.responses.filter((r) => r.path === "/api/v1/job/post").length;
    await employer.evaluate(`(() => {
      const b = document.querySelector('form button[type="submit"]');
      b.click(); b.click(); return true;
    })()`);
    const published = await employer.waitFor("document.body.innerText.includes('Job published')", 25000);
    check("Confirmation appears after submit", published);
    const postsAfter = employer.responses.filter((r) => r.path === "/api/v1/job/post");
    check(
      "Double-click creates one job only",
      postsAfter.length - postsBefore === 1,
      `${postsAfter.length - postsBefore} POST /job/post request(s)`
    );

    const confirmation = await readConfirmation(employer);
    const jobId = confirmation.href ? confirmation.href.split("/job/")[1] : "";
    report.createdJobId = jobId;
    check("Confirmation offers a direct link", Boolean(jobId), confirmation.href || "no link");
    report.screenshots.push(await employer.shot("01-post-job-confirmation"));

    // ---- 4. My Jobs after refresh ----------------------------------------
    await employer.goto(`${FRONTEND}/job/me`);
    await employer.waitFor("document.body.innerText.includes('Your Posted Jobs')");
    await employer.reload();
    await employer.waitFor("document.body.innerText.includes('Your Posted Jobs')");
    const myJobs = await employer.evaluate(`(() => {
      const headings = [...document.querySelectorAll('h3')].map(h => h.textContent.trim());
      return {
        count: headings.filter(t => t === ${JSON.stringify(FIXTURE.title)}).length,
        headings,
      };
    })()`);
    check("My Jobs shows the job once after refresh", myJobs.count === 1, myJobs.headings.join(" | "));

    // ---- 5. Public search -------------------------------------------------
    await employer.goto(`${FRONTEND}/job/getall?search=${encodeURIComponent("Senior Full Stack")}`);
    await employer.waitFor("document.body.innerText.includes('Explore Opportunities')");
    await sleep(1200);
    const publicCount = await employer.evaluate(`(() => {
      return [...document.querySelectorAll('h3')].filter(h => h.textContent.trim() === ${JSON.stringify(FIXTURE.title)}).length;
    })()`);
    check("Public search shows the job once", publicCount === 1, `${publicCount} result(s)`);

    // ---- 6. Edit and check the public page -------------------------------
    await employer.goto(`${FRONTEND}/job/me`);
    await employer.waitFor("document.body.innerText.includes('Your Posted Jobs')");
    await employer.evaluate(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Edit');
      b.click(); return true;
    })()`);
    await employer.waitFor("!!document.querySelector('h3 input')");
    await employer.evaluate(`(() => {
      const input = document.querySelector('h3 input');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'Senior Full Stack Engineer II');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(300);
    await employer.evaluate(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.className.includes('bg-green-100'));
      b.click(); return true;
    })()`);
    const edited = await employer.waitFor(
      "document.body.innerText.includes('Senior Full Stack Engineer II')",
      15000
    );
    check("Edit saves in My Jobs", edited);
    await employer.goto(`${FRONTEND}/job/${jobId}`);
    const publicTitle = await employer.waitFor(
      "document.body.innerText.includes('Senior Full Stack Engineer II')",
      15000
    );
    check("Edit is visible on the public job page", publicTitle);
    await employer.reload();
    const editPersisted = await employer.waitFor(
      "document.body.innerText.includes('Senior Full Stack Engineer II')",
      15000
    );
    check("Edit is still there after a refresh", editPersisted);

    // ---- 7. Deadline of today -------------------------------------------
    await employer.goto(`${FRONTEND}/job/post`);
    await employer.waitFor("!!document.querySelector('#job-field-title')");
    const probe = {
      ...FIXTURE,
      title: "Deadline Probe Engineer",
      salaryType: "Fixed Salary",
      fixedSalary: "75000",
      description:
        "Temporary posting used to check how a deadline of today is stored and when the listing stops appearing in search.",
    };
    await fillJob(employer, probe, todayISO());
    await employer.evaluate(`(() => {
      const b = document.querySelector('form button[type="submit"]');
      b.click(); return true;
    })()`);
    const probePublished = await employer.waitFor("document.body.innerText.includes('Job published')", 25000);
    const probeConfirmation = await readConfirmation(employer);
    const probeId = probeConfirmation.href ? probeConfirmation.href.split("/job/")[1] : "";
    check("Deadline-of-today job is accepted", probePublished && Boolean(probeId), probeId);
    const deadlineCloseLocal = new Date(`${todayISO()}T23:59:59`);
    report.deadlineProbe = {
      jobId: probeId,
      chosenDate: todayISO(),
      storedUtc: deadlineCloseLocal.toISOString(),
      closesAtLocal: deadlineCloseLocal.toString(),
      rule: "A job with deadline D stays listed until 23:59:59 local time on D, then getAllJobs hides it.",
    };
    if (probeId) {
      await employer.goto(`${FRONTEND}/job/${probeId}`);
      const deadlineView = await employer.evaluate(`(async () => {
        const body = document.body.innerText.replace(/\\s+/g, ' ');
        const stored = await fetch('/api/v1/job/${probeId}').then(r => r.json()).then(d => d.job.deadline);
        const expected = new Date('${todayISO()}T23:59:59').toISOString();
        return {
          showsDeadline: body.includes('Application Deadline'),
          stored,
          expected,
          storedMatches: stored === expected,
        };
      })()`);
      report.deadlineProbe.storedUtc = deadlineView.stored;
      check(
        "Deadline of today is stored as 23:59:59 local",
        deadlineView.showsDeadline && deadlineView.storedMatches,
        `stored ${deadlineView.stored} (expected ${deadlineView.expected})`
      );
    }
    // Delete the probe so it does not stay in the fixture list.
    await employer.goto(`${FRONTEND}/job/me`);
    await employer.waitFor("document.body.innerText.includes('Your Posted Jobs')");
    await employer.evaluate(`(() => {
      const heading = [...document.querySelectorAll('h3')]
        .find(h => h.textContent.trim() === 'Deadline Probe Engineer');
      const card = heading.closest('div.rounded-2xl');
      const b = [...card.querySelectorAll('button')].find(x => x.textContent.trim() === 'Delete');
      b.click(); return true;
    })()`);
    const probeGone = await employer.waitFor(
      "!document.body.innerText.includes('Deadline Probe Engineer')",
      15000
    );
    check("Probe job can be deleted", probeGone, probeId);

    // ---- 8. Second employer sees only its own records --------------------
    await login(employerTwo, "employer.two@example.com", "Employer");
    await employerTwo.goto(`${FRONTEND}/job/me`);
    await employerTwo.waitFor("document.body.innerText.includes('Your Posted Jobs')");
    const isolation = await employerTwo.evaluate(`(() => {
      const body = document.body.innerText;
      return {
        own: body.includes('Backend Engineer (B)'),
        other: body.includes('Senior Full Stack Engineer'),
      };
    })()`);
    check("Employer two sees only its own job", isolation.own && !isolation.other);

    // ---- 9. Distinct My Jobs states --------------------------------------
    await employerThree.cdp.send(
      "Network.setBlockedURLs",
      { urls: ["*/api/v1/job/getmyjobs"] },
      employerThree.sessionId
    );
    await login(employerThree, "employer.three@example.com", "Employer");
    await employerThree.goto(`${FRONTEND}/job/me`);
    const failedJobs = await employerThree.waitFor(
      "document.body.innerText.includes('Could not load your jobs')",
      70000
    );
    check("My Jobs shows a failed state, not an empty one", failedJobs);
    await employerThree.cdp.send("Network.setBlockedURLs", { urls: [] }, employerThree.sessionId);
    await employerThree.evaluate(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Try again');
      b.click(); return true;
    })()`);
    const emptyJobs = await employerThree.waitFor(
      "document.body.innerText.includes('No jobs posted yet')",
      20000
    );
    check("My Jobs shows the empty state after a successful retry", emptyJobs);

    // ---- 10. Applicants states -------------------------------------------
    await employerTwo.cdp.send(
      "Network.setBlockedURLs",
      { urls: ["*/api/v1/application/employer/getall"] },
      employerTwo.sessionId
    );
    await employerTwo.goto(`${FRONTEND}/applications/me`);
    const failedApps = await employerTwo.waitFor(
      "document.body.innerText.includes('Could not load applications')",
      70000
    );
    check("Applicants shows a failed state", failedApps);
    await employerTwo.cdp.send("Network.setBlockedURLs", { urls: [] }, employerTwo.sessionId);
    await employerTwo.evaluate(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Try again');
      b.click(); return true;
    })()`);
    const emptyApps = await employerTwo.waitFor(
      "document.body.innerText.includes('No applications yet.')",
      20000
    );
    check("Applicants shows the empty state after a retry", emptyApps);

    // ---- 11. Empty dashboard screenshot ----------------------------------
    await employerTwo.goto(`${FRONTEND}/recruiter/dashboard`);
    await employerTwo.waitFor("document.body.innerText.includes('Applications Over Time')");
    const emptyChart = await employerTwo.evaluate(
      "document.body.innerText.includes('No applications in this period')"
    );
    check("Empty dashboard shows an empty chart state", emptyChart);
    report.screenshots.push(await employerTwo.shot("02-dashboard-no-applications"));

    // ---- 12. Candidate applies through the browser -----------------------
    await login(candidate, "candidate.one@example.com", "Job Seeker");
    await candidate.goto(`${FRONTEND}/job/${jobId}`);
    await candidate.waitFor("document.body.innerText.includes('Senior Full Stack Engineer II')", 20000);
    const clickedApply = await candidate.evaluate(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Apply Now');
      if (!b) return false;
      b.click(); return true;
    })()`);
    const applied = await candidate.waitFor(
      "document.body.innerText.includes('Already Applied') || document.body.innerText.includes('Application Submitted')",
      20000
    );
    check("Candidate applies from the job page", clickedApply && applied);

    const duplicate = await candidate.evaluate(`(async () => {
      const res = await fetch('/api/v1/application/post', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: ${JSON.stringify(jobId)} }),
      });
      return { status: res.status, body: await res.json().catch(() => null) };
    })()`);
    check(
      "Duplicate application is rejected",
      duplicate.status === 400 && /already applied/i.test(duplicate.body?.message || ""),
      `${duplicate.status} ${duplicate.body?.message || ""}`
    );

    await candidate.goto(`${FRONTEND}/applications/me`);
    await candidate.waitFor("document.body.innerText.includes('Application Tracker')");
    await candidate.reload();
    const tracker = await candidate.waitFor(
      "document.body.innerText.includes('Senior Full Stack Engineer II')",
      20000
    );
    check("Application is in the tracker after refresh", tracker);

    // ---- 13. Employer sees the applicant and a filled dashboard ----------
    await employer.goto(`${FRONTEND}/applications/me?jobId=${jobId}`);
    await employer.waitFor("document.body.innerText.includes('AI Candidate Ranking')");
    await sleep(1200);
    const applicantVisible = await employer.evaluate(
      "document.body.innerText.includes('Asha Iyer')"
    );
    check("Employer Applicants shows the candidate", applicantVisible);
    report.screenshots.push(await employer.shot("03-applicants-populated"));

    await employer.goto(`${FRONTEND}/recruiter/dashboard`);
    await employer.waitFor("document.body.innerText.includes('Applications Over Time')");
    await sleep(1200);
    const populated = await employer.evaluate(`(() => {
      const body = document.body.innerText;
      return {
        chart: body.includes('Last 7 days:'),
        candidate: body.includes('Asha Iyer'),
        oneApp: /Total Applications\\s*1/.test(body),
      };
    })()`);
    check("Populated dashboard shows the application", populated.chart && populated.candidate && populated.oneApp);
    report.screenshots.push(await employer.shot("04-dashboard-with-application"));

    report.checks = CHECK;
    report.pageErrors = [...employer.errors, ...employerTwo.errors, ...candidate.errors].slice(0, 10);
    report.passed = CHECK.every((c) => c.ok);
    console.log(JSON.stringify(report, null, 2));
    console.log(`\n${report.passed ? "PASS" : "FAIL"}  ${CHECK.filter((c) => c.ok).length}/${CHECK.length} checks`);
  } finally {
    await Promise.all([employer.close(), employerTwo.close(), employerThree.close(), candidate.close()]);
  }
  return CHECK.every((c) => c.ok);
};

const watchdog = setTimeout(() => {
  console.error("employer flow timed out after 300s");
  process.exit(3);
}, 300000);
watchdog.unref();

main()
  .then((ok) => {
    clearTimeout(watchdog);
    process.exit(ok ? 0 : 1);
  })
  .catch((error) => {
    clearTimeout(watchdog);
    console.error(`employer flow error: ${error.message}`);
    process.exit(2);
  });
