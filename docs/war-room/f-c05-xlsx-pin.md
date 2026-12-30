# F-C05 / PP-1204: xlsx 0.18.5 replaced by the patched SheetJS build 0.20.3
Branch: `war-room/f-c05-xlsx-pin` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes
- `client/package.json`: `xlsx` is now `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (SheetJS stopped publishing to npm after 0.18.5; 0.20.3 is the newest build on the vendor site, checked 12 Dec 2026).
- `client/package-lock.json`: only the `xlsx` entry, its root line, and the seven packages only SheetJS used (adler-32, cfb, codepage, frac, ssf, wmf, word) changed. No other lockfile changes.
- No source change. The client only writes Excel files (`book_new`, `book_append_sheet`, `json_to_sheet`, `aoa_to_sheet`, `write`, `writeFile`; no `read`), in five files: billingExport.ts, candidates.tsx, hrbpReportsExporters.ts, AttendanceEntryPage.tsx, ComplianceReportsPage.tsx.

## Checked
- A script using exactly those functions gives a valid .xlsx on 0.20.3 and reads back correctly (sheets, rows, column widths, merges).
- Same script on 0.18.5 and 0.20.3: text and numbers identical. Dates differ in 0.18.5's favour of 0.20.3: 0.18.5 added a stray sub-minute offset (46368.0004), 0.20.3 gives the exact value (46368).
- `npm ci --dry-run` accepts the lockfile.

## How to test
1. Export one Excel file from each place that uses it: billing period export (Super Admin), candidates list export, an HRBP report export, Payroll attendance entry download, Payroll compliance reports. Each must download and open in Excel with the same columns as before.
2. Check a date column in one export: it should show the right date.

## Notes for deploy
- The build must be able to reach `cdn.sheetjs.com` (UAT and CI can; the sandbox cannot without temporary internet access). If a build environment cannot, download the tarball into `client/vendor/` and point `package.json` at the file.
- `sonar-tools` also names `xlsx` in PP-1204; that repository is separate and is not changed here.

## Rollback
Revert the commit (restores `^0.18.5`).
