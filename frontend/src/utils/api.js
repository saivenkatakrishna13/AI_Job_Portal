import axios from 'axios';
import toast from 'react-hot-toast';

// The API is called on the SAME ORIGIN by default: `/api/v1`.
//
// Why: the session is an httpOnly cookie. When the browser talks to a
// different site (Vercel page -> Render API) that cookie is a third-party
// cookie, and browsers with third-party cookie blocking drop it — the user
// appears signed in (the login response carries the name) while every
// protected request answers 401 "User Not Authorized".
//
// Routing /api through the frontend origin (Vercel rewrite in vercel.json,
// Vite proxy in vite.config.js) makes the cookie first-party, so it is stored
// and sent normally.
//
// VITE_API_URL still works and overrides this, for anyone who deliberately
// calls the API cross-site (that setup needs COOKIE_CROSS_SITE=true on the
// server and a browser that allows third-party cookies).
const configuredBase = (import.meta.env.VITE_API_URL || '').trim();
const baseURL = (configuredBase || '/api/v1').replace(/\/+$/, '');

// ---- Session expiry, reported once -----------------------------------------
// Several requests can fail with 401 at the same moment (a dashboard fires
// three calls). The user must see ONE message, not three, so the first 401
// notifies the app and the rest are ignored for a short window.
const sessionListeners = new Set();
let sessionExpiryNotified = false;

export const onSessionExpired = (listener) => {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
};

const notifySessionExpired = () => {
  if (sessionExpiryNotified) return;
  sessionExpiryNotified = true;
  for (const listener of sessionListeners) listener();
  // Allow a later, genuinely new expiry to be reported again.
  setTimeout(() => {
    sessionExpiryNotified = false;
  }, 8000);
};

// Endpoints where a 401 means "bad credentials" or "not signed in yet", not
// "your session just expired".
const isAuthEntryPoint = (url = '') =>
  /\/user\/(login|register|getuser)$/.test(url);

const api = axios.create({
  baseURL,
  withCredentials: true,
  // Generous: AI routes may legitimately take up to ~180s server-side, and a
  // Render free-tier cold start can add another 30–60s.
  timeout: 200000,
});

// ---- Render free-tier cold starts -------------------------------------------
// The instance sleeps after ~15 min of inactivity and the first request can
// take 30–60s (or fail while the container boots). Idempotent requests are
// retried with backoff and the user sees one "waking up" toast instead of an
// error page.
const RETRY_DELAYS_MS = [2000, 4000, 8000, 12000, 15000];
let wakeupToastVisible = false;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isIdempotent = (config) => {
  const method = String(config?.method || 'get').toLowerCase();
  return method === 'get' || method === 'head' || method === 'options';
};

const isTransient = (error) => {
  if (!error.response) return true; // network drop, DNS, timeout, cold start
  const status = error.response.status;
  return status === 502 || status === 503 || status === 504;
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    let currentError = error;
    const config = error.config;

    // A 401 on a protected call means the session is gone (expired, revoked, or
    // the cookie was never stored). Report it once so the app can show a single
    // recovery message instead of one error per request.
    if (
      error.response?.status === 401 &&
      !isAuthEntryPoint(config?.url || '')
    ) {
      notifySessionExpired();
    }

    if (config && isIdempotent(config) && isTransient(error)) {
      for (let attempt = config.__retryCount || 0; attempt < RETRY_DELAYS_MS.length; attempt += 1) {
        config.__retryCount = attempt + 1;
        if (!wakeupToastVisible) {
          wakeupToastVisible = true;
          toast.loading('Waking up the server — this can take a few seconds…', {
            id: 'api-wakeup',
          });
        }
        await wait(RETRY_DELAYS_MS[attempt]);
        try {
          // Plain axios on the already-resolved config so this does not
          // re-enter the interceptor for every retry.
          const response = await axios.request(config);
          if (wakeupToastVisible) {
            toast.success('Connected.', { id: 'api-wakeup' });
            wakeupToastVisible = false;
          }
          return response;
        } catch (retryError) {
          currentError = retryError;
          if (!isTransient(retryError)) break;
        }
      }
    }

    if (!currentError.response) {
      if (!wakeupToastVisible) {
        toast.error('Network error — the server may be waking up. Please try again.');
      } else {
        toast.error('Still starting up. Please try again in a moment.', {
          id: 'api-wakeup',
        });
        wakeupToastVisible = false;
      }
    }
    return Promise.reject(currentError);
  }
);

export default api;
