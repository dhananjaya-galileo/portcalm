# Auth hardening: token in URL, rate limits, email enumeration, session revoke

Branch: `war-room/auth-hardening` (cut from `release/weekly/2026-12-03`). Written for the devs who review and merge it. Part of the Sonar war room, December 2026.

## What this changes

1. **No token in the URL.** The auth token is no longer accepted from `?token=` (`auth.middleware.ts`, `auth.controller.ts`). Cookie and `auth-token` header still work. `?token=` and `?key=` values are masked in request logs (`utils/redactUrl.ts`, used in `app.ts`, `routes/index.ts`, `utils/morgan.ts`). The Brevo webhook keeps its own `?token=` check; only its logging is masked.
2. **Rate limits per route** (`security/rateLimiter.ts`), reworked after review (see "Review findings" below). Per 15 minutes by default:
   - **Login:** counts FAILED attempts only (a successful login gives its hit back). Two limits: 100 per IP address (a high ceiling, because an office can share one address) and 10 per IP + email (guessing one account's password).
   - **Forgot password:** 100 per IP and 5 per IP + email. Every request counts, because each one sends an email.
   - **Reset password, login hint, invite email lookup:** 100 per IP.
   - Counters are kept in Redis (shared between instances, survive restarts). If Redis fails the limiter lets requests through, it never locks everyone out.
   - The three limiters that were never used are removed.
3. **No email enumeration.** `AuthService.requestPasswordReset` answers the same for an unknown email, a known email, and a known email in its cooldown. The response text changed to "If this email has an account, a password reset link has been sent to it". `AuthService.forgotPassword` (also used internally) is unchanged.
4. **Reset signs the user out everywhere.** After a successful reset, all refresh-token rows for the user are revoked.
5. **PP-1191: unused** `JWT_REFRESH_SECRET` **removed.** The backend required it at boot but no refresh flow exists (sessions are one JWT plus a database row checked on every request, so they can already be revoked). Removed from `config/env.ts`, the test setup and `.claude/CLAUDE.md`. Owner decision: remove, not build rotating refresh. Servers that still have the variable are fine, extra variables are ignored; delete it from each server's `.env` after this build is running (rollback keeps working until then).
6. **A revoked session now signs the user out.** The backend answers 401 with `errorCode: "SESSION_REVOKED"` (it had no code before), and `client/src/api/index.ts` treats it like the idle/absolute timeouts: clear the local login, go to `/login`, and show "You were signed out because your password was changed or your session was ended". Other open tabs follow through the existing storage event.
7. **Limits are settings** (`config/env.ts`, all optional): `RATE_LIMIT_WINDOW_MINUTES` (15), `RATE_LIMIT_IP_MAX` (100), `RATE_LIMIT_LOGIN_ATTEMPTS` (10), `RATE_LIMIT_FORGOT_REQUESTS` (5), `RATE_LIMIT_MULTIPLIER` (1; multiplies every limit, used on the sandbox), `RATE_LIMIT_STORE` (`redis` or `memory`, default `redis`).

Files: see the commits. Tests: `redactUrl.test.ts`, `rateLimiter.test.ts` (login counting, per-account limits, Redis store), `auth.requestPasswordReset.test.ts`, `authSessionRevoked.test.ts`.

## Jira

PP-1177 (rate limits, enumeration), PP-1191 (unused refresh secret). Part of guide F-02. The `/wordpress/approve` part is a separate branch (`war-room/sec-wordpress-approve`).

## NOT done here (needs a check or is a separate item)

- **Client IP behind the proxy.** The per-IP ceiling and the per-IP + email keys both use `req.ip`. Before this goes to UAT or prod, confirm what `req.ip` the backend sees through the gateway and load balancer (`app.ts` sets `trust proxy 1`). If everyone shows as one address, the per-IP ceiling (default 100 failures / 15 min) is shared by all users, and the per-account limits still keep one person's failures from locking out the others. If it shows the gateway address, add `xfwd: true` in the gateway proxy and align the trust-proxy hop count. Log `req.ip` from two different networks to check.
- Redis rate-limit counters need no new package (they use the existing `ioredis`). Dynamic rules stored in Redis (change limits at runtime without a restart) are NOT built: limits are settings read at start-up.
- Login lock-out is per email for 24 h after 4 failures, so anyone can lock another user out. Not changed; separate item.

## How to test

1. Start the backend with `JWT_REFRESH_SECRET` removed from the environment: it boots and login works.
2. Call any protected API with only `?token=<valid jwt>` and no cookie or header: **401**.
3. Submit forgot-password 6 times for the same email from one browser: the 6th returns **429**. A different email from the same browser still works, and so does login.
4. Forgot-password with an unknown email and with a real email: same status and same message (in a development environment a real email also returns `resetLink`).
5. 10 wrong passwords for one email from one IP: the 11th is **429**. Another email from the same IP still logs in. Successful logins (any number) never cause a 429.
6. Log in on two browsers as the same user, reset the password on one: on its next request the other browser is signed out and taken to the login page, with the message "You were signed out because your password was changed or your session was ended".
7. Check the logs: a request with `?token=abc` shows `?token=***`. Automated: `cd backend && npm test`.

## Review findings (Binaya, 5 Dec) and what was done

| Finding | Result |
|---|---|
| Shared office or NAT IP lockouts | Fixed: high per-IP ceiling plus a strict limit per IP + email, instead of one small bucket per IP |
| Successful logins burn the login budget | Fixed: login limits count failed attempts only |
| Counters in memory | Fixed: Redis store (`RATE_LIMIT_STORE`, default `redis`), falls open if Redis is down |
| No redirect to the login page after a revoked session | Fixed: `SESSION_REVOKED` code, client signs out and redirects |
| Limits hard-coded | Fixed: settings in `config/env.ts` |
| Dynamic rules in Redis | Not built: needs a design decision (who edits them, audit); limits are settings for now |

The checklist below was ticked before these fixes. Please re-run items 2, 4 (the `429` one) and 5.

## Verification checklist

- ✅ 0. Backend boots and login works without `JWT_REFRESH_SECRET` in environment
- ✅ 1. Protected API call with only `?token=<valid jwt>` returns `401`
- ✅ 2. Forgot-password 6th attempt returns `429` and login still works from the same browser
- ✅ 3. Forgot-password returns identical status and message for unknown vs. real email

- ✅ 4. 11th wrong login from one IP returns `429`

- ✅ 5. Password reset on one browser signs out the other browser on its next request
- ✅ 6. Request logs mask `?token=abc` as `?token=***`
- ⬜ 7. Send a login request through Cloudflare with `X-Forwarded-For: 1.2.3.4` set by the client; confirm the backend logs (`req.ip`) show the real client IP, not `1.2.3.4` — see "`req.ip` is spoofable behind Cloudflare" in `findings-auth-hardening.md`

- ✅ Automated auth-hardening tests pass (`redactUrl.test.ts`, `rateLimiter.test.ts`, `auth.requestPasswordReset.test.ts`)

## Rollback

Revert the commit. No migration. The new settings are optional and have defaults; `RATE_LIMIT_STORE=memory` goes back to in-memory counters without a code change.

## Update 7 Dec 2026: spoofable `req.ip` behind Cloudflare (fixed in code, to be switched on)
Finding (devs): Cloudflare appends to `X-Forwarded-For`, so with `trust proxy: 1` a client can plant a fake address that `req.ip` then resolves to. This affected the per-IP rate limits, the logs, the audit trail and `requestContext.middleware.ts` (which also took the first, client-supplied, `X-Forwarded-For` entry).
Fix: `middlewares/clientIp.middleware.ts` (`useCloudflareClientIp`), registered first in `app.ts`. When `TRUST_CF_CONNECTING_IP=true` and `CF-Connecting-IP` holds a valid address, that becomes `req.ip`, so every reader sees the real client address. `requestContext.middleware.ts` now uses `req.ip` instead of the first `X-Forwarded-For` entry. Tests: `clientIp.middleware.test.ts` (4).
**Off by default.** Set `TRUST_CF_CONNECTING_IP=true` on each environment that is reachable through Cloudflare only (UAT/production). Do not set it anywhere the server can be reached directly (a laptop, the sandbox): anyone could then send the header themselves. This also settles the earlier "check which req.ip the backend sees" item: with the setting on it is the Cloudflare-reported address.
Checklist item 7 still has to be run where Cloudflare is in front (it cannot be seen on the sandbox).
