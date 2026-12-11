#!/usr/bin/env node
/**
 * Captures screenshots and measures the interface polish items.
 *
 *   node scripts/ui-polish-check.mjs --label before
 *   node scripts/ui-polish-check.mjs --label after
 *
 * Shots: /tmp/cb-polish/<label>/<page>-<width>-<theme>.png
 * Prints a JSON report of checks (pass/fail) for the report table.
 */
import { spawn } from "child_process";
import { mkdtemp, mkdir, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";

const args = process.argv.slice(2);
const arg = (name, fallback = "") => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};

const FRONTEND = (process.env.FRONTEND || "http://127.0.0.1:5173").replace(/\/$/, "");
const LABEL = arg("label", "before");
const OUT = `/tmp/cb-polish/${LABEL}`;
const PASSWORD = "DemoPass123";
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
  const profile = await mkdtemp(path.join(os.tmpdir(), `cb-polish-${tag}-`));
  const port = 9300 + Math.floor(Math.random() * 600);
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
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
    const { result } = await cdp.send(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
      sessionId
    );
    return result.value;
  };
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
    await waitFor("document.readyState === 'complete'");
    await sleep(1000);
  };
  const viewport = async (width, height) => {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 600,
    }, sessionId);
    await sleep(400);
  };
  const shot = async (name) => {
    await mkdir(OUT, { recursive: true });
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
    const file = path.join(OUT, `${name}.png`);
    await writeFile(file, Buffer.from(data, "base64"));
    return file;
  };
  const setTheme = async (mode) => {
    const current = await evaluate("document.documentElement.classList.contains('dark') ? 'dark' : 'light'");
    if (current !== mode) {
      await evaluate("document.querySelector('[aria-label=\"Toggle Dark Mode\"]')?.click(); true");
      await sleep(500);
    }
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

  return { cdp, sessionId, evaluate, waitFor, goto, viewport, shot, setTheme, close };
}

