# NIYUKTHI – Phase 1 Final Engineering Audit & Verification Report

**Audit Date:** 2026-12-06  
**Project Location:** `C:\Users\K SAI ROHITH REDDY\Desktop\niyukthi`  
**Phase Scope:** Phase 1 – Foundation, Security Hardening Baseline, and MongoDB Resilience (no Phase 2 modules implemented)  
**Audit Decision:** **READY FOR PHASE 2 WITH CONDITIONS**

---

## 1. Executive Summary

Phase 1 of **NIYUKTHI** delivers a clean, well-structured MEAN foundation (`Node.js` + `Express` + `Mongoose` + `Angular 21`) focused on surviving MongoDB unavailability without process crashes, false readiness, or fake authentication responses.

All automated verification suites executed directly in `C:\Users\K SAI ROHITH REDDY\Desktop\niyukthi` passed with zero skips:
- **Backend unit & integration tests (`npm test`):** 80/80 passed (`64` unit, `16` integration, `0` failed, `0` skipped).
- **Real MongoDB outage/recovery drill (`npm run test:real-mongo`):** 2/2 passed against real `mongod` via `mongodb-memory-server` (including the fixed deterministic port restart and 2-round outage/backoff regression test).
- **Frontend logic tests (`npm run test:logic`):** 8/8 passed.
- **Angular production build (`npm run build`):** Succeeded cleanly (`dist/frontend`, 270.96 kB raw / 75.70 kB estimated transfer).

The primary actionable finding from this audit is **High-severity CVEs in the frontend dependencies** (`30` vulnerabilities in `frontend` `npm audit`, including `5` direct production `@angular/*` packages pinned to `21.0.0`, while `backend` has `0` vulnerabilities). In addition, Phase 2 security controls (authentication, OTP, RBAC, request-body validation/sanitization, and file upload security) are intentionally absent in Phase 1 and must not be mistaken for production readiness.

### Status Legend
- **PASS** – verified and working.
- **PARTIAL** – implemented but incompletely verified (or bounded by Phase 1 scope).
- **FAIL** – defect or missing implementation.
- **NOT TESTED** – cannot be verified in this environment.

---

## 2. Project Structure Verification

### Workspace Verification Note
- **Target Project Audited:** `C:\Users\K SAI ROHITH REDDY\Desktop\niyukthi` (all source reads, test executions, `ng build`, `npm audit`, and this report were performed directly against this directory).
- **IDE Workspace Discrepancy:** The active IDE workspace metadata in this session reported `C:\Users\K SAI ROHITH REDDY\Desktop\classroom-assistant` rather than `C:\Users\K SAI ROHITH REDDY\Desktop\niyukthi`. Because of that mismatch, command execution targeting `Desktop\niyukthi` required elevated host approval outside the default workspace sandbox. No files in `classroom-assistant` or any scratch directory were audited or modified for this report.

### Observed Directory Layout (`C:\Users\K SAI ROHITH REDDY\Desktop\niyukthi`)
```text
niyukthi/
├── .gitignore
├── README.md
├── docs/
│   ├── PHASE1-TEST-REPORT.md
│   └── PHASE1_FINAL_AUDIT_REPORT.md   (this report)
├── backend/
│   ├── .env.example
│   ├── .npmrc                         (engine-strict=true)
│   ├── package.json
│   ├── package-lock.json
│   ├── scripts/
│   │   ├── probe.js
│   │   └── run-tests.js
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/env.js
│   │   ├── db/
│   │   │   ├── backoff.js
│   │   │   ├── connectionMonitor.js
│   │   │   ├── errorCodes.js
│   │   │   └── mongooseConnector.js
│   │   ├── middlewares/
│   │   │   ├── csrf.js
│   │   │   ├── errorHandler.js
│   │   │   └── requireDb.js
│   │   ├── routes/
│   │   │   ├── auth.js
│   │   │   ├── health.js
│   │   │   └── healthHandlers.js
│   │   ├── security/
│   │   │   ├── cookies.js
│   │   │   └── csrfToken.js
│   │   └── utils/
│   │       ├── asyncHandler.js
│   │       ├── logger.js
│   │       ├── processHandlers.js
│   │       └── redact.js
│   └── tests/
│       ├── helpers/fakes.js
│       ├── integration/http.test.js
│       ├── real/realMongoOutage.test.js
│       └── unit/
│           ├── backoff.test.js
│           ├── connectionMonitor.test.js
│           ├── csrf.test.js
│           ├── env.test.js
│           ├── httpLayer.test.js
│           └── processHandlers.test.js
└── frontend/
    ├── .npmrc                         (engine-strict=true)
    ├── angular.json
    ├── package.json
    ├── package-lock.json
    ├── proxy.conf.json
    ├── tsconfig.json
    ├── tsconfig.app.json
    ├── public/robots.txt
    ├── src/
    │   ├── index.html
    │   ├── main.ts
    │   ├── styles.css
    │   └── app/
    │       ├── app.component.ts
    │       ├── app.config.ts
    │       ├── app.routes.ts
    │       ├── core/
    │       │   ├── auth-api.service.ts
    │       │   ├── csrf.service.ts
    │       │   ├── health-model.ts
    │       │   └── status.service.ts
    │       ├── pages/
    │       │   ├── login.component.ts
    │       │   └── not-found.component.ts
    │       └── shell/
    │           └── status-banner.component.ts
    └── tests/health-model.test.ts
```

