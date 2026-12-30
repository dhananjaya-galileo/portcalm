# Poor attendance warning: list the absence dates
Branch: `war-room/pp-565-attendance-dates` (cut from `war-room/letters-date-spacing`, not from the release branch). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

**Merge order: this branch must be merged after `war-room/letters-date-spacing`.** Both change the binary template `Warning_Letter_Template_Poor_Attendance.docx`; this branch starts from the spaced copy. Merging in the other order gives a binary conflict.

## What this changes
- Template `backend/src/modules/hris/templates/Warning_Letter_Template_Poor_Attendance.docx`: the loop markers were plain text (`<#list_of_dates>` / `</list_of_dates>`), so the letter printed `<%.%>` as `[object Object]`. They are now `<%#list_of_dates%>` and `<%/list_of_dates%>` (delimiters are `<%` `%>`). Edited with `docs/sonar-war-room/guides/A/docx_edit.py` (1 hit each). Nothing else in the file was touched.
- `backend/src/utils/absenceDates.ts` (new) and `behavioral-issue.service.ts` (`buildBehavioralLetterFields`): the date list now falls back to the issue's incident date when no dates were entered, and ISO dates are printed as `12th January 2026`. Text that is not an ISO date is kept as typed.
- Client `client/src/app/(dashboard)/hr-ops/behavioral-issues/[id]/page.tsx`: for First Warning on a PUNCTUALITY issue, HR Ops now sees an "Absence / Late Date(s)" field (comma separated, pre-filled with the incident date), it is required, and it is sent as `incidentDates` on finalize. Before, the UI only sent it for Suspension, so the list would have been empty.

Tests: `backend/src/modules/templateEngine/services/__tests__/poorAttendance.test.ts` (renders the real template and checks the date helper). The three template tests fail on the old template and pass on the new one.

## Jira
PP-565.

## Not changed
- Alignment, salutation and signer name of this letter (guide: salutation already uses `employee_short_name`; signer name belongs to another cluster).
- No bullet formatting was added to the date line in Word; each date prints on its own line in the existing paragraph style.
- The finalize route still has no Zod schema for `incidentDates` (route not touched).
- No schema change, no migration.

## How to test
1. Supervisor raises a PUNCTUALITY issue; HR Ops chooses "1st Warning Letter (Poor Attendance)", enters e.g. `2026-01-12, 2026-01-15, 2026-01-18`, finalises.
2. The preview lists three dates, one per line, as `12th January 2026` etc., with no `[object Object]` and no blank line left by the loop markers.
3. Submit with the field emptied: the screen asks for the dates.
4. GM approves; employee acknowledges; the dates are still present.
5. Open the generated letter in Word once to check layout and spacing.
Automated: `cd backend && npm test`.

### Sandbox test checklist
Tested on the sandbox (sandbox-sonar.portcitybpo.lk), which runs `war-room/letters-salutation-signer`; that branch contains this one (merged 5 Dec, 1f4099d08) and its Poor Attendance template has the same date loop plus the signer name. The date code (`absenceDates.ts`, `buildBehavioralLetterFields`, the finalize screen) is the same.

- ✅ 1. Punctuality case, HR Ops chooses "1st Warning Letter (Poor Attendance)": the required "Absence / Late Date(s)" field is shown, pre-filled with the incident date (Kit Lyle 2044, 9 Dec: `2026-12-06`).
- ✅ 2. Three dates entered (`2026-12-02, 2026-12-04, 2026-12-06`): the preview lists "02nd December 2026", "04th December 2026", "06th December 2026", one per line, no `[object Object]`, no blank line (Kit Lyle, 9 Dec).
- ✅ 3. Empty the field: the screen asks for the dates (Hollis Lyle 2074, 11 Dec: field pre-filled `2026-08-12`, emptied, Finalize & Generate Docs shows "Please enter the absence / late dates to list in the warning letter.", status stays Outcome Pending).
- ✅ 4a. GM approves: the dates are still there (Kit Lyle signed by GM Gale Mayer, 9 Dec, 3 dates kept).
- ✅ 4b. Employee acknowledges: the dates are still there (Kit Lyle, 10 Dec: 02nd / 04th / 06th December 2026 one per line; employee signature placed, date "December 10, 2026").
- [ ] 5. Open the letter in Word once: not tested on sandbox (letters are viewed and downloaded as PDF only). AA will check it separately; it does not block the merge.

**Result**
- ✅ All sandbox steps passed (step 5 not tested on sandbox; AA checks it separately, not a merge blocker)
- Tested by: Sibasis Routray  Date: 9-11 December 2026
- Issues found: none

## Risks
- Free text such as `12, 15 and 18 Jan` splits badly (on commas only). A date picker would avoid it.
- Drafts finalised before this change have no dates stored and must be re-finalised.
- Word layout was not checked by eye.

## Rollback
Revert the commit. Backend deploy (template is copied by `copy-assets`) plus the client.
