# RV renewal passport rule
Branch: `war-room/rv-renewal-passport-rule` (cut from `release/weekly/2026-12-03`, with `war-room/test-env` merged for the test setup). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Rule table: 1 year needs 18 months of passport validity, 2 years 30, 3 years 42, 4 years 54. Required validity = requested renewal years x 12 + 6.

**The client spec has a typo.** The screenshot on PP-1324 reads "4-year 42+6=48", but 4 x 12 + 6 = 54 and the other three rows follow that formula. The existing default was already 54, so it is NOT changed here (an earlier version of this branch lowered it to 48 by following the typo; that was reverted). Please confirm 54 with the client: at 48 a 4-year visa could outlast the passport validity less 6 months.
- `config.schema.ts`: not changed. The 4-year default stays 54 (see the note above).
- The rule now follows the years requested for the renewal, not the length of the current visa.
  - `rvRenewal.schema.ts`: `contractYears` (integer 1-4) is required on every bulk item; new `SubmitExtendRvSchema` (strict) for the single submit, applied with `validate(...)` on `/rv-extension/submit` (that route had no Zod before).
  - `ExtendRvService.submitExtendRvRequest` checks the passport against the rule for `contractYears` before any database write. Message: "Passport must be valid for N months for a K-year renewal". New helper `passportValidityShortfallReason` in `visa/utils/passportValidity.ts`.
  - `bulkSubmitExtendRvRequests` passes each row's years to `checkEligibility` and to submit.
  - `checkEligibility(employeeId, contractYears?)`: with no years (check-eligibility endpoint, tracker checkbox) it uses the 1-year rule. `renewalTracker.service.ts` does the same for the "Upcoming" checkbox.
- Clients: `BulkExtensionDialog.tsx`, `EmployeeDetailPage.tsx` and `division-er/candidates/[id]/page.tsx` send `contractYears`, and offer a "4 Years" option. The new contract end date is still computed in the browser (unchanged).

## Jira
PP-1323 (rule depends on years chosen), PP-1324 (passport/eligibility part only), PP-1005 (code default only, see below).

## Assumptions taken (guide "Decide before coding")
1. Table 18/30/42/54 as above.
2. Basis = requested years x 12 + 6, evaluated at submit. The Upcoming checkbox has no years, so it uses the shortest (1-year) rule and the submit re-checks with the chosen years.
3. A 4-year option is added to the three Extend RV dialogs (proposed option in the guide). Not confirmed with the client.
4. "Restriction period" (PP-1324) is read as `RV_EXTENSION_WINDOW_WEEKS` (RV expiry within N weeks). No code change: that window is already enforced by the eligibility check.
5. `contractYears` is required (not optional) on both submit endpoints, as the guide says. Backend and client must go out together.
6. Dependants (15 months hardcoded in `dependantOnboarding.service.ts:31`) and the passport-validity reminder emails (`passportValidityReminder.service.ts`, still keyed to the current visa length) were left alone: separate decisions.

## Not changed (left for the owner)
- Production counters (PP-1005): `REQUEST_NUMBER`, `PCEC_BATCH_NUMBER`, dependant PCEC batch, visa cancellation batch. These are data values in Super Admin > System Config, set with the Visa Team Head. No code or script was written for them; `REQUEST_NUMBER_DEFAULT_START` is untouched.
- The SQL checks against production (`PASSPORT_VALIDITY_MONTHS_*`, counters, `RV_EXTENSION_WINDOW_WEEKS` and others) were not run. If a `PASSPORT_VALIDITY_MONTHS_4Y` row says 54, a Visa Team Head must edit it: the code default does not overwrite rows.
- PP-1324 link with police clearance (PP-1012): out of scope until PP-1012 is built.
- PP-1005 "edits reflect in previously generated batches": not built; to confirm with the client.

## How to test
1. System Config shows 4-year = 54 (the production row should already say 54).
2. Employee with about 40 months of passport left: tracker shows the checkbox. Select 3 years, submit: refused with "Passport must be valid for 42 months for a 3-year renewal". Select 1 year: accepted.
3. Same in the single Extend RV dialog and the bulk dialog; 4 Years is offered and needs 54 months.
Automated: `cd backend && npm test` (new: `visa/utils/__tests__/passportValidity.test.ts`, `visa/services/__tests__/extendRv.years.test.ts`; they fail on the old code).

### Verification checklist

- ✅ 1. System Config shows 4-year = 54.
- ✅ 2. Employee with ~40 months of passport left: tracker shows the checkbox; selecting 3 years and submitting is refused with `"Passport must be valid for 42 months for a 3-year renewal"`, while selecting 1 year is accepted.
- ✅ 3. Single Extend RV dialog and bulk dialog both offer the 4 Years option and require 54 months of passport validity.
- ✅ 4. Automated: `cd backend && npx vitest run src/modules/visa/utils/__tests__/passportValidity.test.ts src/modules/visa/services/__tests__/extendRv.years.test.ts`.

## Risks
- Old browser tabs (without `contractYears`) get a 400 from submit until refreshed.
- A System Config row that says 48 would apply instead of the 54 default: check it with a read-only look.
- Eligibility without years is now always the 1-year rule: employees whose current visa is 2-4 years were previously held to a stricter minimum at the tracker.

## Rollback
Revert the commits and redeploy backend and client together. No data or migration involved.
