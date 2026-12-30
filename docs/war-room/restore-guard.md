# Restore guard, direct-restore roles and re-onboard login fix (PP-1354, PP-725, PP-828, PP-1155, PP-1001)
Branch: `war-room/restore-guard` (cut from `release/weekly/2026-12-03` after PRs 11 to 19 were merged). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
1. **Point-of-no-return guard** (`onboarding/utils/restoreGuard.ts`, used by `CandidateService.assertRestoreAllowed`). The guard that stopped a cancelled or withdrawn application from being restored after the Offer Letter (local) or LE (expat) was issued had been removed in commit 377ebbb28. It is back, on three paths:
   - direct restore (`restoreCandidate`): blocked for a local candidate with an Offer Letter ("Use the Re-Onboarding approval flow instead") and for an expat with LE issued;
   - reopen request (`reopenCandidate`): blocked for a local candidate with an Offer Letter; an expat with LE issued may still reopen through the approval chain (PP-1001: "resumes from the stage where it was rejected");
   - reopen approval (`actOnCancelOrWithdrawApproval`, APPROVE): same check again, so requests submitted before this fix cannot slip through;
   - all paths: blocked while a Re-Onboarding request is pending.
2. **Who may restore directly** (PP-1354): Super Admin, Onboarding Head, GM-HR (`GENERAL_HR_MANAGER`) and Visa Team Head. Division ER and Division Head still send a reopen request. `POST /:id/restore` now uses `requireRole(RESTORE_ENDPOINT_ROLES)` plus `validate(RestoreCandidateSchema)` (optional `reason`, max 1000, no other fields), and the service checks the role too. HRBP, HRBP Head, Onboarding Reviewer/Approver, GM, Visa Reviewer/Approver, Visa Team and POEA processor can no longer restore (they could before, at any stage). Onboarding Head is not division scoped and is not in the cancel/withdraw role list, so it skips that check.
3. **Re-onboarding left the candidate locked out** (PP-725). Cancel tags the NIC/passport, email, phone, TIN and employee ID. Restore removed the tags, Re-Onboarding never did, so after a fully approved Re-Onboarding the candidate could not log in with their email. New `repositories/candidateRestore.repository.ts` (`restoreCredentials`) removes the tags on the candidate, employee row and user login and reactivates them; it is used by restore, reopen approval and Re-Onboarding final approval (the duplicated code in `candidate.service.ts` is replaced by it). `submitReOnboarding` no longer reactivates the still-tagged login and checks for a clash with an active record at submit time.
4. **Collision errors no longer leak data**: the 409 messages named the NIC/passport/email value and another person's name. They now give the field and the division only.
5. Client: `RestoreApplicationSection` shows the action only to the roles above; the restore text says it is only possible before the Offer Letter or LE.

## Decisions taken (change by editing the lists, no rework)
- D1 (auto-withdrawn offers): blocked for direct restore, use Re-Onboarding. Not switched on for Onboarding Head or GM-HR.
- D2 (expat with LE issued): reopen through the approval chain is allowed; direct restore is not.
- Not in this branch: a screen for Onboarding Head to find cancelled applications, the "cancelled by" columns, and undoing batch and petty cash changes on restore (guide cluster-03). The guide's "permanently rejected" and rehire checks are not included because those fields do not exist in this code base.

## How to test
1. Local candidate with no offer letter: Division ER cancels, Division Head approves. As Super Admin restore: restored, candidate can log in.
2. Local candidate with an Offer Letter: cancel, then Super Admin restore: error "Offer Letter has already been issued ... Re-Onboarding". Division ER reopen: same error.
3. Same candidate: Division ER "Re-Onboard Candidate", approve through the template: form IN_PROGRESS, NIC and email without a suffix, candidate can log in.
4. Expat with LE issued: Super Admin restore: blocked. Division ER reopen, Division Head and Visa Team Head approve: allowed.
5. HRBP opens a cancelled candidate: no Restore button; a direct API call returns 403.
6. GM-HR, Visa Team Head or Onboarding Head restores a pre-offer cancelled candidate (Onboarding Head needs a way to open the candidate page, see above): success.
Automated: `cd backend && npm test` (restoreGuard.test.ts, candidateReOnboarding.service.test.ts).

## Before deploying
- List pending reopen requests (`CandidateCancelOrWithdrawRequest`, PENDING, reason starts with `[REOPEN]`). Those past the point of no return will now be refused on approval; reject them with a comment.
- Re-Onboarding needs an active RE_ONBOARDING approval template (Super Admin approval settings).
- Read-only data checks for someone with DB access (not run by the author): (A) candidates restored or reopened since 27 Nov although an offer letter or LE existed; (B) active forms whose email still ends in the cancel tag (re-onboarded and locked out). Repair B through a reviewed one-off script, not by hand.

## Not tested
Nothing was run in a browser or against a database. The `candidate.service.ts` guard calls are covered by type checking and by the unit tests of the guard function, not by a service-level test.

## Rollback
Redeploy the previous build. No migration, no new setting.
