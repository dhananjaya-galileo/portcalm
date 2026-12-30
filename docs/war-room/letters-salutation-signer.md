# Salutation and printed signer name in HR letters
Branch: `war-room/letters-salutation-signer` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

**Merge order: `war-room/letters-date-spacing` and `war-room/letters-casing` must both be merged before this branch.** This branch edits Word templates that the date-spacing branch also changed, and it already contains both branches.

**Merge order:** `letters-date-spacing`, `letters-casing` and `pp-565-attendance-dates` must be merged before this branch. `Warning_Letter_Template_Poor_Attendance.docx` was edited by both this branch (signer name) and pp-565 (absence-date loop). Word files cannot be merged by git, so this branch already contains the merged template with both changes.

## What this changes
Salutation, now "Dear Ms./Mr. Surname," (client's stated format):

| Template | Before | After |
|---|---|---|
| Cessation_Of_Employment | `Dear <%salutation%>,` ("Miss"/"Mr") | `Dear <%employee_short_name%>,` |
| First_Warning_Letter | `Dear  Sir/Madam,` | `Dear <%employee_short_name%>,` |
| Confirmation_Of_Probation | `Dear, <%salutation_name%>` | `Dear <%salutation_name%>,` |
| Confirmation_Of_Salary_Increment | `Dear Sir/Madam,` | `Dear <%salutation_name%>,` |
| Confirmation_Of_Allowance_Entitlement | `Dear Sir/Madam,` | `Dear <%salutation_name%>,` |

Printed signer name (`<%sign_name%>`) added on the line above `<%signature_role%>` in Cessation, First Warning, Suspension, Probation, Salary Increment and Allowance. In Warning_Letter_Template_Poor_Attendance (no role line before) the empty paragraph under the signature now holds name and role. The Word files were edited with `docx_edit.py` (1 hit per edit); the poor-attendance one with a small XML edit.

Code:
- `behavioral-issue.service.ts`: `salutation_name` now equals `employee_short_name` ("Ms./Mr. Surname", was "Miss "/"Mr "). Unknown gender now gives "Sir / Madam" (was "Mr."). No behavioral template uses `salutation_name`, so nothing else changes.
- `contract-allowance.service.ts`: draft carries `sign_name: "<%sign_name%>"`; approval sets `sign_name` to the approver's name.
- `confirmation.service.ts`: removed the dead `usesFormalSalutation` expression (never assigned, no effect).
- `services/s3.service.ts`, DOCX preview (`getFileStreamByPath`): before the PDF conversion, every tag still left in a draft (`<%%employee_sign%>`, `<%acknowledgment_date%>`, `<%sign_name%>`) is rendered blank. Only the temp copy is changed, never the stored file; if the file is not a valid template the original is converted.

Tests: `templateEngine/services/__tests__/letterSignature.test.ts` (8, real templates) and `hris/services/__tests__/letterSalutation.service.test.ts` (5). The new tests fail on the old templates and code (11 of 13 fail) and pass on the new ones.

## Jira
PP-561, 562, 563, 564, 566, 569, 571, 572 (cluster A-C4).

## Assumptions taken
- Suspension: the client has not answered. Kept "Dear Sir," / "Dear Madam," (by gender) as the guide proposes; only the signer name was added. If the client wants the surname form, change the template tag `<%salutation%>` to `<%employee_short_name%>`.
- Allowance: surname form ("Dear Ms. Perera,") assumed yes.
- Surname = last word of the full name (current behaviour). "Mary Anne de Silva" gives "Ms. Silva".
- Unknown gender: "Dear Sir / Madam," in behavioral letters.

## Not changed
- Service_Letter ("Dear Sir/Madam", third party) and Termination letters (already correct).
- PP-572: the template's `<%%sign_name%>` / `<%%sign_deg%>` double-percent tags, the author instruction line and the direct-render ENOENT with a signature image are not part of this cluster and were not touched. PP-571 (conduct rating, he/she) likewise.
- Confirmation_Of_Probation_And_Salary_Increment, Promotion1: already correct.
- The client's other points on these tickets (spacing, dates, wording, address full stop) belong to other clusters.

## How to test
Regenerate; letters already generated keep the old text. Behavioral letters are signed from the stored draft, so re-finalise pending ones.
1. Female and male test employees: finalise First Warning, Poor Attendance warning and Cessation. Preview: "Dear Ms./Mr. Surname," and no raw `<%` tags.
2. The approver signs: name and role under the signature.
3. Employee acknowledges a warning: signature and date fill in.
4. Confirmation of Probation, Salary Increment and Allowance: generate, sign, check salutation and name. Suspension: salutation and signer name.
5. Preview an offer letter, a visa contract and a signed letter: they must look as before.
Automated: `cd backend && NODE_ENV=development npx vitest run`.

### Sandbox test checklist
Use new letters only: letters generated before the deploy keep the old text, and behavioral drafts finalised before it are signed from the stored file. In each preview, check that no raw `<%` tag is left.

**Automated**
- ✅ 9 Dec 2026, on 1f7cadfd8: 29 of 29 passed (`NODE_ENV=development npx vitest run src/modules/templateEngine src/modules/hris src/utils`, Vitest 5.0.3); includes `letterSignature.test.ts` 8/8 and `letterSalutation.service.test.ts` 5/5. The plain `npx vitest run` also picks up compiled copies in `dist/` (5 files fail to load) and `arrivalLetter.hrbp.test.ts` times out with a local `.env` (same on the release base); neither is from this branch.

**1. Behavioral letters (HR Ops → Behavioral Issues, finalise and preview): salutation "Dear Ms./Mr. Surname,"; use both a female and a male employee across these three**
- ✅ First Warning (Alex Crane 2078, male, 9 Dec): "Dear Mr. Crane,", no raw tags (signer and employee signature lines blank in the draft). Note: this draft was opened with the download button; see the Poor Attendance finding for the eye-icon preview.
- ❌ Poor Attendance warning (Kit Lyle 2044, female, 9 Dec): "Dear Ms. Lyle," ✅; three dates one per line ✅. Two failures:
  - Raw tags in the GM eye-icon preview: `<%%approver_sign%>`, `<%sign_name%>`, `<%signature_role%>`, `<%%employee_sign%>`, `<%acknowledgment_date%>`. Cause: the eye icon uses `/file/view`, which converts .docx itself (`routes/index.ts`, the `.docx` branch), while the blanking from 15c8aeaa3 is only in `s3Service.getFileStreamByPath` (used by the download button). Affects every behavioral draft opened with the eye icon. Blanking itself works when run locally on the same draft.
  - `<%signature_role%>` appears twice. The original template already had a role tag in the paragraph that holds the horizontal line; this branch added name + role above it, so the role prints twice. The "no role line before" note above is wrong.
- ✅ Cessation (Harper Chandler 2048, female, 9 Dec, draft via download button): "Dear Ms. Chandler,", no raw tags (signature area blank)

**2. Approver signs (letters in steps 1 and 4)**
- [✅] Printed signer name on the line above the role, under the signature (Poor Attendance: name and role in the line under the signature)
  - After AA's fixes: passed on Probation (10 Dec), Suspension and Poor Attendance (11 Dec), Cessation, Salary Increment, Promotion and Allowance (12 Dec); see the re-tests below. The two 9 Dec failures under this item are fixed.
  - ✅ First Warning (Alex Crane, 9 Dec, approved by GM Gale Mayer): signature image, then "Gale Mayer", then "General Manager"; employee signature and date blank, no raw tags. The signature image is the sandbox's anonymised grey placeholder.
  - ❌ Cessation (Harper Chandler, 9 Dec, approved by GM Gale Mayer): signature image, "Gale Mayer" and "General Manager" present, but the name is stretched across the full line ("Gale" at the left margin, "Mayer" at the right). Cause: the name and role share one justified paragraph (`jc="both"`) split by a line break, and a justified line ending in a manual break is spread to full width. The same paragraph setup is in Suspension, Probation and Salary Increment; First Warning and Allowance are not justified.
  - ❌ Poor Attendance (Kit Lyle, 9 Dec, approved by GM Gale Mayer): signature image and "Gale Mayer" present, but "General Manager" prints twice (duplicate `<%signature_role%>` in the template, see step 1).

**3. Employee acknowledges a warning**
- ✅ First Warning (Alex Crane, 9 Dec): employee signature placed, date "December 9, 2026"; signer block "Gale Mayer / General Manager" kept, no raw tags

**4. Confirmation, allowance and suspension letters (generate, sign, preview)**
- [✅] Confirmation of Probation (employee, gender, date): "Dear Ms./Mr. Surname,", signer name (Flynn Vance, 10 Dec)
- [✅] Confirmation of Salary Increment (employee, gender, date): "Dear Ms./Mr. Surname,", signer name (Ari Moss, 12 Dec)
- [✅] Allowance (employee, gender, date): "Dear Ms./Mr. Surname,", signer name (Oak Yates, 12 Dec)
  - ✅ Draft (Uma Lyle 2019, female, 9 Dec, HR Ops → Documents → Onboarding Allowance Review → Confirm & Generate, download button): "Dear Ms. Lyle,", no raw tags (signature area and employee signature/date blank)
  - Blocked: signing. Her Approver shows "NOT CONFIGURED" (no document signatory rule for this letter covering salary + allowance USD 1,450), so the letter is routed to no one (GM → Signatory Documents: Pending 0) and signing would be refused. Sandbox data setting; asked AA to add a rule.
- Blocked: Confirmation of Probation (Flynn Vance 2015) and Salary Increment (Ari Moss 2073) are already "Changes Applied" in HR Ops → Promotion with the sandbox dummy letter, so no new letter can be generated. Asked AA for new records. (Resolved: AA reset them; both passed, see the 10 and 12 Dec re-tests.)
- [✅] Suspension (employee, gender, date): "Dear Sir," / "Dear Madam," by gender, signer name (Reese Glen, 11 Dec)
  - ✅ Draft (Ellis Ives 2010, male, 9 Dec, download button): "Dear Sir,", no raw tags (signature area and acknowledgement blank)
  - ❌ Signed (Ellis Ives, 9 Dec, GM Gale Mayer): signature, "Gale Mayer" and "General Manager" (once) present, but the name is stretched across the line ("Gale" left, "Mayer" right), same cause as Cessation (justified paragraph). Acknowledgement still blank, no raw tags.

**5. Previews look as before**
- [ ] Offer letter (candidate.106, local)
  - 9 Dec (candidate.106, Candidate → Offer Letters): preview opens without error, but the stored file is the sandbox dummy ("SANDBOX SAMPLE DOCUMENT"; offer accepted 27 Apr 2026), so the letter content cannot be compared. Asked AA 12 Dec to mark it "not testable on sandbox".
- ✅ Visa contract (candidate.122 Parker Chandler, 9 Dec, Candidate → Offer Letters): Fixed Term Contract renders in full (7 pages + JD); names, designation, period, salary, signer block "Gray Lyle / General Manager – Operations", no raw tags. First load showed "Could not load offer letter"; loaded on retry.
- ✅ An already signed letter (Alex Crane's acknowledged First Warning, employee View, 9 Dec): GM signer block, employee signature and date all render, no raw tags

**Sandbox data (from the 9 Dec handoff)**
- Behavioral cases: Zion Hale, Drew Kerr, Alex Crane, Blair Fenn, Devon Ward (Drew Kerr, Blair Fenn, Devon Ward were used on 8 Dec for date spacing)
- Probation requests: Harper Irving (M), Harper Thorne (F), Jordan Rowe (M), Kit Chandler (F). On 8 Dec, Harper Irving and Jordan Rowe failed with "document is not available in the employee's records yet"; HR Ops → Promotion → Apply Changes generated a new letter.
- Service Letter: Lark Stone (M), Morgan Irving (M), Cole Briar (F), Kit Chandler (F) (template not changed; usable for step 5 "already signed letter")
- Offer letter / visa contract: candidate.106 (local), candidate.122 or candidate.27 (expat)
- Added by AA on 9 Dec: Punctuality case Kit Lyle (F, 2044) for Poor Attendance; Cessation case Harper Chandler (F, 2048); Suspension case Ellis Ives (M, 2010); Confirmation of Probation Flynn Vance (2015, HR Ops → Promotion → Apply Changes); Salary Increment Ari Moss (2073, HR Ops → Promotion); Allowance Uma Lyle (F, 2019, HR Ops → Onboarding Allowance Review; use only her, the other candidates there belong to another test)
- 9 Dec: GM approval of Alex Crane's First Warning failed with "Internal Server Error". Cause (AA): sandbox only. The anonymised signature files had random names, and the approver's signature is looked up by a file name containing "sign", so no signature was found. Fixed on the sandbox by AA (GM, CEO, Division Head, General HR Manager signatures load); not this branch.

**Re-test 10 Dec (after AA's fixes on the sandbox)**
- ✅ Fix 3, GM eye-icon preview of a behavioral draft (Hollis Lyle 2074, Pending GM Approval, "Behavioral Letter Preview"): no raw tags on either page; signer area and employee signature/date blank.
- ✅ Confirmation of Probation (Flynn Vance 2015, male; HR Ops → Promotion → Apply Changes → GM → Approvals → Performance)
  - Draft: "Dear Mr. Vance,", no raw tags, dated 10th December 2026
  - Signed (GM Gale Mayer): signature, "Gale Mayer" left-aligned (not stretched), "General Manager" once; one page. Confirms fix 1 for Probation.
- ❌ Salary Increment (Ari Moss 2073, female; Apply Changes with "Salary Increment Confirmation", +USD 100)
  - ✅ Draft: "Dear Ms. Moss,", no raw tags, dated 10th December 2026
  - ❌ Signed (GM Gale Mayer): signer block OK (signature, "Gale Mayer" left-aligned, "General Manager" once), but the letter is now "Page 1 of 2" with an empty page 2 (the draft was 1 page). This is the "extra signature line can push a letter onto a second page" risk below: the content fits on page 1, the trailing empty paragraphs after "CC Personal File" spill over.
- ❌ Allowance signing (Uma Lyle 2019; GM signatory rule added; GM → Signatory Documents → Sign & Approve Selected, 10 Dec 11:15): "Dear Ms. Lyle," and "Gale Mayer" print, but there is no signature image and no role line. Cause: this route (`seniorManagerHr.service.ts` `signAndApproveAllowanceLetter`) fills `sign`, `sign_name`, `sign_deg`, while the template uses `<%%approver_sign%>` and `<%signature_role%>`. The image/role mismatch existed before this branch (template and signing code unchanged there); the branch's allowance change only covers the contract-renewal route (`contract-allowance.service.ts`).
- Fix 1 on Cessation / Suspension (signer name left-aligned)
  - ✅ Suspension: Reese Glen (2046, male, 11 Dec, after AA's 74f2acbfc), signed by GM Gale Mayer, eye icon: "Dear Sir,", signature, "Gale Mayer" left-aligned on one line (not stretched), "General Manager" once, no raw tags. "Page 1 of 2" / "Page 2 of 2", no empty page; signer block in place.
  - ✅ Cessation: Ari Irving (2035, female, 12 Dec, case set up by AA at Outcome Pending), HR Ops finalised "Cessation of Contract" (last working day 31 Dec 2026, reason performance review), signed by GM Gale Mayer: "Dear Ms. Irving,", signature, "Gale Mayer" on one line, left-aligned (not stretched), "General Manager" once, no raw tags. 2 pages, same as the draft (page 2 holds the closing paragraphs and the signer block); no empty extra page.
- ✅ Fix 2 on Poor Attendance ("General Manager" once): Hollis Lyle (2074, female, 11 Dec, after AA's 74f2acbfc), dates `2026-12-02, 2026-12-04`, signed by GM Gale Mayer, eye icon: "Dear Ms. Lyle,", dates one per line, signature, "Gale Mayer" left-aligned, "General Manager" once, no raw tags. 2 pages, no empty extra page (page 2 starts at "You are hereby advised", the template's own page break; same as Kit Lyle on 9 Dec); signer block in place.

**Re-test 12 Dec (after AA's 53290be27, fc3353e03, 74f2acbfc; test data from AA)**
- ✅ Allowance (fix 53290be27): Oak Yates (2071, male), HR Ops → Documents → Onboarding Allowance Review → Confirm & Generate (CONVEYANCE USD 150), signed by GM Gale Mayer from GM → Signatory Documents → Sign & Approve Selected. Draft: "Dear Mr. Yates,", no raw tags, signer area blank, one page. Signed: signature image, "Gale Mayer", "General Manager" (once), one page, no raw tags.
- ✅ Salary Increment (fix fc3353e03): Ari Moss (2073, female), HR Ops → Promotion → Apply Changes "Salary Increment Confirmation" +100 (600 to 700 USD), signed by GM Gale Mayer (GM → Approvals → Performance): "Dear Ms. Moss,", signature, "Gale Mayer" left-aligned, "General Manager" once, no raw tags. Page 1 of 1, no empty second page (failed on 10 Dec).
- ✅ Promotion with Salary Increment (74f2acbfc): Parker Pryce (2017, male), Apply Changes "Promotion with Salary Increment" +100 (to Process Developer, 1100), signed by GM Gale Mayer: "Dear Mr. Pryce,", no raw tags. 2 pages, same as the draft (page 2 holds the closing, the signer block and the Employee Acknowledgement); signer block on page 2: signature, "Gale Mayer" left-aligned, "General Manager" once; no empty extra page.
- ✅ Cessation (74f2acbfc): Ari Irving, see fix 1 above.
- ✅ Employment confirmation (74f2acbfc, official letter): Gray Dunn (2053), existing request generated by HR Ops → Documents → Official Letters → Generate Letter, approved by Senior Manager HR Gray Lyle (Approvals → Official Letter Approvals): signature image and "Senior Manager Human Resources" (once) under the company name, one page, no empty page, no raw tags.
- ✅ Designation revision (74f2acbfc, official letter): Oak Hale (2027, female), raised by division.er@sandbox.invalid ("war-room test: designation revision"), generated by HR Ops, approved by Senior Manager HR Gray Lyle: "Dear Ms. Hale,", signature image and "Senior Manager Human Resources" (once), one page, no raw tags.
- Side notes, not from this branch (templates unchanged by 74f2acbfc apart from the removed empty paragraphs); not counted as failures:
  - Employment confirmation and Designation revision print no signer name under the signature: those templates have only `<%%signature%>` and `<%signature_role%>`. AA: real, separate fix.
  - Employment confirmation has uneven page margins: left about 2.3 cm, right about 0.5 cm (`pgMar` left=1280, right=280), so the body text runs almost to the right edge. AA: real, separate fix.
  - Designation revision for Oak Hale: the new designation is blank ("revised from Technician - Maintenance to , effective from 21st March 2026"); the `<%new_designation%>` tag is in the template, so the value is missing for this employee. Reported to AA 12 Dec.

**Result**
- ✅ All letter checks passed (9-12 Dec). Every 9 Dec and 10 Dec finding is fixed and re-tested.
- [ ] Offer letter preview (section 5) cannot be compared on the sandbox (stored file is the dummy); asked AA 12 Dec to mark it "not testable on sandbox".
- Tested by: Sibasis Routray  Date: 9-12 December 2026 (sandbox-sonar.portcitybpo.lk)
- Issues found: 9 Dec: signer name stretched (Cessation, Suspension), "General Manager" twice (Poor Attendance), raw tags in GM eye-icon preview (fixed in 94d085b99, re-tested 10-12 Dec). 10 Dec: Salary Increment signed letter had an empty second page (fixed in fc3353e03, re-tested 12 Dec); Allowance signed via Signatory Documents had no signature image or role (fixed in 53290be27, re-tested 12 Dec). No open issues from this branch.

## Risks
- The preview change touches every .docx preview. Not run against real data; check item 5.
- An extra signature line can push a letter onto a second page. Layout not checked (no Word or LibreOffice used here).
- Odd surnames (see assumptions).
- `approveAllowanceLetter` is not unit-tested (needs S3 and signature setup); only the draft fields are.

## Rollback
Revert the commits. Backend deploy only (templates are copied by `copy-assets`).

## Fix 9 Dec: Sibasis's sandbox findings
1. Signer name stretched across the line on the Cessation and Suspension letters (and on Probation and Salary Increment, same setup): the name, a line break and the role sat in a justified paragraph (`jc="both"`), and a justified line that ends in a manual break is spread to full width. The signer paragraph is now left aligned in those four templates.
2. "General Manager" printed twice on the Poor Attendance warning: that template already had a `<%signature_role%>` after the horizontal line, and this branch added a second one next to the name. The added one is removed; the original stays. (The earlier note that this template had "no role line before" was wrong.)
3. Raw tags (`<%%approver_sign%>`, `<%sign_name%>` ...) in the eye-icon preview of behavioral drafts: the eye icon uses `/file/view`, which converted the `.docx` itself and skipped the blanking that only the download path had. The blanking is now one helper, `DocumentService.blankUnfilledTagsInFile`, used by both. The stored file is not changed.
Tests added in `letterSignature.test.ts`. Re-test: Cessation and Suspension signed (name on one line, left), Poor Attendance signed (role once), GM eye icon on a behavioral draft (no raw tags), then Probation and Salary Increment signed.
