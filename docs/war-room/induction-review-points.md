# Induction module: client review points of 28 Nov (PP-955)
Branch: `war-room/induction-review-points` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Point 1 only (the one traced to code): Client Service Team and Client Service Head now see new-joiner inductions as well as refreshers, read only, in their own sub-divisions.
- `backend/src/modules/induction/services/inductionWorkflow.service.ts`: `resolveUserScope` returns `isRefresherOnly: false` for the two Client Service roles. `isReadOnly: true` and the sub-division scope are unchanged. The only two readers of the flag (list query in the same file, dashboard query in `inductionDashboard.service.ts`) now apply the normal `inductionType` filter for these roles.
- `client/src/components/modules/induction/InductionWorkspace.tsx`: the Client Service tab no longer passes `refresherOnly` to the booking tab (so the New Joiners / Annual Refreshers / All switch shows), and the tab label is "Induction Status (View Only)" instead of "Annual Refreshers (View Only)". `readOnly` is still passed, so booking, cancel and acknowledge-on-behalf stay disabled.
- Test: `backend/src/modules/induction/services/__tests__/inductionScope.test.ts` (5 tests: scope for both roles, dashboard and list queries no longer force REFRESHER, booking still refused with 403). 4 of the 5 fail on the old code and pass with the fix; the 403 test passes both ways because that behaviour was not changed.

## Assumptions to confirm (guide "Decide before coding", recommended option taken)
1. Client Service Team and Head see both induction types, read only, in their own sub-divisions (guide's proposed "yes"). This exposes new-joiner names to Client Service across their sub-divisions: confirm that is intended.
2. The Client Service tab label wording "Induction Status (View Only)" is mine.
3. Cancel cut-off, seat vs slot, advance window: NOT changed. These are admin settings (`cancellationCutoffDays`, 0 to 30, in Induction Setup), not code constants. The client gave conflicting answers (cut-off 3 days vs 1 to 2 days); the guide's rule is that the latest answer wins and the client should confirm one table of values on the ticket. Open values, to be filled in on the ticket and set in Setup & Flow Config by an admin:

   | Setting | Value |
   |---|---|
   | Cancel cut-off (days before session) | OPEN, client to confirm |
   | Seat vs slot capacity wording | OPEN, client to confirm |
   | Advance booking window | OPEN, client to confirm |

## Not done
- Point 2 (division and sub-division filters and breakdown on Onboarding Team and HRBP dashboards): needs UAT to see what the dashboard sends. Code read only shows `inductionDashboard.service.ts` accepts `divisionCode` and `subdivisionCode`; whether `InductionDashboardTab.tsx` offers the selects and a breakdown table was not checked. If missing, the guide proposes selects plus a grouped-counts endpoint.
- Point 3 (in-app notifications not appearing): needs the read-only `Notification` SQL on UAT and a socket check.
- Point 4 (17 emails): needs sending each in UAT and checking the Brevo log. No template was read.
- Reply to the client's 30 Nov comment: not posted.

## How to test
1. Log in as a Client Service Team or Head user who owns sub-divisions with both new joiners and refreshers. The Induction page shows one tab "Induction Status (View Only)" with New Joiners, Annual Refreshers and All; both types list, only for the user's sub-divisions.
2. No book, cancel or acknowledge actions are enabled; a direct API booking call returns 403 "Your role has view-only access."
3. Other roles (Division ER, Onboarding Reviewer) are unchanged.
Automated: `cd backend && npm test`.

### Test checklist
✅ Tick the box when a check passes. ❌ If it fails, leave it unticked and write what happened after "Result:".

- ✅ **Client Service Team: one tab.** The Induction page shows one tab "Induction Status (View Only)". Result:
- ✅ **Client Service Head: one tab.** The Induction page shows one tab "Induction Status (View Only)". Result:
- ✅ **Type switch shows.** The tab has New Joiners, Annual Refreshers and All. Result:
- ✅ **New joiners list.** New Joiners shows new-joiner inductions. Result:
- ✅ **Refreshers list.** Annual Refreshers shows refresher inductions. Result:
- ✅ **All lists both.** All shows both types. Result:
- ✅ **Own sub-divisions only.** Only the user's own sub-divisions appear, with no others. Result:
- ✅ **No actions.** Book, cancel and acknowledge-on-behalf are all disabled. Result:
- ✅ **API booking refused.** A direct API booking call returns 403. The route stops Client Service before the service, so the message is "You don't have permission to access this resource" (the "Your role has view-only access." text is only reached by calling the service directly, as the unit test does). Result: Refused with 403 and that message. Checklist wording corrected 8 Dec; not a defect, see finding.md.
- ✅ **Division ER unchanged.** Division ER sees and does the same as before. Result:
- ✅ **Onboarding Reviewer unchanged.** Onboarding Reviewer sees and does the same as before. Result:
- ✅ **Automated tests.** `cd backend && npm test` passes, including the 5 tests in `inductionScope.test.ts`. Result: 53 of 53 tests pass. The 9 failed files were compiled copies under `dist/` left by `npm run build` (setup problem, not this branch); `release/weekly/2026-12-03` already limits Vitest to `src` (dc80c55f0). Delete `backend/dist` and rerun. See finding.md.

## Risks
Client Service data exposure as in assumption 1.

## Rollback
Revert the commit. Backend and client redeploy.

## Update 7 Dec 2026 (bug found in sandbox testing)
Finding: a Client Service user without an active sub-division assignment got a 500 on the Induction page and on Audit & Reminders. `buildScopeWhere()` returned `{ id: "__NO_MATCH__" }` for "nothing assigned"; the id column is a UUID, so the database rejected the value.
Fix: it now returns `{ id: { in: [] } }` (matches nothing), and `buildRequestWhere()` returns `empty: true` early when the user has no division and no sub-division, so the list and the dashboard do not query at all. The empty states now say the list is limited to the assigned sub-divisions and tell the user to ask the administrator to check the assignment (Induction Status and Audit & Reminders tabs). One new test in `inductionScope.test.ts`.
To re-test: log in as a Client Service user with no sub-division assigned: both tabs show the message, no error.
