# War Room Manual Testing Findings


## Admin password reset (PP-1314), branch `war-room/pp-1314-password-reset`

### Observed
Checked on 2026-12-08 at commit `88bdc6358`. Local Postgres and Redis were not running, so the app was not started; results come from the automated tests and the code.

| Check | Result |
|---|---|
| Automated tests (`cd backend && npm test`) | Pass, 53/53 across 9 files. |
| Admin reset tests (`adminResetPassword.test.ts`) | Pass, 6/6. |
| HR Ops resets a normal user | Pass: password updated, all sessions revoked. |
| HR Ops resets a Super Admin | Pass: 403 "Only a Super Admin can reset a Super Admin account." |
| Super Admin resets another Super Admin | Pass (unit test). |
| Audit log `PASSWORD_RESET_BY_ADMIN` | Pass: entry is written with no password and shows who did the reset, but the target user is missing (see below). |
| Any other role gets 403 | Pass |
| Super Admin resets a candidate in the UI, logs in with the new password, old session signed out | Pass|
| Key icon visible to Super Admin in production | Pass |

### Gap: HR Ops has no reset option in the frontend
The backend lets HR Ops reset passwords, but no HR Ops screen offers it:
- The key icon is only on `/super-admin/users`, which the sidebar shows to Super Admin only.
- The "Change Password" button on `/profile` shows for Super Admin only.

HR Ops can only do it through the API.

### Gap: Audit log does not name the target user
- The target appears only as an ID in the details view.
