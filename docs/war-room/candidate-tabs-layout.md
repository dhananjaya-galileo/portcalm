# Candidate details: tab labels and icons overlap
Branch: `war-room/candidate-tabs-layout` (cut from `release/weekly/2026-12-03` after PRs 11 to 19 were merged). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## Where it came from
Found on 8 Dec by the tester of `war-room/photo-png-upload` on the sandbox (Super Admin > Candidates > a candidate). It is not part of that branch: the tab strip is unchanged since earlier releases.

## What this changes
`client/src/components/modules/executive/DetailsPage/CandidateTabs.tsx`: the tab strip (Personal, Employment, Contact, Bank & Salary, Background, Documents, Timeline, plus the conditional tabs) was a fixed grid of 7 or 9 equal columns. A label such as "Bank & Salary" is wider than its column and cannot wrap, so it ran under the next tab's icon. The strip is now a wrapping flex row at full width: tabs share the row and drop to a second line when it is too narrow, so labels and icons never overlap. Class change only; no behaviour or data change. This component is used by the Executive and Super Admin candidate details pages.

## How to test
1. Super Admin > Candidates > open a candidate (for example a cancelled one, where the Restore banner shows). All tab labels and their icons are readable with no overlap.
2. Narrow the browser window (about 1000 px, then about 700 px): tabs wrap to a second row instead of overlapping. Click each tab; the content still switches.
3. Same check on an Executive candidate details page.

## Not tested
Not run in a browser by the author; the change is a class string only.

## Rollback
Revert the commit. No migration.
