# User-facing errors: show the real message instead of "Internal Server Error"
Branch: `war-room/user-facing-errors` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## Why
Since the error-message fix (PR #32) the error handler returns a message only for `ErrorHandler` errors; any plain `throw new Error("...")` reaches the user as "Internal Server Error" with status 500. About 370 places in the services threw an error that is not an `ErrorHandler` (324 plain `new Error("...")`, 36 calls to `BaseService.throwError` / `ensureExists`, and 7 hand-rolled `err.statusCode = N` errors) with a message written for the user (for example "Approver signature not found. Please upload a signature in your profile."), so all of them became "Internal Server Error". Found when the GM approval of a behavioral letter failed on the sandbox on 9 Dec.

## What this changes
- 324 `throw new Error("<message>")` in 52 files under `backend/src/modules` and `backend/src/utils` became `throw new ErrorHandler("<message>", <status>)`. Status codes were chosen from the message: not found 404; unauthorized, not authorized, permission, not allowed, "you are not the designated ..." 403; already, duplicate, in progress, finalized, not pending 409; everything else 400. A message about a missing signature is 400 (a missing prerequisite). The import is added where missing. The messages themselves are unchanged. Line endings were preserved.
- Left plain on purpose (they are internal, not for the user): messages that include `${err.message}`, S3, Redis, LibreOffice, Prisma, "not implemented", anything starting "Failed to ...", `src/services/s3.service.ts`, and messages built from a variable (15 sites).
- `BaseService.throwError` (used by 36 call sites in the pettyCash, billing, documentSignatory, mailResilience, onboarding and other services) built a plain `Error` with a `statusCode` property; it now throws an `ErrorHandler` for any status below 500, so `throwError` and `ensureExists` messages reach the user. A 500 stays plain.
- 7 hand-rolled errors (`const err = new Error(...); err.statusCode = 404; throw err;`) in `audit.controller.ts`, `audit.service.ts`, `brevoEmailLog.service.ts` and `performance.service.ts` became `ErrorHandler`.
- The two signing wrappers (`behavioral-issue.service.ts` and `unauthorized-absence.service.ts`, "Failed to process document signing") caught an `ErrorHandler` and re-threw it as a plain `Error`; they now re-throw the `ErrorHandler` unchanged.
- New guard test `src/__tests__/noPlainUserErrors.test.ts`: fails if a user-facing plain `Error` or a hand-rolled `err.statusCode = N` is added again (on the old code it lists 324 sites), checks that `throwError` / `ensureExists` give an `ErrorHandler`, and checks the two signing wrappers.
No migration, no package change, no client change.

## Jira
None (found during sandbox testing; follow-up to SEC-24 / PR #32).

## How to test
1. As a General Manager without a profile signature, approve a behavioral letter: the red toast reads "Approver signature not found. Please upload a signature in your profile." (400), not "Internal Server Error".
2. Open an unknown case or employee by URL or API: "... not found" (404).
3. Try an action twice (approve an already finalized review, a duplicate PIP): the message names the problem (409).
4. Spot check the HR, PCEC and onboarding screens for an unrelated error: unexpected failures (a stopped database, an S3 outage) still show "Internal Server Error".
Automated: `cd backend && NODE_ENV=development npx vitest run` (404 tests, tsc clean).

## Risks
- Status codes change from 500 to 400, 403, 404 or 409. The client special-cases only 401 session timeouts, so it shows the message; monitoring that counts 5xx will see fewer errors. If any API client retries on 5xx, check it.
- A message is now visible to the user. They were written for users, but skim the diff for any that mentions an internal id, a role key or a column name (about 340 messages were reviewed by pattern, not one by one).
- A status that is wrong for a specific message (a 404 where a 400 fits) is cosmetic; change the number at the call site.

## Rollback
Revert the commit. No data involved.
