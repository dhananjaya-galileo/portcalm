# Super Admin candidates list: profile photo never shown
Branch: `war-room/candidates-list-avatar` (cut from `release/weekly/2026-12-03` after PRs 11 to 19 were merged). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## Where it came from
Reported on 8 Dec by the tester of `war-room/photo-png-upload`: after replacing a profile photo (Alex Ashby) the new picture showed on the candidate's page but not in Super Admin > Candidates. It is not caused by that branch: this list has never received a photo.

## What this changes
- The client list (`SuperAdminCandidatesPage.tsx`, `AvatarWithPhoto`) already shows `profilePhotoUrl` when the row has one, and the `SuperAdminCandidate` type already has the field. The endpoint behind it (`getAllCandidatesForSuperAdmin` in `backend/src/modules/user/services/admin.service.ts`, `GET /users/admin/candidates`) did not select the photo or build a URL, so every row showed initials.
- The query now also reads the latest `PROFILE-PHOTO` document of each candidate on the page, and the response includes `profilePhotoUrl`: a signed link valid for one hour, built the same way as in the Executive, Division ER and Visa lists. A missing photo or a failed link leaves `profilePhotoUrl` null and the initials stay. The raw document list is not returned. Backend only; no client change, no migration.

## How to test
1. Super Admin > Candidates: a candidate whose profile photo was replaced (for example Alex Ashby on the sandbox) shows the picture in the list instead of initials. Hard-refresh first.
2. A candidate with no profile photo document still shows initials.
3. On the sandbox, photos that were never replaced still show initials: the anonymised data points them at placeholder files that do not exist in storage. Real environments show their photos.
4. Paging, sorting, search and filters behave as before.

## Not tested
Not run in a browser or against a database by the author; there is no unit test for this list function (it queries the database directly). Type check passes.

## Risks
One signed link is created per row on the page (at most 100). That is the same cost as the other lists.

## Rollback
Revert the commit. No migration.
