# NIYUKTHI Internship MVP: Verified Scope and Demo Guide

**Review date:** 2026-12-06  
**Purpose:** Record what is implemented and verified for the short-deadline demonstration.  
**Dependency changes in this task:** None. Existing package versions, lockfiles, reports, and
dependency-remediation backups were preserved.

## UI/UX implementation status

The latest frontend pass provides a standalone, responsive authentication layout with NIYUKTHI
branding, sign-in and candidate registration, password visibility controls, client-side validation,
loading states, and backend-aware error feedback. The dashboard shell is rendered only after the
session service restores or accepts a backend-authenticated user.

After session restoration or login, the backend-returned role determines the dashboard route:
candidate, recruiter, or admin. The frontend shell provides role-specific navigation and does not
store or accept a role chosen by the user. Recruiter and admin accounts may use only the owner-scoped
job and application actions implemented by the API. There is no frontend or backend global user
management module.

The dashboard uses real MongoDB-backed jobs and applications. Candidate pages support open-job
search/filtering, application submission, status tracking, and real metrics. Recruiter pages support
job creation, editing, closing, owner-scoped deletion (blocked for jobs with applications),
search/filtering, application review, and status updates. Loading, empty, success, error, and
confirmation states are implemented where those operations exist.

## Current state

### Backend

The Express API uses Mongoose models for users, sessions, jobs, and applications. It retains the
Phase 1 health checks, MongoDB reconnect monitor, CSRF/origin controls, generic errors, security
headers, request limits, and database-unavailable responses.

Implemented business behavior:

- Candidate self-registration, sign-in, session lookup, and sign-out.
- `scrypt` password hashing with a fresh random salt per password.
- Opaque random session cookies (`HttpOnly`, `SameSite=Strict`, `Secure` in production); only a
  SHA-256 token hash is stored in MongoDB. Sessions expire after seven days and have a TTL index.
- Staff accounts are created only by the explicit `npm run provision:staff` command. The command
  requires environment-supplied name, email, password, and role; there is no default account.
- Recruiter/admin-only job creation and recruiter-scoped application review.
- Candidate job applications with a unique database index on candidate + job.
- Server-side validation and role checks. Mutating `/api` endpoints require the existing CSRF
  middleware; login and registration have a stricter per-IP limit on failed attempts.

### Frontend

The Angular application now includes candidate registration and sign-in, session-aware navigation,
and a responsive sidebar/topbar shell. Candidate and recruiter dashboards display summary metrics
and charts derived from API data, with searchable/filterable tables. Candidates can browse open
jobs, apply, and track application statuses. Recruiters/admins can create, edit, close, and delete
their own jobs, review/filter applications, and update statuses. The database-health banner remains.

## Dedicated workspace navigation

Candidate and recruiter navigation now opens dedicated Angular routes instead of dashboard
fragments:

- Candidate: `/candidate/dashboard`, `/candidate/jobs`, `/candidate/applications`
- Recruiter: `/recruiter/dashboard`, `/recruiter/jobs/new`, `/recruiter/jobs`,
  `/recruiter/applications`
- Admin: `/admin/dashboard`, `/admin/jobs/new`, `/admin/jobs`, `/admin/applications`

The job API now supports the existing employment fields plus optional workplace type,
responsibilities, requirements, skills, salary range, and application deadline. These values are
validated and persisted through the existing recruiter-owned job endpoints.
Successful sign-in and candidate registration route using the role returned by the backend session.
The admin dashboard exposes only the same owner-scoped job and application actions supported by the
current APIs; it is not a global user-management console.

