# sec-error-messages: stop echoing raw error text to the client

Branch: war-room/sec-error-messages (based on release/weekly/2026-12-03 + war-room/test-env)
Audit finding 24 (Medium): unmatched errors echo `err.message` to the client.

## What changed

`backend/src/middlewares/error.middleware.ts` moved from a denylist (hide only some error types, and only when `ENV.isProduction`) to an allowlist, in every environment:

- `ErrorHandler` (the app's own errors): message and status code kept, same JSON shape `{ status, success: false, message }`.
- `ZodError`: unchanged, 400 with the joined field messages.
- Prisma errors that were already mapped to friendly text (P2002, P2025, P2003, P2014, P2016, validation error): unchanged.
- Everything else (runtime errors, unmapped Prisma errors, subprocess errors, plain `new Error(...)`, non-Error throws): HTTP 500, message `"Internal Server Error"`.

The real error (message and stack) is still logged server-side by the existing logger on every request. Nothing about the request body is logged by this middleware. Development no longer returns extra detail in the response; use the server logs.

The `ENV` import and the extra `console.error(err)` were removed (the logger line already records the error).

## Other places that build error responses by hand (reviewed)

Middleware family (auth / upload / validate): nothing to fix.
- `auth.middleware.ts`: fixed strings; `errorCode` values (`SESSION_*`) are set there and are not touched by this change (client reads `data.errorCode` in `client/src/api/index.ts`).
- `validate.middleware.ts`: only Zod-derived messages, fixed strings; other errors go to `next(error)`.
- `upload.middleware.ts`: the multer default branch returns `err.message` (static multer text, safe); `ErrorHandler` branch is hand-written; unknown errors already return a generic message.

Not changed (out of scope, listed for a follow-up). These echo `error.message` from catch blocks in controllers/services:
- `modules/hris/controller/discontinuation.controller.ts` lines 93, 111, 129, 150, 168, 178, 192, 221 (500) and 237 (403)
- `modules/templateEngine/controllers/visaContract.controller.ts:173`, `localContract.controller.ts:~54`
- `modules/wordpress/controller/wordpress.controller.ts:59`, `services/wordpress.service.ts:637`
- `modules/onboarding/routes/division.routes.ts:1300`
- `modules/onboarding/services/candidate.service.ts` (2088, 4044, 6105), `modules/visa/services/pcec.service.ts:2241`
- `core/BaseService.ts:52,62`, `modules/user/services/auth.service.ts:61`, `services/brevoAccount.service.ts:37,93` (check whether these reach a response)

## Behaviour change to tell testers

Some error toasts that used to show raw text will now show "Internal Server Error". This includes malformed-JSON or oversized-body errors from the body parser (status was already 500 here; the text was the library message), unmapped database errors and plain `new Error(...)` thrown from services. If a screen needs a specific message, the service should `throw new ErrorHandler("...", status)`. Testers should report any toast that became generic where a specific message is expected, with the time, so the cause can be found in the logs.

## Tests

`backend/src/middlewares/__tests__/error.middleware.test.ts` (vitest), run under NODE_ENV production, development and test: ErrorHandler keeps message and status; ZodError gives the 400 shape; plain Error with a secret-looking message gives the generic message and is logged; unmapped Prisma error gives generic; TypeError and non-Error throws give generic.

`cd backend && npm test` (62 pass) and `npx tsc --noEmit -p .` (clean).

## Test steps on the sandbox (curl)

Replace `$SANDBOX` and `$TOKEN` (login first). Expected results:

```
# own error (ErrorHandler): specific message kept
curl -s -H "Authorization: Bearer $TOKEN" $SANDBOX/api/<route-for-a-missing-record>/999999999
#  -> {"status":404,"success":false,"message":"... not found"}

# validation error: unchanged 400 shape
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}' $SANDBOX/api/<a-validated-route>
#  -> {"status":400,"success":false,"message":"field: ...; ..."}

# malformed JSON body: now generic
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{bad' $SANDBOX/api/<any-post-route>
#  -> {"status":500,"success":false,"message":"Internal Server Error"}
```

No response on the sandbox (NODE_ENV=development) should contain Prisma text, file paths, connection strings or stack traces.

## Rollback

Revert the commits on this branch (`git revert <sha>`); no migrations, no config changes.
