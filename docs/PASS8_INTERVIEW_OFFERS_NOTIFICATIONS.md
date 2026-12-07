# NIYUKTHI Pass 8 — Interview, offer and notification workflows

## New functionality

### Interview scheduling and evaluation
- Recruiters/admins can list provisioned interviewer accounts.
- Recruiters/admins can schedule an interview against an application with interviewer, future date/time, mode, location/link and notes.
- The assigned interviewer sees only their own interview schedule.
- Interviewers submit a five-criterion evaluation: role knowledge, problem solving, communication, practical skills and collaboration.
- Each criterion is scored 1–5; overall feedback and a recommendation are required.
- Interview completion creates a notification for the recruiter.

### Offer approval lifecycle
- Recruiters/admins can prepare one offer per application with salary, currency, joining date and notes.
- New offers enter `pending_approval`.
- Admins can approve or reject; rejection requires a reason.
- Candidates can view approved offers and accept or decline.
- Offer decisions notify the relevant candidate/recruiter.

### Notifications
- Persistent in-app notifications are created for interview scheduling, interview feedback, offer creation/decision and document review.
- Authenticated users can list their own notifications and mark an individual notification as read.
- Notification queries are recipient-scoped.

## New API endpoints

- `GET /api/recruiter/interviewers`
- `POST /api/recruiter/applications/:applicationId/interviews`
- `GET /api/recruiter/applications/:applicationId/interviews`
- `GET /api/interviewer/interviews`
- `PATCH /api/interviewer/interviews/:interviewId/evaluation`
- `POST /api/recruiter/applications/:applicationId/offers`
- `GET /api/admin/offers/pending`
- `PATCH /api/admin/offers/:offerId/decision`
- `GET /api/candidate/offers`
- `PATCH /api/candidate/offers/:offerId/response`
- `GET /api/notifications`
- `PATCH /api/notifications/:notificationId/read`

## Staff provisioning

Interviewer accounts are not self-registered. Create one through the existing protected provisioning script from `backend/`:

```powershell
$env:BOOTSTRAP_NAME = 'Interviewer Name'
$env:BOOTSTRAP_EMAIL = 'interviewer@example.com'
$env:BOOTSTRAP_PASSWORD = Read-Host 'Enter a strong password'
$env:BOOTSTRAP_ROLE = 'interviewer'
npm run provision:staff
```

Use a unique account email and a password of at least 12 characters. Do not put real credentials in source control or this ZIP.

## Data model additions

- `Interview`: application, candidate, recruiter, assigned interviewer, schedule, mode, rubric scores, feedback, recommendation and status.
- `Offer`: application, candidate, recruiter, salary, joining date, approval state and decision metadata.
- `Notification`: recipient, type, title, message, related record and read timestamp.

## Verification performed in this environment

- Backend unit tests: 68/68 passed.
- Backend syntax checks: passed for changed model, route and app files.
- TypeScript syntax transpilation: 31 frontend TypeScript files parsed with zero syntax diagnostics.
- ZIP archive integrity: checked after packaging.
- Angular template compilation / production build: not verified because `npm ci` timed out in this environment.
- Real MongoDB integration and browser-based end-to-end tests: not run here.

## Remaining release checks

1. Run `npm ci`, `npm test` in `backend/`.
2. Run `npm ci`, `npm run test:logic`, `npm run build` in `frontend/`.
3. Provision at least one interviewer account and test the complete interview path.
4. Test offer preparation, admin approval/rejection and candidate response.
5. Verify notification behavior with real MongoDB.
6. Test reviewer access policy and role separation before production. Document review is currently available to recruiter/admin accounts; a separately assigned reviewer role is not yet implemented.
7. Review audit retention, email/SMS delivery provider integration and operational backup policy before production deployment.
