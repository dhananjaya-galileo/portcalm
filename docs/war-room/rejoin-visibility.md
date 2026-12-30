# Rejoin visibility: previous employment for Reviewer/Approver, HRBP pending list
Branch: `war-room/rejoin-visibility` (cut from `release/weekly/2026-12-03`, with `war-room/test-env` merged for the test setup). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
1. PP-1049: `GET /onboarding/candidate/:id` (`CandidateService.getCandidateById`) now returns `previousEmployment` for a rejoin when the viewer is Onboarding Reviewer, Onboarding Approver, General HR Manager or Super Admin. For everyone else, and for non-rejoin candidates, it is `null`. View only.
   - New repository method `EmployeeRepository.findPreviousEmploymentSummary` with an explicit `select`.
   - New `services/previousEmployment.util.ts`: the explicit role list and `buildPreviousEmploymentView`, which copies a whitelist of fields (a second guard: widening the select later still cannot leak anything).
   - Client: read-only "Previous Employment (view only)" card at the top of the Employment tab in `OnboardingCandidateDetailsView.tsx`, red "Blacklisted" badge. This shared view is used by the Onboarding Reviewer and Approver pages.
2. PP-1074 extra defect: `HrbpService.getRejoinPendingApprovals` now also excludes `CANCELLED` forms from the HRBP Pending tab.

Fields returned: employee id/no, designation, division and subdivision (code and name), commencement/joining/contract end dates, last working day, date of inactive, employment status, exit reason, remark, blacklist flag/reason/date, rejoin history (rejoin date, previous inactive date, previous subdivision code, previous designation id, remarks).
Never returned: NIC/passport, bank details, salary, addresses, contact details, email, date of birth, documents.

Tests: `backend/src/modules/onboarding/services/__tests__/previousEmployment.test.ts` (21 tests, mocks only). Forbidden-field tests fail if the builder spreads the row; the CANCELLED test fails without the hrbp change.

## Jira
PP-1049, PP-1074 (guide `B/cluster-05-rejoin-visibility.md`).

## Assumptions taken from the guide's recommendations (humans to confirm)
- Role list: `ONBOARDING_REVIEWER`, `ONBOARDING_APPROVER`, `GENERAL_HR_MANAGER` and `SUPER_ADMIN` all get it (guide recommends both Approver and GM HR). The guide says "from the Onboarding Review stage": there is no stage check, a Reviewer/Approver opening the candidate at any stage sees it.
- Field list follows the guide; bank details and salary are not sent. `remark` (Employee remark) is included as the guide lists it; it is free text, so confirm it holds nothing the client does not want shown.
- Exit reason = reason of the latest APPROVED resignation, else `Employee.reasonForInactive`. Last working day = discontinuation last working day, else confirmed LWD, else date of inactive.
- Exit TYPE: the resignation model has no type column, so it is not returned. Performance review remarks: out of scope per the guide (needs client confirmation).
- Rejoin history shows `previousDesignationId` as a raw id (no name lookup); small follow-up if the client wants a name.
- PP-1074: the empty list was assumed correct (inbox scoped to the PREVIOUS subdivision; bf61f6397 fixed the timeline name). Not proven against the original record.

## Not changed
- Timeline/inbox user-set difference (`onboarding.notification.service.ts` vs `hrbpData.repository.ts`) and the null `previousSubdivisionCode` case: described in the guide as checks if UAT still fails; not touched.
- No separate GM HR page was found in the client that uses a different component; GM HR gets the data from the API, and the UI card exists only in the shared Reviewer/Approver view. Needs a UAT look.
- HRBP review (`getReview`) still returns its own full previous-employment record; unchanged.

## How to test
1. As Onboarding Reviewer open a rejoin candidate, Employment tab: card with the fields above and no edit controls; Blacklisted badge when flagged. Repeat as Approver. A new (non-rejoin) candidate: no card. Division ER opening the same API: `previousEmployment` null.
2. Check the network response contains none of NIC, passport, bank, salary, address.
3. Cancel a rejoin that sits at the HRBP step: it leaves Rejoin Approvals > Pending.
Automated: `cd backend && npm test`.

## Risks
Exposes blacklist and exit remarks to more roles; the role list is explicit in `previousEmployment.util.ts`. Client type check: 101 errors both before and after (same list).

## Rollback
Revert the commits. No migration.
