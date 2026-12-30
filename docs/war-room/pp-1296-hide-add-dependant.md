# PP-1296 hide Add Dependant on the Super Admin employee page
Branch: `war-room/pp-1296-hide-add-dependant` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Client only, two lines.
- `client/src/components/modules/executive/ExecutiveEmployeeDetailPage.tsx`: `allowDependantActions` now defaults to `false` (was `true`).
- `client/src/app/(dashboard)/division-head/employees/[id]/page.tsx`: passes `allowDependantActions`, so Division Head keeps the feature.

Effect: the "Add Dependant" toolbar and the dependant document upload slots (Visa & Travel tab) no longer show for Super Admin, executive, HR Ops, Visa team and Visa team head, none of which the API accepts. Dependant details stay visible.

## Jira
PP-1296. The ticket names Super Admin only; the guide's recommended option (flip the default, opt in Division Head) was taken because the other pages had the same dead button.

## Not changed
- `division-er/EmployeeDetailPage.tsx` is its own page and is untouched.
- `PayrollEmployeeRoutes.tsx` still passes `false` explicitly; harmless, left alone.
- Backend: the dependant routes (`CAN_MANAGE_DEPENDANTS` = Division ER and Division Head) are unchanged. The document upload route `/dependants/:id/documents` uses the same role list, so hiding the upload slots hides nothing a hidden role could use.

## How to test
1. Super Admin, expat employee, Visa & Travel: no Add Dependant, no dependant upload slots; dependant data still visible.
2. Same check for executive, HR Ops, Visa team and Visa team head pages (same change).
3. Division Head, same tab: Add Dependant and upload slots present, adding works.
4. Division ER own page: unchanged.
No client test suite. `npx tsc --noEmit -p .` reports the same 101 errors as the release branch (none in these files); eslint reports existing `any` errors in `ExecutiveEmployeeDetailPage.tsx`, none new.

## Risks
Low. If another page used the default and legitimately needs the toolbar, it must now pass `allowDependantActions`. Call sites found: the six pages importing the component (division-head, executive, hr-ops, visa team, visa team head, super-admin) and payroll.

## Rollback
Revert the commit. Client deploy only.
