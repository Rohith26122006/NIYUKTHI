# NIYUKTHI Remaining Dependency Security Assessment

**Assessment date:** 2026-12-06  
**Scope:** Read-only review of the 11 findings in the post-remediation frontend audit.  
**Dependency changes:** None. The current manifest, lockfile, and installed tree were not modified.

## Executive summary

The saved post-remediation `npm audit --json` identifies 11 findings: **1 high and 10 moderate**. The production-only audit (`npm audit --omit=dev --json`) reports zero. All 11 are in the development dependency tree and descend from the direct development dependency `@angular/cli@21.2.32`; none is imported by frontend application source.

“Development-only” means these packages are not installed as production dependencies and are not part of the browser runtime according to the current dependency tree. It does **not** make them harmless: they execute in local development and CI build/package workflows. The high `tar` issue is the top priority because archive-processing defects can affect the build/install environment.

No finding has an ordinary safe update within the current parent package ranges. Fixed releases exist for several leaf packages, but their current parents pin or constrain older major lines. The Angular 21 CLI line currently ends at `21.2.32` in the registry metadata checked. The audit's proposed `@angular/cli@18.2.21` fix is a major downgrade and is not recommended. Angular CLI/build 22.3.0 metadata requires the Angular 22 toolchain and TypeScript `>=6.0 <6.1`, so moving there would be a coordinated Angular major upgrade, not a routine security patch.

## Evidence and method

- Read the post-remediation audit snapshots: [`npm-audit-all.json`](../frontend/.dependency-remediation-backup-20261206-1106/logs/npm-audit-all.json) and [`npm-audit-production.json`](../frontend/.dependency-remediation-backup-20261206-1106/logs/npm-audit-production.json).
- Used read-only `npm explain` for each finding to confirm installed versions and parent chains.
- Checked current published versions and dependency ranges with read-only `npm view` queries on 2026-12-06. These registry observations identify candidate fixes; they do not prove that a new tree has been resolved or tested.
- Searched `frontend/src` for imports/references to the affected tooling packages; no matches were found.

Counts are 0 critical, 1 high, 10 moderate, 0 low in the full audit, and zero findings in the production-only audit.

## Dependency-chain overview

All findings ultimately descend from the root development dependency `@angular/cli@21.2.32`.

```text
@angular/cli@21.2.32
└─ pacote@21.5.1
   ├─ npm-packlist@10.0.4
   │  └─ ignore-walk@8.0.0
   │     └─ minimatch@10.2.6
   ├─ sigstore@4.1.1
   │  └─ @sigstore/tuf@4.0.2
   │     └─ tuf-js@4.1.0
   │        └─ @tufjs/models@4.1.0
   │           └─ minimatch@10.2.6
   ├─ @npmcli/package-json@7.0.5 -> glob@13.0.7 -> minimatch@10.2.6
   ├─ cacache@20.0.4 -> glob@13.0.7 -> minimatch@10.2.6
   ├─ tar@7.5.24
   └─ @npmcli/run-script@10.0.4 -> node-gyp@12.4.0 -> tar@7.5.24
```

`glob` has both the package-json and cache branches. `minimatch` is shared by the `glob`, `ignore-walk`, and TUF-model branches. This is why several audit entries are propagated findings rather than separate direct application dependencies.

## Finding-by-finding assessment

### 1. `@angular/cli@21.2.32` — Moderate

- **Dependency:** Direct `devDependency`.
- **Parent chain:** Root project -> `@angular/cli@21.2.32` -> `pacote@21.5.1` -> vulnerable descendants (`npm-packlist`/`ignore-walk`/`minimatch` and `sigstore`/TUF).
- **Audit range and advisory:** npm reports `19.0.0-next.0` through `22.1.0-rc.0`, via `pacote`; this is an inherited toolchain finding, not a separate CLI advisory in the saved audit.
- **Patch candidate:** The affected range ends before stable CLI `22.1.0`; registry metadata checked showed CLI `22.3.0` available. The latest Angular 21 CLI observed was `21.2.32`, the installed version. npm's `fixAvailable` suggestion of CLI `18.2.21` is a major downgrade.
- **Use and impact:** Development/build CLI only; no frontend runtime use. A newer CLI can change schematics, builders, and build behavior. CLI 22 belongs with Angular 22; the matching Angular build 22.3.0 peer metadata requires Angular `^22` and TypeScript `>=6.0 <6.1`.
- **Ordinary compatible update:** None observed on the Angular 21 CLI line.
- **Classification:** **Requires coordinated toolchain update.**

### 2. `@sigstore/tuf@4.0.2` — Moderate

