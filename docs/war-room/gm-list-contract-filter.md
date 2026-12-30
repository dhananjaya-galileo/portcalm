# gm-list-contract-filter

Follow-up to approval-robustness (PP-1338). Stacked on `war-room/approval-robustness`; merge PR #14 first.

## Problem
The General Manager approval list (GM and General HR Manager) showed candidates whose General Employment Contract
is not approved yet. They could be selected but every approval failed with "General Employment Contract is not approved yet".

## Change
`executive.service.ts` (GM step of the pending list): a candidate is listed only when the onboarding reviewer has
confirmed AND the General Employment Contract is approved, the same two checks `GmApprove` makes. The rule is the
small helper `utils/gmApprovable.util.ts` with unit tests. No migration.
Effect on numbers: the GM pending list and the General HR Manager "GM pending" dashboard count become smaller (only approvable candidates). Tell the client.

## How to test (sandbox)
1. General HR Manager or GM: `/executive/gm-approvals` lists only candidates that can be approved. Select several, approve: no "contract is not approved yet" failures.
2. The dashboard GM pending count matches the list.
3. A candidate reappears in the list once their General Employment Contract is approved.
