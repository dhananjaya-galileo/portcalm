# Restore authentication on the admin setup routes
Branch: `war-room/sec-admin-routes` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
`POST /users/admin/create-roles`, `/create-modules` and `/create-workflow` had `authenticate` and `requireRole([Role.SUPER_ADMIN])` commented out, so anyone who could reach the API could create roles, modules and workflows. Both checks are back on all three routes, and `/create-modules` and `/create-workflow` now validate their body with Zod (`createModulesSchema`, `createWorkflowSchema` in `user/validators/admin.schema.ts`).

Files: `backend/src/modules/user/routes/admin.routes.ts`, `backend/src/modules/user/validators/admin.schema.ts`, test `backend/src/modules/user/routes/__tests__/admin.routes.security.test.ts`.

## Jira
Not ticketed. Found in the war room audit (guide F-02 / security).

## Impact on other code
`backend/src/scripts/seed.ts` calls these three routes and already sends the admin token (`authHeader()`), so seeding is unaffected.

## How to test
On the sandbox or UAT. Use empty bodies only: valid bodies would create real roles, modules or workflows.
1. No login, `POST /api/v1/users/admin/create-roles` with `[]`: **401**.
2. Logged in as HR Ops (or any non Super Admin), same call: **403**.
3. Logged in as Super Admin with an empty body `{}` on `/create-modules` and `/create-workflow`: **400** (validation).
Automated: `cd backend && npm test` (guard test fails if the checks are commented out again).

## Not tested
Valid create requests as Super Admin (would write data). Run the seed script on a throwaway database if you want that covered.

## Rollback
Revert the commit. No migration, no config change.
