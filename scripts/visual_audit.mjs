#!/usr/bin/env node
/**
 * Visual audit: screenshots the app at real 1440 and 390 viewports, light and
 * dark, into docs/screens/after/.
 *
 * It drives the Chromium that is already in the Playwright browser cache via
 * the DevTools protocol, so it adds no dependency to the project.
 *
 * Usage (frontend on :5173 and backend on :4000 must be running):
 *   node scripts/visual_audit.mjs
 *   node scripts/visual_audit.mjs --only=home,jobs
 *
 * QA accounts are created with the qa_ prefix so they are easy to delete:
 *   qa_seeker_20261106@example.com / qa_employer_20261106@example.com
 *   password: Password123!
 */
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const APP = process.env.APP_URL || "http://localhost:5173";
const API = process.env.API_URL || "http://localhost:4000/api/v1";
const OUT = "docs/screens/after";
const PORT = Number(process.env.CDP_PORT || 9333);
const CHROME =
  process.env.CHROME_BIN ||
  path.join(
    os.homedir(),
    "Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
  );

const SEEKER = {
  email: "qa_seeker_20261106@example.com",
  password: "Password123!",
  role: "Job Seeker",
};
const EMPLOYER = {
  email: "qa_employer_20261106@example.com",
  password: "Password123!",
  role: "Employer",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
      } else if (msg.method) {
        (this.listeners.get(msg.method) || []).forEach((fn) => fn(msg.params));
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  once(method, timeoutMs = 15000) {
    return new Promise((resolve) => {
      const fn = (params) => {
        this.listeners.set(
          method,
          (this.listeners.get(method) || []).filter((f) => f !== fn)
        );
        resolve(params);
      };
      this.listeners.set(method, [...(this.listeners.get(method) || []), fn]);
      setTimeout(() => resolve(null), timeoutMs);
    });
  }
}

async function targetUrl() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* browser still starting */
    }
    await sleep(150);
  }
  throw new Error("Chromium did not expose a page target");
}

const results = [];
async function shoot(cdp, name, { width = 1440, height = 900, dark = false } = {}) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 600,
  });
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }],
  });
  await cdp.send("Runtime.evaluate", {
    expression: dark
      ? "document.documentElement.classList.add('dark'); localStorage.setItem('theme','dark');"
      : "document.documentElement.classList.remove('dark'); localStorage.setItem('theme','light');",
  });
  await sleep(500);
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
  });
  const file = path.join(OUT, name);
  await writeFile(file, Buffer.from(data, "base64"));
  const bytes = Buffer.from(data, "base64").length;
  results.push({ name, bytes });
  console.log(`SHOT  ${name}  ${(bytes / 1024).toFixed(0)} kB`);
}

async function goto(cdp, url) {
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url });
  await loaded;
  await sleep(1400); // lazy route chunks + data fetches
}

async function login(cdp, who) {
  const body = JSON.stringify({ email: who.email, password: who.password, role: who.role });
  const { result } = await cdp.send("Runtime.evaluate", {
    expression: `(async () => {
      const res = await fetch(${JSON.stringify(API + "/user/login")}, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: ${JSON.stringify(body)},
      });
      return res.status;
    })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  return result?.value;
}

async function logout(cdp) {
  await cdp.send("Runtime.evaluate", {
    expression: `fetch(${JSON.stringify(API + "/user/logout")}, { method: "GET", credentials: "include" }).catch(() => {})`,
    awaitPromise: true,
  });
}

async function main() {
  await mkdir(OUT, { recursive: true });

  const only = (process.argv.find((a) => a.startsWith("--only=")) || "")
    .replace("--only=", "")
    .split(",")
    .filter(Boolean);
  const want = (name) => only.length === 0 || only.includes(name);

  const child = spawn(
    CHROME,
    [
      "--headless=new",
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${path.join(os.tmpdir(), "careerbridge-visual-audit")}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--hide-scrollbars",
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let ws;
  try {
    ws = new WebSocket(await targetUrl());
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });

    const cdp = new CDP(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");

    const jobs = await fetch(`${API}/job/getall?limit=100`)
      .then((r) => r.json())
      .then((d) => d.jobs || [])
      .catch(() => []);
    const jobId = jobs[0]?._id;

    // Public pages.
    const publicPages = [
      ["home", "/"],
      ["login", "/login"],
      ["register", "/register"],
    ];
    for (const [name, route] of publicPages) {
      if (!want(name)) continue;
      await goto(cdp, APP + route);
      await shoot(cdp, `${name}-1440-light.png`);
      await shoot(cdp, `${name}-1440-dark.png`, { dark: true });
    }

    // Job seeker pages.
    if (await login(cdp, SEEKER)) {
      const pages = [
        ["jobs", "/job/getall"],
        ["job-details", jobId ? `/job/${jobId}` : null],
        ["apply", jobId ? `/application/${jobId}` : null],
        ["my-applications", "/applications/me"],
        ["candidate-dashboard", "/candidate/dashboard"],
      ];
      for (const [name, route] of pages) {
        if (!route || !want(name)) continue;
        await goto(cdp, APP + route);
        await shoot(cdp, `${name}-1440-light.png`);
        await shoot(cdp, `${name}-1440-dark.png`, { dark: true });
        if (["jobs", "job-details", "apply"].includes(name)) {
          await shoot(cdp, `${name}-390-light.png`, { width: 390, height: 844 });
        }
      }
      await logout(cdp);
    } else {
      console.log("WARN  job seeker login failed — seeker pages skipped");
    }

    // Employer pages.
    await goto(cdp, APP + "/login");
    if (await login(cdp, EMPLOYER)) {
      const pages = [
        ["post-job", "/job/post"],
        ["my-jobs", "/job/me"],
        ["applicants", "/applications/me"],
        ["recruiter-dashboard", "/recruiter/dashboard"],
      ];
      for (const [name, route] of pages) {
        if (!want(name)) continue;
        await goto(cdp, APP + route);
        await shoot(cdp, `${name}-1440-light.png`);
        await shoot(cdp, `${name}-1440-dark.png`, { dark: true });
        if (name === "post-job") {
          await shoot(cdp, `${name}-390-light.png`, { width: 390, height: 844 });
        }
      }

      // Avatar menu: open the account dropdown on the home page.
      if (want("avatar-menu")) {
        await goto(cdp, APP + "/");
        const opened = await cdp.send("Runtime.evaluate", {
          expression: `(() => {
            const btn = document.querySelector('[data-avatar-menu], [aria-label*="account" i], [aria-label*="profile" i]');
            if (btn) { btn.click(); return btn.getAttribute('aria-label') || 'clicked'; }
            return null;
          })()`,
          returnByValue: true,
        });
        await sleep(600);
        await shoot(cdp, "avatar-menu-1440-light.png");
        console.log(`NOTE  avatar menu trigger: ${opened.result?.value ?? "not found"}`);
      }
      await logout(cdp);
    } else {
      console.log("WARN  employer login failed — employer pages skipped");
    }
  } finally {
    try {
      ws?.close();
    } catch {
      /* ignore */
    }
    child.kill("SIGTERM");
  }

  console.log(`\nScreenshots: ${results.length} → ${OUT}`);
}

main().catch((err) => {
  console.error("Visual audit failed:", err.message);
  process.exitCode = 1;
});
