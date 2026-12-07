# NIYUKTHI — Recruitment & Selection Management System

NIYUKTHI is an internship demonstration project built with **Angular 21, Node.js/Express and MongoDB/Mongoose**. It models a recruitment workflow with candidate, recruiter, interviewer and administrator workspaces.

> This is an independent demonstration application. It is not an official Indian Army or DGAAD system and must not be used to process real recruitment or sensitive personal data.

## Implemented workflows

- **Candidate:** self-registration, profile completion, job discovery, application submission, document upload/view/replace/delete, application tracking, notifications and offer response.
- **Recruiter:** staff-provisioned sign-in, job creation/editing/closing, applicant search and review, application status updates, candidate document review, interview scheduling and offer preparation.
- **Interviewer:** assigned interview list and structured evaluation with rubric scores, recommendation and feedback.
- **Administrator:** role-protected offer approval/rejection and shared recruitment workflows exposed by the API.
- **Platform:** MongoDB persistence, role-based API authorization, server-side validation, CSRF/origin checks, rate limiting, security headers, request IDs, health checks and database reconnect handling.

Candidate applications are subject to a server-enforced profile-completion threshold. Document uploads are restricted to PDF/JPEG/PNG and 10 MiB per file, with signature checks and authenticated download routes.

## Requirements

- Node.js `>=22.12.0` (Node 22 LTS recommended) and npm.
- MongoDB Community Server or MongoDB Atlas.
- Windows PowerShell, macOS Terminal or Linux shell.

## Configure the backend

From the project root in PowerShell:

```powershell
Copy-Item backend\.env.example backend\.env
```

Open `backend\.env`, set `MONGO_URI`, and generate a unique CSRF secret:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"
```

Paste the generated value into `CSRF_SECRET`. Do not commit `.env`, share it in screenshots, or include it in a source archive. In production, use HTTPS, set `NODE_ENV=production`, use HTTPS `CLIENT_URL` values, and keep `COOKIE_SECURE=true`.

## Create staff accounts

Public registration always creates a **candidate** account. Recruiter, interviewer and admin accounts must be provisioned by an authorized operator using the backend script. Example for a recruiter (run from `backend`):

```powershell
$env:BOOTSTRAP_NAME = 'Demo Recruiter'
$env:BOOTSTRAP_EMAIL = 'recruiter@example.com'
$env:BOOTSTRAP_ROLE = 'recruiter'
$secure = Read-Host 'Enter a password (12–128 characters)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $env:BOOTSTRAP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  npm run provision:staff
} finally {
  Remove-Item Env:\BOOTSTRAP_PASSWORD -ErrorAction SilentlyContinue
  Remove-Item Env:\BOOTSTRAP_NAME, Env:\BOOTSTRAP_EMAIL, Env:\BOOTSTRAP_ROLE -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
}
```

Set `BOOTSTRAP_ROLE` to `recruiter`, `interviewer` or `admin` as appropriate. Never create or publish default staff credentials.

## Install and run

Install dependencies separately in each application folder:

```powershell
Set-Location backend
npm ci
npm run dev
```

In a second terminal:

```powershell
Set-Location frontend
npm ci
npm start
```

Open `http://localhost:4200`. The Angular development proxy forwards `/api` to `http://localhost:5000`. Keep the frontend and API on this same-site development arrangement so the session and CSRF cookies work as configured.

## Suggested end-to-end demonstration

1. Register a candidate and complete the profile to the required threshold.
2. Upload a resume or supporting document and show its private authenticated download.
3. Sign in as a recruiter; create a job and review candidate applications.
4. Review a candidate's uploaded documents and record a verification decision.
5. Schedule an interview with a provisioned interviewer.
6. Sign in as the interviewer, complete the evaluation rubric and submit feedback.
7. As recruiter, prepare an offer; as admin, approve or reject it.
8. As candidate, view the notification and respond to an approved offer.
9. Show that the changes persist after refreshing and that unauthorized roles cannot access protected API operations.

Use fictional test accounts and synthetic candidate information for the demonstration.

## Verification commands

```powershell
# Backend
Set-Location backend
npm test
npm run test:real-mongo

# Frontend
Set-Location ..\frontend
npm run test:logic
npm run build
```

Run tests in the same operating system/environment where dependencies were installed. Do not copy `node_modules` between Windows, WSL and Linux; native packages such as esbuild are platform-specific.

## Security and scope notes

- Passwords are hashed with scrypt and per-password random salts. Session tokens are opaque random values; only their SHA-256 hashes are stored in MongoDB.
- The session cookie is HttpOnly, SameSite=Strict and Secure in production. State-changing API calls require the CSRF cookie/header pair.
- API authorization is enforced server-side. UI route guards are not a substitute for backend authorization.
- Uploads are stored outside the public frontend directory and served only through authenticated, ownership-scoped routes. Signature checks and size/type restrictions are present; antivirus scanning and comprehensive file-content sanitization are not implemented.
- Rate limiting uses an in-memory per-process store. A production multi-instance deployment needs a shared store and carefully configured trusted proxies.
- Email/SMS delivery, email OTP, password recovery, MFA, global user-management UI, independent penetration testing and production deployment certification are not implemented.
- The application has not been independently security-certified. Treat all test results as development evidence, not a guarantee of security.

See `docs/` for implementation notes, test reports and dependency-security assessments. Older phase reports are historical and may describe earlier project states; use the current source code and latest status report when assessing functionality.
