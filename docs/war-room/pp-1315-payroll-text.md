# Onboarding compensation step: payroll information text
Branch: `war-room/pp-1315-payroll-text` (cut from `release/weekly/2026-12-03`, with `war-room/test-env` merged for the test setup). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
The blue "Payroll Information" box on the Compensation step now reads, in both places:
- `client/src/components/modules/canididate-onboarding/CompensationInfo.tsx` (candidate onboarding, step 3)
- `client/src/components/modules/division-er/candidate-onboarding-edit/CompensationInfoEdit.tsx` (Division ER edit screen)

Paragraph: "Salary will be credited on or before the 10th of the following month. EPF and ETF contributions will be automatically deducted in accordance with the applicable government regulations." (was: "...on the last working day of each month.")

Deductions list: EPF (Employee), ETF (Employee), PAYE Tax, Stamp Duty (was: PAYE Tax only). The ticket's "PAYE Tex" is a typo and is written "PAYE Tax".

The Salary Components list is unchanged. The edit screen keeps its "(Required)" labels.

## Jira
PP-1315.

## Not changed (needs the client to say so)
- "Earned Leave" and "Balance Leave (If applicable only)" were NOT added to Salary Components: it is not confirmed that leave is a salary component. If the client says yes, add `<li>• Earned Leave</li>` and `<li>• Balance Leave (If applicable only)</li>` under Allowances in both files.
- ETF is normally an employer contribution in Sri Lanka, but the ticket lists "ETF (Employee)" and that wording is used. HR should confirm before release.
- Offer letters and emails were not checked for the old "last working day" sentence (only these two client files contain it).
- "Basic Salary (Optional)" in the edit screen was left as it is ("Required" there).

## How to test
1. Candidate onboarding, step 3 Compensation: the Payroll Information box shows the new paragraph and the four deductions.
2. Division ER, edit a candidate's onboarding, Compensation: same text.
No automated tests (static text). `cd client && npm run lint && npm run build`.

## Risks
The payroll date statement is contractual wording; it is copied exactly as the client wrote it.

## Rollback
Revert the commit. Client deploy only.
