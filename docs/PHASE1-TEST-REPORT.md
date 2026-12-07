# Phase 1 Test Report

Status legend: **EXECUTED-PASS** (I ran it, it passed) | **NOT RUN** (written, but I could not run it
in my sandbox: you must) | **SKIPPED is never counted as a pass anywhere in this project.**

Environment that produced the EXECUTED results: Node 22.23.5, no npm registry access (no Express,
Mongoose, supertest, Angular), no MongoDB server, no browser.

---

## 1. Unit tests (no database, no network, no Express)

Run with `cd backend && npm run test:unit` and `cd frontend && npm run test:logic`.

| Suite | Tests | Status | Covers |
|---|---:|---|---|
| backoff | 5 | EXECUTED-PASS | delay bounds, doubling, cap, jitter, edge inputs |
| connectionMonitor | 10 | EXECUTED-PASS | **initial failure -> recovery**; **drop after good start -> recovery**; repeated outages; ping-detected hang; duplicate/stale events; `stop()` safety; no leakage of addresses |
| httpLayer (requireDb, health, error handler, redaction) | 15 | EXECUTED-PASS | 503 + `Retry-After`; passthrough when up; health/ready payloads; connectivity errors -> 503 not 500; 500s leak nothing; credential redaction |
| csrf (token, middleware, origin guard, cookie policy) | 17 | EXECUTED-PASS | signing, forgery, mismatch, bad/`null`/look-alike Origin, `Sec-Fetch-Site`, cookie flags |
| env (configuration) | 9 | EXECUTED-PASS | validation, production rules, secrets never echoed |
| processHandlers + asyncHandler | 8 | EXECUTED-PASS | unexpected rejection is logged **and** fatal; DB-outage rejection tolerated but logged; flood escalation; async errors forwarded |
| **Backend unit total** | **64** | **EXECUTED-PASS** (64 passed, 0 failed, 0 skipped) | |
| frontend `health-model` (status logic) | 8 | EXECUTED-PASS | health response -> UI state; malformed responses never "healthy"; auth not attempted while down |

Additional static checks, EXECUTED-PASS: `tsc --strict` (with the project's own `tsconfig.json`
options) on the framework-free frontend module; `node --check` on every backend file; all JSON config files parse.

**Mutation check (EXECUTED).** I deliberately broke 10 behaviours in scratch copies (claiming "connected"
early, ignoring stale events, no backoff growth, a late connect after `stop()`, unchecked CSRF signature,
`requireDb` never blocking, removed `Sec-Fetch-Site` check, non-fatal unexpected rejections, intolerant
DB-outage rejections, disabled origin guard). **All 10 were detected** by failing tests.

## 2. Integration tests (real Express app + supertest, fake database connector)

`cd backend && npm run test:integration`

| Suite | Tests | Status |
|---|---:|---|
| `tests/integration/http.test.js` | 16 | **NOT RUN here** (Express/supertest cannot be installed in my sandbox) |

Tests: health reachable while DB down; readiness 503/200; CSRF endpoint works while DB down with a
Strict, JS-readable cookie; login 503 + `Retry-After` while DB down; register 503; CSRF enforced while DB
down; login 501 while DB up; full up -> outage -> recovery cycle over HTTP; security headers; generic
errors (400/404); 413 body limit; disallowed Origin blocked; CORS exact-origin echo with credentials and
no wildcard; CORS preflight allow/deny; cross-site `Sec-Fetch-Site` refused with a valid token; forged
token pair refused.

**How the "skipped is not a pass" guarantee works.** `scripts/run-tests.js` counts any skipped/todo test
or empty suite as a failure. The integration file no longer skips: if Express/supertest is missing it
registers one test that **fails** with `Cannot load Express/supertest`.
*EXECUTED here to prove it:* running the integration suite without dependencies printed
`FAIL integration executed=1 passed=0 failed=1 skipped=0` and exited with code 1.

Expected after `npm install`: `PASS  integration  executed=16  passed=16  failed=0  skipped=0  todo=0`.

## 3. Real MongoDB tests

| Item | Status |
|---|---|
| `npm run test:real-mongo` (real `mongod` start/stop with the real Mongoose adapter: initial failure, start, outage, restart, recovery) | **NOT RUN here** (no MongoDB binary, no network) |
| Manual drills 1 and 2 in README section 6 (with `npm run probe`) | **NOT RUN here** (no MongoDB) |

**Closest thing I could run (clearly NOT a real-MongoDB test):** I served the *real* handlers, CSRF
middleware, `requireDb` and connection monitor over a real HTTP socket using a stand-in for Express and a
fake database that I switched on and off, with real timers. I drove the probe script through: initial
failure -> database up -> outage -> database up. Observed (EXECUTED):

* backoff delays of 513, 1145, 2936, 7199 ms across failed startup attempts (growing, jittered);
* `/api/health`: `degraded` -> `ok` -> `degraded` -> `ok`; `/api/health/ready`: 503 / 200 / 503 / 200;
* login: `503 DATABASE_UNAVAILABLE` (+`Retry-After`) while down, `501 NOT_IMPLEMENTED` while up, never a success;
* logs showed the transitions `connecting`/`disconnected`/`connected`, `MongoDB connection lost; will
  reconnect`, `MongoDB connection recovered`, with no credentials.

What this does **not** show: how quickly the real MongoDB driver reports a dropped server, the real
error text/code the driver produces, or Mongoose's reconnection behaviour.

## 4. Frontend build and browser tests

| Item | Status |
|---|---|
| `npm run build` (Angular production build, AOT, strict templates) | **NOT RUN** |
| Angular templates, services, routing | **NOT RUN** (only the framework-free status logic is tested, section 1) |
| Browser checklist, README section 7 (login page, banner, automatic recovery, accessibility, cookies) | **NOT RUN** |

## 5. Results for you to fill in

| Step | Command / action | Your result (paste output) |
|---|---|---|
| A | `cd backend && npm test` | |
| B1 | `cd frontend && npm run test:logic` | |
| B2 | `cd frontend && npm run build` | |
| C1 | Drill 1 (probe + backend log) | |
| C2 | Drill 2 (probe + backend log) | |
| D | Browser checklist steps 1-11 (screenshots of 1, 3, 5) | |
| E | `cd backend && npm run test:real-mongo` (timing lines) | |

## 6. Known limitations

* Library versions are pinned or ranged from my knowledge of the registry, unverified. A failed install is
  a possible, easily fixed outcome (README section 10).
* The Angular code has not been compiled by me; a template or typing error is possible.
* Real-driver timing is untested; expectations in the README (about 5 s detection, 10 s ping backstop) are estimates.
* `npm audit` has not been run.
* Security residual risks are listed in README section 9.