### Structure & Configuration Observations
- **Unexpected files / secrets:** None found. `backend/.env` is not present on disk (only `.env.example`), and `.gitignore` ignores `.env`, `.env.*` (except `!.env.example`), `node_modules/`, `dist/`, `.angular/`, `*.log`, and `private-uploads/`.
- **Build/install artifacts present:** `backend/node_modules`, `backend/package-lock.json`, `frontend/node_modules`, `frontend/package-lock.json`, `frontend/.angular/`, and `frontend/dist/`.
- **Inconsistency noted:** `frontend/package.json` uses exact pins (`21.0.0`) for all `@angular/*` dependencies, whereas `backend/package.json` uses `^` ranges. Pinning `@angular/*` to `21.0.0` locked vulnerable patch versions (see Section 9).

**Classification:** **PARTIAL** (clean structure and zero leaked files; IDE workspace mismatch and exact `21.0.0` frontend pins noted).

---

## 3. Architecture Review

| Component / Concern | Implementation | Status |
|---|---|---|
| Non-blocking API startup | `backend/src/server.js` starts Express (`app.listen`) before `monitor.start()`, so `/api/health`, `/api/csrf-token`, and 503 responses work while MongoDB is down. | **PASS** |
| Decoupled DB monitor | `ConnectionMonitor` (`backend/src/db/connectionMonitor.js`) owns state machine (`disconnected`, `connecting`, `connected`, `stopped`), retry timer, and active ping loop without importing Mongoose directly. | **PASS** |
| Mongoose adapter | `createMongooseConnector` (`backend/src/db/mongooseConnector.js`) wraps `mongoose.connect`, `mongoose.disconnect`, `ping()`, and `'disconnected'`/`'error'` listeners with timeouts and global Mongoose safety flags. | **PASS** |
| Fail-closed DB route guard | `requireDb(monitor)` (`backend/src/middlewares/requireDb.js`) blocks DB-dependent routes with `503 DATABASE_UNAVAILABLE` + `Retry-After` whenever `monitor.isAvailable()` is false. | **PASS** |
| Async error forwarding | `asyncHandler` (`backend/src/utils/asyncHandler.js`) exists and is unit tested, ready for Phase 2 Express 4 async routes. (Not yet used by routes because Phase 1 routes are synchronous.) | **PASS** |
| Process failure policy | `installProcessHandlers` (`backend/src/utils/processHandlers.js`) shuts down (exit `1`) on unexpected `uncaughtException` and `unhandledRejection`, tolerating only DB-connectivity rejections up to `20` per `60s` while logging each as `warn`. | **PASS** |
| Frontend shell separation | Angular 21 standalone components (`AppComponent`, `LoginComponent`, `StatusBannerComponent`) load eagerly with no external font/CDN dependencies and poll `/api/health` independently of auth. | **PASS** |

---

## 4. Backend Security Audit

Every control below was verified directly in `backend/src/app.js`, `backend/src/config/env.js`, `backend/src/middlewares/`, `backend/src/security/`, `backend/src/routes/`, `backend/src/db/mongooseConnector.js`, and `backend/src/utils/`.

