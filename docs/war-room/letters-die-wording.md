# DIE request letter wording
Branch: `war-room/letters-die-wording` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
The landing endorsement request letter to the Department of Immigration (`backend/src/modules/visa/templates/Request_Letter_to_DIE.docx`) now reads:
- header `Visa Type` (was `VISA Type`)
- salutation `Dear Sir / Madam,` (was `Dear Sir, Madam,`)
- `Landing Endorsement` in capitals, 2 places in the body (was `landing endorsement`)

The Word file was edited with `docs/sonar-war-room/guides/A/docx_edit.py`, which handles text split over several Word runs (hit counts 1, 1 and 2). Nothing else in the file was touched.

Also a hint under the "Cover Letter Issue Date" field in `client/src/components/modules/visa/shared/pages/DiePage.tsx`: "Date of the PCEC approval letter. It is printed on the DIE request letter."

Test: `backend/src/modules/templateEngine/services/__tests__/dieRequestLetter.test.ts` (renders the real template; fails on the old template, passes on the new one).

## Jira
PP-1339 items 4, 5 and 6. Items 1 and 2 (casing) are in `war-room/letters-casing`. Item 3 (letter date = PCEC approval date) is already in the code (commit 0f315f19a): the letter prints "Cover Letter Issue Date", so the date only comes out right if the user enters the PCEC letter's date there; the new hint says so. Batches generated before 30 Nov used the generation date.

## Not changed (needs the client to say so)
`Request_Letter_to_DIE_Dependant_Visa.docx`, `Entry_Visa_DIE.docx` and `Request_Letter_for_RV_to_DIE.docx` may contain the same three strings. PP-1339 does not name them, so they were left alone.

## How to test
Regenerate the letter: already generated letters keep the old wording. Do not regenerate batches that were already signed and sent without the Visa team's agreement.
1. Create a DIE batch with a Cover Letter Issue Date that is not today and generate the request letter. The letter date and "letters issued on" both show that date.
2. The header reads "Visa Type", the salutation "Dear Sir / Madam,", and the paragraph text "Landing Endorsement".
3. Approve as the signatory: signature, name and designation appear. Unfilled `<%sign%>` tags in an unapproved draft are expected.
4. Open the generated letter in Word once: the text must look normal (no broken spacing or formatting).
Automated: `cd backend && npm test`.

## Verification checklist
- ✅ Letter date and "letters issued on" both show the Cover Letter Issue Date entered (not today's date).
- ✅ Header reads "Visa Type", salutation "Dear Sir / Madam,", paragraph text "Landing Endorsement".
- ✅ Approving as signatory fills in signature, name and designation (unfilled `<%sign%>` tags expected pre-approval).
- ✅ Opened the generated letter in Word once: no broken spacing or formatting.

## Risks
Word may split text runs differently if someone re-saves the template, so always open the result.

## Rollback
Revert the commit. Backend deploy only for the template (copied by `copy-assets`), plus the client for the hint text.
