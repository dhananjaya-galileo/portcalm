# Run unit tests without a .env file
Branch: `war-room/test-env` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
`config/env.ts` validates the environment on import and calls `process.exit(1)` when values are missing, so two test files (`JwtService.test.ts`, `arrivalLetter.hrbp.test.ts`) could not load on a machine without a `.env`.

Adds `backend/vitest.config.mts` and `backend/src/test/setupEnv.ts`, which set placeholder values (fake secrets, `localhost` URLs) before any module loads. Tests therefore never use real credentials or reach real services, even if a developer has a real `.env`. No production code is changed.

## Jira
None (developer tooling, found while preparing the war room fixes).

## How to test
`cd backend && npm ci && npx prisma generate && npm run generate:db2 && npm test` (set dummy `DATABASE_URL_POSTGRES` and `DATABASE_URL_POSTGRES_SECONDARY` for the two generate steps; no database is contacted). All test files should pass without a `.env`.

## Verification checklist

- ✅ 0. `cd backend && npm ci && npx prisma generate && npm run generate:db2` completes with dummy `DATABASE_URL_POSTGRES` / `DATABASE_URL_POSTGRES_SECONDARY`, no real database contacted
- ✅ 1. `npm test` passes with no `.env` file present in `backend/`
- ✅ 2. `JwtService.test.ts` passes (previously failed to load without a `.env`)
- ✅ 3. `arrivalLetter.hrbp.test.ts` passes (previously failed to load without a `.env`)
- ✅ 4. Running the suite WITH a real `.env` present still uses the placeholder values from `setupEnv.ts`, not real credentials (dotenv does not override already-set `process.env` values)

## Rollback
Revert the commit.
