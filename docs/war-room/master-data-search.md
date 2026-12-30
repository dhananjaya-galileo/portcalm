# Departments & Designations search finds designations (PP-909)
Branch: `war-room/master-data-search` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Super Admin > Departments & Designations (`client/src/app/(dashboard)/super-admin/designations/page.tsx`), client only:
- The search matches department names and designation titles (underscores treated as spaces). A department whose own name matches is shown in full; otherwise it is shown with only the matching designations, already opened.
- The per-department "N designations" text keeps the real total while filtered; the header counter still uses all departments.
- Placeholder is now "Search departments or designations...".
- Clean re-implementation of the old sandbox commit 2e1fdba21 (not cherry-picked), following the guide.

## Jira
PP-909. PP-878 (sub-division search in the division list) is parked ("Later") and was not built.

## Not changed
Backend, division list (PP-878). Edit and add handlers receive the filtered department copy; they use only its id and name.

## How to test
1. Search "Janitor": the department containing it appears, opened, showing matching designations only.
2. Search a department name: whole department shown.
3. Clear the search: full list, counts unchanged.
4. Edit and add a designation while filtered: works and the list reloads.
No client test runner exists in this repo; only a client type check was run (no new errors versus the base branch).

## Risks
Low. The "Add Designation" and the open/closed state while searching: a department opened by the search cannot be closed by clicking until the search is cleared.

## Rollback
Revert the commit.
