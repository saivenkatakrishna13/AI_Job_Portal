#!/usr/bin/env node
/**
 * Checks that the selected Country in the Post Job form is readable in BOTH
 * themes. Signs in, picks India, screenshots light mode, toggles the real theme
 * button, screenshots dark mode, and compares the text/background colours.
 *
 *   node scripts/country-theme-check.mjs
 */
import { spawn } from "child_process";
import { mkdtemp, mkdir, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";

const FRONTEND = (process.env.FRONTEND || "http://127.0.0.1:5173").replace(/\/$/, "");
const SHOTS = "/tmp/cb-employer-shots";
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

// Relative luminance and WCAG contrast ratio, from "#rrggbb".
const luminance = (hex) => {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
  const linear = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
};
const toHex = (rgb) => {
  const parts = rgb.match(/\d+(\.\d+)?/g) || [];
  return `#${parts.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
};

const main = async () => {
  const profile = await mkdtemp(path.join(os.tmpdir(), "cb-theme-"));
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
    await sleep(900);
  };
  const shot = async (name) => {
    await mkdir(SHOTS, { recursive: true });
    const { data } = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
    const file = path.join(SHOTS, `${name}.png`);
    await writeFile(file, Buffer.from(data, "base64"));
    return file;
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
      setter.call(email, 'employer.one@example.com'); email.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(pass, 'DemoPass123'); pass.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(400);
    await evaluate("document.querySelector('form').requestSubmit(); true");
    if (!(await waitFor("location.pathname !== '/login'", 15000))) throw new Error("sign-in failed");
    await sleep(1200);

    await goto(`${FRONTEND}/job/post`);
    await waitFor("!!document.querySelector('#job-field-country-input')");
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
    await sleep(600);

    const read = () => evaluate(`(() => {
      const value = document.querySelector('.react-select__single-value');
      // The control is transparent, so walk up to the first element that
      // actually paints a background.
      let node = document.querySelector('.react-select__control');
      let background = 'rgba(0, 0, 0, 0)';
      while (node) {
        background = getComputedStyle(node).backgroundColor;
        if (background && background !== 'rgba(0, 0, 0, 0)' && background !== 'transparent') break;
        node = node.parentElement;
      }
      return {
        selected: value.textContent.trim(),
        theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
        textColor: getComputedStyle(value).color,
        backgroundColor: background,
      };
    })()`);

    const light = await read();
    const lightShot = await shot("05-country-light");

    await evaluate(`document.querySelector('[aria-label="Toggle Dark Mode"]').click(); true`);
    await sleep(900);
    const dark = await read();
    const darkShot = await shot("06-country-dark");

    const lightContrast = contrast(toHex(light.textColor), toHex(light.backgroundColor));
    const darkContrast = contrast(toHex(dark.textColor), toHex(dark.backgroundColor));
    const report = {
      light: { ...light, contrast: lightContrast, screenshot: lightShot },
      dark: { ...dark, contrast: darkContrast, screenshot: darkShot },
      sameText: light.textColor === dark.textColor,
      pass: light.selected === "India" && dark.selected === "India" && lightContrast >= 4.5 && darkContrast >= 4.5,
    };
    console.log(JSON.stringify(report, null, 2));
    console.log(`\n${report.pass ? "PASS" : "FAIL"}  country stays readable in both themes`);
    process.exitCode = report.pass ? 0 : 1;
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
  console.error(`theme check error: ${error.message}`);
  process.exit(2);
});
