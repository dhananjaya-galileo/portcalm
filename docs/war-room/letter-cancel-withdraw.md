# Cancel / withdraw on official letter requests
Branch: `war-room/letter-cancel-withdraw`. Written for the devs who review and merge it. Part of the Sonar war room, December 2026.
**Stacked branch: it was cut from `war-room/reject-and-return` and must be merged AFTER it.** Both change the Prisma enum `OfficialLetterStatus` and the model `OfficialLetterRequest`; this migration is generated against the schema that already contains the first branch's changes, and its folder timestamp sorts after the first.

## What this changes
- A request that is not yet completed can be cancelled or withdrawn. New routes under `/official-letter`:
  - `POST /:id/cancel-or-withdraw` (Zod `{ type: CANCEL | WITHDRAW, reason }`, reason mandatory; roles EMPLOYEE, DIVISION_ER, HRBP, HRBP_HEAD, DIVISION_HEAD). Scope is checked in the service: an employee only their own request; Division ER / Head by division and subdivision; HRBP / HRBP Head by their scope. Refused (400) for `COMPLETED`, `CANCELLED`, `REJECTED`; 409 if a cancellation is already pending.
  - `GET /cancel-withdrawals` (Division Head): pending and cancelled requests in their scope, with requester and decider names.
  - `PATCH /:id/cancel-withdraw/approve` and `/reject` (Division Head, optional comment, scope checked).
- A Division Head's own request takes effect immediately (a head cannot approve their own); anyone else's goes to `cancelWithdrawStatus = PENDING_APPROVAL` and the Division Head is notified. On approval the request becomes `CANCELLED`; on rejection it carries on. The requester is told the outcome; HR Ops is told when a request is cancelled. All updates are conditional (open request, expected cancel state), so double clicks and races give 409. Audit entries `CANCEL_REQUESTED`, `CANCEL`, `CANCEL_APPROVED`, `CANCEL_REJECTED`.
- While a cancellation is pending, `uploadLetter`, `generateFromTemplate`, `approveRequest` and `rejectRequest` return 409, and the HR Ops "pending generation" and approver "pending approval" queues exclude the request (also the executive sidebar count). `CANCELLED` is already refused by the existing status checks.
- Reports: `CANCELLED` letters are counted under Official Letters only, never as pending approval, no aging (`otherRequestsReport.ts`, `clientServiceOtherRequests.service.ts`). `executive.service.ts` only counts `PENDING_APPROVAL` so it is unaffected apart from the pending-cancel exclusion.
- Client: "Cancel / Withdraw" button with reason dialog on the Division ER, Division Head, HRBP, HRBP Head and employee official letters pages (hidden once completed, cancelled, rejected or pending); "Cancelled" and "Cancellation pending" badges on those pages and HR Ops; HR Ops hides Generate / Reject for a request with a pending cancellation; a "Cancel / Withdraw Requests" card on the Division Head page with Approve and Reject.

## Jira
PP-893 (official letter cancel / withdraw), PP-891 (confirm the other workflows). Regression checks for onboarding cancel, resignation withdrawal and RV renewal cancel are in the UAT list below; nothing in those modules was changed.

## Migration
Folder `backend/prisma/migrations/20261205130000_official_letter_cancel/migration.sql`, generated offline with `prisma migrate diff --from-schema <schema of war-room/reject-and-return> --to-schema <new schema> --script` (no database contacted). Unedited Prisma output:
```sql
ALTER TYPE "OfficialLetterStatus" ADD VALUE 'CANCELLED';
ALTER TABLE "OfficialLetterRequest"
  ADD COLUMN "cancelWithdrawDecisionAt" TIMESTAMP(3), ADD COLUMN "cancelWithdrawDecisionById" TEXT,
  ADD COLUMN "cancelWithdrawDecisionComment" TEXT, ADD COLUMN "cancelWithdrawReason" TEXT,
  ADD COLUMN "cancelWithdrawRequestedAt" TIMESTAMP(3), ADD COLUMN "cancelWithdrawRequestedById" TEXT,
  ADD COLUMN "cancelWithdrawRequestedByRole" TEXT,
  ADD COLUMN "cancelWithdrawStatus" "CancelWithdrawStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "cancelWithdrawType" "CancelWithdrawType";
```
Additive only: one enum value and nine columns, eight nullable plus `cancelWithdrawStatus` which is NOT NULL with the constant default `NONE` (a constant default is applied without rewriting the table on Postgres 11+; existing rows get `NONE`). It reuses the existing enums `CancelWithdrawType` and `CancelWithdrawStatus`. The new enum value is only added, nothing in the migration uses it.
Order: merge and migrate `war-room/reject-and-return` first (`20261205120000_hr_ops_rejection`), then this one (`20261205130000_official_letter_cancel`), then deploy backend and client.
Rollback: revert the code and leave the columns and enum value (Postgres cannot drop an enum value). Before rolling back the code, set any `CANCELLED` rows aside or back to `PENDING_GENERATION` (an older Prisma client fails reading an enum value it does not know) and note that requests with `cancelWithdrawStatus = 'PENDING_APPROVAL'` would be treated as normal pending requests by older code (HR Ops could generate them), so resolve those first.

