# Document ownership check (IDOR) on /file/view and /file/download, log-only first

Branch: `war-room/document-ownership` (cut from `release/weekly/2026-12-03`, plus the shared test-env branch). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes

Before: the document middleware only checked the document TYPE against the role. Any user whose role may see a type (including CANDIDATE and EMPLOYEE for NIC, passport, bank details, warning and termination letters) could open any person's file of that type by passing its storage key.

After: once the type check passes, the middleware also asks "may this user open THIS person's file?" (`services/documentAccess.service.ts`).

- **Setting: `DOCUMENT_ACCESS_MODE`** = `log` (default) or `enforce` (`config/env.ts`).
  - `log`: a failed owner check writes one warning line `[DocumentAccess] owner check failed` and the request still succeeds. Nobody is blocked.
  - `enforce`: the same failure returns 403. A lookup error or an unsafe key also returns 403.
  - The type check (403 for a type the role cannot see) is unchanged and always enforced.
- **Who may open what** (after the type check):
  - Super admin: everything, no lookup.
  - Any role: its own record (login email equals the candidate / employee / central employee / user email) and its own user files (signature).
  - CANDIDATE, EMPLOYEE: own files only. An EMPLOYEE also gets files of the linked candidate record (same person, matched by email) and, as mapped supervisor (`SupervisorMapping`), the PERFORMANCE\_\* files of a subordinate.
  - DIVISION_ER, DIVISION_HEAD, DIVISION_PAYROLL_APPROVER: people in their divisions / sub-divisions (`DivisionsRepository.getDivisionAndSubDivisionCodesByUserId`).
  - HRBP, HRBP_HEAD, CLIENT_SERVICE_HEAD, CLIENT_SERVICE_TEAM: people in their assigned sub-divisions, including additional HRBP and client-service members (`HrbpDataRepository.getDivisionAndSubDivisionCodesByUserId`).
  - Internal transfer: for the scoped roles above, both the sending and the receiving sub-division may see the person's files while a `TransferRequest` row exists for that employee.
  - Everyone else with document access (finance, payroll, visa, onboarding reviewer/approver, HR ops, HR manager, analyst, Sr Manager HR, GM, CEO, COO, general HR manager): organisation-wide, unchanged.
  - Batch / shared files (PCEC, DIE batch, LE batch, arrival letters, FX, TR, visa cancellations): organisation-wide roles only.
  - A key that matches no database row and no known key path: denied (owner not found) for every role except super admin.