| Control | Verification Details | Status |
|---|---|---|
| CSRF protection | `csrfProtection(config)` (`backend/src/middlewares/csrf.js`) is applied to `app.use('/api/auth', ...)`. Enforces double-submit cookie (`XSRF-TOKEN`) + header (`X-XSRF-TOKEN`) compared via `crypto.timingSafeEqual`, verifies HMAC-SHA256 signature (`csrfToken.js`), validates `Origin` against allow-list, and checks `Sec-Fetch-Site` (rejects `cross-site`, `same-site`, or unknown values; allows `same-origin` and `none`). All failures return generic `403 CSRF_INVALID`. *(Limitation: token is not yet bound to a session/user ID or rotated on login—Phase 2 requirement.)* | **PASS** |
| CORS configuration | `originGuard(config)` runs globally before `cors(...)` in `app.js`. Uses exact string match against `config.clientOrigins` (rejects look-alike hosts, bad ports/schemes, and `Origin: "null"` with `403 ORIGIN_NOT_ALLOWED`). `cors` echoes exact allowed origin with `credentials: true`, no wildcard, `maxAge: 600`. | **PASS** |
| Helmet & security headers | `app.disable('x-powered-by')` and `app.use(helmet())` applied globally; `X-Request-Id` UUID attached per request; `Cache-Control: no-store` set on all `/api` responses. *(Note: Helmet default CSP covers API responses only; the reverse proxy/static host serving Angular must enforce its own CSP.)* | **PASS** |
| Cookie configuration | `csrfCookieOptions` sets `httpOnly: false` (required for Angular XSRF header mirroring), `sameSite: 'strict'`, `path: '/'`, `secure: config.cookieSecure`. `authCookieOptions` (`httpOnly: true`, `sameSite: 'strict'`, `secure: config.cookieSecure`) is defined and unit tested for Phase 2. | **PASS** |
| Rate limiting | `/api/health` has a dedicated `60 req / 1 min / IP` limiter mounted before the general `/api` limiter (`300 req / 15 min / IP`). *(Note: in-memory per-process store; `TRUST_PROXY` must be configured behind reverse proxies; Phase 2 `/api/auth/*` endpoints will need stricter per-account/IP brute-force limits.)* | **PARTIAL** |
| Payload size limit | `express.json({ limit: '10kb' })` enforces a 10 KB JSON body cap (`413 PAYLOAD_TOO_LARGE` verified in integration tests). | **PASS** |
| NoSQL injection protection | `mongoose.set('sanitizeFilter', true)` and `mongoose.set('strictQuery', true)` are enforced in `mongooseConnector.js`. However, request-body input validation/schema enforcement and body sanitization for write payloads are not yet present because no models or write endpoints exist in Phase 1. | **PARTIAL** |
| Input validation | No DTO/schema validation middleware exists yet; Phase 1 `/api/auth/login` and `/register` ignore `req.body` and return `501 NOT_IMPLEMENTED`. Must be implemented for every Phase 2 route. | **PARTIAL** |
| Error responses & log redaction | `createErrorHandler` returns generic JSON (`400`, `413`, `503`, `500` with `requestId`) without stack traces or driver strings. `logger.js` runs `redactText()` (`mongodb(+srv)://***@`) on messages and serialized `meta`. *(Note: `redactText` only strips URI userinfo; Phase 2 handlers must avoid passing raw passwords/OTPs/tokens into logger metadata.)* | **PASS** |
| Environment variable handling | `loadConfig` (`config/env.js`) validates required `MONGO_URI` and `CSRF_SECRET` (>= 32 chars, rejects `"replace"`), enforces `https://` `CLIENT_URL` and `COOKIE_SECURE=true` in `production`, freezes config, and never echoes secret values in `ConfigError`. | **PASS** |
| RBAC & privilege escalation | No user model, roles, authorization middleware, or protected resource routes exist in Phase 1. | **FAIL** *(Phase 2)* |

---

## 5. Authentication and OTP Audit

Phase 1 intentionally omits authentication, OTP, and authorization modules (`backend/src/routes/auth.js`, `README.md` Section 11).

| Control | Current State in Phase 1 | Status |
|---|---|---|
| `POST /api/auth/login` & `POST /api/auth/register` | Mounted behind `csrfProtection(config)` and `requireDb(monitor)`. Returns `503 DATABASE_UNAVAILABLE` when DB is down and `501 NOT_IMPLEMENTED` when DB is up. Never fabricates login success. | **PASS** |
| Password hashing & complexity validation | Not implemented in Phase 1. | **FAIL** *(Phase 2)* |
| CSPRNG OTP generation & hashed storage | Not implemented in Phase 1. | **FAIL** *(Phase 2)* |
| OTP expiry, single-use, attempt limits, resend cooldown | Not implemented in Phase 1. | **FAIL** *(Phase 2)* |
| Real email provider integration (Resend) & delivery error handling | Not implemented in Phase 1. | **FAIL** *(Phase 2)* |
| Access-token expiration/verification & refresh-token rotation/revocation | Not implemented in Phase 1 (`authCookieOptions` policy helper only). | **FAIL** *(Phase 2)* |
| Role-based access control (RBAC) | Not implemented in Phase 1. | **FAIL** *(Phase 2)* |

