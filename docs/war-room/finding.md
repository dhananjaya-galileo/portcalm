# War Room Manual Testing Findings


## Self-service document download (PP-1248), branch `war-room/selfservice-download`

### Observed

| Handoff step | Result |
|---|---|
| Automated (`cd backend && NODE_ENV=development npx vitest run`) | Pass, 55/55 across 10 files.|
| 1. Division ER downloads each file of a pending Upload Documents request: right name and extension, opens | Pass (code): Download uses the authenticated API, not S3. Files are saved as `<DOCUMENT_TYPE>.pdf` (see the gap on file names). |
| 2. View opens in a new tab with no error toast | Pass |
| 3. Sinhala name and en dash: View and Download work | The Sinhala name shows only while the employee selects the file; after upload, the employee's Self Service Requests page and the approver page both show the document type, and View/Download use that name (see the gap on file names). |
| 4. Page open over an hour, then Download still works | Pass |
| 5. HRBP page (`hrbp/self-service`) behaves the same | Pass|
| 6. Division ER / HRBP with no division gets "Access denied" on View and Download | Pass for the 403. Division ER from another division also gets 403. The message shown differs (see gap on the generic error). |

### Gap: the uploaded file name is not saved
The upload stores the document type as the file name (e.g. `BIRTH_CERTIFICATE`, no extension). The employee sees their own file name (including Sinhala) only while selecting the file. After upload, both the employee's Self Service Requests page and the approver's Submitted documents show the document type, and downloads are saved as `<DOCUMENT_TYPE>.pdf`.


### Gap: a 403 shows a generic error, not "Access denied"
which expects "Access denied". A Division ER or HRBP with no division sees "Failed to open document" (View) or "Failed to download document" (Download). The page catches every error with the same toast, so the backend's "Access denied" message is visible only in DevTools → Network (403 response).
# Status of these findings (8 Dec 2026)
1. Client Service user with no subdivision (500): fixed on this branch in 7fb79f5a9 (empty list and a clear message on both tabs) and on the sandbox. Re-test it on the sandbox if not done since the fix.
2. `npm test` after a build: not a branch problem. `release/weekly/2026-12-03` already has the fix (dc80c55f0: `include: ["src/**/*.test.ts"]` and excluded `dist`). Do not commit the local `vitest.config.mts` change on this branch; discard it. The branch gets the release version when merged.
3. API booking 403 message: correct and secure. The checklist text was wrong; it is corrected in induction-review-points.md. Cancel/reschedule, reassignment-response and acknowledge behave the same way (refused at the route).

## Induction page crashes for Client Service users with no subdivision

**Who is affected:** any Client Service Team member or Client Service Head who is not assigned to an active subdivision.

**What happens:** they open Induction from their dashboard. The list API (`GET /induction/requests?inductionType=...`) returns a 500. In the sandbox, the screen shows the raw Prisma error:

```
Invalid `prisma.inductionRequest.count()` invocation ...
invalid input syntax for type uuid: "__NO_MATCH__"
```

**Root cause:** `buildScopeWhere()` in `backend/src/modules/induction/services/inductionWorkflow.service.ts` (around line 225) returns `{ id: "__NO_MATCH__" }` when the user has no division or subdivision codes. `InductionRequest.id` is a `uuid` column, so Postgres rejects the query instead of returning zero rows.

PP-955 made this visible, because Client Service users can now open this list. The **Audit & Reminders** tab uses the same `buildScopeWhere()`, so it fails the same way.

**Expected behaviour:**
- No 500 and no technical or database text shown to the user.
- When a Client Service user has no subdivision, the Induction page shows a friendly message, for example:
  > "You are not currently assigned to any subdivision. Please contact the administrator for assistance."
- Both tabs (Induction Status and Audit & Reminders) handle this case.

**Suggested fix:**
1. Backend: when the scope has no codes, skip the query and return an empty result with a flag the frontend can read (for example `noAssignment: true`). Don't use a fake id. `buildRequestWhere()` already has an `empty` path you can reuse. Do the same in the audit/reminders method.
2. Frontend: when that flag is set, show the message above instead of "No induction records found".

**How to test:** log in as a Client Service user who is not set as head, team or team member on any active subdivision. Open Induction, then check both tabs. Then assign them to a subdivision and confirm their records appear.

---

## `npm test` fails after a backend build

**What happens:** `cd backend && npm test` reports `9 failed | 9 passed (18)` test files, but all 53 tests pass. Every failing file is under `dist/`, for example `dist/src/modules/induction/services/__tests__/inductionScope.test.js`, and each fails with:

```
Error: Vitest cannot be imported in a CommonJS module using require(). Please use "import" instead.
```

**Root cause:** this is a test setup problem, not a problem in the application code or its imports.
- `npm run build` (tsc) compiles everything under `src/` into `dist/`, including the `__tests__` files. The output is CommonJS, so the compiled tests call `require("vitest")`, which Vitest does not allow.
- `backend/vitest.config.mts` has no `include`, so Vitest picks up every `*.test.*` file in the project. That includes the compiled copies in `dist/`, so each test file runs twice and the `dist/` copies fail.

The source tests in `src/` all pass, including the 5 tests in `inductionScope.test.ts`.

**Fix:** limit Vitest to the TypeScript sources in `backend/vitest.config.mts`:

```ts
test: {
  setupFiles: ["./src/test/setupEnv.ts"],
  include: ["src/**/*.test.ts"],
},
```

With this change, `npm test` gives `9 passed (9)` test files and `53 passed` tests. The change is in the working tree on `war-room/induction-review-points` and is not committed yet.

**Optional:** stop `tsc` from compiling the tests into `dist/` at all by adding `"src/**/__tests__/**"` and `"src/test/**"` to `exclude` in `backend/tsconfig.json`. First check that no runtime code imports from `src/test/`.

**How to test:** run `cd backend && npm run build && npm test`. No `dist/` files should appear in the output, and every test file should pass.

---

## API booking as Client Service returns a different 403 message

**What happens:** a direct booking call (`POST /api/v1/induction/bookings`) as a Client Service Team or Client Service Head user is refused with 403, as expected. But the message is not "Your role has view-only access." as the test checklist says. It is:

```
403 { "success": false, "message": "You don't have permission to access this resource" }
```

**Root cause:** the request is stopped earlier than the checklist assumed. This is not a security problem: Client Service users still cannot book.
- The route `POST /bookings` in `backend/src/modules/induction/routes/induction.routes.ts` (around line 188) only lets in `INDUCTION_BOOKING_ROLES` (`backend/src/modules/induction/constants/induction.constants.ts`, line 13): Division ER, Division Head, HRBP, HRBP Head, Onboarding Reviewer and Onboarding Head. Client Service Team and Head are not in that list.
- So `requireRole` in `backend/src/middlewares/role.middleware.ts` rejects the call with its own message, and the call never reaches `submitBooking()`.
- "Your role has view-only access." comes from `submitBooking()` in `inductionWorkflow.service.ts` (around line 674). A Client Service API call never gets there.
- The 403 unit test in `inductionScope.test.ts` calls `submitBooking()` directly and skips the route. That is why it sees the view-only message while the real API returns a different one.

The cancel/reschedule, reassignment-response and acknowledge routes work the same way: they also refuse Client Service users at the route, with the same message.

