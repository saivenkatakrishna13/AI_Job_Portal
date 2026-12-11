#!/usr/bin/env node
/**
 * Browser regression test for the CareerBridge session bug.
 *
 * It drives a real Chrome through the DevTools Protocol (no test framework, no
 * extra dependency — Node 22 has a global WebSocket) and records, for one
 * sign-in: every request path and status code, whether the browser stored the
 * session cookie, and whether the first protected page loads.
 *
 * Usage:
 *   node scripts/browser-auth-test.mjs --frontend http://127.0.0.1:5174 \
 *     --email demo.candidate@example.com --password 'DemoPass123' \
 *     --role "Job Seeker" --expect fail
 *
 *   --expect pass   exit 0 only if sign-in and the protected page both work
 *   --expect fail   exit 0 only if the protected page is rejected (repro mode)
 *
 * Credentials are never printed: only the email's domain is shown.
 */
import { spawn } from "child_process";
import { mkdtemp, rm } from "fs/promises";
import os from "os";
import path from "path";

const args = process.argv.slice(2);
const arg = (name, fallback = "") => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};

const FRONTEND = arg("frontend", "http://localhost:5173").replace(/\/$/, "");
const EMAIL = arg("email", "demo.candidate@example.com");
const PASSWORD = arg("password", "DemoPass123");
const ROLE = arg("role", "Job Seeker");
const EXPECT = arg("expect", "pass");
const PROTECTED_PATH = arg("protected", "/job/post");
// login   = full sign-in flow (default)
// expired = a stale/invalid session cookie must produce one recovery message
// offline = the API is unreachable and the app must offer a retry
const MODE = arg("mode", "login");
const BLOCK_THIRD_PARTY = args.includes("--block-third-party");
const CHROME =
  process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// A fresh port per run: a leftover browser from an interrupted run must never
// make the next run talk to the wrong instance.
const PORT = Number(arg("port", String(9400 + Math.floor(Math.random() * 400))));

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

