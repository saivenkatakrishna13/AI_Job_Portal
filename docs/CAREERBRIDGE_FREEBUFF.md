# CareerBridge | Engineering brief for Freebuff

Act as the senior full-stack engineer and product designer responsible for CareerBridge. Work in this repository. Implement and verify the requested phase end to end. Start by inspecting the current branch, local changes, affected routes, data models and tests. Give a short plan, then make the changes. Preserve unrelated work, the React/Vite and Express/MongoDB stack, existing routes, authentication, Groq integration, Bridge design tokens and both themes.

The product should answer three questions quickly. Which jobs fit my skills? What happened to my application? Which applicant should I review next, and for which job?

Use the numbered screenshot review below as the design brief. The repository may have changed since the review. Reproduce uncertain behavior first. Keep each change small enough to review. Work locally with synthetic data in an isolated test database. Never modify production data, expose secrets, commit real résumés, push or deploy. If a migration is needed, provide a dry run and rollback plan. Keep older records readable. If a service is unavailable, complete independent work and label unverified behavior.

## Phase 1 — Make every decision traceable

### 1A. Applications and withdrawal

- Trace the candidate action in `frontend/src/components/Application/MyApplications.jsx` through `backend/controllers/applicationController.js` and `backend/models/applicationSchema.js`. The current Withdraw action calls DELETE and removes the record. Replace that behavior with a candidate-owned withdrawal transition. Ensure the old route cannot silently erase history. Keep permanent data deletion a separate concern.
- Put Withdraw in a secondary menu. Confirm the job and company, explain the consequences and allow cancellation. Restrict withdrawal to active applications. Preserve the existing unique application rule and explain the reapplication policy before confirmation. Show Withdrawn in both histories and exclude it from active counts. Block recruiter changes to withdrawn records.
- Use conditional updates so a stale tab cannot overwrite a newer status. A retry or repeated status must not append a duplicate history item or send a second notification. Record Applied at submission. For legacy rows, use a known creation timestamp if available. Never invent a missing event.
- Use one timeline for both roles. The server allows Applied → Shortlisted, so a skipped Under Review must never get a completed checkmark. Keep actual events separate from possible future steps. Show Rejected, Withdrawn and reopened applications accurately.
- Review the one-click apply path in `Job/JobDetails.jsx`. Show the actual résumé and contact details before submission, let candidates change the file and make the cover letter optional. Remove fabricated cover letters and placeholder addresses from new submissions. Align validation across the form, API and schema. Keep successful submissions independent of AI availability.

**Acceptance** — In two separate sessions, apply once, shortlist directly, refresh both views and verify the two recorded stages. Cancel withdrawal, then confirm it, retry it and reload. Verify one withdrawal event and no duplicate application. Test a different candidate, another employer and a stale status update. Verify a failed request leaves the last confirmed state visible.

### 1B. Explain the match

- Compare `Job/Jobs.jsx`, `Candidate/CandidateDashboard.jsx`, `Job/JobDetails.jsx`, `backend/services/aiService.js` and the application scoring path. Search and dashboard calculate local skill overlap. The backend also caps scores for experience and starts at 80 when requirements are missing. These numbers currently share a label.
- Make **required skill coverage** the consistent, deterministic metric. Normalize and deduplicate explicit requirements, match against skills evidenced in the relevant résumé, and show both the numerator and denominator. Avoid substring matches such as Java in JavaScript. Preserve C++, C#, Go and Node.js. Report experience separately. Explain any other retained metric and its inputs. Keep general résumé feedback separate from job-specific requirements.
- Use one calculation contract and one accessible display across results, details, dashboards and applications. Avoid one AI request per search result. Show “0 of 1 required skills found” for a genuine zero. Show “No required skills listed”, “Upload a résumé”, “Analysis pending” or “Analysis unavailable” when appropriate. Never turn a failed response, missing data or an empty requirements list into a percentage. Use explicit null checks. Do not label zero “Fair Match” or show it in a success color.
- Store the job requirements, résumé version and scoring version used at submission. Ensure a newly attached file never uses analysis from a different profile résumé. Label older scores as historical when their inputs cannot be recovered. Changing the profile must not rewrite prior submissions. Use “No evidence found in this résumé” for a missing skill. Only show evidence snippets actually present in the document and permitted for the viewer.
- Allow human review regardless of score. Default to newest applications. Offer score sorting within one job only, with unscored rows clearly distinguished. No automated rejection or eligibility thresholds.