---

## 6. MongoDB Resilience Audit

### Lifecycle & Resilience Verification
| Requirement | Verification Details | Status |
|---|---|---|
| Startup when MongoDB is down | `server.js` starts HTTP listener immediately; `monitor.start()` runs in background. Confirmed by `realMongoOutage.test.js` (Step 1) and `http.test.js`. | **PASS** |
| Connection monitoring & controlled retry/backoff | `ConnectionMonitor` transitions `disconnected -> connecting -> disconnected` on failures, schedules a single timer (`_retryTimer`) using `computeDelay` (exponential doubling with equal jitter `[ceiling/2, ceiling]`, capped at `maxDelayMs`). Verified by `backoff.test.js` (5 tests) and `connectionMonitor.test.js` (10 tests). | **PASS** |
| Outage detection (event + active ping backstop) | `createMongooseConnector` listens on `connection.on('disconnected')` (guarded by `healthy && !closing`) and `ConnectionMonitor` runs active `ping()` every `pingIntervalMs` with `pingTimeoutMs` timeout to catch silent hangs (`DB_PING_FAILED`). Verified in unit and real MongoDB tests. | **PASS** |
| Fast failure during outage | `mongoose.set('bufferCommands', false)` ensures operations on a disconnected socket fail immediately (`MongoNotConnectedError`) instead of hanging for 10s, and `errorHandler` maps `isDbConnectivityError(err)` to HTTP `503`. | **PASS** |
| Health & readiness endpoints | `GET /api/health` returns `200` (`status: 'ok'` or `'degraded'`, `Cache-Control: no-store`); `GET /api/health/live` returns `200`; `GET /api/health/ready` returns `200` when connected and `503` when down. | **PASS** |
| DB-dependent routes fail closed | `requireDb(monitor)` returns `503 DATABASE_UNAVAILABLE` + `Retry-After` on `/api/auth/login` and `/api/auth/register` during outages. | **PASS** |
| Recovery without process restart | Verified in real `mongod` test: initial failure -> start -> connected -> stop -> outage detected -> restart -> recovered -> `admin().ping()` succeeds. | **PASS** |
| No credential leakage in logs/status | `getStatus()` exposes only state/codes/timestamps/timings (asserted free of `127.0.0.1` and driver messages). Logger applies `redactText()`. | **PASS** |
| Atlas (`mongodb+srv://`) & replica-set failover | Not tested locally (`realMongoOutage.test.js` tests single-node local `mongod`). | **NOT TESTED** |

### Review of Recent Fix in `backend/tests/real/realMongoOutage.test.js`
- **Previous Failure Explained:** `mongodb-memory-server` defaults `instance.portGeneration` to `true`, which checks `getFreePort(port)` (`PORTS_CACHE` holds recently used ports for `10,000 ms`). Because the outage drill stopped and restarted `mongod` within ~1 second, the second `MongoMemoryServer.create({ instance: { port, ip: '127.0.0.1' } })` skipped `port` and silently started on a different random port while the connector kept retrying the original `uri` port.
- **Verification of Fix:**
  1. Both `MongoMemoryServer.create(...)` calls in Test 1 now set `portGeneration: false` and explicitly assert `assert.equal(new URL(server.getUri()).port, String(port))`, preventing silent port drift.
  2. Test 2 (`real MongoDB regression: repeated outages with failed reconnect attempts recover on same port`) uses an isolated `new mongoose.Mongoose()` instance and runs two consecutive outage/restart rounds (`await server.stop({ doCleanup: false })` -> waits for `consecutiveFailures >= 2` to ensure failed reconnect attempts and backoff occur -> `await server.start(true)` -> verifies same port, `consecutiveFailures === 0`, `lastErrorCode === null`, and `admin().ping()`).
  3. **Confirmed deterministic:** Executed both `npm run test:real-mongo` (`2/2` passed) and `node --test tests/real/realMongoOutage.test.js` (`2/2` passed, recovering in `653 ms`, `225 ms`, and `323 ms` across the three restarts).
- **Minor architectural note (Low / Informational):** `createMongooseConnector` attaches `disconnected` and `error` listeners onto `mongoose.connection` without a `dispose()` cleanup method (since `close()` is called between reconnect attempts). In production there is only one connector for the process lifetime, and Test 2 isolates itself with `new mongoose.Mongoose()`.

