# sec-hris-authz: HRIS endpoints checked the step, not the person
Branch `war-room/sec-hris-authz`, cut from `release/weekly/2026-12-03`. Written for the devs who review and merge it. Part of the Sonar war room, December 2026. Source: Sahil's review of the rights matrix (PP-1283), gaps 3, 4 and 8 in `docs/war-room/findings.md` (branch `war-room/rights-matrix-doc`).

## Problem
Many HRIS routes only needed a login. Any signed-in user, including an employee or a candidate, could file or approve resignations for other people, finalize a discontinuation (which deactivates the employee and their login), open other people's reviews, cases and service letters, and reopen RV renewals.

## What changes
One shared check, `HrisAccessService` (`hris/services/hris-access.service.ts`): may this user act on this employee? It allows the employee themself, the employee's mapped supervisor, the sub-division roles (Division Head, Division ER, HRBP, HRBP Head) only inside their own sub-divisions, and HR / management roles for everyone. Roles that see everyone: Super Admin, HR Ops, HR Manager, Senior Manager HR, GM, General Manager HR, CEO, COO (the same rule the cancel/withdraw flow already used).

| Area | Before | Now |
|---|---|---|
| Resignation: file, view own list | any login, any employee id | file: the employee only; list: employee, supervisor, sub-division roles, HR / management |
| Resignation: Division ER, supervisor, Division Head steps | status only | route role + the caller must be that step's person for that employee (own sub-division; the case's supervisor) |
| Resignation: file download, pending/list routes | any login | file: employee, supervisor, sub-division roles, HR; list routes: Division ER / Division Head only |
| Discontinuation: list, view, checklist | any login | offboarding roles only; sub-division roles see only their own sub-divisions (also on the Division ER pending and history lists) |
| Discontinuation: generate letter, finalize | any login | Super Admin, HR Ops, HR Manager, GM, General Manager HR |
| Discontinuation: service letter | any login after the last working day | the employee, offboarding roles, HR / management (sub-division roles for their own) |
| Behavioral cases: list | roles with no rule, and an employee with no employee record, saw every case | only roles that can have cases; an employee without a record sees nothing |
| Behavioral cases: view, letter link | any login | HR / management, case supervisor, initiator, Division Head of the case, sub-division roles, the employee once the case reached them |
| Behavioral cases: supervisor comment | any login | the case's supervisor |
| Unauthorized absence: list, view, letter link | any role; HRBP saw all | case roles only; HRBP also limited to their sub-divisions |
| Performance and adhoc review by id | any login | the employee, the review's supervisor, sub-division roles, HR / management |
| RV renewal: events list, resubmit | any login; no division = all rows | Division ER / Division Head; resubmit only inside their sub-division |
| RV renewal: approve / reject | step role only | step role + sub-division for the division-level steps |

Tests: `hris/services/__tests__/hrisAccess.test.ts` (10 tests). Backend suite: 503 of 503.

## Not changed
- Gaps 1, 2, 6 (candidate review routes, admin setup, `/wordpress/approve`) were already fixed in other PRs. Gap 5 (file access by owner) is document-ownership (F-01). Gap 7 is SEC-N6 (done).
- Discontinuation checklist update: the role check stays, but the Division ER / HRBP sub-division scope is not added there yet.
- `GET /hris/supervisor/*`, `GET /payroll/sidebar-stats` and `central-employee/dashboard` (low impact counts) are untouched.
- The checks that use the e-mail match (employee = user) assume the employee record has the user's e-mail, as the rest of the system does.

## How to test (sandbox)
1. EMPLOYEE logs in and calls `POST /hris/resignations/employee/<another employee id>`: 403. For their own id: works.
2. A Division ER of sub-division A reviews a resignation of sub-division B: 403; their own: works. Same for the Division Head step.
3. An employee calls `GET /hris/discontinuations` and `POST /hris/discontinuations/<id>/finalize`: 403. HR Ops: works.
4. Division ER sees only their own sub-divisions in the discontinuation lists.
5. A CANDIDATE or visa user calls `GET /hris/behavioral-issues`: 403. Division ER, HRBP, HR Ops, GM: lists as before.
6. EMPLOYEE opens another employee's performance review id: 403. Their own and their subordinate's (as supervisor): 200.
7. Division ER of another division resubmits or approves an RV renewal event: 403.
8. Normal flows still work: file a resignation as yourself, Division ER, supervisor and Division Head approvals, offboarding checklist as Division ER, payroll, visa and HRBP, GM signs the service letter, HR Ops finalizes.

### Verification checklist

- ✅ 1. EMPLOYEE logs in and calls `POST /hris/resignations/employee/<another employee id>`: 403. For their own id: works.
- ✅ 2. A Division ER of sub-division A reviews a resignation of sub-division B: 403; their own: works. Same for the Division Head step.
- ✅ 3. An employee calls `GET /hris/discontinuations` and `POST /hris/discontinuations/<id>/finalize`: 403. HR Ops: works.
  - Note: HR Ops finalize on a not-ready record answers 500 "Cannot execute offboarding … (Status: PENDING_CHECKLIST)" instead of 400. The permission check passed. The 500 comes from older code: the controller's catch always replies 500 (`discontinuation.controller.ts` finalize).
- ✅ 4. Division ER sees only their own sub-divisions in the discontinuation lists.
- ✅ 5. A CANDIDATE or visa user calls `GET /hris/behavioral-issues`: 403. Division ER, HRBP, HR Ops, GM: lists as before.
- ✅ 6. EMPLOYEE opens another employee's performance review id: 403. Their own and their subordinate's (as supervisor): 200.
- ✅ 7. Division ER of another division resubmits or approves an RV renewal event: 403.
- ✅ 8. Normal flows still work: file a resignation as yourself, Division ER, supervisor and Division Head approvals, offboarding checklist as Division ER, payroll, visa and HRBP, GM signs the service letter, HR Ops finalizes.
- ✅ 9. Automated: `cd backend && npx vitest run src/modules/hris/services/__tests__/hrisAccess.test.ts`.

## Risks
A role that legitimately used one of these routes and is not in the lists above would now get 403. Callers found in the client are covered; tell me of any other role and I will add it.

## Rollback
Revert the commit. Backend only, no migration.
