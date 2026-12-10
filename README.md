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

Use Node.js 22, MongoDB, and a Cloudinary account for résumé uploads. From the project root, install dependencies in both apps:

```sh
(cd backend && npm install)
(cd frontend && npm install)
```

Copy each app’s .env.example to .env in the same directory. In the backend, configure MONGO_URI, JWT_SECRET_KEY, JWT_EXPIRE, COOKIE_EXPIRE, the Cloudinary credentials, PORT=4000, and FRONTEND_URL=http://localhost:5173. Use AI_MOCK_MODE=true for local development or configure a Groq API key for live inference. In the frontend, set VITE_API_URL=http://localhost:4000/api/v1.

Start the apps in separate terminals:

```sh
# Terminal 1
cd backend && npm run dev
```

```sh
# Terminal 2
cd frontend && npm run dev
```

Open http://localhost:5173. The backend readiness endpoint is GET /api/v1/health.

## Verification

Run the following from the project root with the backend running:

```sh
node backend/scripts/smoke.mjs
bash scripts/regression.sh
bash backend/scripts/e2e_walk.sh
(cd frontend && npm run lint)
```
