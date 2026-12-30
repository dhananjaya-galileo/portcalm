# sec-candidate-routes: handoff note

Branch: war-room/sec-candidate-routes (base release/weekly/2026-12-03 plus war-room/test-env for the vitest config).

## What changed
Three GET routes returned the full candidate record (ID/passport number, date of birth, addresses, salary, bank details, documents) with no login, because `authenticate` and `requireRole` were commented out. Both lines are restored, with the roles exactly as written in the comments:

| Route | Roles |
|---|---|
| GET /onboarding/:candidateId/reviewer/review (onBoardingReviewer.routes.ts) | ONBOARDING_REVIEWER |
| GET /onboarding/:candidateId/approver/start (onboardingApprover.routes.ts) | ONBOARDING_APPROVER |
| GET /visa/:candidateId/visa-reviewer/review and /visa/visa-reviewer/review (visaReviewer.routes.ts) | VISA_REVIEWER, VISA_TEAM_HEAD, POEA_VISA_PROCESSOR |

Added tests (backend/src/security/__tests__):
- routesAuthGuard.test.ts: fails if any *.routes.ts has a commented-out `authenticate` or `requireRole`. Allow-list entries carry a maximum count and a reason.
- candidateRoutesAuth.test.ts: anonymous GET to each of the three routes returns 401 (real routers, data layer mocked). Both tests fail if the fix is reverted (checked).

## Role decisions (8 Dec)
- SEC-N1: the two onboarding GETs use ONBOARDING_REVIEWER and ONBOARDING_APPROVER, like their sibling routes (the old DIVISION_HEAD comment was a leftover). No client code calls them, so nothing breaks. Add DIVISION_HEAD later only with a real use case.
- SEC-N6: POST /central-employee/registration and GET /central-employee/dashboard get the commented-out roles back exactly (SUPER_ADMIN, DIVISION_ER, DIVISION_HEAD). No client code calls them (client/src only uses /central-employee/list and /:id). Done in this branch; the allow-list entry for centralEmployee.routes.ts is removed.
- The visa route has no client caller either.

## Other commented-out guards found (not changed)
- user/routes/admin.routes.ts L109-110, 150-151, 176-177: SUPER_ADMIN setup routes, handled on war-room/sec-admin-routes. Allow-list entry to be removed after that merges.
- onboarding/routes/candidate.routes.ts L414-415, seniorManagerHr.routes.ts, user/routes/auth.routes.ts (create-user): fully commented-out dead routes, not registered.
- mailResilience/routes/mailResilienceWebhook.routes.ts: comment documenting an intentionally public Brevo webhook.
- src/routes/index.ts L130-131: commented router.use lines (not a *.routes.ts file, so not covered by the guard).

## Not done
The ownership/scope check from audit item #13 (a permitted role should only see its own candidates) is not part of this change.

## Verify
`cd backend && npm test` (160 pass) and `npx tsc --noEmit -p .` (clean).

On the sandbox (replace host, ids, tokens):
```
curl -i https://SANDBOX/api/v1/onboarding/$CID/reviewer/review                       # 401
curl -i -H "auth-token: $WRONG_ROLE_TOKEN" https://SANDBOX/api/v1/onboarding/$CID/reviewer/review   # 403
curl -i -H "auth-token: $ONBOARDING_REVIEWER_TOKEN" https://SANDBOX/api/v1/onboarding/$CID/reviewer/review  # 200
```
Repeat for /onboarding/$CID/approver/start and /visa/$CID/visa-reviewer/review (use a VISA_REVIEWER token for 200).

## Rollback
`git revert` the fix commit (the three route files). The tests would then fail, so revert them too.