- **Dependency:** Transitive development dependency.
- **Parent chain:** `@angular/cli@21.2.32` -> `pacote@21.5.1` -> `sigstore@4.1.1` -> `@sigstore/tuf@4.0.2` -> `tuf-js@4.1.0` -> `@tufjs/models@4.1.0` -> `minimatch@10.2.6`.
- **Audit range and advisory:** `<=4.0.2`; inherited through the TUF/minimatch chain. The leaf advisories are [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- **Patch candidate:** `@sigstore/tuf@5.0.0+` (5.0.2 was available when checked). Version 5 requires `tuf-js@^6.0.3`, so this is not an in-range update for `sigstore@4`.
- **Use and impact:** Build/package integrity tooling only; not production runtime. Updating it independently would violate its current parent range and could alter CLI package verification behavior.
- **Ordinary compatible update:** No fix in the current `@sigstore/tuf` 4 line was found.
- **Classification:** **Requires coordinated toolchain update.**

### 3. `@tufjs/models@4.1.0` — Moderate

- **Dependency:** Transitive development dependency.
- **Parent chain:** `@angular/cli` -> `pacote` -> `sigstore` -> `@sigstore/tuf@4.0.2` -> `tuf-js@4.1.0` (pins `@tufjs/models@4.1.0`) -> `minimatch@10.2.6`.
- **Audit range and advisory:** `1.0.1 - 5.0.2`, inherited from the minimatch advisories [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- **Patch candidate:** `@tufjs/models@5.0.3`; its metadata requires `minimatch@^11.0.9`. The current `tuf-js@4.1.0` pins models 4.1.0; `tuf-js@6.0.3` moves to models 5.0.3.
- **Use and impact:** TUF verification in the CLI's package-signature path; build/development only. The version change belongs with the `@sigstore/tuf`/`tuf-js` major update.
- **Ordinary compatible update:** No update within the current exact models pin.
- **Classification:** **Requires coordinated toolchain update.**

### 4. `glob@13.0.7` — Moderate

- **Dependency:** Transitive development dependency.
- **Parent chain:** `@angular/cli` -> `pacote` -> `@npmcli/package-json@7.0.5` -> `glob@13.0.7`; also `pacote` -> `cacache@20.0.4` -> `glob@13.0.7`. Both parents request `glob@^13.0.0`; `glob` in turn uses `minimatch@10.2.6`.
- **Advisories and affected ranges:** [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c), `>=13.0.5 <=14.0.5`, and [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g), `<=14.0.5`. The issues concern ignore-pattern resource handling and ignore-path matching.
- **Patch candidate:** `glob@14.0.6+` (14.0.7 was available when checked). The current `^13.0.0` parent ranges do not accept 14.x.
- **Use and impact:** CLI package discovery/ignore behavior during development and builds; not production runtime. It can affect files selected by packaging or tooling.
- **Ordinary compatible update:** No patched 13.x version was available in the registry metadata checked. Although npm audit marks a fix as available, current parents request `glob@^13.0.0`; its patched release is 14.x and requires parent-chain resolution.
- **Classification:** **Requires coordinated toolchain update.**

### 5. `ignore-walk@8.0.0` — Moderate

- **Dependency:** Transitive development dependency.
- **Parent chain:** `@angular/cli` -> `pacote@21.5.1` -> `npm-packlist@10.0.4` (requires `ignore-walk@^8.0.0`) -> `ignore-walk@8.0.0` -> `minimatch@10.2.6`.
- **Audit range and advisory:** `6.0.2 - 9.0.0`, via vulnerable minimatch; see [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- **Patch candidate:** `ignore-walk@9.0.1+`; 9.0.1 uses `minimatch@^11.0.2`. The current npm-packlist 10 parent requires 8.x; npm-packlist 11.3.2 accepts ignore-walk 9.0.1.
- **Use and impact:** Package-file selection for build/CLI packaging; not production runtime. A change can affect what files are included in packaged outputs.
- **Ordinary compatible update:** No patched 8.x version was found.
- **Classification:** **Requires coordinated toolchain update.**

### 6. `minimatch@10.2.6` — Moderate

- **Dependency:** Transitive development dependency, shared by several branches.
- **Parent chains:** `glob@13.0.7` -> `minimatch@^10.2.2`; `ignore-walk@8.0.0` -> `minimatch@^10.0.3`; and `@tufjs/models@4.1.0` -> `minimatch@^10.1.1`. All flow through the CLI chain above.
- **Advisories and affected ranges:** [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), `>=7.0.0 <11.0.1` (pattern-processing resource consumption), and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4), `>=7.4.0 <=11.0.7` (literal escaping behavior).
- **Patch candidate:** `11.0.8+` is needed to cover both advisories; 11.0.10 was available when checked. The current parent ranges all require minimatch 10.x.
- **Use and impact:** Glob/ignore matching within build and packaging tools; not production runtime. Updating parent packages can change ignore and file-selection behavior.
- **Ordinary compatible update:** No patched 10.x version was found.
- **Classification:** **Requires coordinated toolchain update.**

### 7. `npm-packlist@10.0.4` — Moderate

- **Dependency:** Transitive development dependency.
- **Parent chain:** `@angular/cli` -> `pacote@21.5.1` (requires `npm-packlist@^10.0.1`) -> `npm-packlist@10.0.4` -> `ignore-walk@8.0.0` -> `minimatch@10.2.6`.
- **Audit range and advisory:** `8.0.1 - 10.0.4`, propagated from ignore-walk/minimatch.
- **Patch candidate:** npm-packlist 11.x; 11.3.2 was available and uses ignore-walk 9.x. `pacote@22` moves to npm-packlist `^11.3.2`; pacote 21 constrains the 10.x line.
- **Use and impact:** Determines files included in package/build workflows; not production runtime. Changes can affect packaging contents and CLI operations.
- **Ordinary compatible update:** No fixed 10.x release was found in the registry metadata checked.
- **Classification:** **Requires coordinated toolchain update.**

### 8. `pacote@21.5.1` — Moderate

- **Dependency:** Transitive development dependency, pinned by the direct CLI package.
- **Parent chain:** Root dev dependency `@angular/cli@21.2.32` -> exact `pacote@21.5.1` -> `npm-packlist@10.0.4` and `sigstore@4.1.1`, as well as `glob` and `tar`.
- **Audit range and advisory:** `17.0.2 - 21.5.3`, propagated from vulnerable npm-packlist/sigstore descendants; the saved audit does not identify a separate pacote-only advisory.
- **Patch candidate:** `pacote@22.0.0+` (22.0.2 was available). The Angular 21 CLI manifest pins 21.5.1; the latest Angular 21 CLI version checked remains 21.2.32. pacote 22 also changes several npm subtool dependencies, and still declares `tar@^7.4.3`.
- **Use and impact:** Registry/package retrieval and CLI build/install workflows; not production runtime. A major CLI/package-manager chain update risks changing schematics, fetching, package packing, and build behavior.
- **Ordinary compatible update:** None through the current exact CLI dependency.
- **Classification:** **Requires coordinated toolchain update.**

### 9. `sigstore@4.1.1` — Moderate

- **Dependency:** Transitive development dependency.
- **Parent chain:** `@angular/cli` -> `pacote@21.5.1` (requires `sigstore@^4.0.0`) -> `sigstore@4.1.1` -> `@sigstore/tuf@4.0.2` -> TUF/minimatch chain.
- **Audit range and advisory:** `1.6.0 - 4.1.1`, inherited through `@sigstore/tuf` and minimatch; see [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- **Patch candidate:** `sigstore@5.0.0+` (5.0.1 was available); its TUF chain uses `@sigstore/tuf@5` and `tuf-js@6`. pacote 21 only accepts sigstore 4.x; pacote 22 uses sigstore 5.x.
- **Use and impact:** CLI package-signature verification; development/build only. Updating it can affect package verification and CLI fetching behavior.
- **Ordinary compatible update:** No patched 4.x version was found.
- **Classification:** **Requires coordinated toolchain update.**

### 10. `tar@7.5.24` — High

- **Dependency:** Transitive development dependency.
- **Parent chains:** `@angular/cli` -> `pacote@21.5.1` -> `tar@^7.4.3`; and `@angular/cli` -> `pacote` -> `@npmcli/run-script@10.0.4` -> `node-gyp@12.4.0` -> `tar@^7.5.4`.
- **Advisories and affected range:** npm aggregates multiple high-severity tar advisories; audit range is `<=8.0.1`. Examples include [GHSA-mhqm-9wj8-w7r4](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) (patched at 8.0.0) and [GHSA-7c32-79xj-j3jp](https://github.com/advisories/GHSA-7c32-79xj-j3jp) (patched at 8.0.2). The latter sets the minimum candidate needed for the current aggregate.
- **Patch candidate:** `tar@8.0.2+` (8.1.3 was available). Neither current parent range accepts 8.x. Even the current paquete 22 metadata still requires `tar@^7.4.3`, and node-gyp 13.1.0 requires `tar@^7.5.7`.
- **Use and impact:** Archive handling in npm/CLI build and install tooling; not production browser runtime. The high finding can affect local or CI environments processing package archives.
- **Ordinary compatible update:** No patched version is reachable within the current parent semver ranges. The npm audit metadata marks a fix as available, but the inspected parent ranges do not accept tar 8; treat that signal as requiring full-tree validation, not as evidence that a safe update is ready.
- **Classification:** **No compatible fix currently available in the current dependency chain.**

### 11. `tuf-js@4.1.0` — Moderate

- **Dependency:** Transitive development dependency.
- **Parent chain:** `@angular/cli` -> `pacote` -> `sigstore@4.1.1` -> `@sigstore/tuf@4.0.2` (requires `tuf-js@^4.1.0`) -> `tuf-js@4.1.0` -> `@tufjs/models@4.1.0` -> `minimatch@10.2.6`.
- **Audit range and advisory:** `1.1.2 - 6.0.2`, inherited from the models/minimatch chain; see [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- **Patch candidate:** `tuf-js@6.0.3+` (6.0.3 was available); `@sigstore/tuf@5.0.2` requires `tuf-js@^6.0.3`. The current `@sigstore/tuf@4` parent requires the 4.x line.
- **Use and impact:** TUF metadata verification in CLI package tooling; not production runtime. Updating it affects the CLI's package integrity chain.
- **Ordinary compatible update:** No patched 4.x version was found.
- **Classification:** **Requires coordinated toolchain update.**

## Update/build impact assessment

- **Application runtime:** None of the 11 packages is in `dependencies`; all are under the CLI's development tree. The production-only audit is clean, and source search found no application imports. These findings do not directly ship in the browser bundle.
- **Build and CI:** All can affect developer or CI workflows because they are used by the Angular CLI's packaging, matching, registry-fetch, verification, or archive-processing paths. A compromised or disrupted build environment can still affect release integrity.
- **Angular CLI/build/TypeScript:** A routine Angular 21-compatible direct update was not identified. CLI 22.3.0 and build 22.3.0 are published, but build 22.3.0 peers on Angular 22 and TypeScript `>=6.0 <6.1`; this is a coordinated major migration with compilation/build compatibility risk. Current TypeScript is 5.9.2.
- **No safe immediate bump:** Fixed leaf versions exist, but the current locked parents constrain the vulnerable majors. Do not update a transitive package in isolation, force resolution, add overrides, or apply npm's CLI 18.2.21 suggestion.

## Prioritized remediation plan

1. **Prioritize the high `tar` finding.** Keep build/CI workers isolated and least-privileged, and avoid processing untrusted archives in those environments until an upstream-compatible dependency path is available. Track the Angular CLI/npm tooling chain for a release that removes the vulnerable tar 7 path or accepts a patched tar release.
2. **Monitor the Angular 21 CLI line for a security patch.** The current registry line is `@angular/cli@21.2.32`; prefer an upstream patch that keeps Angular framework, compiler, CLI, and build aligned. Re-run both audits and the complete dependency/test/build verification when one is published.
3. **Treat the related glob/minimatch/package-list/TUF findings as a coordinated CLI dependency-chain update.** Candidate fixed lines include glob 14, minimatch 11, npm-packlist 11, ignore-walk 9, sigstore 5, TUF 5/6, and pacote 22. Current parents do not accept them together without higher-level updates.
4. **Consider Angular 22 only as a separately approved migration.** Align all Angular framework/compiler/CLI/build packages, update TypeScript to the range required by the matching Angular build, review migration changes, then run `npm ci`, full and production audits, `npm ls --all`, logic tests, and production build. Do not treat this assessment as approval to begin that migration.
5. **Do not use `npm audit fix` blindly.** The current audit suggests `@angular/cli@18.2.21`, a major downgrade outside the approved Angular 21 line. Reassess the exact lockfile and peer constraints before any future change.

## Sources

- Local saved audit evidence: [`npm-audit-all.json`](../frontend/.dependency-remediation-backup-20261206-1106/logs/npm-audit-all.json), [`npm-audit-production.json`](../frontend/.dependency-remediation-backup-20261206-1106/logs/npm-audit-production.json).
- Glob advisories: [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c), [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g).
- Minimatch advisories: [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- Tar advisories: [GHSA-mhqm-9wj8-w7r4](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4), [GHSA-7c32-79xj-j3jp](https://github.com/advisories/GHSA-7c32-79xj-j3jp); the saved audit JSON contains the full aggregated advisory list.
- Version and dependency-range checks used npm registry metadata (`npm view`) on 2026-12-06, including [Angular CLI 22.3.0](https://www.npmjs.com/package/@angular/cli/v/22.3.0), [Angular build 22.3.0](https://www.npmjs.com/package/@angular/build/v/22.3.0), [glob 14.0.7](https://www.npmjs.com/package/glob/v/14.0.7), [minimatch 11.0.10](https://www.npmjs.com/package/minimatch/v/11.0.10), and [tar 8.1.3](https://www.npmjs.com/package/tar/v/8.1.3).