const main = async () => {
  const profile = await mkdtemp(path.join(os.tmpdir(), "cb-browser-"));
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      // Chrome's third-party cookie phase-out switch: with the API routed
      // through the frontend origin the session cookie is first-party, so the
      // flow must still work with this on.
      ...(BLOCK_THIRD_PARTY ? ["--test-third-party-cookie-phaseout"] : []),
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let wsUrl = "";
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      wsUrl = (await res.json()).webSocketDebuggerUrl;
      if (wsUrl) break;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  if (!wsUrl) throw new Error("Chrome did not expose a DevTools endpoint");

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  const cdp = new Cdp(ws);

  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });

  const requests = [];
  const responses = [];
  const consoleLines = [];
  cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === "Network.requestWillBeSent") {
      const { request } = msg.params;
      if (/\/api\/v1\//.test(request.url)) {
        requests.push({
          method: request.method,
          path: new URL(request.url).pathname,
          origin: new URL(request.url).origin,
          cookieHeader: Boolean(request.headers?.Cookie || request.headers?.cookie),
        });
      }
    }
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      consoleLines.push(`EXCEPTION ${d.exception?.description || d.text}`);
    }
    if (msg.method === "Runtime.consoleAPICalled") {
      consoleLines.push(
        `${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ")}`
      );
    }
    if (msg.method === "Network.responseReceived") {
      const { response } = msg.params;
      if (/\/api\/v1\//.test(response.url)) {
        responses.push({
          path: new URL(response.url).pathname,
          status: response.status,
          method: msg.params.type === "Preflight" ? "OPTIONS" : "HTTP",
        });
      }
    }
  });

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

  const goto = async (url) => {
    await cdp.send("Page.navigate", { url }, sessionId);
    await sleep(2500);
  };

  const shutdown = async () => {
    try {
      ws.close();
    } catch {
      /* already closed */
    }
    chrome.kill("SIGKILL");
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  };

  const fillAndSubmit = async () => {
    await goto(`${FRONTEND}/login`);
    await evaluate(`(() => {
      const roleBtn = [...document.querySelectorAll('button[aria-pressed]')]
        .find(b => b.textContent.includes(${JSON.stringify(ROLE)}));
      roleBtn?.click();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      const email = document.querySelector('input[type="email"]');
      const pass = document.querySelector('input[type="password"]');
      setter.call(email, ${JSON.stringify(EMAIL)}); email.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(pass, ${JSON.stringify(PASSWORD)}); pass.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(400);
    await evaluate(`document.querySelector('form').requestSubmit(); true`);
    await sleep(5000);
  };

  // ---- case: the session expires while the user is already working --------
  // Sign in normally, replace the cookie with a dead one, then use the app the
  // way a person does (an in-app link). The 401 must produce ONE message.
  if (MODE === "expired") {
    await fillAndSubmit();
    await cdp.send(
      "Network.setCookie",
      { name: "token", value: "expired.invalid.jwt", domain: "127.0.0.1", path: "/" },
      sessionId
    );
    // The dashboard's data calls are protected (GET /job/getall is public), so
    // this is the first request that can actually prove the session is dead.
    await evaluate(`(() => {
      const link = [...document.querySelectorAll('a')].find(a => a.textContent.trim() === 'DASHBOARD');
      link?.click();
      return Boolean(link);
    })()`);
    await sleep(3000);
    const url = await evaluate("location.href");
    const text = await evaluate("document.body.innerText.replace(/\\s+/g,' ')");
    const unauthorized = responses.filter((r) => r.status === 401).length;
    const messageShown = /session has expired/i.test(text);
    const redirected = /\/login$/.test(url);
    const alerts = await evaluate(
      `[...document.querySelectorAll('[role="alert"],[role="status"]')].map(e => e.textContent.trim()).join(' | ')`
    );
    console.log(
      JSON.stringify(
        {
          mode: MODE,
          url,
          unauthorizedResponses: unauthorized,
          messageShown,
          redirected,
          alerts,
          consoleLines: consoleLines.slice(-8),
          requests: requests.filter((r) => !r.path.endsWith("/user/login")).slice(-8),
        },
        null,
        2
      )
    );
    await shutdown();
    const ok = redirected && messageShown;
    console.log(`\n${ok ? "PASS" : "FAIL"}  expired session -> one recovery message + redirect`);
    process.exit(ok ? 0 : 1);
  }

  // ---- case: API unreachable ----------------------------------------------
  if (MODE === "offline") {
    await cdp.send("Network.setBlockedURLs", { urls: ["*/api/v1/*"] }, sessionId);
    await goto(`${FRONTEND}/login`);
    await sleep(6000);
    const text = await evaluate("document.body.innerText.replace(/\\s+/g,' ')");
    const retryOffer = /waking up the server|network error|try again/i.test(text);
    console.log(JSON.stringify({ mode: MODE, retryOffer, sample: text.slice(0, 200) }, null, 2));
    await shutdown();
    console.log(`\n${retryOffer ? "PASS" : "FAIL"}  service unreachable -> retry offered`);
    process.exit(retryOffer ? 0 : 1);
  }

  // ---- sign in through the real form -------------------------------------
  await goto(`${FRONTEND}/login`);
  await evaluate(`(() => {
    const roleBtn = [...document.querySelectorAll('button[aria-pressed]')]
      .find(b => b.textContent.includes(${JSON.stringify(ROLE)}));
    roleBtn?.click();
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    const email = document.querySelector('input[type="email"]');
    const pass = document.querySelector('input[type="password"]');
    setter.call(email, ${JSON.stringify(EMAIL)}); email.dispatchEvent(new Event('input', { bubbles: true }));
    setter.call(pass, ${JSON.stringify(PASSWORD)}); pass.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(400);
  await evaluate(`document.querySelector('form').requestSubmit(); true`);
  await sleep(5000);

  const afterLoginUrl = await evaluate("location.href");
  const navText = await evaluate("document.querySelector('nav')?.innerText.replace(/\\s+/g,' ') || ''");

  // ---- cookie state ------------------------------------------------------
  const { cookies } = await cdp.send("Network.getAllCookies", {}, sessionId);
  const tokenCookies = cookies
    .filter((c) => c.name === "token")
    .map((c) => ({
      domain: c.domain,
      sameSite: c.sameSite,
      secure: c.secure,
      httpOnly: c.httpOnly,
      session: c.session,
    }));

  // ---- first protected page ---------------------------------------------
  const beforeProtected = responses.length;
  await goto(`${FRONTEND}${PROTECTED_PATH}`);
  await sleep(1500);
  const protectedUrl = await evaluate("location.href");
  const protectedText = await evaluate("document.body.innerText.replace(/\\s+/g,' ').slice(0, 400)");
  const protectedResponses = responses.slice(beforeProtected);

  // The preflight (OPTIONS) answers 204; the real sign-in is the HTTP entry.
  // The session confirmation is the getuser that comes AFTER it — the boot
  // check on the login page answers 401 for every visitor and is not the one
  // that decides whether sign-in worked.
  const loginIndex = responses.findIndex(
    (r) => r.path.endsWith("/user/login") && r.method !== "OPTIONS"
  );
  const loginResponse = loginIndex === -1 ? null : responses[loginIndex];
  const sessionResponse =
    loginIndex === -1
      ? null
      : responses
          .slice(loginIndex + 1)
          .find((r) => r.path.endsWith("/user/getuser") && r.method !== "OPTIONS");
  const protectedUnauthorized = protectedResponses.filter((r) => r.status === 401);
  const showsUnauthorized = /User Not Authorized/i.test(protectedText);
  const stayedOnProtectedPage = protectedUrl.endsWith(PROTECTED_PATH);
  const hasContent = protectedText.trim().length > 120;

  const signedIn =
    Boolean(loginResponse && loginResponse.status < 400) &&
    Boolean(sessionResponse && sessionResponse.status === 200);
  const protectedOk =
    protectedUnauthorized.length === 0 &&
    !showsUnauthorized &&
    stayedOnProtectedPage &&
    hasContent;

  // ---- logout must clear access -----------------------------------------
  const beforeLogout = responses.length;
  await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'LOGOUT');
    btn?.click();
    return Boolean(btn);
  })()`);
  await sleep(2500);
  const afterLogoutUrl = await evaluate("location.href");
  const cookiesAfterLogout = await cdp.send("Network.getAllCookies", {}, sessionId);
  const tokenAfterLogout = cookiesAfterLogout.cookies.filter((c) => c.name === "token");
  await goto(`${FRONTEND}${PROTECTED_PATH}`);
  await sleep(1200);
  const protectedAfterLogoutUrl = await evaluate("location.href");
  const logoutBlocked =
    /\/login$/.test(afterLogoutUrl) &&
    tokenAfterLogout.length === 0 &&
    /\/login$/.test(protectedAfterLogoutUrl);

  const report = {
    frontend: FRONTEND,
    account: EMAIL.replace(/^[^@]+/, "***"),
    role: ROLE,
    login: loginResponse ? loginResponse.status : null,
    sessionCheck: sessionResponse ? sessionResponse.status : null,
    tokenCookies,
    cookieSentOnLogin: requests.find((r) => r.path.endsWith("/user/login"))?.cookieHeader ?? null,
    afterLoginUrl,
    navShowsNameAndLogout: /LOGOUT/i.test(navText),
    protectedPath: PROTECTED_PATH,
    protectedUrl,
    protectedResponses,
    protectedShowsUnauthorized: showsUnauthorized,
    stayedOnProtectedPage,
    signedIn,
    protectedOk,
    afterLogoutUrl,
    tokenCookiesAfterLogout: tokenAfterLogout.length,
    protectedAfterLogoutUrl,
    logoutBlocked,
    requestsAfterLogout: responses.slice(beforeLogout).length,
  };
  console.log(JSON.stringify(report, null, 2));

  await shutdown();

  const ok =
    EXPECT === "fail"
      ? !protectedOk
      : protectedOk && signedIn && logoutBlocked;
  console.log(
    `\n${ok ? "PASS" : "FAIL"}  expected=${EXPECT} signedIn=${signedIn} protectedOk=${protectedOk} logoutBlocked=${logoutBlocked}`
  );
  process.exit(ok ? 0 : 1);
};

// Hard stop: a stuck browser must fail the test, not hang the terminal.
const watchdog = setTimeout(() => {
  console.error("browser test error: timed out after 120s");
  process.exit(3);
}, 120000);
watchdog.unref();

main()
  .then(() => clearTimeout(watchdog))
  .catch((error) => {
    clearTimeout(watchdog);
    console.error(`browser test error: ${error.message}`);
    process.exit(2);
  });
