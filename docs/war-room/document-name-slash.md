# Document names cut at "/" (PP-1333, PP-1351)
Branch: `war-room/document-name-slash` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
Documents chosen from "Other Documents" lost the start of their name: "KYC Document (PP/DL/NIC)" showed as "NIC)" and "Education Certificates (GCE O/L, ...)" as "L, and other educational certificates)". Cause: the client renames the file to the label, and multer/busboy keeps only the text after the last "/" of a multipart file name.
- `backend/src/utils/fileName.util.ts` (new): `toSingleSegmentName` turns "/" and "\" into "-".
- `backend/src/middlewares/upload.middleware.ts`: `preservePath: true` on `uploadLocalStorage` and `uploadLocalStorageLargeFile`, and the file name is sanitised first thing in `fileFilter` (never set `preservePath` without the sanitiser).
- Client: the same replacement before the `File` is built in `employee-onboarding/page.tsx` (about line 2097) and `candidate-onboarding-edit/DocumentSection.tsx` (`performUpload`), so the preview name matches.
- Hardening from the old commit 163f5d19f: `backend/src/services/s3.service.ts` replaces "/" in a document type used in an S3 key (test `s3Key.test.ts`). It does not fix the reported cards by itself (their key comes from the field name "OD").
New uploads store "KYC Document (PP-DL-NIC).pdf" (slashes become dashes). No migration, no package change.

## Jira
PP-1333, PP-1351. Guide `D/cluster-01-document-name-slash.md`.

## Not changed (needs Arun's approval)
Existing records already hold the cut names. Nothing was written to any database. The read-only count query and the rename SQL are in step 5 of the guide.

## How to test
1. Division ER, onboard a candidate and add an Other Document with the type "KYC Document (PP/DL/NIC)": the saved name reads "KYC Document (PP-DL-NIC).pdf", not "NIC)".
2. Same with "Education Certificates (GCE O/L, GCE A/L, and other educational certificates)".
3. The Division ER edit screen for an existing candidate (Other Document with a custom name): same.
4. A normal upload (passport) is unchanged.
Automated: `cd backend && NODE_ENV=development npx vitest run` (new: `middlewares/__tests__/uploadFileName.test.ts` posts a real multipart request through the real multer: it fails on the old code with `NIC).pdf`; `utils/__tests__/fileName.util.test.ts`; `services/__tests__/s3Key.test.ts`). Client type check: 101 errors, same as the release baseline.

## Risks
`sec-upload-limits` also edits `upload.middleware.ts`; the two merge in either order but check the merge. Old browser tabs still send the slash name; the server now handles it, so no client/backend lockstep is needed.

## Rollback
Revert the commits. No data or migration involved.
