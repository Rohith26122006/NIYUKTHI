# NIYUKTHI UI/UX Refresh — v1

This refresh uses ScholarSphere as a visual and interaction reference while preserving NIYUKTHI's Angular 21 + Express + MongoDB implementation and recruitment workflows.

## Updated files
- `frontend/src/app/app.component.ts`
  - Refined responsive application shell and navigation hierarchy.
  - Clearer workspace context, user identity, secure-session indicator and mobile navigation.
- `frontend/src/app/pages/recruiter-dashboard.component.ts`
  - Reworked recruiter/admin dashboard presentation using existing live API data only.
  - Improved metric cards, pipeline section, recent jobs and recent applications.
- `frontend/src/styles.css`
  - Added the refreshed design tokens, typography hierarchy, surfaces, states, responsive breakpoints and reduced-motion support.

## Design direction
- Navy workspace navigation with blue active states.
- Light neutral canvas and white cards.
- Blue primary actions, restrained semantic accents and subtle shadows.
- Responsive desktop/tablet/mobile layouts.
- Loading, error and empty states remain visible and meaningful.

## Functional integrity
No backend routes, database models, authentication/session logic, API service methods, role permissions or existing feature routes were intentionally changed. Dashboard metrics continue to be derived from the existing API responses; no fabricated statistics or chart values were added.

## Validation note
The uploaded source archive did not include `node_modules`, so an Angular production build could not be run in this environment. Run the following locally after extracting:
```powershell
cd frontend
npm ci
npm run build
npm run test:logic
```
Then verify recruiter, admin and candidate sessions at desktop, tablet and mobile widths. Check all navigation, job CRUD, applicant review and status update flows.
