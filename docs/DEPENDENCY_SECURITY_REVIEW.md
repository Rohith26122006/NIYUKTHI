# NIYUKTHI Dependency Security Review

**Review date:** 2026-12-06  
**Scope:** Read-only dependency audit of the backend and frontend manifests and lockfiles.  
**Runtime used for the audit:** Node.js `v22.17.0`, npm `10.9.2`.

## Executive summary

| Package area | Audit result | Finding |
|---|---:|---|
| Backend | 0 vulnerabilities | No vulnerable package entries reported by `npm audit --json`. |
| Frontend | 30 vulnerable package entries | 1 critical, 15 high, 13 moderate, and 1 low. The five Angular framework packages declared as production dependencies are all reported high severity; all other vulnerable entries are development-only according to the lockfile. |

The frontend's most important issue is that Angular `21.0.0` is pinned across the application. This affects production-declared Angular packages, including the `HttpClient`/XSRF path. The audit reports compatible Angular 21 remediation targets: framework/compiler packages at `21.2.27`, and Angular CLI/build at `21.2.32`. These versions were confirmed as published; Angular's official compatibility table supports Angular 21 with Node `^22.12.0`. No package or lockfile changes were made as part of this review.

The critical `piscina` finding and the other non-Angular findings are all development-toolchain dependencies in this lockfile. That limits production-bundle exposure, but does not make them safe to ignore: they affect local development, builds, and CI dependency processing. Prefer upgrading the Angular CLI/build parents and verifying the resulting dependency tree over adding speculative overrides.

## Method and limitations

- Ran `npm audit --json` from both `backend/` and `frontend/`. Backend exited successfully with zero findings; frontend returned exit code `1`, as expected when npm reports vulnerabilities.
- Read installed versions and development/optional flags from each package's lockfile and direct dependency status from npm's audit output.
- Checked current patch candidates through read-only npm registry metadata queries. A listed candidate is not an implemented or tested remediation.
- Did not install, remove, update, or downgrade packages; did not run `npm audit fix`; did not modify either manifest or lockfile.
- “Application-code use” below distinguishes imports/framework use from toolchain inclusion. It does not claim that a vulnerability is exploitable in NIYUKTHI. The Angular source uses Angular core, HTTP, platform-browser, and router APIs; the targeted source scan found no `innerHTML`, `bypassSecurityTrust`, `DomSanitizer`, or `HttpTransferCache` usage.

## Backend vulnerability table

`npm audit --json` reported **zero** vulnerable packages in the backend dependency tree:

| Severity | Package | Installed version | Patched version | Dependency type | Application-code use |
|---|---|---:|---|---|---|
| — | No findings | — | — | Production and development trees audited | No vulnerable backend dependency was reported. |

This is the result at review time for the current backend lockfile, not a guarantee about future advisories or runtime/deployment configuration.

## Frontend vulnerability table

“Direct” means declared directly in `frontend/package.json`; “transitive” means brought in by another dependency. `prod`/`dev` reflects the lockfile dependency classification. “Parent fix” means npm's audit metadata names the updated Angular parent; the exact child version must be confirmed from the regenerated lockfile after an approved update.

