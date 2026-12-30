# sec-no-console: handoff note (SEC-49)

Branch: war-room/sec-no-console (base release/weekly/2026-12-03 plus war-room/test-env). Client only.

## What changed
- `client/eslint.config.mjs`: new rule `no-console` as a warning, allowing `console.error` and `console.warn`. New debug logging now shows up in lint.
- 72 `console.log/debug/group/groupEnd` calls removed from 15 files (statements only, found with the TypeScript parser, not by text search): `api/finance`, `api/hrbp`, `api/hrbp-head`, `api/super-admin`, `api/visa-head`, three division-er pages, `CandidateTablePage`, `VisaReviewerTablePage`, `useDivisionForm`, `useFees`, `lib/socket`, `utils/countries`, `utils/simple-validation`. Some of them printed request payloads and candidate form data.
- `client/next.config.ts`: `compiler.removeConsole` (excluding error and warn), so a production build drops any console call that slips through.
- `console.error` and `console.warn` calls and commented-out lines are untouched.

## Check
`npx eslint src` reports zero `no-console` warnings; `npx tsc --noEmit` shows the same 101 errors as the release branch (all pre-existing, none new). No behaviour change expected: the removed lines only logged. Please run `npm run build` in `client/` once before deploying, because the new `removeConsole` option has not been exercised here.

## Not done
Server-side `console.log` in the backend is out of scope for this finding (client rule only).
