# sec-gateway: gateway fails fast on missing env (audit findings 16 and 33)

## What
- Finding 16 (High): the gateway stamped `x-gateway-secret: undefined` on proxied requests when `GATEWAY_SECRET` was unset.
- Finding 33 (Medium): CORS `origin` was `process.env.FRONTEND_URL`; when unset, cors allowed any origin.

Fix (gateway only):
- New `gateway/src/config.ts` `loadConfig()` requires `GATEWAY_SECRET`, `TARGET_URL`, `FRONTEND_URL`. If any is missing or blank, `index.ts` prints the variable names (never values) and exits with code 1.
- `GatewayServer` takes the validated config. CORS gets an explicit array of origins; the proxy header uses the validated secret.
- `FRONTEND_URL` may now also hold several origins separated by commas. A single value behaves as before.
- Tests: `npm test` in `gateway/` (node built-in runner via ts-node, no new dependencies). Test files are excluded from the build.

Behaviour when all variables are set is unchanged.

## Backend note (not changed)
`backend/src/app.ts` checks `x-gateway-secret` against `process.env.GATEWAY_SECRET` only when `ENV.isProduction`, using `!==`. The gateway side stays compatible. Two gaps remain, outside this branch's scope:
- If the backend's own `GATEWAY_SECRET` is unset in production, a request with no header satisfies `undefined !== undefined` being false, so it is let through.
- The comparison is not constant time (the brief suggests `crypto.timingSafeEqual`), and the check is skipped outside production.
Suggest a follow-up branch for the backend.

## Pre-deploy check (UAT, prod, sandbox)
After this merges, every gateway environment MUST have `GATEWAY_SECRET`, `TARGET_URL` and `FRONTEND_URL` set, or the gateway refuses to start. `GATEWAY_SECRET` must also equal the backend's `GATEWAY_SECRET`.
Check names only, never print values, for example on each host:
`grep -E '^(GATEWAY_SECRET|TARGET_URL|FRONTEND_URL)=' <gateway .env> | cut -d= -f1`
(or the process manager's env listing, cut to names). All three names must appear. If values live in a secrets store, confirm the keys exist there.

## Test steps
1. `cd gateway && npm ci && npx tsc --noEmit && npm test` (5 tests pass).
2. With the variables unset: `env -i PATH=$PATH npx ts-node src/index.ts` prints the missing names and exits 1.
3. With them set (dummy values, e.g. `PORT=5999`): the gateway starts and logs "Gateway running".
4. On an environment: confirm the browser app still works (CORS with credentials) and API calls reach the backend.

## Rollback
Revert the merge commit. No migrations, no data changes.
