# AI-Powered Smart Job Portal

A full-stack applicant tracking system (ATS) for candidates and recruiters. Candidates upload a PDF résumé, compare their skills with a role, and prepare for interviews. Recruiters review applications ranked by match score and manage each candidate’s progress from application to decision.

**Stack:** JavaScript, React 18, Vite, Node.js, Express, MongoDB, Mongoose, Cloudinary, and Groq’s OpenAI-compatible LLM API.

## Follow one application

1. **Apply.** The backend checks the application deadline, stores the résumé in Cloudinary, and extracts text from PDFs. If parsing fails, the application can still reach the recruiter.
2. **Compare skills.** The LLM identifies skills relevant to the role. The backend calculates the final match score using skill coverage and experience rules. [Inspect the scoring implementation](backend/services/aiService.js).
3. **Prepare.** A signed-in candidate can request a skill-gap breakdown and practice questions tailored to the job and résumé.
4. **Review and track.** Recruiters move applications from Applied through Under Review, Shortlisted, and Interview to Selected or Rejected. Candidates receive status notifications, and the recruiter dashboard shows application trends. [Application workflow](backend/controllers/applicationController.js) · [Recruiter analytics](backend/controllers/analyticsController.js).

## Engineering details

- The inference service requests structured JSON, handles rate-limited keys with cooldowns, and supports fallback models. A keyless mock mode exercises the same application flow during development.
- JWT cookies and role-aware routes support separate candidate and recruiter workflows. Passwords are hashed with bcrypt.
- Candidates can save jobs across sessions, check closing dates, track applications, and read notifications. Employers can close listings and review incoming applications.

## HR product roadmap

| Product area | Available today | Planned extension |
| --- | --- | --- |
| AI-powered recruitment | Résumé screening, candidate matching and applicant tracking | Cite the résumé passages supporting each matched skill so a recruiter can verify the screening result. |
| Learning intelligence | Skill-gap analysis and interview practice | Build a learning management system (LMS) with personalized learning journeys and follow-up skill assessments. |
| People intelligence | Recruiter analytics across hiring stages | Map employee competencies and aggregate skill coverage by team to support workforce planning. |
| Employee experience | Candidate-facing status tracking and notifications | Build an employee self-service and engagement portal with a retrieval-augmented generation (RAG) HR copilot that cites approved policy and onboarding documents. |
| Autonomous workflows | Application-status notifications | Add an interview coordination agent that proposes time slots, drafts invitations, requests recruiter approval, and prevents duplicate sends on retry. |

## Getting started

### Installation

1. Install NPM packages for both backend and frontend:

   ```sh
   cd backend
   npm install
   cd ../frontend
   npm install
   ```

2. Set up environment variables:

   - In the `backend` directory, create a `.env` file based on `.env.example`:

   ```env
   PORT=4000
   CLOUDINARY_API_KEY=your_cloudinary_api_key
   CLOUDINARY_API_SECRET=your_cloudinary_api_secret
   CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
   FRONTEND_URL=http://localhost:5173
   MONGO_URI=your_mongodb_connection_string
   JWT_SECRET_KEY=your_jwt_secret
   JWT_EXPIRE=7d
   COOKIE_EXPIRE=7
   NODE_ENV=development
   GROQ_API_KEY_1=your_groq_api_key_1
   GROQ_API_KEY_2=your_groq_api_key_2
   GROQ_API_KEY_3=your_groq_api_key_3
   # Optional model tuning — see "Environment variables" below
   GROQ_MODEL=openai/gpt-oss-120b
   GROQ_MODEL_FALLBACKS=qwen/qwen3.8-27b,allam-2-7b
   # AI_MOCK_MODE=true forces canned answers; unset = live when a key is set, mock otherwise
   ```

   - The frontend needs **no** `.env` file for local development: it calls the
     API on its own origin (`/api/v1`) and Vite proxies `/api` to port 4000
     (`frontend/vite.config.js`). This keeps the session cookie first-party,
     which is what makes login work in browsers that block third-party cookies.
     `VITE_API_URL` is still supported and overrides the default.

3. Run the backend server (port **4000**):

   ```sh
   cd backend
   npm run dev      # nodemon, reloads on change
   # or: npm start  # plain node server.js
   ```

   `backend/app.js` loads `backend/.env` relative to its own file location, so the backend can also be started from the project root with `node backend/server.js`. Startup prints a warning listing the **names** of any missing environment variables (never their values).

4. Run the frontend application (port **5173**, pinned with `strictPort`):

   ```sh
   cd frontend
   npm run dev
   ```

5. Open your browser and navigate to `http://localhost:5173` to view the app.

### Environment variables

- `backend/.env`: see `.env.example`.
  - `GROQ_API_KEY_1/2/3` — three independent keys in a round-robin pool: requests pick the least-recently-used healthy key (load spreads across all three), a `429` cools only the offending key for exactly as long as Groq's `Retry-After` / `x-ratelimit-reset-requests` header says and immediately retries the same model on the next key, an auth error (`401`/`403`) disables that key for good, and only when **all three** are cooling does the model chain advance (after the soonest cooldown). Keep them as three distinct vars so one key can be rotated individually. With all of them unset, every AI route answers from mock data — canned-but-realistic JSON computed from the real request inputs — so the whole app runs keyless.
  - `AI_MOCK_MODE` is **optional** — `true` forces mock answers even with keys set; `false` forces live calls (at least one key then required); unset = live when a key is set, mock otherwise.
  - `GROQ_MODEL` is **optional** — it overrides the built-in default model used for all AI calls (resume analysis, job match, skill gap, interview questions). Default `openai/gpt-oss-120b`.
  - `GROQ_MODEL_FALLBACKS` is **optional** — a comma-separated ordered list tried when the primary model is gone (404/410), errors (5xx), or rate-limited past one short backoff. Default `qwen/qwen3.8-27b,allam-2-7b`. Note: the classic `llama-3.3-70b-versatile` / `llama-3.1-8b-instant` / `mixtral-8x7b-32768` IDs were **not served** by this account's catalog on 2026-10-26 (404/400), so the defaults are models verified live with `response_format: json_object`.
  - `FRONTEND_URL` may hold several comma-separated origins (CORS allow-list).