| Vulnerable package (installed) | Severity | Directness / tier | Application-code use and exposure | Patched version / safest reported route |
|---|---|---|---|---|
| `@angular-devkit/architect` (`0.2100.0`) | Moderate | Transitive / dev | Angular build infrastructure; not imported by application source. | Update `@angular/build` to `21.2.32`; corresponding `@angular-devkit/architect` `0.2102.32` is published. |
| `@angular-devkit/core` (`21.0.0`) | Moderate | Transitive / dev | Angular CLI/build infrastructure; not imported by application source. | Update Angular CLI/build to `21.2.32`; corresponding devkit `21.2.32` is published. |
| `@angular-devkit/schematics` (`21.0.0`) | Moderate | Transitive / dev | CLI schematic infrastructure only. | npm reports a fix path; align Angular CLI/devkit to `21.2.32` and confirm the resolved child version in the lockfile. |
| `@angular/build` (`21.0.0`) | High | Direct / dev | Used by Angular's build pipeline; not shipped as application runtime code. | `21.2.32` (npm audit target). |
| `@angular/cli` (`21.0.0`) | High | Direct / dev | Used by `ng build` and `ng serve`; local development-server exposure applies while serving. | `21.2.32` (npm audit target). |
| `@angular/common` (`21.0.0`) | High | Direct / prod | Used by `HttpClient`; the app configures Angular XSRF support. Audit includes XSRF URL-parsing/leakage and other HTTP transfer-cache/DoS advisories. | `21.2.27` (patched Angular 21 target). |
| `@angular/compiler` (`21.0.0`) | High | Direct / prod | No direct source import; part of Angular's template/compiler ecosystem. Audit includes template/i18n/SVG/namespace sanitization XSS advisories. | `21.2.27` (patched Angular 21 target). |
| `@angular/compiler-cli` (`21.0.0`) | High | Direct / dev | Angular compile/build tooling only. | `21.2.27` (npm audit target). |
| `@angular/core` (`21.0.0`) | High | Direct / prod | Used for components, dependency injection, and signals. Audit includes template/sanitization XSS and hydration-related advisories. | `21.2.27` (patched Angular 21 target). |
| `@angular/platform-browser` (`21.0.0`) | High | Direct / prod | Used to bootstrap the Angular application in `src/main.ts`. | `21.2.27` (npm audit target). |
| `@angular/router` (`21.0.0`) | High | Direct / prod | Used for the app's sign-in and not-found routes. Audit includes SSR-specific DoS findings; this project does not configure SSR. | `21.2.27` (patched Angular 21 target). |
| `@babel/core` (`7.28.4`) | Low | Transitive / dev | Build-tool dependency; not imported by application source. | Audit reports the `@angular/build@21.2.32` parent fix; advisory affects `<=7.29.0`, so confirm the new resolved Babel version. |
| `@modelcontextprotocol/sdk` (`1.20.1`) | High | Transitive / dev | CLI/tooling dependency; not imported by application source. Audit lists multiple MCP SDK issues, including memory exhaustion, redirect credential forwarding, and authentication/control issues. | Vulnerable ranges include versions below `1.32.0`; `1.32.0+` is the minimum advisory-based target. Prefer the audit-reported `@angular/cli@21.2.32` parent update and verify the resolved SDK. |
| `@schematics/angular` (`21.0.0`) | Moderate | Transitive / dev | Angular CLI schematic tooling only. | npm reports a fix path; update Angular CLI/devkit to `21.2.32` and confirm the resolved child version. |
| `@sigstore/tuf` (`4.0.2`) | Moderate | Transitive / dev | Package-signing/CLI tooling chain; not imported by application source. | Audit reports an `@angular/cli@21.2.32` parent fix; confirm the new resolved tree. |
| `@tufjs/models` (`4.1.0`) | Moderate | Transitive / dev | Package-verification/CLI tooling chain; not imported by application source. | Audit reports an `@angular/cli@21.2.32` parent fix; confirm the new resolved tree. |
| `ajv` (`8.17.1`) | Moderate | Transitive / dev | Schema validation in build/CLI tooling; not used by application source. | Advisory range is `<8.18.0`; `8.18.0+` is the advisory-based target. Audit reports the `@angular/build@21.2.32` parent fix. |
| `glob` (`13.0.7`) | Moderate | Transitive / dev | File matching in toolchain; not used by application source. | Audit reports a fix path but not a child version. Advisories affect `13.0.5` through `14.0.5`; `14.0.6+` is outside those ranges and published. Prefer parent update over a `glob` override. |
| `ignore-walk` (`8.0.0`) | Moderate | Transitive / dev | File-walking used by packaging tools; not used by application source. | Audit reports the `@angular/cli@21.2.32` parent fix; verify the resolved `ignore-walk`/`minimatch` tree. |
| `minimatch` (`10.2.6`) | Moderate | Transitive / dev | Pattern matching in tooling; not used by application source. | Advisories affect versions through `11.0.7`; `11.0.8+` is published and outside those ranges. Prefer Angular parent updates and verify compatibility before any override. |
| `npm-packlist` (`10.0.4`) | Moderate | Transitive / dev | Package-file selection for tooling; not used by application source. | Audit reports the `@angular/cli@21.2.32` parent fix; verify its resolved `ignore-walk` dependency. |
| `pacote` (`21.0.3`) | High | Transitive / dev | Package retrieval in CLI tooling; not imported by application source. | One advisory affects versions below `21.5.1`; audit reports the `@angular/cli@21.2.32` parent fix. Confirm the resolved `pacote` version. |
| `picomatch` (`4.0.3`) | High | Transitive / dev | Glob matching in CLI/build tooling; not used by application source. | Advisories affect `<4.0.4`; `4.0.4+` is published. Audit reports the `@angular/build@21.2.32` parent fix. |
| `piscina` (`5.1.3`) | **Critical** | Transitive / dev | Worker-pool dependency in the build toolchain; not imported by application source. Advisories describe prototype-pollution gadgets that can lead to RCE if vulnerable worker options are attacker-controlled. No such input path was identified in NIYUKTHI source, but this remains a critical toolchain finding. | Advisories require `5.3.2+`; that version is published. npm reports the `@angular/build@21.2.32` parent fix. Verify the resulting worker-pool version. |
| `sigstore` (`4.1.1`) | Moderate | Transitive / dev | Package-signing/CLI tooling chain; not imported by application source. | Audit reports the `@angular/cli@21.2.32` parent fix; confirm the resolved version. |
| `tar` (`7.5.24`) | High | Transitive / dev | Archive handling in package/build tooling; not imported by application source. Advisories include extraction-path/symlink containment and denial-of-service issues. | The reported affected ranges include `<8.0.2`; `8.0.2+` is published. This is a major-version boundary from installed 7.x, so prefer a supported parent update and test the toolchain rather than forcing an override. |
| `tuf-js` (`4.1.0`) | Moderate | Transitive / dev | Package-verification/CLI tooling chain; not imported by application source. | Audit reports the `@angular/cli@21.2.32` parent fix; confirm the resolved dependency tree. |
| `undici` (`7.16.0`) | High | Transitive / dev | HTTP client in build tooling; not imported by application source. Audit lists multiple HTTP, cache, cookie, WebSocket, and denial-of-service advisories. | The reported ranges extend through `<7.30.1`; `7.30.1+` is published. npm reports the `@angular/build@21.2.32` parent fix. |
| `vite` (`7.2.2`) | High | Transitive / dev | Used within Angular's development/build toolchain, not in the production application bundle. Dev-server findings matter while `ng serve` is exposed to untrusted clients. | Reported advisories affect Vite through `7.3.6`; `7.3.7+` is published. Audit reports the `@angular/build@21.2.32` parent fix. |
| `zod` (`3.25.76`) | High | Transitive / dev | CLI validation dependency; not imported by application source. | The advisory range is `<4.6.6`; `4.6.6+` is the advisory-based target and crosses from Zod 3 to 4. npm reports the `@angular/cli@21.2.32` parent fix; do not add a major-version override without compatibility testing. |