---

## 7. File Upload Security Audit

No file upload, file storage, or document download routes or middleware exist in Phase 1 (`backend/src/`). Only `.gitignore` includes a `private-uploads/` entry in anticipation of later phases.

| Control | Phase 1 Status | Status |
|---|---|---|
| Allowed extensions, MIME validation, magic-byte inspection | Not implemented (no upload endpoints exist). | **FAIL** *(Phase 2+)* |
| File-size limits & safe rejected-file cleanup | Not implemented (only `10kb` JSON body limit exists). | **FAIL** *(Phase 2+)* |
| Randomized server filenames & path-traversal prevention | Not implemented. | **FAIL** *(Phase 2+)* |
| Private storage & authenticated/authorized download endpoints | Not implemented (`private-uploads/` is gitignored only). | **FAIL** *(Phase 2+)* |

---

## 8. Angular Frontend Audit

Reviewed all files under `frontend/src/` and `frontend/tests/health-model.test.ts`.

| Area | Verification Details | Status |
|---|---|---|
| Health polling & DB-down UI | `StatusService` polls `/api/health` (`15s` online, `5s` degraded/down, `4s` timeout). `StatusBannerComponent` displays honest amber banner with `nextRetryInMs` countdown (`role="status" aria-live="polite"`) and `Check again` button. `LoginComponent` disables Sign-in (`[disabled]="!canSubmit()"`) when `database-down` or `server-down`. *(Live browser runtime behavior from README Section 7 was not executed here.)* | **PARTIAL** |
| CSRF & API integration | `appConfig` registers `provideHttpClient(withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }))`. `CsrfService.ensure()` fetches `/api/csrf-token` when cookie is absent. *(Minor UX edge case: if a stale/invalid `XSRF-TOKEN` cookie is present, `hasCookie()` returns `true`, skipping refresh until reload after a `403 CSRF_INVALID`.)* | **PASS** |
| Phase 1 auth integrity | `AuthApiService.login()` returns `AuthFailure` only; even an unexpected `2xx` returns an error (`You have not been signed in`). Nothing is persisted in `localStorage` or `sessionStorage`. | **PASS** |
| Form validation & error/loading states | `LoginComponent` uses signal-based validation (`EMAIL_PATTERN`, required password), `novalidate`, `submitting` state (`Signing in…`), and `role="alert"` error banner. Triggers immediate `status.check()` on `503`/`0`. | **PASS** |
| Responsive layout & accessibility | `index.html`, `styles.css`, `app.component.ts`, and `login.component.ts` implement skip-to-content link, `:focus-visible`, `<label for=...>`, `aria-invalid`, `aria-describedby`, `<noscript>`, and `@media (max-width: 30rem)`. *(Visual/screen-reader browser verification not run.)* | **PARTIAL** |
| Sensitive data exposure | No backend secrets or URIs in frontend code; `public/robots.txt` disallows crawling. | **PASS** |
| Auth state, route guards, role-based nav, HTTP auth interceptor | Not implemented in Phase 1 (only `/` login and `**` 404 routes exist). | **FAIL** *(Phase 2)* |

---

## 9. Dependency and Vulnerability Audit

### Versions & Compatibility
- **Runtime compatibility:** Both `backend/package.json` (`>=22.12.0`) and `frontend/package.json` (`^20.19.0 || ^22.12.0 || ^24.0.0`) enforce Node version checks via `.npmrc` (`engine-strict=true`). Verified on Node `v22.17.0` / npm `10.9.2`.
- **Backend locked dependencies (`160` total: `95` prod, `66` dev):** `express 4.22.3`, `mongoose 8.24.12`, `helmet 8.3.0`, `cors 2.8.6`, `cookie-parser 1.4.7`, `express-rate-limit 7.5.1`, `dotenv 16.6.1`, `supertest 7.3.2` (dev), `mongodb-memory-server 10.4.3` (dev).
- **Frontend locked dependencies (`588` total: `9` prod, `580` dev):** `@angular/core`, `@angular/common`, `@angular/compiler`, `@angular/platform-browser`, `@angular/router`, `@angular/cli`, `@angular/build`, `@angular/compiler-cli` all pinned to `21.0.0`; `rxjs 7.8.2`, `zone.js 0.15.1`, `tslib 2.8.1`, `typescript 5.9.2`, `tsx 4.23.12`.

### `npm audit` Findings

#### Backend (`npm audit --json`)
- **Result:** **0 vulnerabilities** (`info: 0`, `low: 0`, `moderate: 0`, `high: 0`, `critical: 0`). **Status: PASS**

