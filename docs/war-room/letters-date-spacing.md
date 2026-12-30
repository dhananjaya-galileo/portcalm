# Date spacing in letter templates
Branch: `war-room/letters-date-spacing` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Letters printed "14thAugust 2026" because the ordinal suffix tag sat directly against the month/year tag in the Word templates. A space is now between them (`<%date_suffix%> <%date_end%>`).

Eleven templates:
- Taken from old commit 7e0547391 (unchanged since, so the old versions apply cleanly) for nine: `hris/templates/` Cessation_Of_Employment, Confirmation_Of_Allowance_Entitlement, Confirmation_Of_Probation, Confirmation_Of_Salary_Increment, First_Warning_Letter, Suspension_Letter, Visa_Cancellation_Request_Letter, Warning_Letter_Template_Poor_Attendance; `visa/templates/` Passport_Acknowledgement.
- Edited in place with `docs/sonar-war-room/guides/A/docx_edit.py` for two: `hris/templates/Termination_Letter.docx` (2 hits) and `Termination_Letter_Detailed.docx` (3 hits), last working date only (`<%last_working_date_suffix%><%last_working_date_end%>`).

Test: `backend/src/modules/templateEngine/services/__tests__/templateDateSpacing.test.ts`. It scans every template for a glued suffix, renders the cessation letter through `DocumentService.generateDocxBuffer`, and compiles every template with empty data. Two of its three tests fail on the old templates and all pass on the new ones. The render assertion ignores the case of the suffix, because the engine currently capitalises string values ("23Rd October 2026"); that is a casing matter, not changed here.

## Jira
PP-560, PP-561, PP-562, PP-563, PP-564, PP-565, PP-566, PP-569, PP-572.

## Not changed
- Probation+Salary, Promotion and Service templates (already spaced by the devs).
- No code change: `buildDateParts` in `backend/src/utils/date.ts` is untouched.
- The poor attendance template has a broken loop (see PP-565); it only gets the spacing fix.
- Suffix capitalisation ("Rd", "Th") is not addressed here.

## How to test
1. HR Ops: finalise a First Warning, a Suspension and a Cessation behavioral issue and preview each: dates read "14th August 2026".
2. Generate Confirmation of Probation, Salary Increment and Allowance letters.
3. Generate both termination variants and a poor attendance warning.
4. Visa team: generate a Passport Acknowledgement and a Visa Cancellation request letter.
5. Open each of the 11 files in Word once: the superscript suffix must still look right.
Automated: `cd backend && npx vitest run src/modules/templateEngine`.

### Sandbox test checklist
Every date must read "14th August 2026" (space after the suffix). Use new letters only: drafts made before the deploy keep the old spacing.

**Automated**
- ✅ 8 Dec 2026, on 1af52918c: 4 of 4 passed (`templateDateSpacing.test.ts`, Vitest 5.0.3)

**1. Behavioral letters (HR Ops → Behavioral Issues, finalise and preview)**
- ✅ First Warning (Devon Ward, 8 Dec): "08th December 2026", "13th July 2026"
- ✅ Suspension (Bay Pryce, 8 Dec): "08th December 2026", "21st December 2026 to 23rd December 2026", "04th May 2026" x3, "effective from 21st December 2026"
- ✅ Cessation (Lark Rowe, 8 Dec): "08th December 2026", "13th March 2026", "22nd December 2026" x2

**2. Confirmation and allowance letters**
- ✅ Confirmation of Probation (Bay Heath 2038, HR Ops → Promotion → Apply Changes, 8 Dec): "08th December 2026", "06th April 2026" x2, "21st April 2026"
- ✅ Confirmation of Salary Increment (Yael Quill 2039, HR Ops → Promotion → Apply Changes, 8 Dec): "08th December 2026", "21st November 2026"
- ✅ Allowance (Finley Hale, HR Ops → Onboarding Allowance Review → Confirm & Generate, 8 Dec): "08th December 2026", "effective from 08th December 2026"

**3. Terminations and poor attendance**
- ✅ Termination (Drew Kerr, 8 Dec, after 1af52918c): "08th December 2026", "22nd December 2026" x2, month and year in normal text
- ✅ Detailed Termination (Blair Fenn, 8 Dec, after 1af52918c): "08th December 2026", "22nd December 2026" x3, month and year in normal text
- ✅ Poor attendance warning (Hollis Lyle 2074, Punctuality case, 8 Dec): "08th December 2026"

**4. Visa letters**
- ✅ Passport Acknowledgement (Cole Briar, HCU batch PCBPO/HCU/Dec/00090, 8 Dec): "08th December 2026"
- ✅ Visa Cancellation request: tested locally, 8 Dec. Rendered through `DocumentService.generateDocxBuffer` with the service's field names: "08th December 2026", resigned date "20th July 2026". Not on the sandbox: the service letter upload is refused by the sandbox S3 user (writes outside sonar/sandbox/, per AA), so no expat reaches the eligible list; this is a sandbox limit, not this branch

**5. Word check (11 files)**
- ✅ 8 Dec 2026, LibreOffice render plus run formatting compared with the previous version: all suffix tags superscript, space and month/year normal text. The two Termination files were re-checked after 1af52918c (5 of 5 fixed, no other text changed).

**Sandbox data (from AA, 8 Dec)**
- Behavioral cases at Outcome Pending: Zion Hale, Drew Kerr, Alex Crane, Blair Fenn, Devon Ward
- Official letter requests: First Warning (Lane Briar, Morgan Thorne, Parker Zane, Wren Briar), Confirmation of Probation (Harper Irving, Harper Thorne, Jordan Rowe, Kit Chandler), Allowance (Blair Fenn, Cole Briar, Harper Thorne). These attach the employee's stored letter rather than generating a new one, so they only count if the letter date is after the deploy. Tried 8 Dec: Confirm Probation for Harper Irving and Jordan Rowe fails with "document is not available in the employee's records yet"; First Warning shows "No template available for this letter type".
- No ready record: Poor attendance, Visa Cancellation
- Added by AA later on 8 Dec: Bay Heath (plain confirmation) and Yael Quill (salary increment 800) in HR Ops → Promotion; Hollis Lyle Punctuality case at Outcome Pending; Alex Crane's pending cancel/withdraw cleared

**Result**
- ✅ All steps passed: 10 of 11 letters on the sandbox, Visa Cancellation tested locally (sandbox S3 limit on the service letter upload)
- Tested by: Sibasis Routray  Date: 8 December 2026 (sandbox-sonar.portcitybpo.lk)
- Issues found: superscript month/year in the two Termination letters, fixed in 1af52918c

## Risks
If any code path supplies `monthyear` with a leading space the result is a double space; none found by search. Drafts already stored in S3 keep the old spacing, and behavioral letter drafts created before the deploy are signed from the stored file, so cancel or re-finalise them.

## Rollback
Revert the commit. Backend deploy only (templates are copied by `copy-assets`).

## Fix 8 Dec: superscript in the two Termination letters
The tester found that in Termination_Letter.docx (2 places) and Termination_Letter_Detailed.docx (3 places) the added space had been put inside the superscript run, so the month and year printed small and raised ("22<sup>nd December 2026</sup>"). The suffix tag now sits alone in the superscript run; the space and the `_end` tag are in the normal-text run after it. New test: superscript runs may not contain an `_end` tag (fails on the old files, passes now). Not checked in Word yet: please re-check these two files.
