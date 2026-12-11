#!/usr/bin/env node
/**
 * Checks two Post Job behaviours in a real browser:
 *   1. a failed POST shows an error and keeps every value the employer typed;
 *   2. the same form can then be submitted again successfully.
 *
 *   node scripts/post-job-failure-check.mjs
 */
import { spawn } from "child_process";
import { mkdtemp, rm } from "fs/promises";
import os from "os";
import path from "path";

const FRONTEND = (process.env.FRONTEND || "http://127.0.0.1:5173").replace(/\/$/, "");
const CHROME =
  process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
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
}

const main = async () => {
  const profile = await mkdtemp(path.join(os.tmpdir(), "cb-fail-"));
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
  if (!wsUrl) throw new Error("Chrome did not start");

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
    await sleep(900);
  };

  const title = "Failure Check Engineer";
  const checks = [];
  const check = (name, ok, detail = "") => {
    checks.push({ name, ok: Boolean(ok), detail });
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  };

  try {
    await goto(`${FRONTEND}/login`);
    await waitFor("!!document.querySelector('input[type=email]')");
    await evaluate(`(() => {
      [...document.querySelectorAll('button[aria-pressed]')]
        .find(b => b.textContent.includes('Employer'))?.click();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      const email = document.querySelector('input[type=email]');
      const pass = document.querySelector('input[type=password]');
      setter.call(email, 'employer.three@example.com'); email.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(pass, 'DemoPass123'); pass.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(400);
    await evaluate("document.querySelector('form').requestSubmit(); true");
    if (!(await waitFor("location.pathname !== '/login'", 15000))) throw new Error("sign-in failed");
    await sleep(1200);

    await goto(`${FRONTEND}/job/post`);
    await waitFor("!!document.querySelector('#job-field-country-input')");

    const set = (selector, value, kind = "input") => evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      const proto = ${kind === "select" ? "window.HTMLSelectElement.prototype" : kind === "textarea" ? "window.HTMLTextAreaElement.prototype" : "window.HTMLInputElement.prototype"};
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, ${JSON.stringify(String(value))});
      el.dispatchEvent(new Event(${kind === "select" ? "'change'" : "'input'"}, { bubbles: true }));
      return true;
    })()`);

    await set("#job-field-title", title);
    await set("#job-field-category", "MERN Stack Development", "select");
    await evaluate(`document.querySelector('#job-field-country-input')?.focus(); true`);
    await evaluate(`(() => {
      const input = document.querySelector('#job-field-country-input');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'India');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(700);
    await evaluate(`(() => {
      const option = [...document.querySelectorAll('.react-select__option')]
        .find(o => o.textContent.trim() === 'India');
      option?.click();
      return Boolean(option);
    })()`);
    await set("#job-field-city", "Chennai");
    await set("#job-field-location", "Chennai, Tamil Nadu, India (remote friendly)");
    await set("#job-field-requiredSkills", "React, Node.js");
    await set("#job-field-salaryType", "Fixed Salary", "select");
    await sleep(300);
    await set("#job-field-fixed-salary", "95000");
    await set(
      "#job-field-description",
      "Temporary posting used to prove that a failed request keeps every value the employer typed in the form.",
      "textarea"
    );
    await sleep(300);

    const before = await evaluate(`(() => ({
      title: document.querySelector('#job-field-title').value,
      city: document.querySelector('#job-field-city').value,
      skills: document.querySelector('#job-field-requiredSkills').value,
      description: document.querySelector('#job-field-description').value,
      salary: document.querySelector('#job-field-fixed-salary').value,
      country: document.querySelector('.react-select__single-value')?.textContent.trim(),
    }))()`);

    // Block only the create call: everything else keeps working.
    await cdp.send("Network.setBlockedURLs", { urls: ["*/api/v1/job/post"] }, sessionId);
    await evaluate(`document.querySelector('form button[type="submit"]').click(); true`);
    const failed = await waitFor(
      "document.body.innerText.includes('Failed to post job') || document.body.innerText.includes('Network error')",
      20000
    );
    check("A failed submit shows an error", failed);

    const after = await evaluate(`(() => ({
      title: document.querySelector('#job-field-title')?.value,
      city: document.querySelector('#job-field-city')?.value,
      skills: document.querySelector('#job-field-requiredSkills')?.value,
      description: document.querySelector('#job-field-description')?.value,
      salary: document.querySelector('#job-field-fixed-salary')?.value,
      country: document.querySelector('.react-select__single-value')?.textContent.trim(),
    }))()`);
    const kept = JSON.stringify(before) === JSON.stringify(after);
    check("Every field value is kept after the failure", kept, JSON.stringify(after));

    // Unblock and send the same form again.
    await cdp.send("Network.setBlockedURLs", { urls: [] }, sessionId);
    await evaluate(`document.querySelector('form button[type="submit"]').click(); true`);
    const published = await waitFor("document.body.innerText.includes('Job published')", 25000);
    check("The kept form can be submitted again", published);

    // Remove the temporary job so the test database stays clean.
    const href = await evaluate(`(() => {
      const a = [...document.querySelectorAll('a')].find(x => x.textContent.includes('Open the public job page'));
      return a ? a.getAttribute('href') : null;
    })()`);
    if (href) {
      const id = href.split("/job/")[1];
      const removed = await evaluate(`(async () => {
        const res = await fetch('/api/v1/job/delete/${id}', { method: 'DELETE' });
        return res.status;
      })()`);
      check("Temporary job removed after the check", removed === 200, `${removed}`);
    }

    console.log(`\n${checks.every((c) => c.ok) ? "PASS" : "FAIL"}  ${checks.filter((c) => c.ok).length}/${checks.length}`);
    process.exitCode = checks.every((c) => c.ok) ? 0 : 1;
  } finally {
    try {
      ws.close();
    } catch {
      /* closed */
    }
    chrome.kill("SIGKILL");
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
};

main().catch((error) => {
  console.error(`failure check error: ${error.message}`);
  process.exit(2);
});