### Critical and high-severity findings

1. **Critical — `piscina@5.1.3` (development dependency).** The advisories report prototype-pollution gadgets that can lead to remote code execution through worker-pool options. It is not imported by application code, but builds and CI process this dependency. The audit's parent-level fix is `@angular/build@21.2.32`; the advisory-based `piscina` threshold is `5.3.2`.
2. **High — production-declared Angular packages.** `@angular/common`, `@angular/compiler`, `@angular/core`, `@angular/platform-browser`, and `@angular/router` are all installed at `21.0.0`. The findings include XSRF handling, XSS/sanitization, transfer-cache, and SSR issues. Some reported attack paths (SSR and transfer cache) are not configured in the inspected app, but `HttpClient` and Angular runtime packages are actively used. Treat the affected direct dependencies as an upgrade priority rather than relying on current low reachability.
3. **High — Angular CLI/build toolchain.** Direct dev dependencies `@angular/cli` and `@angular/build` are `21.0.0`; affected transitive tooling includes `vite`, `undici`, `pacote`, `picomatch`, `tar`, MCP SDK, and `zod`. These are not shipped as app code, but can affect development-server exposure, builds, dependency processing, and CI.

## Node.js 22 and Angular 21 compatibility

- The audited environment is Node `22.17.0`; the backend requires Node `>=22.12.0`, and the frontend manifest allows `^22.12.0`.
- Angular's [official version compatibility table](https://angular.dev/reference/versions) lists Angular `21.x` for Node `^20.19.0 || ^22.12.0 || ^24.0.0`, TypeScript `>=5.9.0 <6.0.0`, and RxJS `^6.5.3 || ^7.4.0`. The project has TypeScript `5.9.2` and RxJS `7.8.2`, so these fit the documented range.
- The published Angular 21.2.27 framework/compiler and 21.2.32 CLI/build candidates have Node engine ranges including `^22.12.0`. No Node 22 compatibility blocker was found for this same-major remediation.
- Node 22 versions below `22.12.0` are outside the Angular 21 support range and below the backend's declared minimum. Keep the existing Node floor.

