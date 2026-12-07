# NIYUKTHI source-code review — current archive

**Review date:** 7 December 2026  
**Review basis:** Uploaded Pass 8 ZIP, source files and project documentation.  
**Purpose:** Improve clarity and submission readiness for the DGAAD Web Developer / Cyber Security Vetting internship practical task.

> This is a source review, not a penetration test, formal security certification, or confirmation of the employer's private scoring rubric. The application is a fictional recruitment-management demonstration and must not be represented as an official Indian Army system.

## Executive summary

The archive contains a substantial MEAN-stack application with candidate, recruiter, interviewer and admin workflows; MongoDB-backed persistence; session authentication; server-side role checks; CSRF/origin controls; document upload/review; interview evaluation; offer approval; and in-app notifications.

The review found and corrected two concrete frontend integration defects:
1. The authenticated sidebar linked to `/inbox` and `/admin/offers`, but those routes were missing from the Angular route table. The components existed but were not reachable through those links. Both guarded routes are now registered.
2. Candidate document UI copy said recruiter review was not enabled, although recruiter/admin document-review APIs and the review component exist. The stale message has been corrected.

The root README instructed users to copy `backend/.env.example`, but that file was absent from the archive. A safe example file has now been added, and the README was refreshed to describe the current Pass 8 features and limitations.

## Changes made

| File | Change | Reason |
|---|---|---|
| `frontend/src/app/app.routes.ts` | Added guarded `/inbox` route and admin-only `/admin/offers` route; added brief intent comments | Existing sidebar links pointed to missing routes; imported components were otherwise unused |
| `frontend/src/app/pages/candidate-documents.component.ts` | Corrected stale recruiter-review notice | UI copy contradicted implemented reviewer APIs |
| `backend/.env.example` | Added safe local-development configuration template with blank CSRF secret | README setup instructions referenced a missing file |
| `README.md` | Rewrote setup, staff provisioning, feature scope, demo flow, verification and security notes | Previous README described earlier MVP scope and omitted later workflows |

No package versions or lockfiles were changed. No business workflow logic, authentication logic, database schemas or security middleware was rewritten during this pass.

## Verification performed in this review environment

| Check | Result | Interpretation |
|---|---|---|
| Backend unit tests (`npm test` unit suite) | **68/68 passed** | Current backend unit suite passed |
| Backend integration suite | **Not verified: 19/19 could not start** | `mongodb-memory-server` attempted to download MongoDB 7.0.24; network download was unavailable in this environment. This is an environment/setup blocker, not evidence that all 19 assertions fail |
| Backend JavaScript syntax (`node --check`) | **Passed** | All backend `.js` files outside dependencies parsed |
| Frontend TypeScript strict compile | **Passed** | `tsc --noEmit -p tsconfig.app.json` |
| Frontend unused locals/parameters check | **Passed after route fixes** | `--noUnusedLocals --noUnusedParameters` found no remaining unused declarations |
| Angular template compilation (`ngc`) | **Passed** | Angular compiler compiled the application templates |
| Angular production bundle (`ng build`) | **Not verified** | ZIP contained Windows `esbuild` native binary; review ran in Linux, so the native executable was incompatible |
| Frontend logic tests | **Not verified** | Same Windows/Linux `esbuild` mismatch prevented `tsx` from starting |

**Required local confirmation:** On the Windows machine where NIYUKTHI is developed, run `npm ci`, `npm run test:logic`, and `npm run build` in `frontend`; run `npm test` and `npm run test:real-mongo` in `backend` with network access or a cached MongoDB test binary. Do not copy `node_modules` from Windows into WSL/Linux or vice versa.

## Findings and recommendations

### High — credentials and private data were included in the uploaded ZIP

**Evidence:** The uploaded archive contains `backend/.env` and `backend/private-uploads/`.

**Risk:** Environment files may contain database credentials and signing secrets. Private uploads may contain personal documents. Anyone receiving a redistributed copy could obtain access to the database or private candidate data.

**Action:** Rotate the MongoDB database user password and the CSRF secret if they were real; invalidate any other credentials present in that environment file. Do not reuse the old values. Exclude `.env`, private uploads, logs, backups and user data from every submission archive. The cleaned package prepared from this review excludes them.

### Medium — workflow writes are not transactional across notifications/audit records

**Evidence:** Interview creation, document review, evaluation submission, offer preparation and offer decisions update the primary record and then create notification/audit records in separate operations.

**Risk:** If a later notification/audit write fails, the primary operation may already have committed while the API returns an error. A user retry can create duplicate notifications or audit entries, or leave an action without its expected notification.