#### Frontend (`npm audit --json`)
- **Result:** **30 vulnerabilities** (`critical: 1`, `high: 15`, `moderate: 13`, `low: 1`). **Status: FAIL**

| Package(s) | Severity | Prod or Dev | Advisories / Impact | Reachability in Phase 1 | Safe Remediation |
|---|---|---|---|---|---|
| `@angular/common` (`21.0.0`) | **High** | **Production** (direct) | XSRF token leakage via protocol-relative URLs / URL parsing discrepancy (`GHSA-58c5-g7wp-6w37`, `GHSA-jfgx-762w-99vr`), `HttpTransferCache` cache-key/credential leaks, `formatDate`/`digitsInfo` OOM DoS. | Low in Phase 1 (only relative `/api/...` calls, no SSR/TransferCache, no date/number pipes), **but high priority because `HttpClient` XSRF handling is active**. | Update `frontend/package.json` `@angular/*` pins from `21.0.0` to `~21.2.27` (or `^21.2.27`) and regenerate `package-lock.json` via `npm install`. |
| `@angular/core`, `@angular/compiler`, `@angular/platform-browser` (`21.0.0`) | **High** | **Production** (direct) | i18n XSS, SVG/MathML/namespace sanitization bypasses, two-way binding sanitization bypass, hydration DOM clobbering. | Low in Phase 1 (static templates, no i18n, no SVG/MathML, no SSR hydration, no untrusted HTML bindings). | Upgrade to Angular `21.2.27` alongside `@angular/common`. |
| `@angular/router` (`21.0.0`) | **High** | **Production** (direct) | SSR DoS via numeric URL matrix params / empty-path outlet matching. | Not reachable (SSR is not used; static SPA only). | Upgrade to `21.2.27`. |
| `piscina` (transitive via `@angular/build`) | **Critical** | **Dev** (indirect) | Prototype pollution gadget -> RCE via `ThreadPool.options` (`<=5.3.1`). | Dev/build tooling only; not in browser bundle. | Update `@angular/build` & `@angular/cli` to `21.2.32`. |
| `vite`, `undici`, `@angular/build`, `@angular/cli`, `@angular/compiler-cli`, `@modelcontextprotocol/sdk`, `pacote`, `picomatch`, `tar`, `zod` | **High** | **Dev** | `vite` dev-server `fs.deny` bypass / WebSocket arbitrary file read / `launch-editor` Windows command execution; `undici`, `tar`, `picomatch`, `pacote`, `zod`, MCP SDK advisories. | Not shipped to production bundle; `vite` dev-server issues apply only during local `ng serve`. | Update `@angular/build` and `@angular/cli` to `21.2.32` and `@angular/compiler-cli` to `21.2.27`. |
| `@angular-devkit/*`, `@schematics/angular`, `ajv`, `glob`, `minimatch`, `@sigstore/tuf`, `@tufjs/models`, `ignore-walk`, `npm-packlist`, `sigstore`, `tuf-js` | **Moderate** | **Dev** (indirect) | ReDoS / glob matching / CLI tooling transitive advisories. | Dev/build tooling only; not shipped in production bundle. | Resolved by updating `@angular/cli` / `@angular/build` to `21.2.32` (and refreshing lockfile). |
| `@babel/core` (`<=7.29.0`) | **Low** | **Dev** (indirect) | Arbitrary file read via `sourceMappingURL` comment. | Build tooling only. | Resolved by updating `@angular/build` to `21.2.32`. |

> Do **not** run `npm audit fix --force`. Because `frontend/package.json` uses exact `21.0.0` pins without `^`, `npm audit` suggests `--force` solely because `21.2.x` is outside the exact `21.0.0` range. Updating the `package.json` Angular versions within the same `21.x` major release (`~21.2.27` / `~21.2.32`) and running `npm install` + `npm run build` + `npm run test:logic` is the clean, non-breaking fix.

---

## 10. Automated Test Results

All commands below were executed directly inside `C:\Users\K SAI ROHITH REDDY\Desktop\niyukthi`.