const login = async (s, email, role) => {
  await s.goto(`${FRONTEND}/login`);
  await s.waitFor("!!document.querySelector('input[type=email]')");
  await s.evaluate(`(() => {
    [...document.querySelectorAll('button[aria-pressed]')].find(b => b.textContent.includes(${JSON.stringify(role)}))?.click();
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

const overflow = (s) =>
  s.evaluate(`(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))()`);

const main = async () => {
  const guest = await openBrowser("guest");
  const employer = await openBrowser("employer");
  const candidate = await openBrowser("candidate");
  const report = { label: LABEL, startedAt: new Date().toISOString(), shots: [] };

  try {
    // ---- Guest home: 1440 light, dark, 768, 390 --------------------------
    await guest.goto(`${FRONTEND}/`);
    await guest.waitFor("document.body.innerText.includes('Find Jobs That Match')");
    await sleep(1500);
    await guest.setTheme("light");
    report.shots.push(await guest.shot("home-1440-light"));

    const homeText = await guest.evaluate("document.body.innerText.replace(/\\s+/g, ' ')");
    const footerText = await guest.evaluate("document.querySelector('footer')?.innerText.replace(/\\s+/g,' ') || ''");
    check("Footer is visible to guests", footerText.length > 0, footerText.slice(0, 60));
    check("Footer uses the CareerBridge name", /CareerBridge/.test(footerText) && !/CareerConnect/i.test(footerText));
    check("Hero match card is labelled as an example", /example/i.test(homeText));
    check("Unsupported counts are gone",
      !/12,400|850\+|Hires made|Job seekers|Companies/.test(homeText),
      (homeText.match(/12,400\+|850\+|Hires made|Job seekers|Companies/g) || []).join(", ")
    );
    check("Guest hero offers sign-in", /sign in/i.test(homeText));

    await guest.setTheme("dark");
    await guest.shot("home-1440-dark");
    await guest.viewport(768, 1024);
    await guest.setTheme("light");
    await guest.shot("home-768-light");
    await guest.viewport(390, 844);
    await guest.shot("home-390-light");
    const homeOverflow = await overflow(guest);
    check("Home has no horizontal overflow at 390 px", homeOverflow.scrollWidth <= homeOverflow.innerWidth + 1, JSON.stringify(homeOverflow));
    await guest.viewport(1440, 1000);
    await guest.setTheme("light");

    // ---- Keyboard-only focus --------------------------------------------
    await guest.goto(`${FRONTEND}/`);
    await guest.waitFor("!!document.querySelector('nav a')");
    const focusTrail = [];
    for (let i = 0; i < 6; i += 1) {
      await guest.cdp.send("Input.dispatchKeyEvent", {
        type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9,
      }, guest.sessionId);
      await guest.cdp.send("Input.dispatchKeyEvent", {
        type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9,
      }, guest.sessionId);
      await sleep(120);
      focusTrail.push(await guest.evaluate(`(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const style = getComputedStyle(el);
        return {
          tag: el.tagName,
          text: (el.innerText || el.getAttribute('aria-label') || el.id || '').trim().slice(0, 30),
          outlineWidth: parseFloat(style.outlineWidth) || 0,
          outlineStyle: style.outlineStyle,
        };
      })()`));
    }
    const visibleFocus = focusTrail.filter(Boolean).filter((f) => f.outlineWidth >= 2 && f.outlineStyle !== "none");
    check("Keyboard focus is visible on tabbed elements",
      visibleFocus.length >= 4,
      `${visibleFocus.length}/${focusTrail.filter(Boolean).length} with outline`);

    // ---- Employer: dashboard at 3 widths, both themes -------------------
    await login(employer, "employer.one@example.com", "Employer");
    const employerHome = await employer.evaluate("document.body.innerText.replace(/\\s+/g, ' ')");
    check("Employer home/role CTA mentions posting or managing jobs",
      /post a job|manage my jobs/i.test(employerHome), employerHome.slice(0, 80));

    await employer.goto(`${FRONTEND}/recruiter/dashboard`);
    await employer.waitFor("document.body.innerText.includes('Recruiter Dashboard')");
    await employer.setTheme("light");
    report.shots.push(await employer.shot("recruiter-dashboard-1440-light"));
    const kpi = await employer.evaluate(`(() => {
      const labels = [...document.querySelectorAll('p')]
        .map(p => p.textContent.trim())
        .filter(t => /jobs|applications|interview|hires|shortlisted/i.test(t) && t.length < 40);
      return labels.slice(0, 8);
    })()`);
    const clipped = await employer.evaluate(`(() => {
      return [...document.querySelectorAll('p')]
        .filter(p => p.scrollWidth > p.clientWidth + 1)
        .map(p => p.textContent.trim())
        .slice(0, 6);
    })()`);
    check("Dashboard KPI labels are not clipped", clipped.length === 0, clipped.join(" | "));

    await employer.setTheme("dark");
    report.shots.push(await employer.shot("recruiter-dashboard-1440-dark"));
    const lightCardsInDark = await employer.evaluate(`(() => {
      const cards = [...document.querySelectorAll('section div')]
        .filter(el => /rounded-2xl/.test(el.className) && /bg-white(?!.*dark:bg)/.test(el.className));
      return cards.length;
    })()`);
    check("No light-only cards on the dark dashboard", lightCardsInDark === 0, `${lightCardsInDark}`);
    await employer.viewport(768, 1024);
    await employer.shot("recruiter-dashboard-768-dark");
    await employer.viewport(390, 844);
    await employer.setTheme("light");
    report.shots.push(await employer.shot("recruiter-dashboard-390-light"));
    const dashOverflow = await overflow(employer);
    check("Dashboard has no horizontal overflow at 390 px", dashOverflow.scrollWidth <= dashOverflow.innerWidth + 1, JSON.stringify(dashOverflow));

    // ---- Jobs page: no-match state at 390 --------------------------------
    await employer.viewport(1440, 1000);
    await employer.goto(`${FRONTEND}/job/getall?search=zzzz-no-such-job`);
    await employer.waitFor("document.body.innerText.includes('Explore Opportunities')");
    await sleep(1600);
    const noMatchText = await employer.evaluate("document.body.innerText.replace(/\\s+/g,' ')");
    check("No-match state is distinct from no openings",
      /no jobs match|no matches/i.test(noMatchText) && !/No jobs found/i.test(noMatchText),
      noMatchText.match(/No jobs?[^.]{0,60}/i)?.[0] || ""
    );
    report.shots.push(await employer.shot("jobs-no-match-1440"));

    // ---- Toast placement vs the fixed nav -------------------------------
    await employer.goto(`${FRONTEND}/job/getall`);
    await employer.waitFor("document.body.innerText.includes('Explore Opportunities')");
    await employer.cdp.send("Network.setBlockedURLs", { urls: ["*/api/v1/job/getall*"] }, employer.sessionId);
    // A URL change is what triggers a request, so navigate to a fresh filter.
    await employer.goto(`${FRONTEND}/job/getall?search=blocked-request-check`);
    await employer.waitFor("document.body.innerText.includes('Could not load jobs')", 10000);
    await sleep(500);
    const toastBox = await employer.evaluate(`(() => {
      const toast = [...document.querySelectorAll('[role="status"]')]
        .map(el => el.getBoundingClientRect())
        .sort((a, b) => a.top - b.top)[0];
      const nav = document.querySelector('nav')?.getBoundingClientRect();
      if (!toast || !nav) return null;
      return { toastTop: Math.round(toast.top), navBottom: Math.round(nav.bottom) };
    })()`);
    const inlineError = await employer.evaluate("document.body.innerText.includes('Could not load jobs')");
    check("A failed request shows an inline error, not a false empty list", inlineError);
    check("Toasts do not cover the navigation",
      !toastBox || toastBox.toastTop >= toastBox.navBottom,
      toastBox ? JSON.stringify(toastBox) : "no toast shown");
    await employer.cdp.send("Network.setBlockedURLs", { urls: [] }, employer.sessionId);

    // ---- Candidate home + dashboard -------------------------------------
    await login(candidate, "candidate.two@example.com", "Job Seeker");
    const candidateHome = await candidate.evaluate("document.body.innerText.replace(/\\s+/g, ' ')");
    check("Candidate CTA offers a résumé or applications action",
      /upload (a )?résumé|my applications|upload resume/i.test(candidateHome), candidateHome.slice(0, 80));

    await candidate.goto(`${FRONTEND}/candidate/dashboard`);
    await candidate.waitFor("document.body.innerText.includes('AI Resume Analyzer')");
    await candidate.viewport(390, 844);
    await candidate.setTheme("light");
    report.shots.push(await candidate.shot("candidate-dashboard-390-light"));
    const candOverflow = await overflow(candidate);
    check("Candidate dashboard has no horizontal overflow at 390 px", candOverflow.scrollWidth <= candOverflow.innerWidth + 1, JSON.stringify(candOverflow));
    await candidate.setTheme("dark");
    report.shots.push(await candidate.shot("candidate-dashboard-390-dark"));

    report.checks = CHECK;
    report.passed = CHECK.every((c) => c.ok);
    console.log(JSON.stringify(report, null, 2));
    console.log(`\n${report.passed ? "PASS" : "FAIL"}  ${CHECK.filter((c) => c.ok).length}/${CHECK.length} checks`);
  } finally {
    await Promise.all([guest.close(), employer.close(), candidate.close()]);
  }
  return CHECK.every((c) => c.ok);
};

main()
  .then((ok) => process.exit(ok ? 0 : 1))
  .catch((error) => {
    console.error(`polish check error: ${error.message}`);
    process.exit(2);
  });