**Recommendation:** For a production-grade system, use MongoDB transactions where the deployment supports replica-set transactions, or use an outbox/retry design. For this internship demo, explicitly test partial-failure behavior before making stronger reliability claims.

### Medium — uploaded documents are not malware-scanned

**Evidence:** The upload route enforces an allowlist of PDF/JPEG/PNG MIME types, checks file signatures and limits size to 10 MiB, and stores files outside the public directory. No malware scanning or deep file-content sanitization is present in the reviewed source.

**Risk:** A file with an allowed header can still contain malicious or malformed content. Signature checks are useful but are not a substitute for malware scanning or safe document processing.

**Recommendation:** Keep uploads private and authenticated, avoid serving untrusted files from the application origin where possible, and add malware scanning before any real-world use. Demonstrate only synthetic test documents.

### Medium — rate limiting is process-local

**Evidence:** Express rate limiting uses its default in-memory store.

**Risk:** Limits reset on restart and are not shared across multiple server instances.

**Recommendation:** Fine for a single-process demonstration. A multi-instance deployment should use a shared rate-limit store and configure trusted proxy hops precisely.

### Medium — CSRF token lifecycle can be hardened

**Evidence:** CSRF uses a signed double-submit cookie/header pair, Origin validation and Fetch Metadata checks. The CSRF token is not bound to the authenticated session and is not explicitly rotated on login/logout.

**Risk:** The current design has meaningful CSRF defenses, but session-bound token lifecycle and rotation would provide stronger defense in depth.

**Recommendation:** Consider session-bound CSRF tokens and rotation after authentication transitions. Do not disable CSRF or weaken cookie flags as a workaround.

### Low — documentation drift existed

**Evidence:** Earlier README and candidate document-centre text described features as absent even though Pass 8 source included those features. The inbox and admin-offers components were present but unreachable due missing routes.

**Action:** The route and copy issues were corrected; the root README was updated. Other phase-specific reports remain historical and should not be presented as the current authoritative feature list.

## What a technical evaluator is likely to inspect

No public, authoritative DGAAD scoring rubric for this exact practical task was found in the reviewed public sources. The employer's email is the controlling specification. Based on that email and established secure-code-review guidance, prepare to demonstrate:

1. **Angular:** route guards, reusable components, service-based API access, form validation, responsive behavior, loading/error/empty states and chart/table updates.
2. **REST API:** correct HTTP methods/status codes, input validation, clear route structure, predictable error responses and working CRUD.
3. **MongoDB:** real persisted data, sensible schemas/indexes, ownership filters and updates that survive refresh/restart.
4. **Authorization:** backend role enforcement and object-level ownership checks; a hidden UI link is not access control.
5. **Security:** password hashing, cookie/session handling, CSRF, CORS/Origin policy, rate limits, safe file handling, secret management and non-leaking error/log behavior.
6. **Maintainability:** readable functions, consistent naming, comments that explain security/business decisions, no dead imports/routes, and lockfile-based dependency installation.
7. **Demonstration:** show create → read → update → delete against MongoDB, then demonstrate role restrictions and the document/interview/offer workflow.

The project currently goes beyond the minimum dashboard requirement with recruitment workflows. During the demo, show the required dashboard/CRUD behavior first, then use the extra workflows as supporting evidence.

## Public references used

- OWASP Secure Code Review Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Secure_Code_Review_Cheat_Sheet.html
- Express Production Best Practices — Security: https://expressjs.com/en/advanced/best-practice-security/
- Angular Style Guide: https://angular.dev/style-guide
- Node.js Security Best Practices: https://nodejs.org/learn/getting-started/security-best-practices
- MongoDB Security Checklist: https://www.mongodb.com/docs/manual/administration/security-checklist/
- Public internship listing describing the DGAAD role responsibilities (independent listing; verify against the employer's email): https://latestinternships.com/website-development-and-cyber-security-internship-at-directorate-general-of-army-2026/

## Submission hygiene checklist

- [ ] Rotate any credentials that appeared in the original `.env`.
- [ ] Keep `.env` local; submit `.env.example` only.
- [ ] Exclude `node_modules`, `dist`, `.angular`, coverage, logs, dependency-remediation backups and private uploads.
- [ ] Reinstall dependencies with `npm ci` on the target OS.
- [ ] Run backend unit + integration + real-Mongo tests.
- [ ] Run frontend logic tests + production build.
- [ ] Demonstrate the missing-route fixes (`/inbox`, `/admin/offers`) in the browser.
- [ ] Use synthetic users and documents only.
- [ ] Prepare screenshots and a 2–3 minute recording showing actual MongoDB changes.
