# NIYUKTHI Pass 7 — Workflow completion update

## Implemented in this pass

- Weighted candidate profile completion (Personal 20%, Education 30%, Experience 20%, Skills 15%, Documents 15%).
- Candidate profile progress displayed on the candidate dashboard and profile page.
- Application submission gate: candidate UI presents a completion drawer with missing items; backend independently rejects submissions below 80% with `PROFILE_COMPLETION_REQUIRED` and a completion breakdown.
- Candidate document replacement flow: uploads the new file first, then deletes the old file after successful upload. A replacement starts with pending verification.
- Recruiter applicant ranking: backend computes an explainable score using 50% skills, 30% experience and 20% education; applicants are sorted by score. The score is a basic deterministic heuristic, not a machine-learning model.
- Recruiter dashboard status chart selection filters the recent application list.
- Recruiter dashboard job comparison is displayed as a horizontal applicant-count bar chart.
- Protected recruiter document review endpoints scoped to applications for jobs owned by the signed-in recruiter.
- Reviewer workspace UI with PDF/image preview, image zoom/rotation, verification actions, required remarks for revision/rejection, and audit history.
- Persistent audit records for document review decisions.

## API additions

- `GET /api/candidate/profile/completion`
- `GET /api/recruiter/applications/:applicationId/documents`
- `GET /api/recruiter/applications/:applicationId/documents/:documentId/file`
- `PATCH /api/recruiter/applications/:applicationId/documents/:documentId/review`
- `GET /api/recruiter/applications/:applicationId/audit`

## Access-control notes

Document review is currently available to recruiter/admin accounts only and is scoped to applications attached to jobs owned by that account. It is not a separate reviewer account role. The system does not yet implement interviewer accounts, interview rubrics, offer approval workflows, notification delivery, or an advanced ML match engine.

## Verification performed

- Backend unit tests: 68 passed, including three profile-completion tests.
- Backend JavaScript syntax checks passed for changed route/model/helper files.
- Full backend test command: unit tests passed; integration suite could not execute because `supertest` was unavailable in the environment.
- Angular production build was not run because frontend dependencies could not be installed within the available environment time. Run `npm ci` and `npm run build` in `frontend/` on the Windows development machine before demo/deployment.
- Real MongoDB workflow tests were not run in this environment.

## Local verification commands (PowerShell)

```powershell
# Backend
Set-Location .\backend
npm ci
npm test

# Frontend (new terminal)
Set-Location .\frontend
npm ci
npm run test:logic
npm run build
```

The backend still requires the existing `.env` configuration, including a valid `MONGO_URI` and `CSRF_SECRET`. Do not place `.env` files or database credentials in the ZIP or commit them to Git.
