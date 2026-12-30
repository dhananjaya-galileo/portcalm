# Profile photo: PNG/JPG in the replace dialogs (PP-1262)
Branch: `war-room/photo-png-upload` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
In Super Admin candidate Documents and the Executive employee detail page, the "Replace Document" dialog took PDF only, so a PNG profile photo could not be chosen.
- Client: new `client/src/utils/document-file-rules.ts`. For a `PROFILE-PHOTO` document the dialog accepts JPG/PNG (file picker `accept`, type check, error text "Only JPG or PNG images are allowed", hints). Every other document type stays PDF only with the old texts. Applied in `DetailsPage/DocumentsTab.tsx` and `ExecutiveEmployeeDetailPage.tsx` (the document type is now passed through `handleReplaceClick`).
- `DocumentsTab.handleDownload`: if the downloaded blob is a PNG/JPG and the saved name does not end in an image extension (a replaced photo can keep a ".pdf" name), the correct extension is used.
- Backend: new `backend/src/utils/documentFileType.util.ts` (`assertFileTypeForDocument`): a profile photo must be image/jpeg, image/jpg or image/png, else 400 "Profile photo must be a JPG or PNG image". Called in `CandidateService.replaceDocumentAsSuperAdmin` and `EmployeeMasterDataService.replaceDocument` right after the existing document is loaded. No PDF-only rule was added for other types.
- Max size stays 5 MB (the dialog's existing limit). The guide's recommended option (JPG/PNG, 5 MB) was taken; the onboarding wizard says 500 KB, so ask the client if they want the same.

Test: `backend/src/utils/__tests__/documentFileType.util.test.ts`.

## Jira
PP-1262.

## Not changed
- Sonar Bulk (separate repo `portcalm-tools`) is not touched. It needs its own change: `backend/src/middleware/upload.middleware.ts` (`documentUploadMulter` allows only application/pdf), controller check that images are only accepted for PROFILE-PHOTO, and `frontend/src/pages/EmployeeDetailPage.tsx` (`validateFile` at ~:529, `accept=".pdf"` at ~:1534-1535; also `CandidateDetailPage.tsx` ~:242/:309). The PP-1262 Sonar Bulk part is NOT fixed by this branch.
- (Changed 7 Dec, see the update below.) The service methods used to always overwrite the old S3 key.

## How to test
1. Super Admin > Candidates > Documents > replace Profile Photo with a PNG: success, card and avatar show the new photo.
2. Same on an employee detail page (Executive).
3. Replace a passport: dialog still says PDF only and rejects a PNG.
4. Download the replaced photo: opens as an image (right extension).
5. Replace the photo with a PDF through the API: 400.
Automated: `cd backend && NODE_ENV=development npx vitest run`.

## Risks
- Existing "profile photos" that are PDFs can now only be replaced by images.
- After a candidate is converted, candidate and employee document rows share the S3 object; replacing one updates the file for both but only one row's mimeType.
- Client has no test runner here; the client part was type checked only (same pre-existing error set as the base branch), not run in a browser.

## Rollback
Revert the commits; uploaded photos stay valid. No migration.

## Update 7 Dec 2026 (after the sandbox test failed)
Finding: replacing a PNG over a `.pdf` photo returned 200 but the response and the avatar still showed the old `.pdf` file name and key. Cause: the service overwrote the object at the old key and never changed `fileKey` or `fileName`; only `mimeType` changed. The sandbox shows it most clearly (it serves every dummy key from a shared sample picked by the key's extension, so a `.pdf` key always shows the PDF sample), but a `.pdf` key holding a PNG is wrong everywhere.
Fix: `replacementFileKey()` in `utils/documentFileType.util.ts`. When the new file's type has a different extension, the file is stored under the same key with the right extension (`abc.pdf` -> `abc.png`) and the row's `fileKey` and `fileName` are updated. Same extension (jpg/jpeg count as the same): the old behaviour, overwrite in place. Used by `CandidateService.replaceDocumentAsSuperAdmin` and `EmployeeMasterDataService.replaceDocument` (the candidate one now also saves `fileName`).
The old object is NOT deleted: after a candidate is converted, the candidate document and the employee document can point at the same object. The other row keeps showing the old file until it is replaced too; an orphaned old object is the price of not breaking it.
Tests: `documentFileType.util.test.ts` (3 new). Please re-test on the sandbox: replace the profile photo with a PNG; the avatar and the response show the new `.png` name and key.
