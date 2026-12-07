# NIYUKTHI Pass 5 — Theme and Interactive Analytics

## Included
- Persistent Light/Dark theme switch in authenticated workspace top bar and public screens.
- Theme preference stored in browser local storage (`niyukthi-theme`); defaults to Light.
- Theme-aware surfaces, text, form controls, panels, document centre and analytics styles.
- Interactive SVG doughnut charts: select a segment or legend row, hover to preview, keyboard activate with Enter/Space, view count and percentage, and clear the selection.
- Responsive chart layout for narrow screens and reduced-motion support.

## Existing functionality preserved
- Angular/Node/Express/MongoDB architecture and existing routes/services.
- Existing candidate and recruiter dashboards continue to derive chart data from application records.

## Verification
- Source changes reviewed and ZIP archive integrity checked.
- An Angular production build could not be run in this packaging environment because dependency installation timed out. Run `npm install`, `npm run build`, then `npm start` in `frontend` on the development machine.

## Notes
- Chart selection currently provides an interactive visual breakdown and percentage detail. It does not filter the application's table/list data because the current chart component is not wired to a list-filter output.
