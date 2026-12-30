# War Room Findings

- **HR Ops promotion letters access:** HR Ops does not have access to view or download the promotion letters.
# Findings

## Letter cancel / withdraw (`war-room/letter-cancel-withdraw`)

### HR Ops view of a letter with a pending cancellation
- Checklist item: "While pending, HR Ops cannot generate it and it is not in their queue" (✅ pass).
- On the HR Ops official letters page (`/hr-ops/official-letters`), the request appears in the **All Letters** tab with the status **"Cancellation pending"**.
- It does **not** appear in the **Awaiting Generation** tab.

### HR Ops view after the Division Head approves the cancellation
- Checklist item: "Division Head approves → Cancelled, gone from the HR Ops queue" (✅ pass).
- After the Division Head approves, the request shows in the **All Letters** tab of the HR Ops official letters page (`/hr-ops/official-letters`) with the status **"Cancelled"**.
- It is no longer in the **Awaiting Generation** tab.

### Who cancelled it and when are missing after approval (❌ fail)
- Checklist item: "After approval, the card shows who cancelled it and when" (❌ fail).
- **Division Head dashboard** (`/division-head/official-letters`, "Cancel / Withdraw Requests" card): the **requested time** and the **cancelled time** are not visible.
- **Division ER dashboard** (`/division-er/official-letters`): **requested by**, **cancelled by** and the **cancelled time** are not visible.
- **HR Ops dashboard** (`/hr-ops/official-letters`): **requested by**, **cancelled by** and the **cancelled time** are not visible.
# War room findings

## HR Ops Onboarding Allowance Review page: error handler references undefined `err`
Branch: `war-room/reject-and-return` (commit `bb3f42bd`)
File: `client/src/app/(dashboard)/hr-ops/onboarding-allowance-review/page.tsx`, `fetchData`, around lines 96-97

```ts
} catch {
  console.error(err);   // err is not defined in this scope
  setRows([]);
}
```

**Impact:** when `getPendingOnboardingAllowanceReviews` fails (network error, 401/500), the catch block throws a `ReferenceError`. `setRows([])` never runs and `fetchData`'s promise rejects (unhandled). `finally` still clears the loading state, so the page shows the previous rows (or an empty table on first load) with no error message to the user. Not visible in normal use; only when the list request fails.

**Fix:** bind the error:
```ts
} catch (err) {
  console.error(err);
  setRows([]);
}
```

**Minor, same file:** `fetchData(page)` is called with an argument, but `fetchData` takes none (`useCallback(async () => …)`), and the list is paginated on the client. Harmless, but `fetchData()` is clearer. A TypeScript build may flag it, depending on settings.

## Offer Letter (Local) return: notification shows the candidate's UUID instead of their name
Branch: `war-room/reject-and-return` (Return button added in commit `10784ec3`)
File: `backend/src/modules/onboarding/services/seniorManagerHr.service.ts`, `_processCandidateCorrection`, around line 2890

**Tested:** logged in as General HR Manager, opened Signatory Documents > Offer Letter (Local) and returned a row with a remark.

**Result:** the target role is notified, but the notification text shows the candidate's internal ID (a UUID) instead of the candidate's name:

> A correction has been requested for candidate ID `<candidate UUID>`. Please review the comments and update the onboarding details.

Users can't tell which candidate that is, and internal IDs should not be shown to users.