**Acceptance** — Test zero, partial and full coverage, duplicate requirements, no requirements, missing analysis, a provider timeout and a replacement résumé. For React, Node.js, SQL and Docker with the first three evidenced, show “3 of 4 required skills found · 75%” on every view using those inputs. Offer practice for Docker. A recruiter can still shortlist a zero-coverage applicant.

### 1C. Job data and search

- Trace `backend/models/jobSchema.js`, `backend/controllers/jobController.js`, `Home/FeaturedJobs.jsx` and the components under `Job/`. Home hardcodes rupees while search and details use dollars. Store an explicit currency and pay period for new salary entries. Support fixed pay and ranges. Require positive finite amounts and an ordered range. Use one Intl.NumberFormat formatter for preview, home, results, detail, saved jobs and employer views. Never infer a legacy currency from location. Display “234 · currency and pay period unspecified” when both are unknown. Do not compare unlike units in sorting or filtering.
- Add a real company display name and separate workplace mode from employment type. Support a remote full-time role. Preserve legacy Remote entries without inventing an employment type. Replace the 20-character location requirement with meaningful city, region or remote eligibility fields. Search fields users can see. Allow realistic titles and multi-paragraph descriptions with consistent client and server limits.
- Verify the description round trip with a unique two-paragraph fixture through draft, edit, preview, publish, API and detail. Screenshot 5 contains form helper text. The source of that text is unknown. Check the payload and stored value before fixing anything. Preserve legitimate user content and never rewrite existing descriptions automatically.
- Validate the complete merged document on publish, including draft-to-published edits. A partial draft must stay private. Use the same published, closed and deadline rules for search, direct apply and dashboard counts. Show the deadline timezone. Test the instant before and after closing.
- Search currently fetches up to 100 records and sorts and pages them locally. Jobs.jsx sorts by `createdAt` while the job schema uses `jobPostedOn`. Sort in the API before pagination, using the actual publication date and a unique tie-breaker. Test an old draft published today. Use separate aggregate counts for facets. Retain URL filters and include sort and page. Restore Back navigation and prevent stale responses from overwriting newer searches.

**Acceptance** — Verify one INR annual range, one USD hourly amount, a legacy listing, a remote full-time role, a title-only draft and a past deadline. With 125 open jobs, make the newest record and a category outside the initial 100 discoverable. Traverse all pages without omissions or duplicates. Confirm the latest jobs section is actually newest first.

### 1D. Résumé access and session integrity

- Trace the current upload, storage and delivery paths for profile and application files. Direct URLs appear in the UI. Verify actual storage permissions with synthetic documents. Restrict access to the candidate and the employer entitled to that application. Prefer private assets and authorized streaming or short-lived access. Keep raw résumé text and file URLs out of unrelated responses, logs, notifications and analytics. Document any storage changes required for legacy files. Match FAQ promises to verified behavior.
- Verify refresh, session expiry, sign-out, account switching, protected deep links and return after sign-in. Keep loading, empty, unauthorized, forbidden and service-error states distinct. Reset account-specific state on sign-out.

**Acceptance** — With two synthetic employers and two candidates, verify permitted access and denied cross-account access to drafts, applications, files, status changes and notifications. Verify a failed saved-jobs request never appears as “0 saved jobs”. Record any storage behavior that could not be verified.

## Phase 2 — Make the workspaces useful

Use screenshots 1–20 below. Prioritize the next action over decorative metrics. Reuse existing components and API capabilities. Keep forms and tables legible at desktop and mobile widths. Use the existing theme variables for surfaces, borders, text, focus and semantic states.

