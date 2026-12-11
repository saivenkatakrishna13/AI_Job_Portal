#!/usr/bin/env node
/**
 * Browser walkthrough for the candidate flow.
 *
 * Uses the published fixture job and candidate.two (a candidate with no résumé
 * and no applications at the start). Candidate.three checks the empty tracker.
 *
 *   node scripts/candidate-flow.mjs
 *
 * Screenshots go to /tmp/cb-candidate-shots.
 */
import { spawn } from "child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = (process.env.FRONTEND || "http://127.0.0.1:5173").replace(/\/$/, "");
const API = process.env.API_BASE || "http://127.0.0.1:4000/api/v1";
const SHOTS = "/tmp/cb-candidate-shots";
const PASSWORD = "DemoPass123";
const FIXTURE_TITLE = "Senior Full Stack Engineer II";
const CHROME =
  process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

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
  const waitFor = async (expression, timeout = 30000) => {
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

  return { cdp, sessionId, evaluate, waitFor, goto, reload, shot, close, responses, errors };
}

const login = async (s, email) => {
  await s.goto(`${FRONTEND}/login`);
  await s.waitFor("!!document.querySelector('input[type=email]')");
  await s.evaluate(`(() => {
    const roleBtn = [...document.querySelectorAll('button[aria-pressed]')]
      .find(b => b.textContent.includes('Job Seeker'));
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
  if (!(await s.waitFor("location.pathname !== '/login'", 15000))) throw new Error(`Sign-in failed for ${email}`);
  await sleep(1200);
};

const setInput = (s, selector, value, kind = "input") =>
  s.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return 'missing';
    const proto = ${kind === "select" ? "window.HTMLSelectElement.prototype" : kind === "textarea" ? "window.HTMLTextAreaElement.prototype" : "window.HTMLInputElement.prototype"};
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event(${kind === "select" ? "'change'" : "'input'"}, { bubbles: true }));
    return 'ok';
  })()`);

const chooseFile = (s, { name, type, base64 }) =>
  s.evaluate(`(() => {
    const input = document.querySelector('#resume-file-input');
    if (!input) return 'missing-input';
    const bytes = ${base64 ? `Uint8Array.from(atob(${JSON.stringify(base64)}), c => c.charCodeAt(0))` : `new TextEncoder().encode('not a pdf')`};
    const file = new File([bytes], ${JSON.stringify(name)}, { type: ${JSON.stringify(type)} });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return input.files[0] ? input.files[0].name : 'no-file';
  })()`);

const resumeBadge = (s) =>
  s.evaluate("document.querySelector('[data-resume-state]')?.textContent.trim() || ''");

const fixtureJobId = async () => {
  const res = await fetch(`${API}/job/getall?limit=100&search=${encodeURIComponent("Senior Full Stack")}`);
  const data = await res.json();
  const job = (data.jobs || []).find((j) => j.title === FIXTURE_TITLE);
  if (!job) throw new Error(`Fixture job "${FIXTURE_TITLE}" not found`);
  return job._id;
};

const main = async () => {
  const candidate = await openBrowser("candidate-two");
  const emptyCandidate = await openBrowser("candidate-three");
  const employer = await openBrowser("employer-one");
  const jobId = await fixtureJobId();
  const report = { startedAt: new Date().toISOString(), jobId, screenshots: [] };

  const pdfBase64 = (await readFile(path.join(here, "..", "backend", "scripts", "fixtures", "fake-resume.pdf"))).toString("base64");
  const noTextBase64 = (await readFile(path.join(here, "..", "backend", "scripts", "fixtures", "no-text.pdf"))).toString("base64");

  try {
    // ---- 1. Résumé: idle, invalid type, invalid PDF, upload, analysis ------
    await login(candidate, "candidate.two@example.com");
    await candidate.goto(`${FRONTEND}/candidate/dashboard`);
    await candidate.waitFor("!!document.querySelector('#resume-file-input')");
    check("Résumé panel starts in the idle state", (await resumeBadge(candidate)) === "No résumé",
      await candidate.evaluate("document.body.innerText.includes('PDF only · up to 5 MB · text-based (not a scan)') ? 'format and size shown' : 'hint missing'"));

    await chooseFile(candidate, { name: "notes.txt", type: "text/plain" });
    const invalidType = await candidate.waitFor(
      "document.body.innerText.includes('Choose a PDF file')",
      5000
    );
    check("A non-PDF file is refused with a clear message", invalidType);

    // A real PDF with no text layer: the server rejects it, the UI reports it.
    await chooseFile(candidate, { name: "scanned-cv.pdf", type: "application/pdf", base64: noTextBase64 });
    await candidate.evaluate(`document.querySelector('button') && [...document.querySelectorAll('button')]
      .find(b => b.textContent.trim() === 'Upload and analyze')?.click(); true`);
    const invalidPdf = await candidate.waitFor(
      "document.body.innerText.includes('No readable text found')",
      30000
    );
    check("A PDF without a text layer is refused by the server", invalidPdf);
    check("Failed state explains what to do next", await candidate.evaluate(
      "document.body.innerText.includes('That file was not accepted')"
    ));

    // A good PDF, with the analysis route blocked: upload must succeed and the
    // analysis must be retryable from the saved résumé.
    await candidate.cdp.send("Network.setBlockedURLs", { urls: ["*/api/v1/ai/analyze-resume"] }, candidate.sessionId);
    await chooseFile(candidate, { name: "ravi-kumar-resume.pdf", type: "application/pdf", base64: pdfBase64 });
    const selected = await candidate.evaluate(`(() => {
      const names = [...document.querySelectorAll('p')].filter(p => p.textContent.trim() === 'ravi-kumar-resume.pdf').length;
      const meta = [...document.querySelectorAll('p')].map(p => p.textContent.trim()).find(t => t.includes('PDF · max 5 MB')) || '';
      return { badge: document.querySelector('[data-resume-state]')?.textContent.trim(), names, meta };
    })()`);
    check("One selected filename, format and size are shown", selected.names === 1 && selected.meta.length > 0,
      `${selected.badge} · ${selected.meta}`);

    await candidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Upload and analyze')?.click();
      return true;
    })()`);
    await candidate.waitFor(
      "document.body.innerText.includes('Résumé saved') || document.body.innerText.includes('Résumé saved, analysis failed')",
      60000
    );
    const savedOnServer = await candidate.evaluate(`fetch('/api/v1/user/getuser').then(r => r.json()).then(d => ({ resume: Boolean(d.user?.resume?.url), text: Boolean(d.user?.resumeText) }))`);
    const uploadOk = candidate.responses.some((r) => r.path === "/api/v1/user/upload-resume" && r.status === 200);
    check(
      "Upload completes on its own and is saved by the server",
      uploadOk && savedOnServer.resume && savedOnServer.text,
      `upload 200: ${uploadOk}, server résumé: ${savedOnServer.resume}, text: ${savedOnServer.text}`
    );
    report.screenshots.push(await candidate.shot("01-resume-saved"));

    const analysisFailed = await candidate.waitFor(
      "document.body.innerText.includes('Résumé saved, analysis failed')",
      60000
    );
    check("Analysis failure keeps the saved résumé and offers Retry analysis", analysisFailed && await candidate.evaluate(
      "document.body.innerText.includes('Retry analysis')"
    ));

    // Retry with the live AI route unblocked, without uploading again.
    await candidate.cdp.send("Network.setBlockedURLs", { urls: [] }, candidate.sessionId);
    const uploadsBefore = candidate.responses.filter((r) => r.path === "/api/v1/user/upload-resume").length;
    await candidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Retry analysis')?.click();
      return true;
    })()`);
    const complete = await candidate.waitFor(
      "document.querySelector('[data-resume-state]')?.textContent.trim() === 'Analysed'",
      60000
    );
    const uploadsAfter = candidate.responses.filter((r) => r.path === "/api/v1/user/upload-resume").length;
    const score = await candidate.evaluate(`(() => {
      const text = document.body.innerText.replace(/\\s+/g, ' ');
      const m = text.match(/Resume scored (\\d+)\\/100/);
      return m ? Number(m[1]) : null;
    })()`);
    check("Retry analysis uses the saved résumé (no second upload)", complete && uploadsAfter === uploadsBefore,
      `uploads ${uploadsBefore} -> ${uploadsAfter}, score ${score}`);
    report.screenshots.push(await candidate.shot("02-resume-complete"));

    // Refresh: the state must come back from the server, not from memory.
    await candidate.reload();
    await candidate.waitFor("!!document.querySelector('[data-resume-state]')", 20000);
    const afterRefresh = await candidate.evaluate(`(() => {
      const text = document.body.innerText.replace(/\\s+/g, ' ');
      const m = text.match(/Resume scored (\\d+)\\/100/);
      return {
        badge: document.querySelector('[data-resume-state]')?.textContent.trim(),
        score: m ? Number(m[1]) : null,
        savedLink: Boolean([...document.querySelectorAll('a')].find(a => a.textContent.includes('View saved résumé'))),
      };
    })()`);
    check("Refresh restores the server-confirmed résumé and analysis",
      afterRefresh.badge === "Analysed" && afterRefresh.score === score && afterRefresh.savedLink,
      `${afterRefresh.badge}, score ${afterRefresh.score}`);

    // ---- 2. Filters on All Jobs ------------------------------------------
    await candidate.goto(`${FRONTEND}/job/getall`);
    await candidate.waitFor("document.body.innerText.includes('Explore Opportunities')");
    const titles = () => candidate.evaluate(`[...document.querySelectorAll('article h3')].map(h => h.textContent.trim())`);
    const setSearch = async (value) => {
      await candidate.evaluate(`(() => {
        const input = document.querySelector('input[aria-label="Search jobs by title or keyword"]');
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      await sleep(1400);
    };

    await setSearch("Senior Full Stack");
    let list = await titles();
    check("Keyword search finds the fixture", list.includes(FIXTURE_TITLE), list.join(" | "));
    await setSearch("");

    await setInput(candidate, "#filter-location", "Bengaluru");
    await sleep(1400);
    list = await titles();
    check("Location filter finds the fixture in Bengaluru", list.includes(FIXTURE_TITLE), list.join(" | "));
    await setInput(candidate, "#filter-location", "");
    await sleep(1200);

    await setInput(candidate, "#filter-category", "MERN Stack Development", "select");
    await candidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Apply Filters')?.click();
      return true;
    })()`);
    await sleep(1400);
    list = await titles();
    check("Category filter finds the fixture", list.includes(FIXTURE_TITLE), list.join(" | "));

    await setInput(candidate, "#filter-type", "Full-time", "select");
    await setInput(candidate, "#filter-level", "Senior", "select");
    await candidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Apply Filters')?.click();
      return true;
    })()`);
    await sleep(1400);
    list = await titles();
    check("Quick filters (Full-time, Senior) keep the fixture", list.includes(FIXTURE_TITLE), list.join(" | "));

    await setInput(candidate, "#filter-level", "Mid", "select");
    await candidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Apply Filters')?.click();
      return true;
    })()`);
    await sleep(1400);
    list = await titles();
    check("A different experience level filters the fixture out", !list.includes(FIXTURE_TITLE), list.join(" | "));

    await candidate.goto(`${FRONTEND}/job/getall`);
    await candidate.waitFor("document.body.innerText.includes('Explore Opportunities')");

    // ---- 3. Job page: match, skill gap, questions ------------------------
    await candidate.goto(`${FRONTEND}/job/${jobId}`);
    await candidate.waitFor("document.body.innerText.includes('Your AI Match')", 20000);
    const matchShown = await candidate.waitFor(
      "document.body.innerText.includes('Matching Skills') && document.body.innerText.includes('Missing Skills')",
      60000
    );
    check("Match and skill-gap summary appear for the selected job", matchShown);

    await candidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Analyze Skill Gap')?.click();
      return true;
    })()`);
    const gapShown = await candidate.waitFor(
      "document.body.innerText.includes('Gaps to Close')",
      60000
    );
    const gapItems = await candidate.evaluate(`(() => {
      const text = document.body.innerText.replace(/\\s+/g, ' ');
      return text.includes('You Already Have');
    })()`);
    check("Skill-gap results appear for the job", gapShown && gapItems);

    // The interview panel is linked from the apply card, not hidden at the bottom.
    const prepButton = await candidate.evaluate(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Interview preparation'));
      if (!b) return false;
      b.click();
      return true;
    })()`);
    await sleep(900);
    const prepVisible = await candidate.evaluate(`(() => {
      const panel = document.getElementById('interview-prep');
      if (!panel) return false;
      const box = panel.getBoundingClientRect();
      return box.top < window.innerHeight && box.bottom > 0;
    })()`);
    check("Interview preparation is one click from the apply card", prepButton && prepVisible);

    await candidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Generate Interview Questions')?.click();
      return true;
    })()`);
    const questionsShown = await candidate.waitFor(
      "document.querySelectorAll('#interview-prep ol li').length >= 3",
      90000
    );
    const questionData = await candidate.evaluate(`(() => {
      const items = [...document.querySelectorAll('#interview-prep ol li')].map(li => li.innerText.trim());
      return { count: items.length, first: items[0] || "" };
    })()`);
    check("Live Groq generated interview questions for the job", questionsShown,
      `${questionData.count} questions, first: ${questionData.first.slice(0, 80)}`);
    report.screenshots.push(await candidate.shot("03-interview-questions"));

    // Temporary AI failure: block the route, regenerate, expect an error and a
    // retry that works once the route is back.
    await candidate.cdp.send("Network.setBlockedURLs", { urls: ["*/api/v1/ai/interview-questions"] }, candidate.sessionId);
    await candidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Regenerate')?.click();
      return true;
    })()`);
    const aiFailureShown = await candidate.waitFor(
      "document.body.innerText.includes('Question generation is unavailable') || document.body.innerText.includes('Network error')",
      30000
    );
    check("A temporary AI failure shows an error, not fake questions", aiFailureShown);

    await candidate.cdp.send("Network.setBlockedURLs", { urls: [] }, candidate.sessionId);
    await candidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Regenerate')?.click();
      return true;
    })()`);
    const questionsBack = await candidate.waitFor(
      "document.querySelectorAll('#interview-prep ol li').length >= 3",
      90000
    );
    check("Questions can be regenerated after the AI recovers", questionsBack);

    // ---- 4. Apply, duplicates, tracker -----------------------------------
    await candidate.evaluate(`(() => {
      const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Apply Now');
      b?.click();
      return Boolean(b);
    })()`);
    const applied = await candidate.waitFor(
      "document.body.innerText.includes('Already Applied') || document.body.innerText.includes('Application Submitted')",
      30000
    );
    check("Candidate applies from the job page", applied);

    const duplicate = await candidate.evaluate(`(async () => {
      const res = await fetch('/api/v1/application/post', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: ${JSON.stringify(jobId)} }),
      });
      return { status: res.status, message: (await res.json().catch(() => ({}))).message };
    })()`);
    check("Duplicate application is rejected", duplicate.status === 400 && /already applied/i.test(duplicate.message || ""),
      `${duplicate.status} ${duplicate.message || ""}`);

    await candidate.goto(`${FRONTEND}/applications/me`);
    await candidate.waitFor("document.body.innerText.includes('Application Tracker')");
    await candidate.reload();
    const tracker = await candidate.waitFor(
      `document.body.innerText.includes(${JSON.stringify(FIXTURE_TITLE)})`,
      30000
    );
    const prepLink = await candidate.evaluate(`(() => {
      const a = [...document.querySelectorAll('a')].find(x => x.textContent.includes('Interview prep'));
      return a ? a.getAttribute('href') : null;
    })()`);
    check("Application persists in the tracker after refresh", tracker);
    check("Tracker links to interview preparation for that job", Boolean(prepLink) && prepLink.endsWith("#interview-prep"),
      prepLink || "no link");
    report.screenshots.push(await candidate.shot("04-tracker-applied"));

    await candidate.goto(`${FRONTEND}${prepLink}`);
    const prepHash = await candidate.waitFor(
      "document.getElementById('interview-prep') && document.body.innerText.includes('Interview Prep')",
      20000
    );
    check("Interview-prep link opens the job page at the panel", prepHash);

    // ---- 5. Employer status change, candidate sees it -------------------
    await employer.goto(`${FRONTEND}/login`);
    await employer.waitFor("!!document.querySelector('input[type=email]')");
    await employer.evaluate(`(() => {
      [...document.querySelectorAll('button[aria-pressed]')].find(b => b.textContent.includes('Employer'))?.click();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      const email = document.querySelector('input[type=email]');
      const pass = document.querySelector('input[type=password]');
      setter.call(email, 'employer.one@example.com'); email.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(pass, ${JSON.stringify(PASSWORD)}); pass.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(400);
    await employer.evaluate("document.querySelector('form').requestSubmit(); true");
    await employer.waitFor("location.pathname !== '/login'", 15000);
    await sleep(1200);

    await employer.goto(`${FRONTEND}/applications/me?jobId=${jobId}`);
    await employer.waitFor("document.body.innerText.includes('AI Candidate Ranking')");
    const rowFound = await employer.waitFor("document.body.innerText.includes('Ravi Kumar')", 30000);
    const statusChanged = rowFound && await employer.evaluate(`(() => {
      const row = [...document.querySelectorAll('div')].find(d =>
        d.className.includes('grid-cols-12') && d.innerText.includes('Ravi Kumar'));
      const select = row?.querySelector('select');
      if (!select) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      setter.call(select, 'Under Review');
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await sleep(2500);
    const employerSees = await employer.evaluate(`(() => {
      const row = [...document.querySelectorAll('div')].find(d =>
        d.className.includes('grid-cols-12') && d.innerText.includes('Ravi Kumar'));
      return row ? row.querySelector('select')?.value : null;
    })()`);
    check("Employer updates the application status", statusChanged && employerSees === "Under Review", employerSees || "no value");

    await candidate.goto(`${FRONTEND}/applications/me`);
    await candidate.waitFor("document.body.innerText.includes('Application Tracker')");
    const seesNewStatus = await candidate.waitFor(
      "document.body.innerText.includes('Under Review')",
      30000
    );
    check("Candidate sees the new status after refresh", seesNewStatus);
    report.screenshots.push(await candidate.shot("05-tracker-status-updated"));

    // ---- 6. Missing prerequisite is explained with a direct action ------
    await login(emptyCandidate, "candidate.three@example.com");
    await emptyCandidate.goto(`${FRONTEND}/job/${jobId}`);
    const banner = await emptyCandidate.waitFor(
      "document.body.innerText.includes('A résumé unlocks the AI tools')",
      30000
    );
    const bannerAction = await emptyCandidate.evaluate(`(() => {
      const a = [...document.querySelectorAll('a')].find(x => x.textContent.includes('Upload a résumé'));
      return a ? a.getAttribute('href') : null;
    })()`);
    check(
      "Missing résumé is explained with a direct action",
      banner && bannerAction === "/candidate/dashboard",
      bannerAction || "no link"
    );

    // ---- 7. Tracker error and empty states ------------------------------
    await emptyCandidate.cdp.send(
      "Network.setBlockedURLs",
      { urls: ["*/api/v1/application/jobseeker/getall"] },
      emptyCandidate.sessionId
    );
    await emptyCandidate.goto(`${FRONTEND}/applications/me`);
    const failedTracker = await emptyCandidate.waitFor(
      "document.body.innerText.includes('Could not load applications')",
      70000
    );
    check("A failed tracker request shows an error state", failedTracker);
    await emptyCandidate.cdp.send("Network.setBlockedURLs", { urls: [] }, emptyCandidate.sessionId);
    await emptyCandidate.evaluate(`(() => {
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Try again')?.click();
      return true;
    })()`);
    const emptyTracker = await emptyCandidate.waitFor(
      "document.body.innerText.includes('No applications yet.')",
      30000
    );
    check("A successful empty response shows “No applications yet.”", emptyTracker);

    report.checks = CHECK;
    report.pageErrors = [...candidate.errors, ...employer.errors, ...emptyCandidate.errors].slice(0, 10);
    report.aiCalls = {
      analyzeResume: candidate.responses.filter((r) => r.path === "/api/v1/ai/analyze-resume" && r.status === 200).length,
      matchJob: candidate.responses.filter((r) => r.path === "/api/v1/ai/match-job").length,
      skillGap: candidate.responses.filter((r) => r.path === "/api/v1/ai/skill-gap").length,
      interviewQuestions: candidate.responses.filter((r) => r.path === "/api/v1/ai/interview-questions" && r.status === 200).length,
    };
    report.passed = CHECK.every((c) => c.ok);
    console.log(JSON.stringify(report, null, 2));
    console.log(`\n${report.passed ? "PASS" : "FAIL"}  ${CHECK.filter((c) => c.ok).length}/${CHECK.length} checks`);
  } finally {
    await Promise.all([candidate.close(), employer.close(), emptyCandidate.close()]);
  }
  return CHECK.every((c) => c.ok);
};

const watchdog = setTimeout(() => {
  console.error("candidate flow timed out after 600s");
  process.exit(3);
}, 600000);
watchdog.unref();

main()
  .then((ok) => {
    clearTimeout(watchdog);
    process.exit(ok ? 0 : 1);
  })
  .catch((error) => {
    clearTimeout(watchdog);
    console.error(`candidate flow error: ${error.message}`);
    process.exit(2);
  });
