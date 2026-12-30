# sec-upload-limits: handoff note (SEC-12)

Branch: war-room/sec-upload-limits (base release/weekly/2026-12-03 plus war-room/test-env).

## What changed
Four routes had their own `multer({ storage: multer.memoryStorage() })` with no size limit and no file-type filter, so any upload was buffered in memory without a cap:
- `hris/routes/discontinuation.routes.ts` (POST /:id/approve)
- `hris/routes/contract-allowance.routes.ts`
- `hris/routes/contract-renewal.routes.ts`
- `transfer/routes/finalApproval.routes.ts` (POST /:id/approve)

All four read the approver's `signature` field from `file.buffer`. They now use `memoryUploadSingle("signature")`, a new export in `middlewares/upload.middleware.ts`: memory storage, the same PDF/PNG/JPG filter (MIME type and extension) as the other uploads, 5 MB limit, one file. Too large, wrong type or wrong field answers 400 with a readable message (same text as the other upload routes), not a 500.

Test: `middlewares/__tests__/memoryUpload.test.ts` (accepts a small PNG; rejects over 5 MB, `.exe`, `.html`, `fake.png.exe`, and a file in another field).

## Not done
- Magic-byte check of the file content (`file-type`): needs a new package, which changes the lockfile and cannot be deployed to the sandbox. `file.mimetype` is still what the browser says; the extension check is the second guard.
- The S3 key sanitising and the disk-storage uploads were already fixed in earlier work.

## Check before deploying
Signature images larger than 5 MB would now be refused. Signature PNG/JPG files are normally far smaller; if a tester has a bigger one, tell me and the limit can be raised for these routes.

## Verify
`cd backend && npm test` (51 pass), `npx tsc --noEmit` clean. On the sandbox, with an approver that has a signature step (GM approve on a contract or discontinuation letter): approve with a normal PNG signature works; an upload of a `.html` file or a file over 5 MB gets 400.

### Verification checklist

- ✅ 1. Sandbox: as an approver with a signature step (GM approve on a contract or discontinuation letter), approve with a normal PNG signature and confirm it succeeds.
- ✅ 2. Sandbox: upload a `.html` file on the signature step and confirm it returns `400`.
- ✅ 3. Sandbox: upload a file over 5 MB on the signature step and confirm it returns `400`.
- ✅ 4. Automated: `cd backend && npx vitest run src/middlewares/__tests__/memoryUpload.test.ts` and `cd backend && npx tsc --noEmit`.
