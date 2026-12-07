# NIYUKTHI Enhancement Implementation Log

## Source audit baseline

Inspected the supplied NIYUKTHI source snapshot (`NIYUKTHI_UI_UX_Refresh_v1.zip`). The current implementation uses Angular standalone components and route guards, Express routers, Mongoose models, cookie-backed server sessions, and CSRF protection.

### Verified existing capabilities
- Roles in the backend model: `candidate`, `recruiter`, `admin`.
- Existing collections/models: `User`, `Session`, `Job`, `Application`.
- Candidate workflows: registration/login, browse jobs, job details, submit applications, view applications.
- Recruiter/admin routes: dashboard, create/manage jobs, review applications and update application status.
- Duplicate applications are prevented by a unique `{ candidate, job }` index.
- Existing user schema does not yet contain candidate profile fields.
- Existing application schema does not yet contain uploaded-document metadata.
- No document upload middleware/routes or profile CRUD routes were found in the inspected source tree.
- Existing frontend has no charting package in its dependency manifest. A custom metric-chart component exists and should be assessed before adding dependencies.

## Changes implemented in this pass

1. Removed the persistent “Keep your pipeline moving” promotional card from the authenticated sidebar.
2. Added route-aware shell visibility. The authenticated sidebar, topbar, status banner, and footer are now hidden on public routes (`/`, `/login`, `/register`), preventing the authenticated workspace chrome from appearing behind the login/register experience while session restoration is in progress.
3. Preserved existing route guards, authentication APIs, roles, and backend schemas.

## Not yet implemented

Candidate profile persistence, secure document upload/retrieval, application attachments, candidate profile/document pages, new analytics endpoints, and detailed applicant review require additional backend and frontend implementation. They are deliberately not represented as completed in this pass.

## Verification status

The supplied archive does not include `node_modules`, and this environment cannot access the user's local MongoDB configuration. No claim is made that a new Angular build, backend test suite, or end-to-end test has passed for this modified snapshot. Run the project's documented install/build/test commands after extracting the patch.

## Pass 4 — Candidate document centre and interactive insights
- Added private candidate document metadata model and authenticated document upload/list/view/delete endpoints.
- Uploads accept PDF/JPG/PNG only, enforce a 10 MB limit, check file signatures, store random server-side filenames outside the public web root, and return only the candidate's own documents.
- Added candidate Document Centre UI with Resume/CV, Marksheet, Certificate, Identity Proof and Other categories, upload state, file list, status badges, view and delete actions.
- Added candidate application-status pie chart and interactive legends; recruiter status and job distribution charts now use the same interactive legend behavior.
- Added responsive document centre and chart styles and candidate sidebar navigation.
- Recruiter/reviewer document audit access, interview rubrics, candidate match scoring and 80% application gate are not implemented in this pass; no reviewer/interviewer role exists in the current authentication model.
- Verification: backend JavaScript syntax checks passed. Angular production build was not run in this environment; frontend dependency installation for `@angular/forms` must be completed with `npm install` before build.


## Pass 8 — Interview, offer and notification workflows

See `PASS8_INTERVIEW_OFFERS_NOTIFICATIONS.md` for new endpoints, UI, provisioning and verification notes. Backend unit tests pass 68/68; Angular production build and real MongoDB integration remain local release checks.
