# DIE batch candidate table: action button overlaps Onboarding Status
Branch: `war-room/die-batch-actions-layout` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## Where it came from
Found on 8 Dec by the tester of `war-room/induction-review-points` while using the sandbox (the sandbox contains every branch, so a bug on any page shows up there). It is not part of that branch: the seven-column grid dates from 23 Nov (commit fbec843fc) and was already in the release.

## What this changes
`client/src/components/modules/visa/shared/pages/DieCandidateBatchPage.tsx`: the header, candidate rows and dependant rows used seven equal-width grid columns (six for non-candidate batches). The "Generate Invitation Letter" button is wider than one column, so it ran over the Onboarding Status badge. The grid now has proportional columns and a fixed 14rem last column for Actions, and the action cell is right-aligned. No data or behaviour change.

9 Dec follow-up (tester: names still overlapped the designation): the candidate, designation, nationality and status cells now have `min-w-0` so a long name or employee number cannot run into the next column; the employee number is truncated with the full value as a tooltip. The Move to Batch / Remove from Batch actions stay in the three-dot menu on purpose (design unchanged); confirm with the tester whether they want them shown as buttons.

## How to test
1. Visa Team Head > DIE > open a candidate batch with a candidate at "Confirmation Pending": the button sits fully inside the Actions column and the Onboarding Status badge is fully visible.
2. Check at a narrower browser width (about 1366 px) and in a non-candidate batch (six columns): header and rows stay aligned, no overlap.
3. Dependant rows (dashed rows under a candidate) stay aligned with the header.

## Not tested
Not run in a browser by the author: lint reports one existing error on this file (setState in an effect, line ~335, not part of this change).

## Rollback
Revert the commit. No migration.
- The table scrolls sideways on narrow screens (minimum width 68rem) and the Actions column is left-aligned with its buttons (Vievegan, 9 Dec).
