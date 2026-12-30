# bulk-approve-error-text

Follow-up to approval-robustness (PP-1338). Stacked on `war-room/approval-robustness`; merge PR #14 first.

## Problem
Senior Manager HR bulk approve showed, for an Expat candidate without a visa process contract, the text
`No existing VISA-PROC-CON document found for candidate <internal id>`. Internal document code and candidate id
were shown to the user.

## Change
`seniorManagerHr.service.ts`: that failure is now an operational error with a plain message,
"The contract document for this candidate has not been generated yet" (400). The bulk summary shows it next to the
candidate's name. Nothing else changes: such candidates still fail and stay pending.

## How to test (sandbox)
1. Senior Manager HR, `/executive/pending`, select an Expat candidate that has no visa process contract (most on the sandbox), approve.
2. The red toast names the candidate and says "The contract document for this candidate has not been generated yet". No `VISA-PROC-CON`, no id.
