# NIYUKTHI Pass 6 — Enterprise UI/UX Foundation

## What this package changes

This package builds on Pass 5 and adds the first implementation layer of the enterprise redesign:

- Adds a documented `--ds-*` design-token layer for the requested light and dark visual identity while retaining existing legacy CSS variables so current pages are not broken.
- Extends the existing SVG donut chart with a `selectionChange` output.
- Wires the candidate dashboard's application-status chart selection to filter the recent-applications list. Selecting the same segment again or clearing the chart selection resets the filter.
- Preserves the existing Angular standalone architecture, routing, authentication, API services and existing theme toggle.

## What is not claimed as complete

This is a foundation pass, not a complete commercial-grade implementation of every workflow in the redesign brief. In particular:

- The profile-completeness weighted calculation and server-side 80% application gate still need to be implemented.
- The document centre still needs the enhanced preview/replace/progress UX described in the design brief.
- Recruiter chart filtering, horizontal applicant funnel and match-score ranking still need implementation.
- Reviewer document audit is not implemented. It requires backend role authorization, document assignment/access controls, review endpoints and persistent audit events before a reviewer UI can safely be enabled.
- Interview evaluator, offer approvals, notification centre and role switching are not added by this pass.
- The existing project uses CSS and a custom SVG chart. Tailwind CSS, Chart.js and ApexCharts have not been added as dependencies.

## Design tokens

The new tokens are appended to `frontend/src/styles.css`:

- `--ds-canvas`, `--ds-surface`, `--ds-surface-muted`, `--ds-header`
- `--ds-text`, `--ds-text-secondary`, `--ds-text-muted`
- `--ds-border`, `--ds-border-strong`
- `--ds-primary`, `--ds-primary-active`, `--ds-primary-tint`
- semantic success, warning, danger and purple foreground/background tokens
- radius, shadow and font aliases

Theme selection continues to be driven by `data-theme="light|dark"` on the root element by the existing application shell.

## Chart selection contract

`PieChartComponent` now exposes:

```ts
@Output() selectionChange = new EventEmitter<string | null>();
```

The emitted value is the selected display label, or `null` when cleared. Parent components should map display labels to backend enum values rather than assuming they are identical.

Candidate dashboard now maps labels such as `Under review` to the matching `ApplicationStatus` and filters the recent applications list. This is a client-side presentation filter over already-loaded authorized data; it does not replace backend filtering or authorization.

## Target Angular component structure

```text
src/app/
  core/
    auth-api.service.ts
    recruitment-api.service.ts
    status.service.ts
    theme.service.ts                 # recommended extraction
    navigation.config.ts             # recommended extraction
  shell/
    app-header.component.ts          # recommended extraction
    app-sidebar.component.ts         # recommended extraction
  shared/
    metric-card.component.ts         # recommended extraction
    status-badge.component.ts        # recommended extraction
    pie-chart.component.ts           # existing page component
    empty-state.component.ts         # recommended extraction
  pages/
    candidate-dashboard.component.ts
    candidate-profile.component.ts
    candidate-documents.component.ts
    recruiter-dashboard.component.ts
    recruiter-job-applicants.component.ts
    reviewer-document-review.component.ts # only after backend support
```

This is a target structure. Do not move existing files as a prerequisite; extract shared components incrementally.

## Recommended implementation sequence

1. Consolidate tokens and common primitives; test both themes.
2. Refactor the existing `AppComponent` shell without changing authentication or route behavior.
3. Extract theme persistence and role-aware navigation configuration.
4. Finish candidate profile completeness calculation and enforce the threshold in the backend application endpoint.
5. Improve document upload, validation, preview and replacement while preserving document ownership checks.
6. Connect recruiter chart selection to the relevant applicant list; add a true horizontal job funnel.
7. Implement match scoring in a trusted backend service with documented normalization and score breakdown.
8. Implement reviewer assignment, protected document access, review decisions and audit records in the backend.
9. Only then add the reviewer split-screen UI and reviewer route guard.
10. Run production build, frontend logic tests, backend tests and real MongoDB integration tests.

## Validation status

- ZIP archive integrity is checked when packaging this pass.
- An Angular production build has not been certified by this package. Run `npm run build` from `frontend` in the user's development environment after installing dependencies.
- Run `npm run test:logic` in `frontend` and the backend's documented test scripts.

## Run locally (Windows PowerShell)

1. Extract this ZIP into a new folder; keep the previous Pass 5 folder as a backup.
2. Copy the working backend `.env` file from the previous local project into the new `backend` folder. Do not share or commit it.
3. In one PowerShell window:

```powershell
cd .\NIYUKTHI\backend
npm install
npm run dev
```

4. In another PowerShell window:

```powershell
cd .\NIYUKTHI\frontend
npm install
npm run build
npm start
```

5. Open `http://localhost:4200`.

If the extracted folder has a different name, adjust the `cd` paths accordingly.