## Recommended safe upgrade sequence

This is a recommendation only; no upgrades were made during this review.

1. Preserve the current lockfiles and make the update in a reviewed branch after approval.
2. Align the Angular framework and compiler group together at a patched Angular 21 release. The audit-reported candidate is `21.2.27` for `@angular/common`, `@angular/compiler`, `@angular/core`, `@angular/platform-browser`, `@angular/router`, and `@angular/compiler-cli`.
3. Update Angular's build tooling as a compatible group: `@angular/build` and `@angular/cli` to `21.2.32`, and let their matching Angular devkit/schematics dependencies resolve together. Avoid mixing arbitrary Angular patch/minor versions.
4. Regenerate the frontend lockfile through the package manager only after the manifest changes are approved. Do not use `npm audit fix` as a substitute for reviewing the direct Angular version alignment.
5. Re-run the audit and inspect `npm ls --all` for every vulnerable package. In particular, verify that `piscina`, `tar`, `glob`, `minimatch`, `undici`, `vite`, and `zod` resolve outside the reported affected ranges. If a parent update leaves one vulnerable, investigate that dependency chain before considering a narrowly scoped override.
6. Do not change backend dependencies based on this audit alone; the backend currently reports zero vulnerabilities. Re-run its audit after any future dependency changes.
7. If a same-major Angular update does not clear all findings, compare npm's fresh advisory ranges and parent constraints before deciding whether a transitive major bump is safe. Avoid broad overrides that could break Angular CLI internals.

## Potential breaking changes and verification

The Angular framework update is within major version 21, but the `21.0` to `21.2` minor update may include deprecations, changed compiler/build behavior, or CLI option changes. The CLI/build patch changes can also update Vite and other toolchain internals. Several audit-based transitive candidates cross major boundaries (`tar` 7 to 8, `glob` 13 to 14, `minimatch` 10 to 11, and Zod 3 to 4); do not force these individually unless the updated parent graph and tests support them.

After an approved dependency change, run:

```powershell
# From backend\
npm audit --json
npm test
npm run test:real-mongo

# From frontend\
npm audit --json
npm audit --omit=dev --json
npm ls --all
npm run test:logic
npm run build
```

Confirm zero high/critical findings (and review any remaining lower-severity findings), check the actual installed versions with `npm ls`, and require the existing backend tests, frontend logic tests, and Angular production build to pass. The production-only audit is supplementary; it does not replace the full audit because development dependencies affect developer machines and CI.

## Evidence references

- [Backend package manifest](../backend/package.json) and [backend lockfile](../backend/package-lock.json)
- [Frontend package manifest](../frontend/package.json) and [frontend lockfile](../frontend/package-lock.json)
- Angular HTTP/XSRF setup: [app.config.ts](../frontend/src/app/app.config.ts), [csrf.service.ts](../frontend/src/app/core/csrf.service.ts), and [auth-api.service.ts](../frontend/src/app/core/auth-api.service.ts)
- Angular application bootstrap and routing: [main.ts](../frontend/src/main.ts) and [app.routes.ts](../frontend/src/app/app.routes.ts)
- [Angular version compatibility](https://angular.dev/reference/versions)
- Key critical `piscina` advisories: [GHSA-x9g3-xrwr-cwfg](https://github.com/advisories/GHSA-x9g3-xrwr-cwfg) and [GHSA-67c8-pqhq-4rmx](https://github.com/advisories/GHSA-67c8-pqhq-4rmx)
