# Entry Visa embassy dropdown, printed in the DIE Request Letter (PP-1373)
Branch: `war-room/embassy-dropdown` (cut from `release/weekly/2026-12-03` after PRs 11 to 19 were merged). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Before: the embassy address in the DIE Request Letter came from a hard-coded table of five countries (`backend/src/constants/embassy.data.ts`). There was no list to maintain and no choice per application.

1. **Embassy list (new table `Embassy`)**: country, name, address line 1, address line 2 (optional), active flag. The migration `20261208130000_add_embassy` adds the table and an optional `embassyId` on `CandidateVisaImmigration` and `EmployeeVisaImmigration`, and seeds the five existing embassies (Nepal, Pakistan, Bangladesh, Turkey, Philippines) with the same addresses as the old table. Additive only, nothing is dropped.
2. **Maintenance API** `/embassies` (`backend/src/modules/embassy/`): `GET /` (maintenance list, `?includeInactive=true`), `POST /`, `PATCH /:id` (edit, activate, deactivate; no delete), all for Visa Team, Visa Team Head and Super Admin. `GET /active?country=` (dropdown) for Visa Team, Visa Team Head, Super Admin, Division ER and Division Head. Zod validation on every route; duplicate name for a country gives 409; create, edit and (de)activate are written to the audit log.
3. **Choice saved on the application**: `embassyId` on the applicant's (SELF) visa row, set through the Division ER create and edit paths (`division.service.ts`) and the offer-letter change request edit. Before saving, `prepareEmbassySelections` checks the embassy exists, is active and belongs to the row's Departure Country (else 400). A role that may not choose an embassy cannot change it: the value is dropped from the request. A form that does not send `embassyId` leaves the saved one untouched; `null` clears it. The candidate-to-employee copy carries `embassyId` over.
4. **DIE Request Letter** (`dieRequest.service.ts`, candidates and employees): uses the embassy chosen on the application. If none was chosen (all existing applications), or the chosen one no longer matches the Departure Country, it falls back to the old per-country address, so existing applications print exactly as before.
5. **Client**: `EmbassySelect` dropdown under Departure Country in the Entry Visa form (`ExpatVisaForm.tsx`, applicant only, entry type Entry Visa) and in the Division ER edit page (`VisaInfoEdit.tsx`). It appears once a country is chosen, shows only that country's active embassies, reloads when the country changes and clears a stale choice. New screen "Embassies" (add, edit, activate/deactivate, search, show inactive) at `/visa/team/embassies`, `/visa/team-head/embassies` and `/super-admin/embassies`, with sidebar entries for those roles.

## Found on the way
The old table has the key "Turky" but the Departure Country list in the form says "Turkey", so a Turkey applicant got a blank embassy address in the letter. Country matching now treats the two spellings as one (`embassy.util.ts`), so the old fallback also works for Turkey.

## Decisions and assumptions (change if the client sees it differently)
- "Visa Head" in the ticket is read as **Visa Team Head** (the role list names Visa Team Head separately only for maintaining the list; both are in both lists here).
- The embassy applies to the applicant's own row only (the DIE letter reads the SELF row), not to dependants.
- The embassy country must match the Departure Country spelling, case-insensitive. The Add embassy dialog says so; no country picker, so a new country can be added by typing it.
- Letter template names in the old table (`template: "nepal"` etc.) were not used by the DIE letter code and are not part of an embassy; the embassy only supplies the two address lines.
- Not built: choosing an embassy from the Super Admin master edit pages and the Visa Team screens (they keep whatever was saved); the ticket's roles pick it on the Division ER forms.

## How to test (sandbox)
Logins are `<role>.<n>@sandbox.invalid` (see the sandbox notes).
1. Visa Team or Visa Team Head or Super Admin: open Embassies. The five seeded embassies are listed. Add one for Pakistan, edit it, deactivate it (it disappears from the dropdown, stays in the list with "Show inactive"), activate it again. Adding the same name for the same country gives an error.
2. Division ER: create or edit an expat candidate with entry type Entry Visa, Departure Country Pakistan: the Embassy dropdown appears and lists only Pakistan's active embassies. Change the country to Nepal: the list switches to Nepal's and the previous choice is cleared. Pick one and submit.
3. Re-open the candidate: the choice is still selected. A country with no embassies shows "No embassies set up for ..." and the letter then prints the default address: "Embassy of Sri Lanka" on the first line and the country name on the second (wording to be confirmed with the client).
4. Visa Team: put the candidate in a DIE batch and generate the Request Letter: the chosen embassy's two address lines are printed. A candidate with no choice prints the old address for the country (including Turkey).
5. API: unauthenticated or wrong role on `/embassies` gives 401/403; saving an embassy of another country, or an inactive one, gives 400.
Automated: `cd backend && npm test` (`embassy.util.test.ts`, `embassy.service.test.ts`).

