# Security regression tests for audit findings marked Fixed
Branch: `war-room/sec-regression-tests` (cut from `release/weekly/2026-12-03`, with `war-room/test-env` merged for the test environment). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Tests and this note only. No production code, no migrations. Every test mocks Prisma, Redis and the email queue; nothing connects to a real service. Where behaviour cannot be unit tested cheaply the test is a source-text guard and its name says so.

## Verification result
All nine findings were checked against the code on this branch. All nine fixes are present. No test is marked `it.fails` or skipped.

Line numbers are those on `release/weekly/2026-12-03` (paths under `backend/src/`).

| # | Finding | Fix present? | Where | Test file | Test names |
|---|---|---|---|---|---|
| 2 | createUser permission check | Yes | `modules/user/services/auth.service.ts:257-263` (options object), check at `:285` is unconditional, no `isSystemRole` bypass | `modules/user/services/__tests__/auth.service.createUser.test.ts` | rejects a FINANCE_TEAM creator creating a SUPER_ADMIN and writes nothing; does not let a creator with a system-style role skip the check; allows a SUPER_ADMIN creator |
| 3 | `/create-user` route | Yes, with a caveat: the route is commented out, not deleted | `modules/user/routes/auth.routes.ts:28-44` (commented); admin route `modules/user/routes/admin.routes.ts` `POST /` has `authenticate`, `requireRole([SUPER_ADMIN])`, `validate` | `modules/user/routes/__tests__/auth.routes.guard.test.ts` (source-text guard) | auth.routes.ts has no live /create-user route; auth.routes.ts has no live route that calls AuthController.createUser; admin.routes.ts POST / is authenticated and restricted to SUPER_ADMIN |
| 9 | Logout invalidates tokens for every role | Yes | `middlewares/auth.middleware.ts:62` `refreshTokenRepository.isValid(token)` runs for every role; `SINGLE_SESSION_ROLES` in `config/roles.ts:59-62` only gates the single-session extras. `AuthService.logout` (`auth.service.ts:350`) revokes without a role check | `middlewares/__tests__/auth.middleware.test.ts`, `modules/user/services/__tests__/auth.service.login.test.ts` | rejects a revoked session for role SUPER_ADMIN / HRBP / FINANCE_TEAM / DIVISION_ER; accepts a live session for a non-single-session role; logout revokes the session for any role; does nothing for an already revoked session |
| 14 | jwt.verify pins HS256 | Yes, all 4 sites | `middlewares/auth.middleware.ts:35`, `security/sessionTimeout.ts:178`, `security/jwt/JwtService.ts:31`, `modules/user/services/auth.service.ts:374` | `middlewares/__tests__/auth.middleware.test.ts` (behaviour), `security/__tests__/jwtAlgorithmPinning.test.ts` (source-text guard), existing `security/jwt/__tests__/JwtService.test.ts` | rejects an HS384 token signed with the right secret; rejects an unsigned (alg none) token; every jwt.verify call passes algorithms HS256 (scans all non-test source); finds the known verify call sites |
| 25 | Generated passwords use crypto | Yes | `security/encryption/hash.ts:3,28` `randomInt(charset.length)` | `security/encryption/__tests__/hash.test.ts` | draws every character from crypto.randomInt and never calls Math.random; defaults to 12 characters from the documented charset; produces different passwords on successive calls; source-text guard: hash.ts does not mention Math.random |
| 26 | JWT payload not logged | Yes | `security/jwt/JwtService.ts` (no `console.*`) | `security/jwt/__tests__/JwtService.logging.test.ts` | writes nothing to console while signing and verifying |
| 41 | Login does not reveal account existence | Yes | `modules/user/services/auth.service.ts:138-162` password compared first (dummy hash for unknown email), deactivated/deleted only after a correct password | `modules/user/services/__tests__/auth.service.login.test.ts` | same message for unknown email and wrong password; does not say deactivated / deleted when password is wrong; only mentions deactivation after the correct password |
| 44 | Cleanup failures logged | Yes | `middlewares/auth.middleware.ts:~96-130` every cleanup `.catch` calls `logger.error` (revoke, activity, presence, audit write) | `middlewares/__tests__/auth.middleware.test.ts` | logs, and still answers 401, when session cleanup and audit write fail; logs a failure when presence-loss cleanup fails |
| 45 | Multer error handler messages | Yes | `middlewares/upload.middleware.ts:79-123` | `middlewares/__tests__/upload.middleware.test.ts` | maps LIMIT_FILE_SIZE / LIMIT_FILE_COUNT to fixed messages; returns our own ErrorHandler message; hides raw errors behind a generic message and logs them server-side; calls next() when there is no error |

## Notes for reviewers (observations, not changes)
- Finding 3: the commented-out block is still in `auth.routes.ts`. The audit suggested deleting it. The guard test ignores `//` comments, so it passes today and fails if someone uncomments the route.
- Finding 45: the `LIMIT_UNEXPECTED_FILE` message echoes the client-supplied field name, and the default `MulterError` branch returns multer's own message. Both are short static or client-supplied text, not internal detail. Not tested as a requirement.
- Outside this audit's list: in `modules/user/routes/admin.routes.ts`, `POST /create-roles` has `authenticate` and `requireRole` commented out. Worth a separate look.

## How to test
`cd backend && npm ci && npx prisma generate && npm run generate:db2 && npm test` (set dummy `DATABASE_URL_POSTGRES` and `DATABASE_URL_POSTGRES_SECONDARY` for the two generate steps; no database is contacted), then `npx tsc --noEmit -p .`.

## Rollback
Revert the commits; only test files and this note are added.
