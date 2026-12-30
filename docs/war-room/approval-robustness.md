# Approval robustness: clear bulk-approve errors and GM bulk contract approval
Branch: `war-room/approval-robustness` (cut from `release/weekly/2026-12-03`, with `war-room/test-env` merged). Written for the devs who review and merge it. Part of the Sonar war room, December 2026. Fix group C-C01.

## What this changes
PP-1337 (error message):
- New helper `backend/src/utils/workflowErrors.ts` (`candidateNotInReviewError`). The 32 places that threw `Candidate is not in <ROLE> review` (11 services, onboarding and visa) now throw: "This candidate is no longer waiting for your review (<role>). It may already have been approved, rejected or moved to another step. Please refresh the list." Status stays 400. `grep -rn 'is not in \${' backend/src` returns nothing.
- `GmService.GmApprove`: the S3 download, the contract e-mail (`queueContractSend`) and the candidate notification now run after the database transaction, each in its own try/catch. A mail or S3 failure no longer rolls back, or reports as failed, an approval that is already committed.

PP-1338 (GM bulk approval):
- New `POST /onboarding/executive/gm/bulk-approve` (roles GM and GENERAL_HR_MANAGER, multipart with optional `signedImg`), validated by `validators/gmBulkApprove.schema.ts` (1 to 50 UUIDs, comment up to 2000 characters). Returns `{ success, message, data: { approved, skipped, failed } }`, the same shape as the Senior Manager bulk. Already approved candidates are skipped; operational errors (`ErrorHandler`) are returned as the reason; any other error is reported as "Unexpected error while approving this candidate".
- GM pending list (`executive.service.ts`) hides candidates the onboarding reviewer has not confirmed (they cannot be approved anyway). This changes the GM list counts.
- Client: `bulkGmApproveCandidates` in `api/executives/index.ts`; `bulkApproveCandidatesInBatches` takes the sender as a last parameter (default unchanged). `GeneralHRApprovalListPage.tsx`: checkboxes, select all, "OK to Proceed (n)" and the approval modal for both roles; "Request Correction" stays Senior Manager only. Sidebar item "Employment Contract Approval" now also lists `Role.GM`.
- The page diff is large because the modal lost one indentation level when its `isSMHR &&` wrapper was removed. `git diff -w` shows the real change.

Tests: `backend/src/modules/onboarding/services/__tests__/gm.bulkApprove.test.ts` (6 tests: summary split, non-operational error not echoed, missing form is failed and the loop goes on, committed approval survives S3 failure, schema checks) and `backend/src/utils/__tests__/workflowErrors.test.ts`. The four service tests fail on the old `gm.service.ts`.

## Jira
PP-1337, PP-1338.