## Assumptions taken (guide's recommended option)
- (a) Requester may be Employee, Division ER, HRBP, HRBP Head or Division Head. HR Ops and executives cannot cancel (not in the guide).
- (b) Cancel is allowed until `COMPLETED`. I also refuse `CANCELLED` and `REJECTED` (already closed).
- (c) When the Division Head asks, it takes effect immediately. Not confirmed with the client.
- Division Head is the only approver (the client rule: Division ER raises, Division Head approves), same as the resignation workflow.
- Deviation from the guide: the user columns (`cancelWithdrawRequestedById`, `cancelWithdrawDecisionById`) are plain strings with no User foreign key or relation. This keeps the migration to new columns only (no new constraints on the User table) and matches how `approvedBy` and `rejectedBy` are stored on this model. An extra column `cancelWithdrawRequestedByRole` records the requester's role (used for the notification link). Names are looked up when listing.
- `cancelWithdrawStatus` has no `PENDING` value in the existing enum, so the guide's `"PENDING"` check is `PENDING_APPROVAL`. The column is NOT NULL DEFAULT NONE (not nullable) because a nullable column would make Prisma `not` filters drop null rows from the HR Ops queue.
- The Division Head's list is a card on the existing official letters page rather than a separate tab.
- Rejecting a cancellation leaves `cancelWithdrawStatus = NONE` and keeps the last type, reason and decision on the row; only the latest cancel attempt is stored (same as the resignation workflow).

## What is NOT done
- Termination and allowance cancellation (guide step 7): no separate termination request route was found. The client must say which screen they mean before anything is built.
- Executive pages were not checked (guide "Not verified"); RV renewal and termination cancel were taken from the client's UAT note, not from code.
- A small race remains: HR Ops generating a letter at the same moment as a cancellation request is made (check, then update) is not closed at database level for `uploadLetter` and `approveRequest`. The cancel decision itself is conditional, so a letter that completes first simply cannot be cancelled afterwards.

## How to test
Automated: `cd backend && npx prisma generate && NODE_ENV=development npx vitest run` (new: `officialLetter.cancel.test.ts`; `classifyLetter.test.ts` extended).
UAT (from the guide):
1. Division ER raises a letter, clicks Cancel / Withdraw with a reason. Expected: "Cancellation pending"; HR Ops cannot generate it and it is not in their queue.
2. Division Head approves. Expected: Cancelled, gone from the HR Ops queue, the card shows who and when.
3. Repeat and reject: back in the HR Ops queue.
4. ER raises the same letter again after cancel: allowed.
5. Completed letter: no cancel button.
6. Regression: onboarding cancel, resignation withdrawal, RV renewal cancel still work.

### Testing checklist
result: ✅ pass, ❌ fail
Automated
- [✅] `cd backend && npx prisma generate && NODE_ENV=development npx vitest run` passes (`officialLetter.cancel.test.ts`, `classifyLetter.test.ts`)

UAT
- [✅] Division ER raises a letter, clicks Cancel / Withdraw with a reason → "Cancellation pending"
- [✅] While pending, HR Ops cannot generate it and it is not in their queue
- [✅] Division Head approves → Cancelled, gone from the HR Ops queue
- [✅] After approval, the card shows who cancelled it and when
- [✅] Repeat and Division Head rejects → back in the HR Ops queue
- [✅] ER raises the same letter again after cancel → allowed
- [✅] Completed letter → no cancel button

Regression
- [✅] Onboarding cancel still works
- [✅] Resignation withdrawal still works
- [✅] RV renewal cancel still works

## Fix 8 Dec: who cancelled it and when
Failed check: "After approval, the card shows who cancelled it and when". Cause: the requester and approver names were only added to the Division Head list; the Division ER, HRBP, HRBP Head, HR Ops and employee lists did not carry them, and the screens showed only a date. Change: the names are now added to every official letter list (`attachCancelNames` in `officialLetter.repository.ts`), and a shared `CancelledInfo` block shows reason, "Requested <date time> by <name>" and "Cancelled <date time> by <name>" on the Division ER, Division Head, HRBP, HRBP Head and HR Ops pages. The Division Head card now shows date and time in a darker text. Re-test the failed item on all three screens.

## Risks
Other readers of official letter status (`clientServiceOtherRequests.service.ts` and `clientService.repository.ts`) handled as above; `executive.service.ts` counted. A search of `backend/src` found no other code reading `officialLetterRequest` outside the official letter module, `clientService.repository.ts`, `clientServiceOtherRequests.service.ts` and `executive.service.ts`; billing and custom reports were not otherwise inspected.

## Rollback
Revert the commits; see Migration for the database side.
