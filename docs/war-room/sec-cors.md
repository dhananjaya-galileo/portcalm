# sec-cors: handoff note (SEC-30)

Branch: war-room/sec-cors (base release/weekly/2026-12-03 plus war-room/test-env).

## What changed
Before, `app.ts` used `origin: true` whenever `NODE_ENV=development`, which answers any Origin with `Access-Control-Allow-Origin: <that origin>` and `Allow-Credentials: true`. UAT runs with `NODE_ENV=development`, so a request with `Origin: https://evil.example` was allowed.

Now `backend/src/config/corsOrigins.ts` (`resolveCorsOrigins`) always returns an explicit list:
- Outside development: the entries of `CORS_ORIGIN` (trimmed, trailing slash removed, `*` dropped).
- Development: the same, plus `FRONTEND_URL` and `http://localhost:3000`/`3001`. A `*` in `CORS_ORIGIN` is ignored, so it can no longer reflect every origin.
- The existing boot check (refuse `CORS_ORIGIN="*"` outside development) stays.

Tests: `config/__tests__/corsOrigins.test.ts` (no wildcard in any mode, allowlist only, no duplicates).

## Before this is deployed
Check that the real frontend origin of each environment is in `CORS_ORIGIN` or `FRONTEND_URL`. If UAT relied on `NODE_ENV=development` reflecting every origin, its frontend must be listed or the browser will block API calls (CORS error in the console). Nothing else changes; no migration.

The server-side fix in the audit (set `NODE_ENV=uat` on UAT) is a separate server change for the devs (finding SEC-N3). With this branch it is no longer needed for CORS to be safe.

## Verify
`cd backend && npm test` (51 pass), `npx tsc --noEmit` (clean). On the sandbox: `curl -i -H "Origin: https://evil.example" https://SANDBOX/api/v1/health` must not return `Access-Control-Allow-Origin`; with the real frontend origin it must.
