# Rename employeeStore.ts.ts (PP-1218)
Branch: `war-room/rename-employee-store` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
- `git mv client/src/store/super-admin/employeeStore.ts.ts client/src/store/super-admin/employeeStore.ts` (pure rename, 0 content changes, history kept).
- The only two importers now drop the `.ts` suffix:
  - `client/src/components/modules/super-admin/central-user/central-user-data.tsx` (`@/store/super-admin/employeeStore`)
  - `client/src/components/modules/super-admin/central-user/central-employee-table.tsx` (`../../../../store/super-admin/employeeStore`)
A grep of `client/src` and `backend/src` found no other reference to `employeeStore`.

## Not done (on purpose)
- PP-1204, the `xlsx` 0.18.5 upgrade, from the same guide (F-05): NOT done. It changes `client/package.json` and `package-lock.json` (or needs a vendored tarball), and the test server cannot install packages. It still needs a dev with network access. Guide finding to record on the ticket: the client uses `xlsx` for export only (no `XLSX.read`).
- Optional step 3 of the guide (`backend/src/modules/onboarding/repositories/employee.repository.ts.ts`): not done, the task was limited to the client store. Separate small commit if wanted.
- Also seen, not touched: `client/src/components/modules/division-head/details/DetailPage.tsx.tsx` has the same doubled extension and is imported with the full `DetailPage.tsx` name from `client/src/app/(dashboard)/division-head/[filter]/[id]/page.tsx`. It is not named in PP-1218.

## Assumptions
None beyond the guide: the file is not a duplicate and is kept under the corrected name.

## How to test
Super admin > central employee screens load, list, search, edit. Automated: no unit tests cover the store. Client type check: `cd client && npx tsc --noEmit -p .` gives the same 101 errors as the release baseline (error lists diffed, identical). `npm run build` and `npm run lint` were not run. No backend change, backend tests not re-run on this branch.

## Rollback
Revert the commit. Frontend only.
