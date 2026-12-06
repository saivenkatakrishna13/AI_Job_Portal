import axios from 'axios';
import toast from 'react-hot-toast';

// The API origin is configuration, never code. On Vercel set VITE_API_URL to
// the deployed backend URL ending in /api/v1. In development it falls back to
// the local backend, so `npm run dev` works with no .env file at all.
const configuredBase = (import.meta.env.VITE_API_URL || '').trim();
const baseURL = (
  configuredBase || (import.meta.env.DEV ? 'http://localhost:4000/api/v1' : '')
).replace(/\/+$/, '');

if (!baseURL) {
  // A build without VITE_API_URL produces an app that cannot reach the API.
  // Fail loudly in the console instead of silently calling the current origin.
  console.error(
    '[api] VITE_API_URL is not set. Set it to your backend URL ending in /api/v1 (e.g. https://careerbridge-api.onrender.com/api/v1).'
  );
}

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