| Suite / Command | Executed | Passed | Failed | Skipped | Status / Observed Output |
|---|---:|---:|---:|---:|---|
| `backend`: `npm test` (`unit`) | 64 | 64 | 0 | 0 | **PASS** (`backoff` 5, `connectionMonitor` 10, `csrf` 17, `env` 9, `httpLayer` 15, `processHandlers` 8) |
| `backend`: `npm test` (`integration`) | 16 | 16 | 0 | 0 | **PASS** (real Express app + `supertest`, fake connector) |
| `backend`: `npm run test:real-mongo` | 2 | 2 | 0 | 0 | **PASS** (real `mongod` via `mongodb-memory-server`) |
| `backend`: `node --test tests/real/realMongoOutage.test.js` | 2 | 2 | 0 | 0 | **PASS** (Test 1: connected `1317 ms`, outage `420 ms`, recovered `653 ms`; Test 2: round 1 `225 ms`, round 2 `323 ms`; total `14841 ms`) |
| `frontend`: `npm run test:logic` | 8 | 8 | 0 | 0 | **PASS** (`tests/health-model.test.ts` via `tsx --test`) |
| `frontend`: `npm run build` | — | — | — | — | **PASS** (exit `0`, `3.832 s`; `main-2YGWGUVP.js` `232.53 kB`, `polyfills-5CFQRCPP.js` `34.59 kB`, `styles-XFQWX6QV.css` `3.85 kB`; output `frontend/dist/frontend`) |
| `backend`: `npm audit --json` | — | — | — | — | **PASS** (`0` vulnerabilities) |
| `frontend`: `npm audit --json` | — | — | — | — | **FAIL** (`30` vulnerabilities: `1` critical, `15` high, `13` moderate, `1` low) |
| Manual live browser checklist (`README` Section 7), `npm run probe` live drills, MongoDB Atlas, Resend email | — | — | — | — | **NOT TESTED** |

---

## 11. Documentation Consistency

Reviewed `README.md`, `docs/PHASE1-TEST-REPORT.md`, and `backend/.env.example`.

| Item | Assessment | Status |
|---|---|---|
| Architecture, endpoints, env vars, security review (`README.md`) | Accurately describes implemented routes (`/api/health`, `/api/health/live`, `/api/health/ready`, `/api/csrf-token`, `/api/auth/login`, `/api/auth/register`), CSRF + `Sec-Fetch-Site` + CORS + `processHandlers`, and Phase 1 exclusions (Section 11). | **PASS** |
| Real MongoDB test count in `README.md` (Section 8) | Says `Expected: PASS real executed=1 passed=1`; `realMongoOutage.test.js` now runs `2` tests (`executed=2 passed=2`). | **PARTIAL** |
| `docs/PHASE1-TEST-REPORT.md` currency | Still lists integration tests (`16`), `test:real-mongo`, `ng build`, and `npm audit` as `NOT RUN`, and leaves Section 5 results table blank. Needs update (or superseding note pointing to this report). | **PARTIAL** |
| Planned vs implemented clarity | Documentation does not falsely claim Phase 2 features (auth, OTP, RBAC, uploads, jobs) as implemented. | **PASS** |

---

## 12. Issues Found and Severity

| ID | Issue | Severity | Status | Impact |
|---|---|---|---|---|
| AUD-01 | Frontend `@angular/*` `21.0.0` exact pins carry 30 `npm audit` vulnerabilities (including High XSRF/XSS/DoS in 5 production packages and 1 Critical in dev `piscina`). | **High** | **FAIL** | Production bundle ships Angular `21.0.0` with known `HttpClient` XSRF URL-parsing and compiler sanitization advisories; dev server (`vite`) has local file-exposure advisories. |
| AUD-02 | Phase 2 security controls not yet present (auth, password hashing, CSPRNG/hashed OTP, Resend email, JWT/refresh rotation, RBAC, route input validation, file upload controls). | **Informational** *(Expected Phase 1 boundary)* | **FAIL** *(Phase 2)* | Intentional for Phase 1; blocks any production deployment until Phase 2 is built and audited. |
| AUD-03 | `CsrfService.hasCookie()` skips `GET /api/csrf-token` whenever any `XSRF-TOKEN=` cookie exists (`frontend/src/app/core/csrf.service.ts`), even if stale/invalid after a secret rotation. | **Low** | **PARTIAL** | A user with an old cookie gets `403 CSRF_INVALID` ("Reload the page") on submit instead of auto-refreshing the CSRF cookie on 403 retry. |
| AUD-04 | `createMongooseConnector` attaches `disconnected` / `error` listeners onto `mongoose.connection` without a teardown helper. | **Low** | **PARTIAL** | Safe in production (single connector instance), but tests reusing the default `mongoose` singleton would accumulate listeners unless using `new mongoose.Mongoose()`. |
| AUD-05 | Stale test status in `docs/PHASE1-TEST-REPORT.md` and `README.md` (`executed=1` vs `2` in `test:real-mongo`; `NOT RUN` statuses; active IDE workspace pointing to `classroom-assistant`). | **Low / Informational** | **PARTIAL** | Can confuse reviewers checking Phase 1 completion evidence. |
| AUD-06 | External integrations unverified: MongoDB Atlas (`mongodb+srv://`), Resend email delivery, production HTTPS reverse proxy + Angular host CSP, and live browser checklist. | **Medium** *(Verification gap)* | **NOT TESTED** | Local `mongod` and unit/integration suites do not prove Atlas DNS/TLS/replica-set failover or live browser rendering/cookies. |