- **Same key authorised and served.** The middleware puts the checked key in `res.locals.fileKey`; `/file/view`, `/file/download` (`routes/index.ts`) and the second copy in `candidate.routes.ts` read it. The owner lookup covers every spelling the file route may try (as sent, URL-decoded once or twice, with and without the bucket prefix).
- Keys with `..`, a leading `/` or a backslash are treated as failed owner checks (logged in `log` mode, 403 in `enforce` mode).
- `/file/download`: a custom file name has `"`, `\`, `/`, `;` and line breaks replaced by `_` before it goes into `Content-Disposition`.

Files: `config/env.ts`, `utils/documentKey.ts`, `repositories/documentOwner.repository.ts`, `services/documentAccess.service.ts`, `middlewares/documentAccess.middleware.ts`, `routes/index.ts`, `modules/onboarding/routes/candidate.routes.ts`. Tests: `documentKey.test.ts`, `documentOwner.path.test.ts`, `documentAccess.service.test.ts`, `documentAccess.middleware.test.ts`, `documentAccessMode.test.ts`.

## Jira

PP-1179 (guide F-01). The guide proposed default `enforce`; this branch defaults to `log` as agreed with the owner.

## Impact

- No migration, no data change, no new package.
- Default mode changes nothing for users. Cost: up to about 15 single-key lookups per file view for HR-letter keys, plus one scope lookup for division / HRBP roles. Pages that load many images through `/file/view` (photos, signatures) add that load.
- The `candidate.routes.ts` copy of the file routes is kept and now uses the same check (see "Not done").

## How to test (UAT, test accounts only, `DOCUMENT_ACCESS_MODE` unset or `log`)

1. As candidate A open own passport in the onboarding screen: opens, no warning line.
2. Copy the `key` from the network tab. As candidate B call `/api/v1/file/view?key=<A key>`: still **200** in `log` mode, and a `[DocumentAccess] owner check failed` line appears with `reason: "self-only"`, role CANDIDATE and B's user id.
3. Set `DOCUMENT_ACCESS_MODE=enforce` and restart. Repeat 2: **403** `You are not allowed to access this document`. Repeat with the key URL-encoded twice and with `compress=true`: **403**.
4. Division ER of sub-division X opens a candidate document in X: opens. A key from sub-division Y: 403 in `enforce`, warning with `out-of-scope` in `log`.
5. HRBP (and an additional HRBP member) opens an employee document in an assigned sub-division: opens; unassigned: 403 in `enforce`.
6. Visa reviewer, finance, GM, super admin open documents from two divisions: open in both modes, no warning.
7. Division ER: signed offer letter in own division opens; unsigned is 403 (type check, both modes); other division is 403 in `enforce`.
8. Smoke every caller in `log` mode and read the warnings: official letters (employee, HRBP, HR Ops, Division), behavioural issues, HRBP employee detail, FX attachment, petty cash and trust receipts, dependant documents, internal transfer letter, signature images on offer and letter screens, employee viewing a subordinate's performance letter.
   Automated: `cd backend && NODE_ENV=development npx vitest run` and `npx tsc --noEmit -p .`.

## Verification checklist

- ✅ 1. Candidate A opens own passport in onboarding: opens with no warning line
- ✅ 2. Candidate B calls `/api/v1/file/view?key=<A key>` in `log` mode: returns `200` and logs `[DocumentAccess] owner check failed` (`reason: "self-only"`, role `CANDIDATE`, B's user id)
- ✅ 3. With `DOCUMENT_ACCESS_MODE=enforce`, repeat step 2 (including double URL-encoded key and `compress=true`): returns `403`
- ✅ 4. Division ER opens own sub-division candidate document (opens); other sub-division key returns `403` in `enforce` and `out-of-scope` warning in `log`
- ✅ 5. HRBP (and additional HRBP member) opens assigned sub-division employee document (opens); unassigned returns `403` in `enforce`
- ✅ 6. Visa reviewer, finance, GM, and super admin open documents from two divisions in both modes with no warning
- ✅ 7. Division ER: signed offer letter in own division opens; unsigned returns `403` (both modes); other division returns `403` in `enforce`
- ✅ 8. Smoke-test all callers in `log` mode and review `[DocumentAccess] owner check failed` warnings
- ✅ 9. Automated tests & typecheck pass (`documentKey.test.ts`, `documentOwner.path.test.ts`, `documentAccess.service.test.ts`, `documentAccess.middleware.test.ts`, `documentAccessMode.test.ts`, `npx tsc --noEmit -p .`)

## Before switching to `enforce`

Run `log` on UAT for 2 to 3 days of real use, then search the logs for `[DocumentAccess] owner check failed`. Each line carries `userId`, `role`, `docType`, `reason`, `mode` (never the key).

- `self-only`, `out-of-scope`, `shared-file`: expected for probing. Check the user id is not a legitimate flow.
- **`owner-not-found`: a gap in the resolver** (a legacy key not in any table and not matching a known folder). Fix by adding the table or folder to `documentOwner.repository.ts`, do not enforce until this reason is gone for normal users.
- `no-division`: the person has no division on record, for example central employees or user files viewed by a division role. Decide per case.
- `check-error`: a lookup threw (often "no division is assigned to your account" for a scoped role without assignment). Fix the assignment or the code first.
- `unsafe-key`: a key with `..`, `/` start or backslash. Investigate the caller.
  Enforce only when remaining lines are clearly illegitimate access or tests. Then set `DOCUMENT_ACCESS_MODE=enforce` in the server environment and restart (no code change). Run checks 2, 3, 4 and 6 again.

## NOT done here

- The duplicate file routes in `candidate.routes.ts` are not deleted. The guide says to delete them after checking the gateway access log for `/onboarding/candidate/file/`; that check was not possible here.
- No Zod `validateQuery` schema on the two routes (key length, file name length).
- Other download paths that take an entity id instead of a key (HRIS letter URLs, `le-batch/:batchId/document-urls`, signed URLs returned in list responses) are not covered. Raise a follow-up ticket.
- Not checked: that DIVISION_PAYROLL_APPROVER users have division scope rows (they would show `check-error` or `out-of-scope` in the logs); real key formats of old migrated production files; which screens show a signature of another person to a candidate or employee.

## Not tested

Everything is unit-tested with mocks only. Not run: the real database lookups (`documentOwner.repository.ts` Prisma queries), the real division / HRBP scope queries, a running server, UAT, or any browser flow.

## Rollback

Set `DOCUMENT_ACCESS_MODE=log` (or remove it) and restart: no data change. The code itself is also safe to revert as one unit; there is no migration.
