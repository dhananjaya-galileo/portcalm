# Reject / return on HR Ops letters, allowance review and the local offer letter
Branch: `war-room/reject-and-return` (cut from `release/weekly/2026-12-03`, with `war-room/test-env` merged in for the test config). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.
Merge order: this branch first. `war-room/letter-cancel-withdraw` is stacked on it (same Prisma enum and model) and must be merged after it.

## What this changes
- HR Ops can reject an official letter request (status `PENDING_GENERATION`) and the configured approver can reject at `PENDING_APPROVAL`. New route `PATCH /official-letter/:id/reject` (Zod `RejectSchema`: reason, trimmed, 5 to 1000 characters; roles HR_OPS, HR_MANAGER, SENIOR_MANAGER_HR, GM, CEO, COO, GENERAL_HR_MANAGER, SUPER_ADMIN; the service then checks the actor is entitled to act at the current step). The update is conditional on the current status, so two users cannot both act (second gets 409). The initiator is notified with the reason (`notifyUserById`; self-service requests notify the employee). Audit entry `REJECT`. The request becomes `REJECTED` and is closed; a new request goes through the normal flow.
- Onboarding allowance review: `POST /onboarding/hr-ops/:candidateId/reject-allowance-review` (HR Ops roles, Zod reason). Refused if the allowance letter already exists (409) or a rejection is already open (409). Division ER and Division Head of the candidate's division are notified. `confirm-allowance-review` now returns 409 while a rejection is open. `GET /onboarding/hr-ops/pending` returns `openRejection` per row. New Division ER / Head routes `GET /onboarding/hr-ops/allowance-rejections` (scoped to their division) and `POST /onboarding/hr-ops/:candidateId/resubmit-allowance-review` close the rejection and notify HR Ops. The new logic is in a new service and repository (`hrOpsAllowance.service.ts`, `hrOpsAllowance.repository.ts`); the old controller code that calls Prisma directly was left alone.
- Client service "other requests" report: a `REJECTED` letter is counted under Official Letters only (not "pending approval") and has no aging. Without this it would have looked like an ever-ageing pending approval.
- Client: Reject button and reason dialog on HR Ops Official Letters, on the approver (executive) Official Letters page and on the Onboarding Allowance Review page; "Rejected" badge and reason on the HR Ops, Division ER, Division Head, HRBP, HRBP Head and employee official letters pages; new "Rejected Allowance Reviews" page (Division ER and Division Head sidebars) with "Resubmit to HR Ops".
- Slice A (PP-964, local offer letter), client only: a "Return" button next to Sign & Approve on Signatory Documents for `OFFER-LOCAL`, shown to SENIOR_MANAGER_HR and GENERAL_HR_MANAGER, with "Send to" (Onboarding Approver, Onboarding Reviewer, Division ER, Division Head) and a mandatory remark. It calls the existing `bulkRequestCorrection`, which already does history and notification. No backend change.

## Jira
PP-1060 (reject on HR Ops letters and allowance review), PP-964 (return on signatory documents: the local offer letter only).

## Migration
Folder `backend/prisma/migrations/20261205120000_hr_ops_rejection/migration.sql`, produced offline with `prisma migrate diff --from-schema <release schema> --to-schema <new schema> --script` (no database contacted). Unedited Prisma output:
```sql
ALTER TYPE "OfficialLetterStatus" ADD VALUE 'REJECTED';
ALTER TABLE "OfficialLetterRequest" ADD COLUMN "rejectedAt" TIMESTAMP(3), ADD COLUMN "rejectedBy" TEXT,
  ADD COLUMN "rejectedByRole" TEXT, ADD COLUMN "rejectionReason" TEXT;
CREATE TABLE "OnboardingAllowanceRejection" ("id" TEXT NOT NULL, "candidateId" TEXT NOT NULL, "reason" TEXT NOT NULL,
  "rejectedBy" TEXT NOT NULL, "rejectedByRole" TEXT NOT NULL, "rejectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3), "closedBy" TEXT, CONSTRAINT "OnboardingAllowanceRejection_pkey" PRIMARY KEY ("id"));
CREATE INDEX "OnboardingAllowanceRejection_candidateId_closedAt_idx" ON "OnboardingAllowanceRejection"("candidateId", "closedAt");
```
(The real file is the formatted Prisma output.) Additive only: one enum value, four nullable columns, one new table and index. No drop, rename, NOT NULL without default or data rewrite. The enum value is only added here; no statement in the migration uses it.
Order: run `prisma migrate deploy` before the new backend starts (the new client sends `REJECTED`). Migration timestamp is after `20261202200500`.
Rollback: revert the code. Leave the columns, table and enum value in place (Postgres cannot drop an enum value anyway). Before rolling back, find `OfficialLetterRequest` rows with `status = 'REJECTED'` and decide what to do with them (an older Prisma client cannot read the unknown enum value and the old client shows an unknown status as "Pending Approval"); they are closed requests, so the safest is to roll back only once none are in use or to keep the new build. Open `OnboardingAllowanceRejection` rows are ignored by the old code (old confirm would work again).

