# Division ER: download self-service documents (PP-1248)
Branch: `war-room/selfservice-download` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
- Client, `client/src/components/modules/employee-self-service/SelfServiceApprovalsPage.tsx`:
  - Download now fetches the file through the authenticated API (`viewSelfServiceDocumentBlob`, same as View) and saves it with a normal blob link. It no longer fetches the pre-signed S3 URL from the browser (probable cause: CORS or an expired link; not confirmed). The guard is `doc.fileKey`. If the file name has no extension, one is added from the blob type.
  - View: `window.open(blobUrl, "_blank")` and then `opened.opener = null`. With the `noopener` argument `window.open` always returns null, so View would show "Failed to open document" even when allowed.
- Backend: safe `Content-Disposition` header (old sandbox commit 3aa79b246 applied unchanged): new `backend/src/utils/contentDisposition.ts` (ASCII fallback plus RFC 5987 `filename*`) used in `employeeMD.controller.ts` `viewSelfServiceDocument`. A raw Sinhala name or en dash in the header made Node throw (500). Test `utils/__tests__/contentDisposition.test.ts`.
- Backend security: `EmployeeSelfServiceService.getSelfServiceDocumentFile` now fails closed. A DIVISION_ER or HRBP with no assigned division and no sub-division gets 403 (before, both checks were skipped and every document opened). Test `employeeMasterData/services/__tests__/employeeSelfServiceDocumentAccess.test.ts` (empty scope 403, other division 403, own division allowed; the two empty-scope cases fail without the change).

- Follow-ups from the 9 Dec test: the upload now stores the employee's real file name (it stored the document type, e.g. BIRTH_CERTIFICATE, so downloads were saved as BIRTH_CERTIFICATE.pdf; applies to new uploads only), and View/Download show the backend's "Access denied" on a 403/404 instead of the generic failure text.

## Jira
PP-1248.

## Not changed
- `backend/src/routes/index.ts` (file download routes) and `documentAccess.middleware.ts` belong to other branches and were not touched; this fix did not need them.
- The route roles in `employeeMD.routes.ts` (DIVISION_ER, HRBP, EMPLOYEE, SUPER_ADMIN).

## How to test
1. Division ER, pending Upload Documents request: Download each file: saved with the right name and extension, opens.
2. View opens in a new tab with no error toast.
3. Upload a file with a Sinhala name and an en dash: View and Download work.
4. Leave the page open more than an hour, then Download: still works.
5. HRBP page (hrbp/self-service) behaves the same.
6. A DIVISION_ER/HRBP user with no division assigned gets "Access denied" on View and Download (confirm with Arun that no HRBP relied on the open behaviour before releasing).
Automated: `cd backend && NODE_ENV=development npx vitest run`.

## Risks
- Some HRBP users may have no division or sub-division assigned and relied on seeing everything; they now get 403. Check the HRBP user list first.
- DIVISION_HEAD is not in the route roles. If that role uses this page it already gets 403.
- Cause of the original Download failure was not reproduced; check the browser console in UAT.

## Rollback
Revert the commits; no migration.
