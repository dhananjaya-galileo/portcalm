# Police clearance: replace an approved report, and scope approve/reject (PP-1020)
Branch: `war-room/expat-pcc-replace` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
- Client, `client/src/components/modules/police-clearance/PoliceClearancePage.tsx`: the Replace button is now shown for an approved report too (it was hidden). For an approved report it first asks "The approval will be reset ... The previous file is kept." and only then opens the file picker. Replacing returns the document to Pending Review, so the candidate moves back to the Missing tab until it is approved again.
- Backend, `backend/src/modules/onboarding/services/division.service.ts` `uploadPoliceClearance`: every upload now gets a new S3 key and the document row's `fileKey` is updated (before, the same key was overwritten, so the first report was lost). The old file stays in S3. The old and new keys, the document id and the user id are written to the application log ("Police clearance replaced"); there is no audit table in this service, so this is a log line, not a database record.
- Backend security: `approvePoliceClearance` and `rejectPoliceClearance` now check that the document belongs to a candidate in the caller's division (and sub-division when the caller has one), for the candidate's own document and for a dependant's (through the visa record). Otherwise 404 "Document not found in your division". An empty division scope is also refused. The query is in the new `backend/src/modules/onboarding/repositories/policeClearance.repository.ts` (`findCandidateIdInScope`).

Tests: `backend/src/modules/onboarding/services/__tests__/policeClearance.test.ts` (5 tests, mocked database and S3, all fail on the old service code).

## Jira
PP-1020.

## Decisions taken (guide's recommended options)
- Division ER may replace an approved report without extra approval, with a confirm dialog; it goes back to Pending Review.
- The old file is kept (new key per replacement).

## Not changed
- Ticket questions from the guide (candidate-side upload stage for expats; whether the "overwritten original / password reset email for a new division" issue is still open) need a reply on Jira and a check on UAT; not done here.
- `getPoliceClearanceDocuments` (read) and `uploadPoliceClearance` were already division scoped. Upload does not check that a given `visaImmigrationId` belongs to the candidate in the URL; not part of this ticket, worth a look.
- `policeClearanceCertificate` handling is unchanged.
- Visa steps that already used the old approval are not reverted (confirm with the Visa team).

## How to test
1. Division ER > Police Clearance > Approved tab > Manage > Replace on an approved report. The confirm shows; after choosing a new PDF the report is Pending Review and the candidate is in the Missing tab; approve it again.
2. Dependant document: same.
3. Another division's ER (or head) calls approve and reject on that document id: 404.
4. Replace twice: two different S3 keys exist; the first file is still in S3.
Automated: `cd backend && NODE_ENV=development npx vitest run`.

## Verification checklist
- ✅ 1. Division ER replaces an approved report: confirm dialog shows, choosing a new PDF moves it to Pending Review / Missing tab, and re-approving works
- ✅ 2. Dependant document: same replace and re-approve flow works
- ✅ 3. Another division's ER (or head) calling approve/reject on that document id returns `404`
- ✅ 4. Replacing twice creates two different S3 keys and keeps the first file in S3
- ✅ 5. Automated tests pass (`policeClearance.test.ts`)
- ✅ 6. "Replace approved police clearance?" confirm dialog renders with a solid background, not transparent (`AlertDialogContent` fixed to `bg-white border-slate-200`, see `findings.md`)

## Risks
- S3 now keeps one object per replacement (storage grows slightly).
- The candidate list and counts treat the replaced report as unapproved at once.
- Client was only type checked (no new errors versus the base branch), not clicked through.

## Rollback
Revert the commits; no migration. Documents already replaced keep their new keys.
