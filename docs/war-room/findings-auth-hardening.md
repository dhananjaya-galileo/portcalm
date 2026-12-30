# Auth Rate Limiting: Findings & Notes

## Real Issues

- **Shared office/NAT IP lockouts:** All 5 limiters key strictly by `req.ip`, so users behind the same office/NAT router share one bucket and can lock each other out.
- **Successful logins burn the login budget:** `authLimiter` does not set `skipSuccessfulRequests: true`, so 10 normal logins from the same office IP within 15 minutes will block the 11th user with `429`.
- **In-memory counter store:** `rateLimiter.ts` uses `express-rate-limit`'s default in-memory store rather than `backend/src/lib/redis.ts`, so counters are lost on restart and not shared across multiple backend instances.
- **No redirect to login page on session revocation:** After resetting the password in one browser, the other browser shows a "session expired" message on its next request, but does not sign out / redirect to the login page.
- **`req.ip` is spoofable behind Cloudflare:** The backend has no public IP and is only reachable through Cloudflare (no gateway, no load balancer in front of it today), so direct access is not the risk. But Cloudflare appends its connecting IP to any `X-Forwarded-For` the client already sent — it does not overwrite it. With `trust proxy: 1` (`backend/src/app.ts`), Express resolves `req.ip` to the entry one hop in from the end of that header, which can be an attacker-supplied value (e.g. request sent with `X-Forwarded-For: 1.2.3.4` arrives at the origin as `X-Forwarded-For: 1.2.3.4, <real client ip>`, and `req.ip` resolves to `1.2.3.4`). This affects the rate limiter's per-IP keys (`backend/src/security/rateLimiter.ts`) and every other `req.ip` read (audit logs, login-attempt tracking, `requestContext.middleware.ts`, which additionally takes the *first* `X-Forwarded-For` entry — the least trustworthy position). Fix: read the `CF-Connecting-IP` header instead (Cloudflare always sets it to the true connecting IP and never appends client-supplied values to it), ideally in one place upstream of rate limiting/logging rather than patched per call site.
  - **Status:** Tested locally (sandbox, `TRUST_CF_CONNECTING_IP=true`) — confirms `req.ip` resolves to `CF-Connecting-IP` over a spoofed `X-Forwarded-For`. This only exercises the middleware logic, since on the sandbox the client can set `CF-Connecting-IP` itself; still needs to be tested in an environment actually sitting behind Cloudflare, with the setting enabled there, to confirm Cloudflare overwrites client-supplied `CF-Connecting-IP` as expected (checklist item 7 in `auth-hardening.md`).

## Suggestions

- **Make limits configurable:** Move window durations and max request counts out of hardcoded values in `rateLimiter.ts` (e.g., via `config/env.ts`) so they can be tuned per environment without code edits.
- **Store dynamic rules in Redis:** Keep rate-limit thresholds/rules in Redis so they can be adjusted at runtime without redeploying.
- **Use composite `IP + email` keying:** Key `login` and `forgot-password` by `IP + email` (or pair a higher per-IP ceiling with a stricter per-`IP + email` limit) for finer-grained control.
