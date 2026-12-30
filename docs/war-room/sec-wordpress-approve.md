# Restrict POST /wordpress/approve to Super Admin
Branch: `war-room/sec-wordpress-approve` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
`POST /api/v1/wordpress/approve` creates or updates a CALM (WordPress) user, moves them to a group, enrols courses and emails their login. It only required a login, so any role (including CANDIDATE) could call it with any email and push extra fields (for example `isSupervisor`) into CALM.

Now: `authenticate`, then `requireRole([Role.SUPER_ADMIN])`, then `validate(WordpressApproveSchema)`. The schema (`wordpress/validators/wordpress.schema.ts`) accepts `email` (required), `fullName`, `divisionCode`, `subdivisionCode`, `isExpat`. Any other field is dropped by Zod before it reaches the controller. The endpoint is kept, not deleted.

Files: `backend/src/modules/wordpress/routes/wordpress.routes.ts`, `.../validators/wordpress.schema.ts`, test `.../routes/__tests__/wordpress.routes.security.test.ts`.

## Jira
Not ticketed. Found in the war room audit (guide F-02).

## Decision recorded
Owner chose "Super Admin only" over deleting the route, so CALM-side work that may call it keeps a door.

## Check before merging
No caller exists in this repo (`client/src`, `gateway`). If any CALM-side script or tool calls this endpoint with a non Super Admin login, it will now get 403. Check access logs for the path.

## How to test
On the sandbox or UAT. Do NOT send a valid body: it would create a CALM user and send an email.
1. No login: **401**.
2. Logged in as Candidate, or as HR Ops: **403**.
3. Logged in as Super Admin with `{}` or `{"email":"nope"}`: **400**.
Automated: `cd backend && npm test`.

## Not tested
A valid Super Admin request end to end (WordPress sync is switched off in the sandbox).

## Rollback
Revert the commit. No migration, no config change.
