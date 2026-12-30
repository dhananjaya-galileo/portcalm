# Attested Police Clearance label and pop-up
Branch: `war-room/attested-police-clearance` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Client only. Document type codes (`POL-CLEAR`, `POL-CLEAR-SPOUSE`, ...) and the backend are unchanged.
- Candidate upload page (`client/src/app/(dashboard)/candidate/documents/page.tsx`): for an EXPAT candidate the Police Clearance upload row, the uploaded-document list entries (`POL-CLEAR*`) and the dependant rows ("Attested Police Clearance – name (Spouse)") now say "Attested Police Clearance".
- Pop-up on that page: when an expat candidate clicks "Choose file" on any Police Clearance row (own or dependant) for the first time in a visit, a small dialog opens with "Please obtain the attested Police Clearance from the Sri Lankan Embassy in your country." and an OK button. OK closes it and then opens the file chooser (so it does not race with the browser's file dialog). It shows once per page visit. Built on the existing `components/ui/alert-dialog.tsx`.
- Division ER employee onboarding (`division-er/employee-onboarding/page.tsx`): the expat document list labels are now "Attested Police Clearance" and "(Spouse)/(Child)/(Dependent)", and the two "Police Clearance is required" messages say "Attested Police Clearance". These labels exist only in the expat branch of that page.
- HRBP / HRBP head detail pages: the "Police Clearance" heading now reads "Attested Police Clearance" when the record is an expat, via the new `policeClearanceLabel(isExpat)` in `client/src/utils/document-display.ts`. Pages changed: hrbp candidates/[id], hrbp onboarding/[id], hrbp employees/[id], hrbp onboarding/expat/[id] and hrbp-head onboarding/expat/[id] (always expat), and the shared `CandidateDetailView` and `EmployeeDetailView` of hrbp-head.

## Jira
PP-1003. Guide: `A/PP-1003.md`.

## Assumptions taken
- Expats only, as the guide assumes (Sri Lankan Embassy wording). Local candidates keep "Police Clearance" and get no pop-up until the client answers who is exempt. Nationalities exempt from attestation (PP-1012) are not handled.
- "Pop-up" means the small message dialog described above, shown when an expat goes to upload their Police Clearance.

## Not changed
- Labels where the record's type is not known on the page: hrbp `offers/[id]`, hrbp `PendingOffers/[id]`, hrbp-head `onboarding/[id]` (no expat flag in their data). Local pages unchanged on purpose.
- The generic type-to-label map `utils/document-display.ts` (`POL-CLEAR*`) used for document lists elsewhere, the other "Police Clearance" screens (police clearance reports, Visa pages, banners, widgets, dependant onboarding forms, bulk onboarding, the Division ER candidate-onboarding-edit section, `OnboardingCandidateDetailsView`), emails and `jobs/policeClearanceReminder.job.ts`. The guide says to check backend emails and reminders with the client before renaming. Search "Police Clearance" in `client/src` to pick these up once the client confirms.
- No client unit tests: the client has no test runner (`package.json` has only `lint`).

## How to test
1. Expat candidate, Documents page: upload row reads "Attested Police Clearance" (and for each dependant). Click "Choose file" on it: the dialog appears with the exact text; OK closes it and the file chooser opens. A second click in the same visit goes straight to the chooser. Uploaded police clearances in the list show the new label.
2. Local candidate (offer accepted): label stays "Police Clearance", no dialog.
3. Division ER expat onboarding, documents step: new labels; the missing-document message says "Attested Police Clearance is required...".
4. HRBP expat candidate/employee detail: heading "Attested Police Clearance"; local ones unchanged.
Checked here: `npx tsc --noEmit -p .` in `client` gives the same 101 errors as the release baseline (list diffed, none added); backend tests unaffected. Not run: the app in a browser, so the dialog behaviour and the file-chooser hand-off after OK are untested in a real browser. ESLint reports 2 existing errors in the touched documents page (setState in effect, an `any`), neither from this change.

### Sandbox test checklist

**1. Expat candidate: Documents page**
- ✅ Upload row reads "Attested Police Clearance" (and for each dependant) (own row on sandbox for candidate.122 and candidate.27; neither has dependants, dependant rows verified in code)
- ✅ Click "Choose file" on it: the dialog appears with "Please obtain the attested Police Clearance from the Sri Lankan Embassy in your country."
- ✅ OK closes it and the file chooser opens
- ✅ A second click in the same visit goes straight to the chooser
- ✅ Uploaded police clearances in the list show "Attested Police Clearance"

**2. Local candidate (offer accepted): Documents page**
- ✅ Label stays "Police Clearance" (sandbox, candidate.106)
- ✅ No dialog (sandbox, candidate.106)

**3. Division ER: expat onboarding, documents step**
- ✅ New labels ("Attested Police Clearance", "(Spouse)/(Child)/(Dependent)")
- ✅ The missing-document message says "Attested Police Clearance is required..."

**4. HRBP: candidate / employee detail**
- ✅ Expat: heading "Attested Police Clearance"
- ✅ Local: heading unchanged ("Police Clearance")

## Risks
The OK-then-open-chooser hand-off relies on the browser still treating the click as a user action; if a browser blocks it the user simply clicks "Choose file" again (the note will not reappear that visit).

## Rollback
Revert the commit. Client deploy only.
