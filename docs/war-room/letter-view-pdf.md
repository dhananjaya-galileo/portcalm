# letter-view-pdf: signed official letters cannot be viewed or downloaded

Branch: war-room/letter-view-pdf (base release/weekly/2026-12-03).

## Problem
Reported by the letter-cancel-withdraw tester on the sandbox: View and Download on the Official Letters page fail for HR Ops, Division Head, Division ER and Senior Manager HR. View answers `{"success":false,"message":"Failed to convert document for viewing"}`; Download answers 500.

## Cause
When an official letter that uses a template (for example Employment Confirmation) is approved and signed, `officialLetter.service.ts` writes the signed PDF back to the same S3 key, which still ends in `.docx` (content type application/pdf). The file routes then see ".docx", fetch the file and run it through LibreOffice as a Word document. LibreOffice cannot open a PDF with a .docx name ("PDF not generated" / "source file could not be loaded"), so View returns the conversion error. Download goes through `s3Service.getFileStreamByPath`, which does the same conversion, then falls back to other key spellings; the last attempt hits a bucket permission error (s3:ListBucket) that hides the real cause. Access checks pass (log: Access GRANTED for HR_OPS and DIVISION_ER to EMP-CONF). Checked on the sandbox: the stored object starts with %PDF.
The same code is on the release branch, so UAT/prod run the same logic; not tested there (reads only).

## Change
- `utils/pdf-buffer.util.ts`: `hasPdfSignature(buffer)` (starts with "%PDF-").
- `routes/index.ts` GET /file/view: if the ".docx" key holds PDF bytes, send them as PDF without conversion.
- `services/s3.service.ts` `getFileStreamByPath`: same check before converting (this is what Download uses).
- Test: `utils/__tests__/pdfSignature.test.ts` (3). Real Word files and unsigned drafts are still converted as before.

## Verify
`cd backend && npm test` and `npx tsc --noEmit -p .`.
Sandbox: Official Letters page, an Employment Confirmation with status Completed: View opens the PDF and Download saves it, for HR Ops, Division ER, Division Head and Senior Manager HR. An unsigned letter that is still a draft still previews as before.