---

## 13. Recommended Corrections

Smallest safe corrections before (or as the first step of) Phase 2:

1. **Upgrade Angular 21.0.0 pins to patched 21.2.x (Priority: High):**
   - In `frontend/package.json`, update `@angular/common`, `@angular/compiler`, `@angular/core`, `@angular/platform-browser`, `@angular/router` to `~21.2.27` and `@angular/build`, `@angular/cli`, `@angular/compiler-cli` to `~21.2.32` (or latest `21.2.x` patch).
   - Run `npm install` (never `npm audit fix --force`), `npm audit`, `npm run test:logic`, and `npm run build` to verify 0 high/critical production advisories and clean build.
2. **Refresh stale test documentation (Priority: Low):**
   - Update `README.md` Section 8 expected output to `executed=2 passed=2` and populate or reference this report from `docs/PHASE1-TEST-REPORT.md`.
3. **Optional CSRF cookie recovery on 403 (Priority: Low):**
   - In Phase 2 `AuthApiService`, on `403 CSRF_INVALID`, optionally clear/refresh via `GET /api/csrf-token` (forcing fetch regardless of stale cookie) or document reload behavior.
4. **Verify unexecuted manual checks (Priority: Medium):**
   - Open `C:\Users\K SAI ROHITH REDDY\Desktop\niyukthi` directly as the active workspace, run `README` Section 7 browser checklist against `ng serve` + backend, and test MongoDB Atlas connection/failover before production.

---

## 14. Production Readiness Assessment

- **Phase 1 Foundation Readiness:** **Strong** for local/dev foundation and resilience testing. Startup non-blocking behavior, `ConnectionMonitor`, backoff, `requireDb` 503 enforcement, CSRF/Origin/CORS/Helmet, and process error handling are verified and well-tested.
- **Production Deployment Readiness:** **NOT READY FOR PRODUCTION** (expected for Phase 1):
  - No user authentication, password/OTP security, email delivery, RBAC, business routes, or file-upload security exist yet.
  - Frontend ships Angular `21.0.0` with known CVEs until bumped to `21.2.x`.
  - **Explicitly Unverified in This Environment:** MongoDB Atlas (`mongodb+srv://`) connectivity & replica-set step-down, real email delivery (Resend), production HTTPS reverse proxy (`TRUST_PROXY`, `COOKIE_SECURE=true`, Angular static CSP), and live browser execution of `README` Section 7.

---

## 15. Phase 1 Completion Recommendation

### Decision: **READY FOR PHASE 2 WITH CONDITIONS**

**Objective Justification:**
1. All core Phase 1 architectural and reliability goals are **verified and passing**: `64/64` backend unit tests, `16/16` Express integration tests, `2/2` real `mongod` outage/recovery tests, `8/8` frontend logic tests, clean Angular production build, and `0` backend dependency vulnerabilities.
2. The prior `realMongoOutage.test.js` failure was confirmed to be a deterministic test-harness port-reuse issue (`mongodb-memory-server` `PORTS_CACHE` / `portGeneration`), and both the fixed-port restart and 2-round outage/backoff regression test now pass reliably.
3. No Phase 2 code or fake/mock auth has been introduced.

**Conditions before / at the start of Phase 2:**
1. Bump `frontend/package.json` `@angular/*` dependencies from `21.0.0` to patched `21.2.x` releases and re-verify `npm audit`, `npm run test:logic`, and `npm run build`.
2. Update `README.md` (Section 8 count) / `docs/PHASE1-TEST-REPORT.md` to match the verified test suite.
3. Ensure Phase 2 implements full backend security controls (bcrypt/argon2 password hashing, CSPRNG + hashed single-use OTP with expiry/attempt limits/cooldown, real Resend delivery, JWT + rotating HttpOnly refresh tokens, session-bound CSRF rotation, strict per-route rate limiting, schema validation + body sanitization, RBAC, and private/magic-byte-validated file uploads) plus Atlas and browser verification.
