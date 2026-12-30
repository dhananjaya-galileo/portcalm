# sec-cookie-clearers: handoff note (SEC-47)

Branch: war-room/sec-cookie-clearers (base release/weekly/2026-12-03 plus war-room/test-env). Client only.

## What changed
The "forget the login" code (remove `auth-store` from localStorage, clear the `role` and `token_exp` cookies) was copied in three places. It is now one function, `clearClientAuth()` in `client/src/lib/auth/session.ts`, with `AUTH_STORE_KEY` ("auth-store", also the zustand persist name, so the two cannot drift apart). Used by:
- `store/auth/auth.store.ts` (logout)
- `api/index.ts` (`clearClientAuthState`, session timeout and revoked session)
- `components/layout/DashboardAuthGuard.tsx`

Each caller still resets the in-memory store and redirects as before. No behaviour change.

## Not done
`js-cookie` and `cookies-next` are still dependencies (neither is imported). Removing them changes `client/package-lock.json`, and the sandbox deploy refuses a lockfile that differs from the server, so it is left for a normal release build: `npm uninstall js-cookie cookies-next` in `client/`.

## Verify
There is no client test runner. `npx tsc --noEmit` shows no errors in the four files touched (the errors it prints are in other files and were there before). Manually: log in, wait for or force a session timeout, and log out; each ends on /login with the login cleared.
