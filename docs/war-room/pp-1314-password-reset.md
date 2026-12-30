# PP-1314 admin password reset for Super Admin and HR Ops
Branch: `war-room/pp-1314-password-reset` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
`POST /admin/users/:id/reset-password` (the key icon) now works in production and for two roles.
- Route (`admin.routes.ts`): the production block is removed; `requireRole([SUPER_ADMIN, HR_OPS])`.
- Controller passes the acting user `{ id, role }` to the service.
- Service `resetPasswordsByAdmin` (`admin.service.ts`):
  - the production block is removed;
  - HR Ops cannot reset a Super Admin account (403 "Only a Super Admin can reset a Super Admin account."). The target role is read from the `userRoles` table (new `UserRepository.findUserRoleName`), falling back to `user.role`. A Super Admin can reset any account; anyone may reset their own (`me`);
  - all refresh tokens of the target are revoked (new compared with the old sandbox commit fab74d1a6), so open sessions end;
  - an audit entry `PASSWORD_RESET_BY_ADMIN` records who reset whom (`resetBy`, `resetByRole`). The password, hash and email are not logged.
- Client `featureFlags.ts`: `isDirectPasswordResetEnabled()` returns true in every environment (it hid the button in production). The three call sites are unchanged.
- Test: `backend/src/modules/user/services/__tests__/adminResetPassword.test.ts` (6 tests, mocks only: unknown/deleted user 404; HR Ops on Super Admin 403 with nothing written; HR Ops on a normal user updates, revokes, audits without the password; Super Admin on Super Admin allowed; role fallback). 4 of the 6 fail on the unfixed service.

## Jira
PP-1314. Decision of 27 Nov: allow HR Ops and Super Admin. The guide's proposals (HR Ops cannot reset a Super Admin; sessions ended on reset) were taken as recommended; Arun has not confirmed them separately.

## Not changed
- The HR Ops user-list screen is NOT built (guide estimate about 1 day, out of scope). HR Ops can call the API but has no screen with the key icon yet; the production button is visible to Super Admin only until that exists.
- No rate limit on this route (guide step 6). `rateLimiter.ts` and the auth files are used by other branches and were not touched. If wanted, add a limiter to this route in `admin.routes.ts` after those branches merge.
- "Other administrator accounts" (not only Super Admin) are not protected from HR Ops; the guide's hard rule is Super Admin only. Add roles to the check in the service if the client wants more.
- No migration, no package changes.

## How to test
Use test accounts only, never a real user.
1. Super Admin resets a candidate password: login with the new password works; the old session is signed out.
2. HR Ops token on a normal user: success. On a Super Admin: 403.
3. Any other role: 403.
4. Audit log shows `PASSWORD_RESET_BY_ADMIN` with who reset whom and no password.
5. After release: the key icon is visible to Super Admin in production.
Automated: `cd backend && npm test`.

## Risks
- This is an account-takeover capability in production from release day: tell the client. The role limit and audit entry are the controls.
- Revoking refresh tokens ends the target user's sessions; an access token already issued lives until it expires.
- HR_OPS accounts and logAudit field handling were not checked in each environment.

## Rollback
Revert the commits. That restores the production block and the Super Admin-only rule. Backend and client deploy.
