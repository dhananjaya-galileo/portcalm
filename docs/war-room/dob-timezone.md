# Date of birth one day earlier: leftover local-time conversions (PP-1332)
Branch: `war-room/dob-timezone` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
The main fix (79131b4cc) is already in the release. Two leftover spots still turned a date-only value into a UTC string: `Date.toISOString().split("T")[0]` gives the previous day for a local-midnight Date east of UTC (Sri Lanka is UTC+5:30).
- `client/src/utils/date-format.ts`: new `toLocalDateString(d)` (date-fns `yyyy-MM-dd`, local calendar day).
- `client/src/app/(dashboard)/division-er/employee-onboarding/page.tsx`: the visa/dependant date of birth (about line 1721) and the candidate date of birth used for the visa payload (about line 1917) now use it. Strings (the usual form input) were already handled and are unchanged.
No backend change, no migration, no package change, no data change.

## Jira
PP-1332. Guide `D/cluster-07-dob-timezone.md`.

## Not changed
- No data shift. The client hand-corrected 180 records in production; a bulk +1 would corrupt them. DOBs saved wrong before the first fix (not in the client's 180) stay wrong and must be corrected individually against passports.
- `crossFieldValidation.ts` only uses `new Date(...)` to test that the date is valid; the age check is separate. Not touched.
- Backend `toISOString` uses of dateOfBirth (HRBP services, payroll) were not reviewed.

## How to test
Set the computer timezone to Asia/Colombo (and once to a negative offset such as America/New_York).
1. Onboard an expat candidate with DOB 06 Nov 1995 and a dependant: after save the candidate and dependant DOB read 06 Nov in the Division ER profile, the reviewer verification panel, the HRBP view and Super Admin.
2. Edit and re-save without touching the DOB: unchanged.
Automated: none (the client has no test runner). Client type check: `cd client && npx tsc --noEmit -p .` gives the same 101 errors as the release baseline.

## Risks
Low: two call sites, same output for strings.

## Rollback
Revert the commit. Client only.
