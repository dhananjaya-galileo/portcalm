# sec-backend-gateway-secret: handoff note (SEC-G1)

Branch: war-room/sec-backend-gateway-secret (base release/weekly/2026-12-03 plus war-room/test-env). Follows war-room/sec-gateway; both sides must carry the same secret.

## What changed
- `backend/src/config/env.ts`: new optional `GATEWAY_SECRET`. In production the backend now exits at start-up, naming the variable, if it is missing or blank.
- `backend/src/middlewares/gatewaySecret.middleware.ts` (new): `requireGatewaySecret(secret)` compares the `x-gateway-secret` header with `crypto.timingSafeEqual` (equal-length buffers). A missing header, a wrong header, or a backend without a secret all answer 403. Before, `undefined !== undefined` let every request through when the secret was unset.
- `backend/src/app.ts`: uses the middleware (still only when `ENV.isProduction`).
- Tests: `middlewares/__tests__/gatewaySecret.middleware.test.ts` (right, missing, wrong, different length, empty, repeated header, backend without secret).

## Before this is deployed
`GATEWAY_SECRET` must be set on the backend in every production environment, with the same value as the gateway. The backend will not start without it. No migration.

## Known limit
The check only runs when `NODE_ENV=production`. UAT runs `NODE_ENV=development` (finding SEC-N3), so it is not active there until that server setting is changed.

## Verify
`cd backend && npm test` (52 pass) and `npx tsc --noEmit` (clean). Start with `NODE_ENV=production` and no `GATEWAY_SECRET`: the process exits with the message above.
