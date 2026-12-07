# NIYUKTHI Frontend Dependency Remediation Report

**Date:** 2026-12-06  
**Status:** Complete for approved Angular updates; development dependency audit findings remain  
**Scope:** Frontend dependencies only. No backend or Angular application source was changed.

## Executive summary

The eight approved Angular dependencies were updated to the requested versions. A new lockfile was generated through normal npm resolution after preserving the original lockfile and isolating the old installed dependency tree. `npm ci`, `npm ls --all`, all eight logic tests, and the Angular production build completed successfully.

The fresh full audit reports **11 vulnerabilities (0 critical, 1 high, 10 moderate)**. The production-only audit reports **0 vulnerabilities**; all 11 findings are in the development dependency tree. These findings remain unresolved, so this remediation does not claim that the frontend dependency audit is clean.

## Direct Angular package changes

| Package | Previous | Updated |
|---|---:|---:|
| `@angular/common` | `21.0.0` | `21.2.27` |
| `@angular/compiler` | `21.0.0` | `21.2.27` |
| `@angular/core` | `21.0.0` | `21.2.27` |
| `@angular/platform-browser` | `21.0.0` | `21.2.27` |
| `@angular/router` | `21.0.0` | `21.2.27` |
| `@angular/compiler-cli` | `21.0.0` | `21.2.27` |
| `@angular/cli` | `21.0.0` | `21.2.32` |
| `@angular/build` | `21.0.0` | `21.2.32` |

Only these eight direct version declarations changed in `frontend/package.json`. Other dependency declarations, scripts, and the Node.js engine range were preserved. The generated `package-lock.json` contains the same eight resolved versions and matching framework peer requirements. TypeScript remains `5.9.2`; the Node.js engine constraint remains `^20.19.0 || ^22.12.0 || ^24.0.0`.

## Backups and lockfile generation

The earlier backup directory was preserved:

- `frontend/.dependency-remediation-backup-20261206-1053/`

New timestamped backups and command evidence are in:

- `frontend/.dependency-remediation-backup-20261206-1106/package.json.before`
- `frontend/.dependency-remediation-backup-20261206-1106/package-lock.json.before`
- `frontend/.dependency-remediation-backup-20261206-1106/package-lock.json.pre-regeneration`
- `frontend/.dependency-remediation-backup-20261206-1106/package-lock.json.pre-hidden-lock-retry`
- `frontend/.dependency-remediation-backup-20261206-1106/node_modules.package-lock.json.before`
- `frontend/.dependency-remediation-backup-20261206-1106/backup-verification.txt`
- `frontend/.dependency-remediation-backup-20261206-1106/logs/`

The previous installed dependency tree was preserved outside the project at:

`C:\Users\K SAI ROHITH REDDY\AppData\Local\Temp\niyukthi-frontend-node_modules-before-20261206-1106`

The old root lockfile and installed Angular 21.0.0 tree each caused the old peer chain to reappear during earlier attempts. After moving the original root lockfile and the existing `node_modules` directory to the verified backup locations, the following normal npm command succeeded with exit code 0:

`npm install --package-lock-only`

No `--force`, `--legacy-peer-deps`, overrides, or `npm audit fix` commands were used. The generated lockfile was checked before installation; all eight versions matched, and Angular framework peer requirements were consistent. The generated lock verification is preserved at `frontend/.dependency-remediation-backup-20261206-1106/logs/lock-verification.json`.

## Installation and dependency-tree verification

| Command | Result |
|---|---|
| `npm install --package-lock-only` (clean dependency tree) | Passed, exit code 0 |
| `npm ci` | Passed, exit code 0; added 406 packages |
| `npm ls --all` | Passed, exit code 0 |

`npm ls --all` showed no invalid, extraneous, or required-missing dependencies. It listed unmet optional peers and platform-specific optional packages (including optional Angular integrations); these did not produce dependency-tree errors.

## Audit findings

| Audit | Critical | High | Moderate | Low | Total | Exit code |
|---|---:|---:|---:|---:|---:|---:|
| `npm audit --json` | 0 | 1 | 10 | 0 | 11 | 1 (findings present) |
| `npm audit --omit=dev --json` | 0 | 0 | 0 | 0 | 0 | 0 |

All findings are in development dependencies. `@angular/cli` is the one directly vulnerable development dependency; the remaining entries are transitive development dependencies.

| Package | Installed version | Severity | Dependency type |
|---|---:|---|---|
| `@angular/cli` | `21.2.32` | Moderate | Direct dev dependency |
| `@sigstore/tuf` | `4.0.2` | Moderate | Transitive dev dependency |
| `@tufjs/models` | `4.1.0` | Moderate | Transitive dev dependency |
| `glob` | `13.0.7` | Moderate | Transitive dev dependency |
| `ignore-walk` | `8.0.0` | Moderate | Transitive dev dependency |
| `minimatch` | `10.2.6` | Moderate | Transitive dev dependency |
| `npm-packlist` | `10.0.4` | Moderate | Transitive dev dependency |
| `pacote` | `21.5.1` | Moderate | Transitive dev dependency |
| `sigstore` | `4.1.1` | Moderate | Transitive dev dependency |
| `tar` | `7.5.24` | High | Transitive dev dependency |
| `tuf-js` | `4.1.0` | Moderate | Transitive dev dependency |

The full audit suggests an `@angular/cli` version 18.2.21 as a major-version fix candidate. It was not applied because it would leave the approved Angular 21 target and is outside this task's approved changes. No further remediation of transitive findings was attempted.

The previous recorded audit baseline was 30 findings (1 critical, 15 high, 13 moderate, 1 low). The current production-only audit is clean, but the development findings above remain and need a separate, compatibility-reviewed remediation.

Full audit JSON and exit codes are preserved at:

- `frontend/.dependency-remediation-backup-20261206-1106/logs/npm-audit-all.json`
- `frontend/.dependency-remediation-backup-20261206-1106/logs/npm-audit-production.json`

## Functional verification

| Command | Result |
|---|---|
| `npm run test:logic` | Passed: 8 tests, 8 passed, 0 failed |
| `npm run build` | Passed: Angular production build completed |
| Browser testing | Not performed |

The test and build logs are in `frontend/.dependency-remediation-backup-20261206-1106/logs/`. The build emitted output under `frontend/dist/frontend`.

## Files and scope

Intentionally changed:

- `frontend/package.json`
- `frontend/package-lock.json`
- `docs/DEPENDENCY_REMEDIATION_REPORT.md`

`npm ci` recreated `frontend/node_modules`; the old installed tree remains preserved outside the project. The production build generated `frontend/dist/frontend`. No backend files, Angular application source, authentication behavior, routes, or API contracts were modified.

Git status could not be used because the workspace is not a Git repository.

## Remaining risks

- Eleven development dependency findings remain, including the high-severity `tar` finding and the moderate `@angular/cli` finding.
- The production-only audit reported zero findings, but this is not a substitute for reviewing the remaining development toolchain risks.
- Browser behavior was not tested; only the logic tests and production compilation were verified.
- No authentication or recruitment features were implemented.