## Assumptions taken (guide's recommended option)
1. PP-964 local offer letter uses the existing return, no migration. Division ER and Division Head were added as targets in the dialog next to the two onboarding roles, as the guide's step 1 lists (the existing endpoint accepts them; not run end to end).
2. Supervisor-initiated requests: reject works for any request whatever the initiator (decision 5). The rejection is not restricted by initiator role.
3. Allowance review "new request" (decision 6): the rejection stays open until the Division ER / Head presses "Resubmit". There is no auto-close on editing allowances (the action that edits post-joining allowances was not located).
4. A rejection by HR Ops of a letter that needs an approver is only shown to the approver as history when the approver rejected it (HR Ops rejections at generation do not appear in approver history). This is a small narrowing of the guide's "add REJECTED to the approver status list".
5. `OnboardingAllowanceRejection.candidateId` is a plain string, no foreign key (as in the guide); an extra nullable `closedBy` column records who resubmitted.
6. Resubmit is available to DIVISION_ER, DIVISION_HEAD and SUPER_ADMIN, checked against the candidate's division and subdivision scope.
7. Rejecting letters with `postApprovalHooks`: the hook map is empty in this code base, so no owning module is left waiting.

## What is NOT done (needs a human decision)
- Slice C (guide step 8): return for General Contract, Allowance Entitlement and Termination signatory documents, the `SignatoryDocumentReturn` table, and the GM `request-correction` route. Needs the client's answers to decisions 2 to 4 (who is the "previous approver", which other screens, whether GM, CEO, COO, Manager HR need Return on the offer letter). No migration for it is in this branch.
- GM Employment Contract Approval request-correction (decision 4) and the "message says rejected by division head" fix, same reason.
- The allowance approver showing NOT CONFIGURED is a data/rule check (read-only SQL in the guide), not code.

## How to test
Automated: `cd backend && npx prisma generate && NODE_ENV=development npx vitest run` (new: `officialLetter.reject.test.ts`, `hrOpsAllowance.reject.test.ts`, `classifyLetter.test.ts`).
Manual (UAT):
1. Division ER raises a letter. HR Ops > Official Letters > Reject with an empty reason: blocked; with a reason: the card leaves "Awaiting Generation" and shows Rejected; the ER is notified and sees the reason.
2. ER raises the same letter again: new request, normal flow.
3. HR Ops > Onboarding Allowance Review > Reject: Confirm is replaced by "Rejected: reason"; ER and Head are notified; they open "Rejected Allowance Reviews" and Resubmit; HR Ops can then Confirm & Generate.
4. Audit log shows request, rejection, reason, user, date.
5. As General HR Manager open Signatory Documents > Offer Letter (Local) > Return with a remark: the row disappears, the target role is notified, the candidate timeline shows the remark. Runtime behaviour of the existing return from a GM-HR login was not verified.
Deploy backend and client together (old clients show an unknown status as "Pending Approval").

### Testing checklist
✅ pass, ❌ fail
Automated
- [✅] `npx prisma generate` runs without errors
- [✅] `officialLetter.reject.test.ts` passes
- [✅] `hrOpsAllowance.reject.test.ts` passes
- [✅] `classifyLetter.test.ts` passes
- [✅] Full `vitest run` passes

Official letter reject (HR Ops)
- [✅] Division ER raises a letter; it appears under HR Ops > Official Letters > "Awaiting Generation"
- [✅] Reject with an empty reason is blocked
- [✅] Reject with a reason succeeds
- [✅] Card leaves "Awaiting Generation" and shows Rejected
- [✅] Division ER receives a notification
- [✅] Division ER sees the rejection reason

Raise again after rejection
- [✅] Division ER raises the same letter again
- [✅] It is created as a new request and follows the normal flow

Onboarding allowance review reject and resubmit
- [✅] HR Ops > Onboarding Allowance Review > Reject succeeds
- [✅] Confirm button is replaced by "Rejected: reason"
- [✅] Division ER is notified
- [✅] Division Head is notified
- [✅] ER / Head can open "Rejected Allowance Reviews" and see the row
- [✅] ER / Head can press Resubmit
- [✅] After resubmit, HR Ops can Confirm & Generate

Audit log
- [✅] Shows the request
- [✅] Shows the rejection with reason, user and date

Offer Letter (Local) return (General HR Manager)
- [✅] Log in as General HR Manager; open Signatory Documents > Offer Letter (Local)
- [✅] Return with a remark succeeds
- [✅] Row disappears from the list
- [✅] Target role is notified
- [✅] Candidate timeline shows the remark
- [✅] Note: runtime behaviour of the return from a GM-HR login was not verified before; confirm it works

## Risks
Other readers of official letter status: `clientService.repository.ts` and `clientServiceOtherRequests.service.ts` were handled; `executive.service.ts` only counts `PENDING_APPROVAL`, so it is unaffected.

## Rollback
Revert the commits; see Migration for the database side.