**Candidate journey** — Search → Save → Review application → Apply → Track → Prepare. A shortlist update should lead directly to the right role. Keep one primary action per state. Show the current status and last real update near the job title. Preserve saved, applied and closed states on refresh. Keep practice questions private.

**Employer journey** — My jobs → Draft → Preview → Publish → Review applicants for this job → Shortlist. Put My jobs in the main employer navigation. Keep account actions in the avatar menu. Surface new applicants and pending reviews first. Scope status counts and filters correctly. Link notifications to the exact authorized application and retain a sensible fallback for archived jobs.

**Acceptance** — Post two roles with overlapping applicant names. From a notification, open the right application, change its stage, verify persistence and check the corresponding candidate's dashboard. Simulate a failed change and confirm recovery. Repeat on mobile using the keyboard. Verify the interview-prep link on a slow initial page load and after navigation between jobs.

## Phase 3 — Shorten the landing page and polish the design

Use screenshots 18–28 below. Keep the CareerBridge identity and blue-violet palette. Consolidate the public page into a search hero, current openings with category shortcuts, one useful interactive example with a recruiter path, a concise FAQ and a small footer. Signed-in users should return to the relevant workspace or their intended deep link. Adapt Home to the signed-in role.

Design for zero, one and many records. Use real counts, correct singular wording and compact single rows. Reserve multi-column grids and charts for data that benefits from them. Keep demo information explicitly labeled and isolated from live numbers. Use one consistent spelling for CareerBridge, résumé, sign in and application stages.

**Acceptance** — Check 360, 390, 768, 1024 and 1440 px widths in both themes. Test long names, keyboard navigation, visible focus, Escape and focus restoration, reduced motion, readable contrast, sticky header offsets and no horizontal page overflow. Keep the search form usable while decorative assets load. Capture before and after screenshots with synthetic data.

**Portfolio demo** — Prepare one repeatable local story using a fictional employer, a Frontend Engineer role in Hyderabad, hybrid work, ₹8–12 lakh per year, and four required skills. A synthetic résumé covers React, Node.js and SQL. The candidate sees Docker as the fourth requirement, saves the role and applies. The employer opens the exact applicant from the notification and shortlists them. The candidate sees the update and opens a Docker practice question. Use the real application flow and label synthetic data. Keep both the empty and populated views available for testing.

## Screenshot review

Each row describes the visible issue or a specific behavior to test. Scrolled screenshots alone do not establish a navigation bug.

