# DIE batch candidate search (PP-1302)

Branch: `war-room/die-batch-search` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes

Search and the nationality filter in "Batch Candidates" now run on the server over the whole batch, not over the 25 rows of the current page.

- Backend: `GET /visa/die-request-batch/:batchId/candidates` takes `search` and `nationality`. Search: every word must match one of full name, name with initials, employee id, NIC/passport, email. The page rows and the total use the same `where`, so pages and total follow the filter. The response also carries `nationalities` (all nationalities in the batch, for the dropdown). Backend part is the old sandbox commit 1a30abea7 (applied unchanged), plus the Zod query schema below.
- Route validation: new `backend/src/modules/visa/validators/dieBatch.schema.ts` (`page`, `limit` max 500, `search` max 100, `nationality` max 60) via `validateQuery` on the route.
- Client: `getDieBatchCandidates(batchId, page, limit, filters)` in `client/src/api/visa-head/index.ts`; `DieCandidateBatchPage.tsx` sends a 300 ms debounced search and the nationality, resets to page 1 on change, takes the nationality list from the response. The empty text reads "No candidates match your search." when a filter is active.

Tests: `dieBatchSearch.test.ts` (repository, from the old commit) and `dieBatch.schema.test.ts` (new).

## Jira

PP-1302.

## Not changed

- Sibling pages `DieEmployeeBatchPage.tsx`, `DieDependantBatchPage.tsx` (both on `getDieBatchEmployees`) and `RvRequestBatchViewPage.tsx` have the same page-only filtering. They need the same backend change to `getDieBatchEmployees`; not done here (guide: +0.5 day, or raise a ticket).
- Because the count now excludes deleted candidates (it used to include them), totals can drop slightly compared with before.

## How to test

1. Visa Team > DIE batch with more than 25 candidates: while on page 1 search a name that is on page 2: the person shows and the total updates.
2. Search by passport/NIC, employee id, email, and two words in either order.
3. Choose a nationality that exists only on a later page: it is listed and filters correctly.
4. Clear filters: full total and page 1.
5. Remove, move, LE letter actions still work from a filtered list.
   Automated: `cd backend && NODE_ENV=development npx vitest run`.

## Verification checklist

- ✅ 1. Searching from page 1 finds a candidate on page 2 and updates the total
- ✅ 2. Search works by passport/NIC, employee id, email, and two words in either order
- ✅ 3. Nationality from a later page is listed in the dropdown and filters correctly
- ✅ 4. Clearing filters restores the full total and resets to page 1
- ✅ 5. Remove, move, and LE letter actions still work from a filtered list
- ✅ Automated tests pass (`dieBatchSearch.test.ts`, `dieBatch.schema.test.ts`)

## Risks

- Search means "every word matches one field"; confirm with users.
- One extra query reads the nationality of all rows in one batch (small).
- Deploy backend first or together; an old client ignores the new field.

## Rollback

Revert the commits; no migration.