## Assumptions taken from the guide's recommendations
1. Release owner has not confirmed which build production runs. Not decided here: if production lacks hotfix `76724f4b6`, releasing is the real fix for PP-1337. This branch only fixes the message and the post-commit side effects.
2. PP-1338 is a clean re-implementation (shared batching, guide's `bulkGmApprove` and validation), not a cherry-pick of `origin/feat/bulk-approve-gm-v3`. Not asked: whether Dhananjaya has newer work than `315cf1f7c`.
3. Hide candidates without reviewer confirmation from the GM list: kept (as on the branch). Tell the client about the changed counts.
4. The GM bulk modal asks for a signature like single approve (the confirm button needs a profile signature or an upload; the backend still does not apply it to the document, as its signing block is commented out). Signing is not changed.
5. `Role.GM` added to the sidebar item (the route already allowed GM).
6. Not done: the `approve-async` background job (`f84e52883`), any change for the 5 minute slowness of 45 candidates (guide says measure first), and the advisory lock around per-candidate approval.

## Not changed
`GmApprove` pre-checks and the signing block; Senior Manager bulk; reject paths other than the shared message. A candidate sitting at a different step is reported as failed with the new message in GM bulk (not as skipped), as the guide's code does.

## How to test
Automated: `cd backend && npm test`; `npx tsc --noEmit -p .`; client type check shows the same 101 baseline errors and none new.
Manual (UAT, per the guide):
1. Senior Manager HR: select 50 pending, OK to Proceed. Progress in steps of 5, then a summary. Record the total time.
2. Same list in two tabs: approve in A, then B. B shows "already approved and were skipped", no red error.
3. Approve one candidate from a stale detail page: message "no longer waiting for your review", no `SENIOR_MANAGER_HR` text.
4. General HR Manager, Executive > Employment Contract Approval: checkboxes and select all; approve 6. They leave Pending and 6 contract e-mails are queued.
5. Include one candidate that is not marked joined (if the list allows it): that one is listed as failed with the reason.
6. Repeat 4 as role GM.

### Sandbox test checklist

**Before you start**
- ✅ Sandbox runs this branch (General HR Manager's "Employment Contract Approval (Local Employees)" list shows checkboxes)
- ✅ Senior Manager HR test user can log in, with a signature on the profile
- [ ] General HR Manager test user can log in, with a signature on the profile
- [ ] GM test user can log in, with a signature on the profile
- [ ] Enough pending candidates: about 50 at Senior Manager HR and at least 6 at the GM step
- ✅ Sandbox mail queue can be opened (to count contract e-mails)

**1. Senior Manager HR: bulk approve 50**
- ✅ Log in as Senior Manager HR and open the pending approval list
- ✅ Select 50 candidates; "OK to Proceed (50)" appears
- ✅ Click it, add a comment, confirm
- ✅ Progress moves in steps of 5 (5/50, 10/50 … 50/50)
- [ ] Green summary: "50 candidate(s) approved successfully"
- [ ] The 50 have left the pending list after refresh
- ✅ Total time recorded

**2. Same list in two tabs (stale list)**
- ✅ Open the Senior Manager HR pending list in tab A and tab B
- ✅ Tab A: select 2 to 3 candidates and approve
- ✅ Tab B (not refreshed): select the same candidates and approve
- ✅ Tab B shows "N candidate(s) were already approved and were skipped" (grey toast, not red)
- ✅ No red error in tab B

**3. Stale candidate: new error message** (the Senior Manager HR detail page has no approve or reject action, so this is tested with Request Correction on a stale list)
- ✅ Open the Senior Manager HR pending list in tab A and tab B, same page
- ✅ Tab A: approve one candidate
- ✅ Tab B (not refreshed): tick the same candidate, Request Correction, confirm
- ✅ Message: "This candidate is no longer waiting for your review (senior manager hr). It may already have been approved, rejected or moved to another step. Please refresh the list."
- ✅ The text `SENIOR_MANAGER_HR` does not appear anywhere

**4. General HR Manager: bulk contract approval**
- ✅ Log in as General HR Manager
- ✅ Sidebar: Executive > "Employment Contract Approval (Local Employees)" opens `/executive/gm-approvals`
- ✅ Each row has a checkbox; the header checkbox selects all
- ✅ Select 6; "OK to Proceed (6)" appears
- ✅ "Request Correction" button is not shown (Senior Manager HR only)
- ✅ Approval modal shows the profile signature ("Same as approving a single contract")
- [ ] Confirm: "6 candidate(s) approved successfully"
- [ ] The 6 have left Pending after refresh
- ⏭️ Sandbox mail queue has exactly 6 contract e-mails (one per candidate, "General Employment Contract.pdf" attached) (skipped)
- [ ] Each of the 6 candidates got the "Onboarding Completed" notification

**5. Candidate not marked joined (only if the list shows one)**
- ✅ Check whether the GM list shows any candidate not marked joined by Division ER (expected: no, the list only shows reviewer-confirmed candidates)
- ⏭️ If one is shown: include it in a bulk approve; it is listed as failed with "Pending Division ER to mark joined", and the rest are approved (none shown)
- ✅ If none is shown: record "not reproducible, list hides them"

**6. GM role: repeat step 4**
- ✅ Log in as GM
- ✅ Sidebar shows "Employment Contract Approval (Local Employees)" (new for GM)
- ✅ Checkboxes, select all, "OK to Proceed (n)"
- [ ] Approve 6: success summary, they leave Pending
- ⏭️ Mail queue has 6 more contract e-mails (skipped)

**Result**
- [ ] All steps passed
- Tested by: ______  Date: ______
- Issues found: ______

## Risks
- Two simultaneous approvals can both pass the pre-check; the in-transaction role check does not lock the row. If duplicates appear, wrap per-candidate approval in `withAdvisoryLock`.
- One contract e-mail per candidate: check the mail queue after a 50 run.
- Because side effects now run after the commit, an e-mail that fails is only logged (`GM approval: contract e-mail not queued for candidate ...`). Check logs after release, there is no retry.
- Not verified: production build, run times, real S3 and mail behaviour, the client UI in a browser (type check only).

## Rollback
Revert the three commits. No migration, no data shape change. Deploy backend and client together (new endpoint).
