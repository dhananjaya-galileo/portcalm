# PortCALM ↔ CALM sync: test findings, fixes and next steps

**Version 6 — 4 Dec 2026** (replaces v1 to v5; see the change log at the end)

Date: 4 Dec 2026
Code reviewed: release `release/weekly/2026-12-03`, commit `41545820` (UAT)
Scope: SONAR-UAT (`uat-sonar.portcitybpo.lk`) and CALM staging (`test.portcitybpo.lk`) only.

### Status at a glance
| Item | Status |
|---|---|
| Fix part A (ordered sync, status only on change, no courses re-added, stale markers) | **Merged** to `release/weekly/2026-12-03` (commit `34fa2e67`) |
| Fix part B: user-management screen sync (PR #7) | **Merged** (commit `cd3ca3d2`) |
| Fix part C: offboard inactive people created in CALM (PR #8) | **Merged and deployed to UAT** (script tests passed, see change log) |
| Fix part D: CALM sync on offer acceptance for locals only; expats sync at PCEC batch (PR #9, https://github.com/aroonaugustine/portcalm/pull/9) | **Open, waiting for review and merge** |
| Fix part E: CALM sync on internal transfer (new PR, builds on PR #9) | **Open, waiting for review and merge** |
| CALM snippet changes (sessions, stale markers) | **Applied on CALM staging only** |
| Deployed to SONAR-UAT | **Yes, up to PR #8** (PR #9 not yet) |
| Tested through the real PortCALM screens | **No** (see section 6) |


---

## 1. Summary

We tested the four UAT cases for the PortCALM ↔ CALM integration by calling PortCALM's own sync functions against CALM staging with made-up users. The 3 Dec release fixed the earlier course-list and expat problems. Two bugs and two gaps remain, all in what happens when an Admin edits an employee, plus one open question.

| Case | Result | Notes |
|---|---|---|
| 1. Candidate onboarding | **Pass** | Local gets the 4 matrix courses, expat gets all 8. Repeat sync makes no duplicate. |
| 2. New division | **Pass** | Group is created once, under the standard parent. Second user joins the same group. |
| 3. Employee details update | **Fail (intermittent)** | Name change lost in 2 of 4 edits. Fixed in our branch. |
| 4. Employee status update | **Works, with problems** | Deactivate/reactivate work, but courses are re-added after offboard, sessions survive, stale markers are not cleared. Fixed in our branch + one CALM snippet change. |

What we did **not** test: the PortCALM screens themselves, the offer-accept trigger, any PortCALM email step. Someone still needs to click through the four tests in the UI (section 6).

---

## 2. Issues found

### 2.1 Admin edits send two updates to the same CALM user at once (cause of 2.2, 2.3, 2.4)
`employeeMasterData.service.ts` (update employee) started `syncUserStatusToCALM` and `syncWordPressUser` back to back without waiting. Both write to the same CALM user at the same moment.

### 2.2 Name changes get lost
With both syncs running together, the new display name was missing in **2 of 4** edits. When the profile sync ran alone, it always stuck. On staging we also saw three HTTP 500s on user updates (user 14960 on 25 Nov, user 15127 on 26 Nov): each came in the same second as a successful write to the same user. Same likely cause.

### 2.3 Email change plus status change in one edit fails
The status sync looked the user up by the **new** email, which CALM did not have yet, and failed with `CALM sync failed: no user found with email ...`. A deactivation saved together with an email change could therefore be missed.

### 2.4 Courses re-added right after offboarding
Deactivating a person ran the offboard (removes all courses) while the profile sync re-assigned the standard courses a second later. Result: an inactive person still had course 2869. (Course 5956 also shows on inactive users, but that one is set to "open" on staging, meaning everyone has access with no enrollment record. That is not a bug.)

### 2.5 Deactivation does not end login sessions
The CALM offboard route removes courses, groups and role, and sets Inactive, but does not log the person out. Tested: 2 sessions before the offboard, 2 after. The older Resigned Processor tool does end sessions (`sessions:kill`).

### 2.6 Reactivation does not clear stale inactive markers
The older Rejoin Processor deletes `um_membership_status` and `user_status` when it reactivates someone. PortCALM's reactivation does not, and cannot: these two meta keys are not exposed in the WordPress REST API. This only matters for people who were deactivated earlier by the old Resigned tool.

### 2.7 Extra courses are lost after deactivate and reactivate (confirmed as intended)
Offboarding removes **all** courses, and reactivation re-adds only the Course Access Matrix set. A course outside the matrix (we tested with 6042 added by hand) does not come back. Confirmed by the business: only the matrix applies on onboarding and offboarding, so this is normal behaviour. No change needed.

### 2.8 Questions for the team (answered)
1. **User-management screen sync** (`admin.service.ts` → `updateUser`) was commented out. Now implemented and merged (PR #7) for Candidate and Employee users. Other roles (admin, HR and back-office roles such as `DIVISION_HEAD`, `SENIOR_MANAGER_HR`, `VISA_TEAM`) stay unsynced from this screen. **To confirm with the team:** a person who has such a role *and* is an employee in CALM is still synced from Employee Master Data, but not from this screen.
2. **Resigned person who was never synced to CALM.** Decision: they **should be synced and end up Inactive (offboarded)**. The merged code did not do this: the profile sync created them but the offboard only ran when the status *changed*, so they were left in CALM as active. **Fixed in PR #8** (see 3.1): a person created in CALM while inactive is offboarded straight away.
3. **Status sync only on real status change.** Before our fix the status sync ran on every Employee Master Data edit, even a phone number change. Agreed rule: it runs only when active/inactive actually changes (plus the case in 2) above). Already merged.

### Already fixed in the 3 Dec release (no action needed)
Locals no longer get course 5780. Expats are no longer skipped. Courses come from one matrix function (`getCourseIdsForCandidate`).

---

## 3. How we fixed it

### 3.1 PortCALM code (4 files, across PR #7, #8 and #9)
**`backend/src/modules/employeeMasterData/services/employeeMasterData.service.ts`**
- One ordered chain instead of two concurrent calls:
  1. Profile sync first. It finds the CALM user by the **old** email and applies the new email, name, division, etc.
  2. Status sync second, with the **new** email (or the old email if the profile sync failed).
- The status sync runs **only when the status really changes** (active ↔ inactive), worked out from the employee's status before and after the edit.
- For someone who is inactive, the profile sync is told to skip groups and courses (`skipGroupsAndCourses`), so it cannot re-add what the offboarding removed.
- If the profile sync had to **create** the person in CALM and they are inactive, the status sync runs too, so they end up Inactive (PR #8).

**`backend/src/modules/user/services/admin.service.ts`** (user-management screen, `updateUser`)
- Re-enables the CALM sync for Candidate and Employee users, in the same safe way: one ordered chain (profile first, then status only if it changed).
- Non-blocking, so a CALM outage never rolls back or fails an admin edit.
- Only runs if name, email, phone or active/inactive changed, and **only if the person already exists in CALM**. It does not create CALM users, with one exception added in PR #8: an inactive employee who is not in CALM is created and offboarded. A candidate who has not been onboarded is skipped.
- Profile only (`skipGroupsAndCourses`): no groups or courses are touched.
- The old commented-out block (blocking, revert on failure, would create CALM users) was removed. The block for other roles (admins, staff) stays commented out: they do not belong in CALM.
- Inactive employees who are not in CALM are created and offboarded (PR #8); active candidates not in CALM are still skipped. Note: from this screen the new CALM account only has name, email and phone (the screen has no company/division data). Employee Master Data edits create it with full details.
- Not yet tested against the real screen or on staging; the code passes a syntax check only.

**`backend/src/services/wordpress.service.ts`**
- `syncWordPressUser(candidate, previousEmail, options)` takes `{ skipGroupsAndCourses?: boolean }`; `updateUserMeta` takes `{ skipGroup?: boolean }`.
- New `clearStaleInactiveMeta()`: on reactivation, calls `POST /calm/v1/users/{id}/clear-inactive-meta`. A 404 (route not there yet) is logged quietly and ignored, so deployment order does not matter.

### 3.2 CALM change (Code Snippets plugin, snippet "CALM Integration — Username Update + Offboarding")
Full code is in `docs/calm-snippet-changes.md`. Two additions:
1. In `calm_offboard_user()`, after the role is stripped: `WP_Session_Tokens::get_instance($user_id)->destroy_all();`
2. A new route `POST /calm/v1/users/{id}/clear-inactive-meta` that deletes `um_membership_status` and `user_status` for the user.

**Applied on CALM staging** (snippet id 42). The previous snippet is backed up on the staging server in `/home/ec2-user/change-backups/20261204-portal-sync/snippet42-before.php`.

### 3.3 Results after the fix (same staging test user)
| Check | Before | After |
|---|---|---|
| 5 name edits in a row | 2 of 4 lost | **5 of 5 kept** |
| Email change + deactivate in one edit | Status sync failed | **Email changed, user Inactive, groups gone** |
| Name edit while inactive | Could re-add courses | **Stays inactive, nothing re-added** |
| Reactivate | Worked | **Role, groups and courses back** |
| Courses after deactivate | 2869 left over | **Only open course 5956 left** |
| Sessions after offboard | 2 → 2 | **2 → 0** |
| Stale markers after reactivate | Left in place | **Cleared** |

How we tested: the patched service was run from a temporary copy of UAT's built code against staging, with made-up users. The running UAT app was not touched. The type check shows no new errors (16 before and after, all from missing local dependencies). We did **not** run PortCALM's own test suite, and the real Employee Master Data screen has not been used yet.

---

## 4. What you need to do

### 4.1 Review and merge the PortCALM change
Our fix comes in three parts:

| Part | Where it is | Contents |
|---|---|---|
| Part A | **Already on the release branch** (commit `34fa2e67`, identical to our code) | Ordered sync chain, status sync only on change, skip groups/courses for inactive people, stale-marker clearing (`employeeMasterData.service.ts`, `wordpress.service.ts`), plus the two docs |
| Part B | **Pull request #7, merged** | The user-management sync in `admin.service.ts` (section 2.8.1 / 3.1), and this updated document |
| Part C | **Pull request #8** (https://github.com/aroonaugustine/portcalm/pull/8) | Offboard inactive people who are created in CALM by the sync (answer to 2.8.2). 2 code files, about 14 lines. |

What to do:
1. Review and merge **PR #9** into `release/weekly/2026-12-03` (PR #7 and PR #8 are already merged).
2. The 2.8 questions are answered (see 2.8); only the role question in 2.8.1 needs a word from the team.
3. Test Part B before it goes to production: it has only had a syntax check, not a run against staging or through the screen. Test list: on a Candidate and an Employee that exist in CALM, edit name, email and phone, then deactivate and reactivate; edit a candidate that is **not** in CALM (expect: skipped, no CALM user created).

### 4.2 Deploy to UAT
Use your normal pipeline. If done by hand: copy the changed files (`employeeMasterData.service.ts`, `wordpress.service.ts`, `admin.service.ts`) into `~/sonar/backend/src`, build the backend, then restart `uat-backend` in pm2 (a brief outage of the UAT API). Do not `git fetch` on the UAT server.
The CALM staging snippet is **already updated**; UAT points at staging, so nothing else is needed there.

---

## 5. The UAT test tool

A test page for the four cases is on the CALM staging portal:

- `https://test.portcitybpo.lk/en/calm-admin-tools/` → **PortCALM ↔ CALM Integration UAT Tests**

You need the portal login and the tool token for the page; ask Arun. Login is a basic-auth prompt; the token is in the link opened from the dashboard card.

What the page has:
- Four tabs, one per test case, with the steps and the expected result.
- A **Check in CALM** box per tab. It only **reads** CALM: lookup by email (tests 1, 3, 4) or by group name (test 2). It shows role, status, company, sub-division, groups, enrolled courses and the saved group list. It returns no NIC, passport, address or bank data and never changes anything.
- A pass / fail / blocked record with tester name and comments (saved in the browser; there is a summary and a copy button).
- Test 1 has a local and an expat variant, and lists the expected courses from the Course Access Matrix v1509.01.
- Source: `calm-tools` repo, folder `portcalm-integration-tests/` (`index.html`, `lookup.php`).

---

## 6. How to test

### 6.1 Test through the PortCALM screens (UAT) — the real acceptance test
Use made-up people with email addresses you can recognise (for example `yourname+test1@...`). Allow about a minute after each action. Check each result with the **Check in CALM** box. PortCALM may send its own emails during these steps; CALM staging blocks every recipient except Arun's addresses.

1. **Onboarding** — use a made-up candidate whose email does **not** exist in CALM test and whose offer letter has been issued. Run it once with a **local** and once with an **expat** candidate.
   - **Local:** accept the offer. Expect (within about a minute): user in CALM, role subscriber, company set, group named after the **sub-division**, courses 2871, 5956, 2869, 4216. Accept again: no duplicate user.
   - **Expat:** accepting the offer must **not** create a CALM user (expats are synced when the PCEC batch is generated). Check CALM: not found. Then generate the PCEC batch from the LE batch and check again. Expect: user in CALM, role subscriber, company set, sub-division group, all 8 courses (2871, 5956, 2869, 4216, 6002, 5780, 5732, 3027).
   - A new CALM user triggers PortCALM's own login-credentials email to the candidate address, and CALM staging's mail guard does not stop it. Use addresses you control.
2. **New division** — create a division with a new sub-division name. Check the group first (not found), onboard the first candidate in it, check again: exactly one group with the sub-division name, under the standard parent. A second candidate in the same sub-division joins the same group.
3. **Details update** — in **Employee Master Data** (not the user-management screen), edit name, sub-division, and optionally email. **Repeat the name edit at least 5 times**; the old bug was intermittent. Expect the name, division and group to follow, the user id unchanged, no second user after an email change, and the old group left.
4. **Status update** — deactivate in Employee Master Data, then reactivate. Also try deactivating **together with an email change**. Expect on deactivate: Status Inactive, no groups, no role, only open courses, and the person logged out. On reactivate: Approved, role back, previous groups back, matrix courses back.

### 6.2 Script test against staging (what we ran)
No screens needed. A short Node script calls the sync functions from UAT's built code (`dist/src/services/wordpress.service`) with fixed test users (`calm-autotest-*@example.com`) and the same ordered chain as the update code. Run from a temporary copy so the running UAT app is not touched. Staging only; it aborts if `WP_URL` is not the staging site.

### 6.3 Test users left on staging
Two users (`calm-autotest-local@example.com`, id 15134; `calm-autotest-expat@example.com`, id 15135) and the group `ZZ AUTOTEST` (id 6130) are on CALM staging. Reuse or delete as you like.

---

## 7. Files
| File | Purpose |
|---|---|
| Pull request #7 (merged) | Part B: user-management sync (`admin.service.ts`) and this document |
| Pull request #8 (open) | Part C: offboard inactive people created in CALM |
| `aa-portcalm-calm-v2.patch` | Fallback only: all four code files + docs as one patch against `41545820` (Part A is already on the release branch) |
| `docs/calm-snippet-changes.md` | The two CALM snippet additions, with code |
| `docs/PORTCALM-CALM-SYNC-HANDOFF.md` | This document (section 8 has the data mapping) |

---

## 8. Appendix: what PortCALM sends to CALM

One way only: PortCALM → CALM. Nothing in CALM flows back. Source: `wordpress.service.ts` (`buildUserMeta`, `buildUserMetaUpdate`, `buildWordPressUserProfile`), and the update in `employeeMasterData.service.ts`.

### 8.1 Fields written to the CALM user
| CALM field | PortCALM source |
|---|---|
| Display name, first name, nickname | Full name or called name (last name is left blank) |
| Email | Email; applied to the existing CALM user when it changes |
| Username, password | Only when the user is created; the password is only in the login-details email |
| Role | `subscriber`, or `group_leader` if the person is a supervisor |
| `Status`, `employment_status` | `Approved` or `Inactive`, from the active flag or employment status |
| `account_status` | `approved` or `inactive` (set on updates only) |
| `employee_number` | Employee number |
| `nic_no` | NIC |
| `passport_no`, `passport_exp` | Passport number and expiry |
| `nationality`, `expat_local` | Nationality; Local or Expat |
| `visa_issue_date`, `visa_exp` | Visa dates |
| `date_of_birth`, `gender`, `mobile_no` | Same-named fields |
| `home_address`, `perm_address` | Home and permanent address |
| `office_address` | Work location |
| `emergency_contact_email`, `_phone`, `_who` | First emergency contact (email, phone, relationship) |
| `designation` | Designation title |
| `company` | PortCALM **division** name |
| `division` | PortCALM **sub-division** name |
| `join_date` | Commencement or joining date |
| `resign_date` | Contract end date |

### 8.2 Other changes made in CALM
- **LearnDash group:** the sub-division name, kept in sync. The old group is left when the sub-division changes.
- **Courses:** from the Course Access Matrix v1509.01: 4 for locals, 8 for expats, plus 6042 for division 5375 and 3180 for group leaders.
- **Deactivate:** role stripped, all groups removed (remembered in `calm_saved_group_ids`), all courses removed, login sessions ended, Status Inactive.
- **Reactivate:** Approved, role, previous groups and matrix courses restored, stale markers cleared.

### 8.3 What triggers a sync
| Who | Trigger |
|---|---|
| Local | Offer accepted; marked as joined; Employee Master Data edit |
| Expat | PCEC batch generated (after PR #9; before it, also at offer acceptance); Employee Master Data edit |
| Employee on internal transfer | Transfer activation (Move-In submitted, or the 1 AM job on the effective date): new division, sub-division, designation and join date are pushed (part E) |
| Employee or candidate | User-management screen edit: only name, email, phone and active status, and only if they already exist in CALM (except resigned employees, PR #8) |

### 8.4 Things to be aware of
- **Every Employee Master Data edit re-sends the whole record**, not only the changed fields. One phone-number edit re-pushes NIC, passport, date of birth, addresses and emergency contacts.
- **Clearing a field does not clear it in CALM.** On updates, blank values are skipped, so removing a value in PortCALM leaves the old one in CALM.
- **Sensitive data is stored in CALM** as WordPress user meta: NIC, passport, date of birth, home and permanent addresses, emergency contacts. The test tool's "Check in CALM" deliberately does not show them.
- **Not synced:** salary and payroll, bank details, documents, offer letter content, the manager hierarchy, anything not listed above.

---

## Change log
- **v6 (4 Dec 2026):** part E added: an internal transfer now syncs the new division, sub-division and designation to CALM (before, the transfer module never called CALM, so CALM kept the old values until the next Employee Master Data edit).
- **v5 (4 Dec 2026):** added section 8, the data mapping (what PortCALM sends to CALM). The integration test tool now has tests 1a (local) and 1b (expat) and clearer tabs.
- **v4 (4 Dec 2026):** PR #8 merged and deployed; our script tests passed on the deployed UAT code (name edits, inactive person created and offboarded, email change plus deactivate, reactivate). PR #9 added: offer-acceptance CALM sync is local-only, expats sync when the PCEC batch is generated. Onboarding test wording updated for local vs expat.
- **v3 (4 Dec 2026):** added status table; PR #7 marked merged; PR #8 added (inactive people not in CALM are created and offboarded); 2.8 questions answered.
- **v2 (4 Dec 2026):** PR #7 added (user-management sync); part A noted as already on the release branch; 2.7 confirmed as intended.
- **v1 (4 Dec 2026):** first handoff, before any code was on GitHub.