- `frontend/.env`: **optional**. The default is same-origin `/api/v1` (Vite proxy in development, Vercel rewrite in production). Set `VITE_API_URL` only if you deliberately want the browser to call the API on another origin — that setup needs `COOKIE_CROSS_SITE=true` on the server and a browser that allows third-party cookies.

### Production settings

- **Route `/api` through the frontend origin.** `frontend/vercel.json` rewrites
  `/api/:path*` to the Render service; replace the placeholder host with your
  service URL. The session cookie is then first-party and is stored and sent by
  every browser. Without this, the Vercel page and the Render API are different
  sites, the cookie is third-party, and browsers that block third-party cookies
  drop it — the user sees their name and Logout while every protected request
  answers `401 User Not Authorized`.
- With the rewrite in place, leave `COOKIE_CROSS_SITE` unset (or `false`) so the
  cookie is `SameSite=Lax`. Set it to `true` only if you keep calling the API
  cross-site.
- Run the backend with `NODE_ENV=production` (combined access log format, no dev verbosity).
- Set `FRONTEND_URL` to the exact deployed frontend origin(s) — CORS only answers listed origins with credentials.
- Readiness/load-balancer probe: `GET /api/v1/health` → `200 {"status":"ok","db":"connected"}` while MongoDB is up, `503` otherwise.
- Rate limits (per IP, 15-minute sliding window): register 60, login 30, `/api/v1/ai` 30 — deliberately above the test-suite budgets.
- Secrets stay in `backend/.env` (git-ignored); startup logs only the **names** of missing variables, never values.

### Checks

```sh
bash scripts/regression.sh          # API + config regression gate (backend must be running)
node backend/scripts/smoke.mjs      # fast contract spot-checks
bash backend/scripts/e2e_walk.sh    # full E2E API walkthrough as 4 real users (82 checks; hits the AI routes — live or mock per AI_MOCK_MODE)
RESUME_PDF=/path/to/resume.pdf node backend/scripts/smoke.mjs   # also covers the resume/AI flow
node scripts/browser-auth-test.mjs --frontend http://localhost:5173 --protected /candidate/dashboard
                                    # real Chrome via DevTools protocol: login, session check,
                                    # first protected page, logout (no extra dependency)
node scripts/browser-auth-test.mjs --frontend http://localhost:5173 \
  --email demo.recruiter@example.com --role Employer --protected /job/post
node scripts/browser-auth-test.mjs --frontend http://localhost:5173 --mode expired   # one message + redirect
node scripts/browser-auth-test.mjs --frontend http://localhost:5173 --mode offline   # retry offered
cd frontend && npm run lint         # eslint
```

## Design system (Phase 2 foundation)

The frontend now has an additive design layer; no existing component, prop or
route was renamed:

- `frontend/src/design/tokens.css` — CSS variables for brand/surface/border
  colours, radii, shadows and motion, for both light and dark themes (imported
  once from `App.css`).
- `frontend/src/design/motion.js` — shared framer-motion variants
  (`fadeUp`, `stagger`, `scaleIn`, `slideInRight`) plus a reduced-motion guard.
  `utils/animations.js` is untouched.
- `frontend/src/hooks/` — `useDebounce`, `useMediaQuery`, `useInView`,
  `useLocalStorage`.
- `frontend/src/components/ui/` — new primitives alongside the original seven:
  `Avatar`, `Tabs`, `Tooltip`, `Dropdown`, `Drawer`, `Stepper`, `ProgressRing`,
  `StatCard`, `Pagination`. All dark-mode aware, keyboard accessible, and
  optional-prop only.

The navbar gained an avatar menu (name, role, dashboard, applications/jobs,
theme switch, logout) beside the existing bell and LOGOUT button; every
previous nav item is still present.

## AI load reduction (Phase 1B remainder)

Behind the existing AI chokepoint (`requestChat` in `backend/services/aiService.js`):

- **Result cache** — identical AI inputs are served from memory for
  `AI_CACHE_TTL_MS` (default 600000 ms; `0` disables). Cached values are cloned
  on read, so one caller can never corrupt another's result.
- **In-flight de-duplication** — two identical concurrent requests share one
  provider call.
- **Concurrency cap** — at most `AI_MAX_CONCURRENT` provider calls run at once
  (default 3); extra calls queue FIFO and are never dropped.

Verification (all offline, no keys, no network):

```sh
node backend/scripts/test_ai_cache.mjs   # 11 assertions
node backend/scripts/test_keypool.mjs    # 11 assertions (unchanged)
node backend/scripts/ai_keys_check.mjs   # masked per-key live status (needs keys)
```

## Returning to MongoDB Atlas

`backend/.env` currently points at the local `mongod`
(`mongodb://127.0.0.1:27017/Job_Portal`). To go back to Atlas, change exactly
one line — `MONGO_URI` — to the Atlas connection string, then restart the
backend. If the backend logs `querySrv ENOTFOUND`, the cluster hostname is
stale; if it times out, add your current public IP to Atlas → Network Access.
The original hostname is preserved in `backend/.env.atlas-backup` (never
committed).