| Image | Screen | Change or verification |
|---|---|---|
| 1 | Saved jobs | Replace “They stay here after a refresh” with “Save jobs to compare deadlines and apply later.” Keep one Browse jobs action. Offer undo after removal and show closed roles clearly. |
| 2 | Candidate pipeline | Replace inferred checkmarks with recorded events. Show job, company, labeled location and last update in one full-width row when there is only one application. |
| 3 | Résumé analysis | The skill list stops at ten. Add Show all and a way to flag extraction mistakes. Merge the five-item and six-item suggestions into one list. Explain what the résumé score measures. |
| 4 | Candidate overview | Lead with “You’ve been shortlisted for [role]” and an action to prepare or view the update. Remove duplicate Browse jobs links and unsupported messaging prompts. |
| 5 | Job details | Investigate pasted form instructions. Replace “Fair Match” at zero with evidence counts. Combine repeated skill-gap panels and link to the submitted application. |
| 6 | Job header | Put company, work mode, location, pay period and deadline together. Keep one clear action area. Verify the interview-prep anchor when data finishes loading instead of relying on a 400 ms timer. |
| 7 | My applications | Use compact rows with expandable detail. Keep personal information in detail. Use consistent stage names and separate confirmed withdrawal from interview practice. |
| 8 | Candidate search | Replace the always-green match badge. Add Save and Applied states on result cards and retain the search when returning from details. |
| 9 | Notification panel | Open the exact application using the stored application ID. A job-level link alone leaves the recruiter searching again. |
| 10 | Notification panel | Verify individual and bulk read state after reload, local timestamps, long names, Escape and focus return. Keep an unsaved posting safe during navigation. |
| 11 | Posting actions | Group Preview, Save draft and Publish job in a compact action bar. Show saving, last saved and recoverable errors. Retain the submit lock. |
| 12 | Compensation and description | Show currency, pay period, range validation and deadline zone. Offer optional prompts for responsibilities and requirements, kept separate from saved text. |
| 13 | Posting form | Start with job and company information. Show the preview on demand or alongside populated fields. Share candidate-facing rendering and use removable skill tags. Keep legitimate short skills valid. |
| 14 | Recruiter activity | Make recent applicants actionable. Label the location and link to the application. Replace “apps” tooltips with explicit dates and application counts. |
| 15 | Recruiter analytics | Use whole-number axes. With one application, prioritize the review queue. Exclude drafts and past deadlines from open counts. Distinguish Selected from a confirmed hire. |
| 16 | Applicant list | Replace tiny résumé icons with labeled, keyboard-accessible controls. Let the reviewer open details and history without losing list position. |
| 17 | All applicants | Add a Job column, job selector, name search and stage filters with scoped counts. Use “Applicants” as the heading and keep evidence available in detail. |
| 18 | Employer home | Replace candidate résumé marketing with open roles, pending reviews, Post a job and Manage jobs. Make the primary action match the recruiter’s actual queue. |
| 19 | Search near footer | Compact the tall filter panel for sparse results. Test sticky positioning and keyboard focus in short windows. Preserve the visible focus ring. |
| 20 | Public search | Reduce the oversized introduction, align both ends of the search field, show active filters and Clear all, and bring the first result higher. Retain the mobile drawer. |
| 21 | Closing banner and footer | Offer “Find a job” and “Hire candidates” with clear destinations. Reduce the banner height, check contrast and use CareerBridge consistently. |
| 22 | FAQ | Explain skill coverage, résumé selection and exactly who can access submissions. Verify keyboard operation and that answers reflect the implemented flow. |
| 23 | Categories | When there is one category, place a counted shortcut beside current openings. Expand to a grid as the number grows. |
| 24 | Role tabs | Carry the chosen account type into registration and allow switching. Verify both calls to action select the intended role. |
| 25 | Feature grid | Replace repeated feature descriptions with one interactive, clearly labeled example showing matching skills, a missing skill and a practice question. |
| 26 | Recently viewed | Use a compact, deduplicated list with Clear history. Separate guest and account history. Fold the workflow explanation into the example. |
| 27 | Counts and latest jobs | Use “1 open job in 1 category” and one full-width result. Fix currency parity with details and verify newest-first ordering. |
| 28 | Guest hero | Try “Find jobs that match your skills.” Keep search primary and a clear employer path. Use one labeled example with consistent numbers. Remove “From your résumé only” for guests. Avoid orphaned words and faint, costly decoration. |

## Optional follow-up — Shortlist to interview

Only implement this feature when specifically requested. Let the owning employer propose an interview time with duration and timezone. Let the candidate confirm or request a change. Keep the invitation tied to the correct application, update both timelines and send one in-app notification per change. Handle cancellation, conflicting edits and retries. Show both parties the same instant in their own timezone. Keep candidate practice answers private. Verify with two browser sessions and synthetic data.

## Verification and handoff for every phase

1. Add focused tests for the changed behavior. Inspect existing scripts such as `scripts/candidate-flow.mjs`, `scripts/employer-job-flow.mjs`, `scripts/feature-api-check.mjs`, `scripts/post-job-failure-check.mjs` and `scripts/ui-polish-check.mjs` before using them. Confirm local targets, database isolation and side effects. Avoid stopping unrelated services. Keep regression coverage for intentional contract changes.
2. Run `npm --prefix frontend run lint` and `npm --prefix frontend run build` when touching the frontend. Run relevant API and browser tests against the isolated setup. Report baseline failures separately. Label mocked AI tests.
3. Report changed files, the root cause and fix for each issue, exact test commands and outcomes, screenshots for visual changes, migration steps, remaining risks and what could not be tested. Do not claim a passing workflow from a successful build alone.
