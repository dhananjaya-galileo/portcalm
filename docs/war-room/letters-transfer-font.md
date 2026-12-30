# Internal transfer letter: single font and text fixes
Branch: `war-room/letters-transfer-font` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
`backend/src/modules/transfer/templates/internal_transfer_letter.docx`:
- Text: the second paragraph's hard-coded "Employment Agreement dated 01st October 2025" is now `<%agreement_date%>`, like the first paragraph. `<%office_location%>. with` became `<%office_location%> with` (stray full stop). Done with `guides/A/docx_edit.py` (1 hit each).
- Font: every Georgia run (30 in the body letterhead, 14 + 14 in the header parts, 2 + 2 in the footers) is now Times New Roman. The document default and Normal style were Calibri; they are now Times New Roman too, so the two signature runs that carried no font (`sign_name`, `sign_deg`) no longer fall back to Calibri. The letter no longer needs Georgia (or a substitute such as Gelasio/Noto Serif) on the server.
- Size: body text 12 pt to 11 pt (the guide's "Times New Roman 11"). The 8 pt letterhead lines are unchanged.
- Signature layout: "Keep with next" and "Keep lines together" on the paragraphs from "Yours faithfully" down to the designation line, and three of the five empty paragraphs before "Yours faithfully" removed, so the signature should no longer fall alone on page 2.

Test: `backend/src/modules/transfer/services/__tests__/internalTransferLetter.test.ts` (renders the real template with mock fields; 4 tests; all 4 fail on the old template and pass on the new one).

## Jira
PP-1063 (transfer letter layout and fonts). PP-1094 (Employment Confirmation) is only partly covered, see below. Guide: `A/cluster-06-official-letter-layout.md`.

## Assumptions taken
- Guide recommendation followed: transfer letter fully Times New Roman, no server font dependency.
- Registration numbers are NOT changed. Header/letterhead text in this template says "Reg. No. PCC 00289735".
- The sizes (11 pt, three blank lines removed) are my reading of the guide's "reduce empty paragraphs and spacing", done in the XML instead of Word.

## Not changed
Open items for HR / the server owner:
1. Which registration number is right where header image and text differ (PCC 00289735 / PV 00286997 per old batch notes). Not decided, not touched.
2. Whether to install a Georgia substitute (Gelasio) on servers. Not needed for this letter now. About 40 other templates still use Georgia; the install is the server owner's call and was not verified on UAT/production. (`fc-match Georgia` is the check.)

Guide steps outside this ticket's scope as given, not done here: step 3 (official letter TEMPLATE_MAP repoint, `.doc` rename), step 4 (Employment Confirmation "He/She holds", "a/an" article). Not done: the `officialLetter` map test.

PP-1094: the client's layout sample is not available. Left to do once it arrives: align the Employment Confirmation letterhead (phone and registration line wraps into one paragraph, "Reg. No. PCC 00289") and the date/address block in `employment_confirmation.docx`. Nothing in that template was touched. Remaining Calibri: footer parts only (footer1 "Unrestricted" classification label and footer paragraph marks), left as they were.

## How to test
1. Generate an internal transfer letter for an employee with a short and a long address, approve it. Check: signature, name and designation under "Yours faithfully" on page 1 (a long address can still push it to page 2); one font throughout; the employee's own agreement date in both paragraphs; "<office> with effect" without the full stop.
2. Open the generated letter in Word once; send the PDF to the client for sign-off.
Drafts already stored keep the old file: regenerate them.
Automated: `cd backend && NODE_ENV=development npx vitest run src/modules/transfer`.

## Risks
Update 8 Dec (tester found that with a 5-line address the whole signature block moved to page 2): the letter was rendered with LibreOffice (the converter the app uses) on the sandbox server, with the approver signature image at the app size (120 x 60). Before: even a 3-line address pushed the block to page 2, and with 5 lines it was cut in two. The cut came from the section break that sat between the signatory name and the designation, which breaks keep-together. Fix in the template: the section break moved after the designation, the empty paragraphs around the title, address and signature made smaller (one kept before "Yours faithfully" and one above the signature), no space after the designation, the "Employee Acknowledgment" heading kept with its text. Result: with 3, 5 and 6 address lines the block (Yours faithfully down to the designation) is whole on page 1; with 7 lines the whole block moves to page 2 as one piece instead of being cut. Not checked in Word. Test address used: "No. 245/3B Second Floor, Sunrise Apartments, Galle Road Bambalapitiya, Colombo 04, Sri Lanka".

Earlier note: the visual result was NOT checked in the first version: the font names were verified in the template XML (word/document.xml, styles.xml, headers, footers; theme fonts are Calibri and unused by the letter), but the letter was never opened in Word or LibreOffice and no PDF was produced. Page breaks, the 11 pt size and the removed blank lines are untested visually. Times New Roman is a different width from Georgia, so line wrapping changes. The `copy-assets` step copies the docx as before.

## Rollback
Revert the commit(s). Backend deploy only.

## Update 7 Dec 2026 (after the sandbox test by Dhananjaya)
Two minor issues found and fixed in the template:
- The signatory name and designation (`sign_name`, `sign_deg`) used the paragraph style PreformattedText and the character style SourceText, which is Liberation Mono. Both paragraphs are now Normal with explicit Times New Roman 11 pt runs.
- The address loop sat in one paragraph (`<%#address%><%.%><%/address%>`), so the lines ran together. The open tag, the line and the close tag are now three paragraphs (paragraphLoop is on), so each address line is its own paragraph.
Two new tests in `internalTransferLetter.test.ts` (both fail on the old template). Not rendered visually here (no Word or LibreOffice on this machine): please look at a generated letter on the sandbox, short and long address. Drafts already stored keep the old file: regenerate them.