## Testing checklist
✅ pass, ❌ fail
All findings is inside the test.findings.md
Tick each item while testing the steps above. Items marked (extra) are edge cases that the steps do not name.

**1. Embassy list (do this as each role: Visa Team, Visa Team Head, Super Admin)**
- [✅] Open Embassies: the five seeded embassies are listed (Nepal, Pakistan, Bangladesh, Turkey, Philippines)
- [✅] Add an embassy for Pakistan: it saves and is listed
- [✅] Edit it: the changes save and are shown
- [✅] Deactivate it: it no longer shows in the candidate Embassy dropdown
- [✅] With it deactivated: it is hidden from the list by default and shown when "Show inactive" is on
  - Re-test of finding 1 (Sibasis, 11 Dec, Visa Team Head visa_team_head.1): added "Sibasis Test Embassy" (Bangladesh), deactivated it ("Embassy deactivated"): hidden with Show inactive off, shown greyed with status Inactive and an Activate button with Show inactive on. Not reproduced. Left inactive.
  - Re-test of finding 3 (Sibasis, 11 Dec, after 8bcf1a4cd): Add embassy dialog has a Country dropdown ("Select country", same list as Departure Country); saving with Bangladesh works ("Embassy added").
- [✅] Activate it again: it is back in the list and the dropdown
- [✅] Add the same name for the same country: you get an error (409)
- [✅] (extra) Adding the same name for a different country works
- [✅] (extra) The Embassies sidebar entry is there for these three roles only

**2. Candidate form (Division ER)**
- [✅] Create an expat candidate with entry type Entry Visa and Departure Country Pakistan: the Embassy dropdown appears
- [✅] The dropdown lists only Pakistan's active embassies
  - 11 Dec (Sibasis, division_er.78, new candidate form, Departure Country Pakistan, Entry Visa): lists "Test Embassy PK", "Embassy of Sri Lanka in Pakistan (Islamabad)", "Pakistan". The embassy saved under country "pakistan" (lowercase) shows (case-insensitive match); the one under "Pakistan 2" does not. Answer to AA's question.
- [✅] Change the country to Nepal: the list switches to Nepal's embassies
- [✅] The earlier Pakistan choice is cleared
- [✅] Pick a Nepal embassy and submit: it saves
  - Re-test after AA's create fix (Sibasis, 11 Dec): ✅ division_er.78 created "harrrrry" (id 345a719a-b1f8-4674-9a17-c6a1e9074bf4), Departure Country Pakistan, Entry Visa, Embassy "Pakistan": the get-candidate response has the SELF visa row with `embassyId: 54258d95-9e57-442b-88ed-ad53bf6f6928` (saved).
  - First run, 11 Dec (Sibasis): ❌ not saved on create. division_er.78 created "raka" (id 6f03aa29-b4df-4e56-9aa6-8c2a80b562b9), Departure Country Pakistan, Embassy "Pakistan" selected, submitted without error. The get-candidate response has the SELF visa row with `embassyId: null` (`updatedAt` = `createdAt`). Likely cause: `prepareVisaImmigrationForApi` in `client/src/app/(dashboard)/division-er/employee-onboarding/page.tsx` (around lines 1723-1750) rebuilds each visa row from a fixed field list without `embassyId`, so it is dropped before the request. Details in test.findings.md, finding 2.
- [✅] Edit an existing expat candidate (Division ER edit page): the same behaviour works
- [✅] (extra) With an entry type other than Entry Visa, the dropdown does not appear

**3. Saved choice and empty state**
- [✅] Re-open the candidate: the chosen embassy is still selected
  - Re-test after AA's create fix (Sibasis, 11 Dec): ✅ "harrrrry" (Embassy "Pakistan" chosen on create), division_head.5 did Request Correction, division_er.78 opened Edit Profile: the Embassy dropdown shows "Pakistan".
  - First re-test of finding 2 (Sibasis, 11 Dec): ❌ "raka" created with Embassy "Pakistan", division_head.5 did Request Correction, division_er.78 opened Edit Profile: Embassy shows "Select embassy" (empty). Fails because the choice was never saved on create (see section 2); the edit page reads `embassyId` correctly. To re-test after the create fix, with a new candidate.
