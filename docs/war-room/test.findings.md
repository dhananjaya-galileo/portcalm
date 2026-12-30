# Test findings

## Embassy dropdown (PP-1373), branch `war-room/embassy-dropdown`

### 1. Embassies page: "Show inactive" toggle does not work ❌
- **Where:** Embassies page (`/visa/team/embassies`, `/visa/team-head/embassies`, `/super-admin/embassies`)
- **Steps:**
  1. Open Embassies.
  2. Deactivate an embassy. It disappears from the list.
  3. Turn on the **Show inactive** toggle.
- **Expected:** The deactivated embassy shows in the list with an inactive status.
- **Actual:** The toggle does not work. The inactive embassy is not shown.
- **Checklist item:** 1. Embassy list, "With it deactivated: it is hidden from the list by default and shown when 'Show inactive' is on"
- **Re-test 11 Dec (Sibasis, visa_team_head.1): ✅ not reproduced.** Added "Sibasis Test Embassy" (Bangladesh) and deactivated it: hidden with Show inactive off, shown as Inactive (with an Activate button) with Show inactive on.

### 2. Saved embassy is not shown when the candidate is re-opened for edit ❌
- **Where:** Division ER / Division Head candidate edit page (`/division-er/candidates/[id]/edit`, Visa Info)
- **Steps:**
  1. As Division ER, create an expat candidate: Nationality Pakistani, Departure Country Pakistan (entry type Entry Visa), choose an embassy, submit.
  2. The candidate comes back to the division (returned for changes).
  3. Division ER or Division Head opens the candidate's edit page.
- **Expected:** The embassy chosen earlier is selected in the Embassy dropdown.
- **Actual:** The Embassy dropdown is empty. Nothing is selected.
- **Impact:**
  - The user can't tell which embassy was chosen before, so they can't confirm it or change it.
  - After choosing an embassy and saving, the choice can't be checked anywhere in the UI. The edit page doesn't show it, and no view page displays the embassy.
  - Only the DIE Request Letter shows which embassy was used, and that comes at the end of the process.
- **Suggested fix:**
  1. Load the saved embassy into the edit page dropdown. Check that the candidate GET (`/onboarding/division/get-candidate/:id`) returns `embassyId` on the applicant's visa row and that `VisaInfoEdit.tsx` reads it.
  2. Show the embassy (name and address) in the Visa section of the candidate **view details** page and the employee **view details** page, so every role can see which embassy is saved.
- **Checklist item:** 3. Saved choice and empty state, "Re-open the candidate: the chosen embassy is still selected"
- **Re-test 11 Dec (Sibasis): ❌ still fails, cause is on create.**
  1. division_er.78 created a new expat candidate "raka" (id `6f03aa29-b4df-4e56-9aa6-8c2a80b562b9`): Nationality Pakistani, Departure Country Pakistan, Entry Visa, Embassy "Pakistan" selected (the box showed Pakistan), submitted without error.
  2. division_head.5 did Request Correction.
  3. division_er.78 opened Edit Profile, Visa Info: Embassy shows "Select embassy" (empty).
  - The get-candidate response has the SELF visa row with `departureCountry: "Pakistan"` and `embassyId: null`, `updatedAt` = `createdAt`: the choice was never saved.
  - Likely cause: on the create page (`client/src/app/(dashboard)/division-er/employee-onboarding/page.tsx`, `prepareVisaImmigrationForApi`, around lines 1723-1750) each visa row is rebuilt from a fixed field list and `embassyId` is not in it, so it is dropped before the request. The dropdown (`ExpatVisaForm.tsx`), the backend schema and mapper, and `prepareEmbassySelections` all handle `embassyId`; the edit page (`VisaInfoEdit.tsx`) reads it.
  - Also affects checklist section 2, "Pick an embassy and submit: it saves" (now ❌).
- **Re-test after AA's create fix, 11 Dec (Sibasis): ✅ fixed.**
  1. division_er.78 created "harrrrry" (id `345a719a-b1f8-4674-9a17-c6a1e9074bf4`): Pakistani, Departure Country Pakistan, Entry Visa, Embassy "Pakistan", submitted. get-candidate: SELF visa row `embassyId: 54258d95-9e57-442b-88ed-ad53bf6f6928` (saved).
  2. division_head.5 did Request Correction.
  3. division_er.78 opened Edit Profile, Visa Info: the Embassy dropdown shows "Pakistan".
  - Checklist section 2 ("submit: it saves") and section 3 ("Re-open") are now ✅.

### 3. Add embassy dialog: Country should be a dropdown, not free text (improvement)
- **Where:** Embassies page, **Add embassy** / **Edit embassy** dialog, Country field
- **Now:** Country is a free text box, so the user types the country name by hand.
- **Problem:** An embassy only appears in the candidate's Embassy dropdown if its country matches the Departure Country spelling exactly. A typo or different spelling (for example "Turkiye" instead of "Turkey", or "Phillipines") saves without any error, but the embassy never shows in the candidate form. The user can't tell why.
- **Suggested:** Make Country a dropdown with the same country list the candidate form uses for Departure Country, so the spelling always matches.
- **Re-test 11 Dec (Sibasis, after 8bcf1a4cd): ✅ fixed.** The Add embassy dialog has a Country dropdown ("Select country", same list as Departure Country); saving with Bangladesh works.
