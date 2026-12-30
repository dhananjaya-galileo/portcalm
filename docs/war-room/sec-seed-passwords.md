# sec-seed-passwords: handoff note (SEC-40)

Branch: war-room/sec-seed-passwords (base release/weekly/2026-12-03 plus war-room/test-env).

## What changed (`backend/src/scripts/seed.ts`, new `seedSafety.ts`)
- The super admin was created with `password: process.env.ADMIN_EMAIL` (the email address as password). It now uses `ADMIN_PASSWORD`, which is also what the seed's own login step already used.
- The 16 role users got `password: email` (for example `hrbp@gmail.com` / `hrbp@gmail.com`). Each now gets a random 16-character password (`crypto.randomBytes`), printed once at the end of the run and kept nowhere else.
- The seed refuses to start unless `NODE_ENV=development` and `BACKEND_BASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` are set; it says which is missing.
- Removed `console.log("res", res)` after the admin login, which printed the whole login response including the session token.
- Tests: `scripts/__tests__/seedSafety.test.ts`.

## Needs the devs (not code)
Accounts seeded earlier with the old pattern may still exist on shared environments: the 16 `@gmail.com` role users (`finance.head@gmail.com`, `hrbp@gmail.com`, `division.er@gmail.com`, `gm@gmail.com` and so on) with their email as password, and a super admin whose password is its email. Check UAT and QA (read only) for those addresses, then reset or disable them. This branch cannot do that.

## Note
UAT runs with `NODE_ENV=development`, so the NODE_ENV guard does not stop a seed run there; it still blocks production and any correctly labelled environment (finding SEC-N3).

## Verify
`cd backend && npm test` (51 pass), `npx tsc --noEmit` clean. `NODE_ENV=production npm run seed` prints "Seed not started" and exits 1 without calling the API.