**Cause:** when the target is any role other than Division ER / Division Head, the message is built from `candidateId`:
```ts
message: `A correction has been requested for candidate ID ${candidateId}. Please review the comments and update the onboarding details.`,
```
(The Division ER / Division Head path uses `notifyCorrectionRequested` with the candidate's name, so it is not affected.)

**Fix:** use the candidate's name (already loaded as `candidate` at the top of the method), matching the other correction notifications, for example `visaTeamHead.service.ts`:
```ts
message: `A correction has been requested for candidate ${candidate.fullName} by ${rejectedBy.name}. Please review the comments and update the onboarding details.`,
```
Keep `candidateId` in the notification's `candidateId` and `redirectUrl` fields; only the visible text changes.

**Status:** "Target role is notified" works, but stays open until the message shows the name.

Branch: `war-room/approval-robustness` (PP-1337, PP-1338). Test steps and checklist: `approval-robustness.md`, "How to test".
Tested by: Sibasis Routray, 7 December 2026, on sandbox-sonar.portcitybpo.lk.

## Summary

| Step | Status | Result |
|---|---|---|
| 1. Senior Manager HR bulk approve 50 | Partly passed | 15 approved, 35 failed on sandbox data; batching and summary work |
| 2. Two tabs, stale list | Passed | Tab B showed "1 candidate(s) were already approved and were skipped", no red error |
| 3. Stale candidate, new error message | Passed | Tested with Request Correction on a stale list; new message shown, no internal role key |
| 4. General HR Manager bulk contract approval | Partly passed | 1 approved, 5 failed on sandbox data (contract not approved); bulk endpoint, per-candidate reasons and continue-after-failure work |
| 5. Candidate not marked joined | Not reproducible (expected) | All 10 candidates on the GM list are marked joined; the list hides the others |
| 6. GM role, repeat 4 | Partly passed | GM sees the sidebar item and list, bulk approve runs; all 10 failed on sandbox data (contract not approved) |
| Follow-up: bulk approve error text (`war-room/bulk-approve-error-text`) | Passed | Expat candidate without a visa process contract: red toast says "The contract document for this candidate has not been generated yet", no VISA-PROC-CON, no candidate ID |

## Overall result
- No defect found in this branch. Every new behaviour that the sandbox data allows was seen working: batching in steps of 5, skipped instead of error on a stale list, the plain-language "no longer waiting for your review" message, GM bulk approval for General HR Manager and GM with per-candidate reasons, the GM sidebar item, and the approval recorded under the GM step.
- Partly passed only because of sandbox data: most Expat candidates have no VISA-PROC-CON document (step 1) and most GM-step candidates have no approved General Employment Contract (steps 4 and 6). Only one GM-step candidate (Jordan Zane) could be approved.
- Contract e-mail confirmed in Mailpit for the one GM approval (Jordan Zane): one e-mail, correct contract period, PDF attached, no duplicate. Not checked: candidate notification.
- Existing issues found along the way (not from this branch) are listed under "Other observations".

## Step 1: Senior Manager HR bulk approve 50
- User: Senior Manager HR (`senior_manager_hr.1`), list `/executive/pending`, 50 rows per page, all 50 Expat, signature uploaded, remark "testing".
- Batching works: progress went 0/50, 5/50, 10/50, 15/50 … then one summary.
- Time: about 2 minutes for 50 (12:16:43 to 12:18:42). The guide reported about 5 minutes for 45 before.
- Summary: 15 approved (green toast), 35 failed (red toast naming each candidate and the reason, "…and 32 more" for the rest).
- Failure reason for all 35: "No existing VISA-PROC-CON document found for candidate <id>". The sandbox Expat candidates have no visa process contract document. The error comes from the existing Senior Manager HR expat approve (`seniorManagerHr.service.ts`), not from this branch. The failed candidates were rolled back and stay pending.
- After refresh the pending list shows 100 entries, with the 35 failed candidates still listed. Not yet confirmed that the 15 approved ones left the list (pending count before the run not recorded).

## Step 2: Same list in two tabs
- User: Senior Manager HR (`senior_manager_hr.1`), `/executive/pending?limit=50&page=2` open in tab A and tab B.
- First try used Morgan Heath and Xen North from page 1: both failed in tab A and tab B with "No existing VISA-PROC-CON document found" (sandbox data, same as step 1), so nothing could be skipped. Not counted.
- Retry with candidates from page 2: approved in tab A and waited for the summary, then approved the same selection in tab B without refreshing.
- Tab B result: grey toast "1 candidate(s) were already approved and were skipped". No red error.
- Passed.

## Step 3: Stale candidate, new error message
- The step as written (approve from a stale detail page) cannot be done in the UI: the Senior Manager HR detail page shows no approve or reject button (`ActionButtons.tsx` hides "OK to Proceed" for Senior Manager HR and the Request Correction button there is commented out). Tested instead with Request Correction from a stale list, which runs the same check and throws the same error.
- User: Senior Manager HR (`senior_manager_hr.1`), `/executive/pending?limit=50&page=2` in tab A and tab B.
- First try (12:53, not counted): tab A approved 1 candidate (Zion Yates); tab B showed "Correction requested for 1 candidate(s)" and the pending count dropped from 96 to 95. Most likely tab B's list had reloaded and a different, still pending candidate was ticked, so a real correction was sent in the sandbox. Which candidate was returned is not confirmed; check the timelines if the sandbox data matters.
- Retry (12:59): tab A approved one candidate; tab B, not refreshed, ticked the same candidate, Request Correction to Visa Team Head, comment entered, Confirm Request.
- Tab B result: red toast "This candidate is no longer waiting for your review (senior manager hr). It may already have been approved, rejected or moved to another step. Please refresh the list." No `SENIOR_MANAGER_HR` text. No correction sent.
- Passed.

## Step 4: General HR Manager bulk contract approval
- User: General HR Manager (Alex Fenn, `general_hr_manager.1`), 14:20.
- Sidebar Approvals > "Employment C…" opens `/executive/gm-approvals` ("General Manager Approvals").
- Page shows the new subtitle "select several to approve them together, or open one to review its contract", so the sandbox runs this branch.
- Every row has a checkbox, plus a header checkbox. All listed candidates are Local, status In Progress.
- Selecting rows shows "OK to Proceed (1)", "(2)" …; header checkbox shows partial selection. No "Request Correction" button (Senior Manager HR only), as expected.
- GM list count: 11 pending ("Showing 1-10 of 11 entries"). Count before this branch not known.
- 14:27: selected 6 (Noel Abbot, Wren Eaton, Morgan Frost, Jordan Zane, Hollis Upton, Bay Orr), "OK to Proceed (6)", confirmed.
- Result: green "1 candidate(s) approved successfully" (Jordan Zane) and red "5 candidate(s) could not be approved", each "General Employment Contract is not approved yet" (Noel Abbot, Wren Eaton, Morgan Frost, …and 2 more: Hollis Upton, Bay Orr).
- The failures are sandbox data: those candidates' General Employment Contract document is not approved. GmApprove's existing pre-check rejects them with a readable message.
- Jordan Zane was 4th in the selection, after three failures, so the loop continues after a failure as designed.
- After the run the list shows 10 pending (11 minus Jordan Zane).
- Jordan Zane's Approval History shows "APPROVED, Step 6 • GM, Alex Fenn, Dec 7, 2026, 2:27:47 PM". The approval is recorded under the GM role even though the user is General HR Manager, as designed (the controller maps General HR Manager to GM, same as single approve).
- Approval modal (checked 14:36 with 1 candidate selected): "OK to Proceed — Confirm approval for 1 selected candidate", green "Signature from Profile" box with "Same as approving a single contract" (new GM text), upload option (fakesign2.png), optional remark, "Confirm Approval". As expected.
- 14:38: one more GM bulk run with 1 candidate: red "1 candidate(s) could not be approved — Iris Rowe: General Employment Contract is not approved yet". Same sandbox data cause. (Iris Rowe is the 10th row on the list; the 14:36 modal screenshot had Hollis Upton selected, most likely cancelled, and the 14:38 run used Iris Rowe. The client takes the name from the same list as the IDs, so the toast names the candidate sent.)

## Step 5: Candidate not marked joined
- Method: GmApprove checks "Pending Division ER to mark joined" before the contract check, so any candidate that fails with "General Employment Contract is not approved yet" (or is approved) is already marked joined.
- From step 4 runs: Noel Abbot, Wren Eaton, Morgan Frost, Hollis Upton, Bay Orr, Iris Rowe failed on the contract; Jordan Zane approved. All joined.
- 14:44, General HR Manager, bulk approve of the other 4 (Xen Brook, Casey Dunn, Lane Eaton, Reese Knox): "4 candidate(s) could not be approved". Xen Brook, Casey Dunn, Lane Eaton: "General Employment Contract is not approved yet". Reese Knox hidden behind "…and 1 more" (the toast shows the first 3 reasons only).
- 14:46, Reese Knox alone: "General Employment Contract is not approved yet". Joined.
- Result: every candidate on the GM list (10 pending plus Jordan Zane) is marked joined. No candidate without "joined" can be selected from the list, so the "Pending Division ER to mark joined" case is not reproducible in the UI. Recorded as "not reproducible, list hides them", as the guide expected.

## Step 6: GM role
- 14:52: logged in as GM (`gm.1@sandbox.invalid`). Executive Dashboard shows Pending Review 10.
- User shown as Gale Mayer (`gm.1@sandbox.invalid`).
- Sidebar Approvals now lists "Employment C…" (tooltip "Employment Contract Approval (Local Employees)"), linking to `/executive/gm-approvals`. New for GM on this branch.
- 14:54: `/executive/gm-approvals` loads for GM with the same 10 candidates as General HR Manager, each with a checkbox, plus the header checkbox.
- 14:55: selected all 10, OK to Proceed, Confirm Approval. Red toast "10 candidate(s) could not be approved", each "General Employment Contract is not approved yet" (Noel Abbot, Wren Eaton, Morgan Frost, …and 7 more). Same sandbox data cause as step 4. No candidate could be approved, so "success summary, they leave Pending" is not shown for GM; the approval path itself was shown working in step 4 (General HR Manager approves as GM).
- (An earlier login attempt used a mistyped e-mail; login lockout is counted per e-mail, so the GM account was not affected.)

## Follow-up: bulk approve error text
- Branch: `war-room/bulk-approve-error-text`, stacked on `war-room/approval-robustness`. Note: `bulk-approve-error-text.md`.
- Fixes the step 1 failure text "No existing VISA-PROC-CON document found for candidate <id>", which showed an internal document code and the candidate ID.
- Test: Senior Manager HR, `/executive/pending`, bulk approve an Expat candidate that has no visa process contract.
- Result, checked in the frontend: the red toast shows exactly "Jordan Quaill: The contract document for this candidate has not been generated yet". Nothing else is in the message: the old `VISA-PROC-CON` code and the candidate ID no longer appear.
- Passed.

## Observations from step 4
- The GM list hides candidates the onboarding reviewer has not confirmed, but still shows candidates whose General Employment Contract is not approved. Those can never be approved from the list and fail in bulk with "General Employment Contract is not approved yet". Not a bug in this branch; a possible follow-up is to hide or flag them the same way.

## Contract e-mail (Mailpit)
- Sandbox mail is captured in Mailpit at `/mailpit/`.
- "Your CONTRACT Contract - Port City BPO" to `employee.7829@sandbox.invalid` (Jordan Zane), received about 14:27, the time of his GM bulk approval, with an attachment. So the contract e-mail is queued after a bulk GM approval commits.
- No contract e-mails for the candidates that failed in steps 4 to 6, as expected.
- Opened (15:14): from `sandbox@sandbox.invalid`, Mon 7 Dec 2026 2:27 pm, "Dear Jordan Zane … Contract Period: 2026-09-01 – 2027-09-01", 1 attachment, a PDF named "General Employmen…" (General Employment Contract). The whole e-mail is 3.5 kB, so the PDF is very small (likely a sandbox placeholder file; content not opened).
- Mailpit search for `employee.7829`: exactly one contract e-mail. No duplicate.

## Other observations
- Senior Manager HR detail page has no approve or reject action, and the Request Correction button there is commented out (not from this branch).
- For General HR Manager at the Senior Manager HR step, the detail page "OK to Proceed" calls `POST /onboarding/:candidateId/senior-manager-hr/approve`, but that backend route is commented out in `seniorManagerHr.routes.ts` (since commit `8e1fe4960`). The button would fail with a 404. Not from this branch; not tested in the UI.

## Discontinuations 403 responses expose `requiredRoles` (`war-room/sec-hris-authz`)
- **Tested:** Logged in as `EMPLOYEE` and called:
  1. `GET /api/v1/hris/discontinuations`
  2. `POST /api/v1/hris/discontinuations/265c3683-474a-4bcc-95e0-471d312fbe9e/finalize`
- **Result:** Both return `403`, and the response JSON includes both `currentRole` and the full `requiredRoles` array:
  - `GET /api/v1/hris/discontinuations`:
    ```json
    {
      "success": false,
      "message": "You don't have permission to access this resource",
      "currentRole": "EMPLOYEE",
      "requiredRoles": ["SUPER_ADMIN","HR_OPS","HR_MANAGER","SENIOR_MANAGER_HR","GM","GENERAL_HR_MANAGER","CEO","COO","DIVISION_ER","DIVISION_HEAD","HRBP","HRBP_HEAD","PAYROLL_HEAD","PAYROLL_TEAM","ANALYST","VISA_TEAM","VISA_TEAM_HEAD"]
    }
    ```
  - `POST /api/v1/hris/discontinuations/265c3683-474a-4bcc-95e0-471d312fbe9e/finalize`:
    ```json
    {
      "success": false,
      "message": "You don't have permission to access this resource",
      "currentRole": "EMPLOYEE",
      "requiredRoles": ["SUPER_ADMIN","HR_OPS","HR_MANAGER","GM","GENERAL_HR_MANAGER"]
    }
    ```
- **Issue:** Exposing `requiredRoles` in 403 responses leaks the full list of authorized roles for protected endpoints to unauthorized callers.