### API surface

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/health`, `/api/health/live`, `/api/health/ready` | Public health checks |
| GET | `/api/csrf-token` | Public token bootstrap |
| POST | `/api/auth/register` | Public; always creates a candidate |
| POST | `/api/auth/login` | Public; candidate/recruiter/admin |
| GET | `/api/auth/me` | Signed-in user |
| POST | `/api/auth/logout` | CSRF-protected |
| GET | `/api/jobs`, `/api/jobs/:jobId` | Public open jobs |
| GET / POST | `/api/recruiter/jobs` | Recruiter/admin |
| PATCH / DELETE | `/api/recruiter/jobs/:jobId` | Owning recruiter/admin; delete is refused if the job has applications |
| POST | `/api/jobs/:jobId/applications` | Candidate |
| GET | `/api/candidate/applications` | Candidate's own applications |
| GET | `/api/recruiter/applications` | Recruiter's own job applications |
| PATCH | `/api/recruiter/applications/:applicationId/status` | Owner recruiter/admin |

## Run and demonstrate

1. Copy `backend/.env.example` to `backend/.env`, set a real MongoDB URI, and generate a
   `CSRF_SECRET` with at least 32 characters. Start MongoDB first.
2. Provision a staff account with the steps in the root [README](../README.md). Enter the password
   at the masked prompt; do not put it in source control or the Angular app.
3. Start `npm run dev` in `backend/` and `npm start` in `frontend/`.
4. Open <http://localhost:4200>, register a candidate, search/filter open jobs, and submit an
   application.
5. Sign out, sign in as the provisioned recruiter, create or edit a job, review/filter applications,
   and change the application's status.
6. Sign back in as the candidate and verify the status under **My applications**.
7. A recruiter may delete a job only when it has no applications; close a job with application
   history instead. This preserves application records and prevents new applications.

The frontend dev proxy sends `/api` to port 5000. Keep the application same-origin in the browser
so the CSRF cookie/header and session cookie behavior remain intact.

## Verification actually run

All checks below completed successfully after the latest MVP fixes:

| Command | Result |
|---|---|
| `cd backend; npm test` | 65 unit + 19 integration tests passed; 0 failures/skips. Integration workflow uses a temporary real MongoDB server. |
| `cd backend; npm run test:real-mongo` | 2/2 real MongoDB outage/recovery tests passed. |
| `cd frontend; npm run test:logic` | 8/8 logic tests passed. |
| `cd frontend; npm run build` | Angular production build succeeded. |
| `ng serve` route smoke check | `/`, candidate jobs/applications, and recruiter post/manage/application routes returned HTTP 200. |
| `node --check backend/scripts/provision-staff.js` | Passed. |
| Isolated browser workflow with temporary API/database ports | Candidate registration/login, job creation/edit/delete of an unused job, search, application submission, and live dashboard metric updates succeeded. A recruiter status update changed the live status chart; attempting to delete a job with application history returned HTTP 409, displayed the expected message, and left the job in the list. Candidate-side refresh after that final status change was not rechecked because the isolated server exited during sign-out. |

The MongoDB integration workflow verifies actual persisted candidate/recruiter users, sessions,
jobs, applications, duplicate rejection, recruiter ownership checks, status updates, and candidate
tracking. The browser workflow also used a temporary real MongoDB instance; its test accounts and
job/application data were not written to the user's persistent database.

This task did **not** create `backend/.env`, connect to a real local/Atlas user database, or perform
a browser accessibility certification. This workspace has no `mongod` command on `PATH`; a
persistent database URI must be configured by the user before the manual demo.

The browser checks used a temporary MongoDB database on an isolated port, not the user's persistent
database. The temporary server is stopped and its ports are released.

## Explicitly incomplete / remaining risks

- **Email OTP and email verification are not implemented.** Candidate email addresses are not
  verified; no email provider is configured. Do not describe OTP as working.
- Password reset/recovery, refresh-token rotation, resume/file uploads, and admin user management
  are not implemented.
- Session lifetime is seven days; no user-facing session revocation/device-management workflow is
  provided. Sign-out revokes the current stored session when MongoDB is available and clears the
  browser cookie.
- Rate limiting uses the existing in-memory per-process store. Production deployment needs
  appropriate proxy configuration and a shared rate-limit store if horizontally scaled.
- The previous saved dependency audit showed 11 development-tool findings (1 high, 10 moderate)
  and zero production-only findings. The dependency tree was not changed or re-audited for this
  application work; see [the detailed dependency assessment](REMAINING_DEPENDENCY_SECURITY_ASSESSMENT.md).
- No production deployment, external email delivery, resume upload, or browser accessibility
  certification is claimed.

The existing Phase 1 audit and dependency reports remain preserved for historical evidence; this
guide is the current implementation/status document.