- [✅] A country with no embassies shows "No embassies set up for ..."
- [✅] A candidate without an embassy can still be submitted

**4. DIE Request Letter (Visa Team)**
- [✅] Generate the Request Letter for a candidate in a DIE batch with an embassy chosen: the chosen embassy's two address lines are printed
  - Final, 11 Dec (Sibasis, visa_team_head.1): AA switched candidate.27 to "Test Embassy PK" (Nepal) and candidate.329 to "Pakistan" and reset batch rrt; Generate ("Request letter generated successfully", 13:19 UTC), then Download. Oak Upton (27): "Test 3445," / "Test 244". Oak Kerr (329): "Bbsr 8387474," / "Testeing". Bay Lowe (336, no choice): "House No. 62, Ataturk Avenue," / "G-6/3, Islamabad, Pakistan". Wren Chandler (India default), Lark Rowe (Philippines) and Flynn Rowe (Turkey) unchanged. The letter title-cases each word and adds a comma after line 1, same as for the old addresses.
  - 11 Dec (Sibasis, visa_team_head.1, open batch "rrt", 6 candidates, Generate then Download: one Word letter per candidate). Not confirmed yet: Oak Upton (Nepalese) prints "Embassy Of Sri Lanka In Nepal (Kathmandu)," and Oak Kerr and Bay Lowe (Pakistan) print "House No. 62, Ataturk Avenue," / "G-6/3, Islamabad, Pakistan". The seeded Nepal and Pakistan embassies have the same text as the old fallback, so "chosen" and "no choice" print the same.
  - AA (11 Dec): Oak Upton = candidate.27 (seeded Kathmandu, one line is correct for Nepal), Oak Kerr = candidate.329 (seeded Islamabad), Bay Lowe = candidate.336 (no embassy chosen). AA asked to switch 27 to "Test Embassy PK" (Nepal) and 329 to "Pakistan" and regenerate.
  - Blocked: Edit Profile is disabled for 27 (division_er.78) because there is no correction request from the Division Head (`editable: false`). Asked AA to switch them on their side; then regenerate batch rrt.
  - Later, 11 Dec: AA asked to regenerate rrt. Not possible as Visa Team Head: rrt is already generated, so Generate is disabled, and Download returns the stored letters from 07:52 UTC (Oak Upton still Kathmandu, Oak Kerr and Bay Lowe still Islamabad). Asked AA to regenerate rrt on their side. The morning letters are correct for what was saved then; only "chosen vs fallback" can't be told apart.
- [✅] For a candidate with no choice: the old address for the country is printed (Lark Rowe, Philippines: "Embassy Of Sri Lanka In The Philippines," / "Unit 1601, 16th Floor, The World Center, 330 Sen. Gil Puyat Avenue, Makati City, Philippines"; batch "rrt", 11 Dec)
- [✅] For a Turkey candidate with no choice: the old Turkey address is printed (no longer blank) (Flynn Rowe, Turkish: "Embassy Of The Republic Of Turkey," / "50-N, Nyaya Marg, Chanakyapuri"; batch "rrt", 11 Dec)
- [✅] For a country with no embassies: the default address is used (Wren Chandler, Departure Country India: "Embassy Of Sri Lanka," / "India"; batch "rrt", 11 Dec)

**5. API**
- [✅] `/embassies` with no token: 401
- [✅] `/embassies` with a role that is not allowed (for example Division ER on `POST /` or `PATCH /:id`): 403
- [✅] Save a candidate with an embassy of another country: 400
- [✅] Save a candidate with an inactive embassy: 400
- [✅] Error responses show no raw database errors or stack traces

**6. Automated**
- [✅] `cd backend && npm test` passes (`embassy.util.test.ts`, `embassy.service.test.ts`)

## Risks
- One additive migration. Run it on each environment before the new build starts.
- Embassies are matched by country text, not a country table, so a different spelling (for example "Turkiye") gets no dropdown entries until an embassy is added with that spelling.
- Deactivating an embassy does not change applications that already chose it: they keep printing it.
- Not run in a browser by the author. Client lint is clean for the new files; the existing type and lint errors on other pages are unchanged.

## Not tested
Nothing was run against a database or in a browser before deploy to the sandbox. The migration SQL was generated with `prisma migrate diff` against the release schema, then the seed inserts were added by hand.

## Rollback
Redeploy the previous build; the new table and column are unused and harmless. To remove them, add a new migration (never edit this one).
