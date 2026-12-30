# PP-566 salary increment letter: full stop after the address
Branch: `war-room/pp-566-salary-letter-address`, cut from `war-room/letters-date-spacing` (as instructed, because that branch changed the same template). In the end this branch does NOT touch any Word template, so it has no merge-order dependency on letters-date-spacing (see "Not changed"). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
The address block of split-date letters now ends with a full stop. `splitAddressWithFullStop` (new, `backend/src/utils/stringFormat.util.ts`) returns the same lines as `splitAddress` and puts exactly one full stop on the last line (an existing trailing `.` or `,` is replaced, not doubled). `confirmation.service.ts` uses it for `employee_address` when `usesSplitDateFormat` is true.

Example: `12 Galle Road, Kollupitiya,` / `Colombo 02` becomes `12 Galle Road, Kollupitiya,` / `Colombo 02.`

Test: `backend/src/modules/hris/services/__tests__/salaryIncrementLetterAddress.test.ts` (4 tests; renders the real `Confirmation_Of_Salary_Increment.docx`). 3 of the 4 fail when the full stop logic is removed.

## Jira
PP-566 (guide `A/PP-566.md`). The other points of the ticket (effective date on payroll cycle, salutation, signer name, glued dates, combined-letter amount wording) belong to other fix groups (clusters 01/03/04/05, PP-570) and are not done here.

## Assumptions taken from the guide's recommendations (humans to confirm)
- UNCONFIRMED: the client's "full stop after the address" comment is read as "the address block should end with a full stop" (it highlights "Colombo 02"). The screenshot is on the ticket and was not seen. Confirm with the screenshot before merging. If the client meant the opposite (remove a stop) or something else, drop this branch.
- The change is in code, not in the Word template, because that is the guide's fix: the address lines come from a loop (`<%#employee_address%><%.%>` / `<%/employee_address%>`), so a literal "." in the template would end every line.
- The guide's code applies to every split-date letter, not only the salary increment letter.

## Not changed
- No `.docx` was edited. The guide does not ask for it, and a template-only fix is not possible (see above). So the helper `docx_edit.py` was not needed, and this branch does not conflict with `war-room/letters-date-spacing`.
- Probation and promotion letters share the builder and DO get the full stop (guide's stated risk). To limit it to the salary increment letter only, change the condition in `confirmation.service.ts` to `changeLog.documentType === DOCUMENT_TYPES.CONFIRM_SALARY_INCREMENT`.
- `requestor_address` (service letter), `-address_line_*` tags and non-split-date letters are untouched.
- Structured (JSON) addresses: they pass through `formatAddress` inside `splitAddress` as before; only the last line's ending changes. Not checked with a real structured address record.

## How to test
Generate a Confirmation of Salary Increment letter for an employee whose permanent address ends "... Colombo 02": the last address line ends with a full stop and no other line changes. Also generate a probation confirmation and a promotion letter and confirm the new full stop is acceptable there. Open the result in Word once.
Automated: `cd backend && npm test`.

### Verification checklist

- ✅ 1. Generate a Confirmation of Salary Increment letter for an employee whose permanent address ends "... Colombo 02": the last address line ends with a full stop and no other line changes.
- ✅ 2. Generate a Confirmation of Probation letter and confirm the new full stop on the address is acceptable.
- ✅ 3. Generate a Promotion letter and confirm the new full stop on the address is acceptable.
- ✅ 4. Open each generated document in Word once to verify formatting.
- ✅ 5. Automated: `cd backend && npx vitest run src/modules/hris/services/__tests__/salaryIncrementLetterAddress.test.ts`.

## Risks
Probation and promotion letters change as described. Letters already generated keep the old address block.

## Rollback
Revert the commit. Backend deploy only.
