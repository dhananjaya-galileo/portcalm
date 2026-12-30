# Stop title-casing every value in Word letters

Branch: `war-room/letters-casing` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes

`DocumentService.capitalizeFieldValues` ran every template value through `capitalizeWords`, so letters printed "18Th November", "Cpcec/die/4315/ni/rk", "Usd", NIC endings in lower case, and signature image paths were altered. It is replaced by `applyTemplateCasing` (`backend/src/utils/templateCasing.util.ts`), an allow-list: only name, nationality, designation, department, address and location tags are re-cased. Everything else renders exactly as supplied. `capitalizeWords` itself is unchanged (other services call it directly).

The allow-list was checked against the tags used by all 56 Word templates in `src`. Two tags beyond the original guide were added: `salutation` and `office_location`.

Files: `document.service.ts` (templateEngine), `utils/templateCasing.util.ts`, tests `utils/__tests__/templateCasing.util.test.ts` and `templateEngine/services/__tests__/documentCasing.test.ts`.

## Jira

PP-1339, PP-1341, PP-561, 562, 563, 564, 565, 566, 567, 569, 570, 571, 572. PP-1341 (revert the feature) is superseded by this fix.

## Not in this change

DIE letter wording (the "issued on" date line, "Dear Sir / Madam", "Visa Type") is a separate fix (guide A cluster 02). A new template tag that needs capitalising must be added to the lists in `templateCasing.util.ts`.

## How to test

Letters already generated keep their old text: generate fresh ones.

1. Visa team: generate a DIE request letter. Dates read "19th November 2026" (lower-case suffix) and the reference reads `CPCEC/DIE/...` in capitals.
2. Generate a Confirmation of Probation letter: suffixes lower case, acronyms such as "IT" intact.
3. Generate a Service Letter: "his/her" lower case mid-sentence, NIC suffix unchanged.
4. Generate a Suspension letter for an employee stored in lower case: the name prints capitalised.
5. Generate an offer letter and a visa contract: names, designation and address still capitalised; signature image present.
   Automated: `cd backend && npm test`.

### Verification checklist

- ✅ 1. Visa team: generate a DIE request letter. Dates read "19th November 2026" (lower-case suffix) and the reference reads `CPCEC/DIE/...` in capitals.
- ✅ 2. Generate a Confirmation of Probation letter: suffixes lower case, acronyms such as "IT" intact.
- ✅ 3. Generate a Service Letter: "his/her" lower case mid-sentence, NIC suffix unchanged.
- ✅ 4. Generate a Suspension letter for an employee stored in lower case: the name prints capitalised.
- ✅ 5. Generate an offer letter and a visa contract: names, designation and address still capitalised; signature image present.
- ✅ 6. Automated: `cd backend && npx vitest run src/utils/__tests__/templateCasing.util.test.ts src/modules/templateEngine/services/__tests__/documentCasing.test.ts`.

## Risks

A template that relied on the old global pass for a tag not in the lists will now print the stored casing. Spot check Recommendation, Entry Visa, Invitation and Job Order letters.

## Rollback

Revert the commit. Issued PDFs are unchanged either way.
