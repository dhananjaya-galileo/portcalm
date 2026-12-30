import { describe, it, expect, afterAll } from "vitest";
import express from "express";
import type { AddressInfo } from "net";
import {
  forgotPasswordIdentityLimiter,
  forgotPasswordIpLimiter,
  loginIdentityLimiter,
  loginIpLimiter,
  resetPasswordLimiter,
  RedisRateLimitStore,
} from "../rateLimiter";

// A fake login: password "ok" succeeds, anything else fails with 401.
const app = express();
app.use(express.json());
app.post("/login", loginIpLimiter, loginIdentityLimiter, (req, res) =>
  req.body.password === "ok"
    ? res.json({ ok: true })
    : req.body.password === "conflict"
      ? res.status(409).json({ ok: false })
      : res.status(401).json({ ok: false }),
);
app.post("/forgot", forgotPasswordIpLimiter, forgotPasswordIdentityLimiter, (_req, res) => res.json({ ok: true }));
app.post("/reset", resetPasswordLimiter, (_req, res) => res.json({ ok: true }));
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const post = async (p: string, body: object = {}) =>
  (await fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).status;

afterAll(() => new Promise((r) => server.close(() => r(undefined))));

describe("login limits count failed attempts only", () => {
  it("20 successful logins from one address are never blocked", async () => {
    for (let i = 0; i < 20; i++) expect(await post("/login", { email: `user${i}@x.com`, password: "ok" })).toBe(200);
  });

  it("10 wrong passwords for one account, then 429; another account on the same address still works", async () => {
    for (let i = 0; i < 10; i++) expect(await post("/login", { email: "victim@x.com", password: "bad" })).toBe(401);
    expect(await post("/login", { email: "victim@x.com", password: "bad" })).toBe(429);
    expect(await post("/login", { email: "colleague@x.com", password: "ok" })).toBe(200);
  });

  it("a successful login does not use up the failure budget of its own account", async () => {
    for (let i = 0; i < 5; i++) expect(await post("/login", { email: "mixed@x.com", password: "bad" })).toBe(401);
    for (let i = 0; i < 20; i++) expect(await post("/login", { email: "mixed@x.com", password: "ok" })).toBe(200);
    for (let i = 0; i < 5; i++) expect(await post("/login", { email: "mixed@x.com", password: "bad" })).toBe(401);
    expect(await post("/login", { email: "mixed@x.com", password: "bad" })).toBe(429);
  });
});

describe("a 409 is not a failed sign-in", () => {
  it("20 conflict answers for one account do not lock it", async () => {
    for (let i = 0; i < 20; i++) expect(await post("/login", { email: "twice@x.com", password: "conflict" })).toBe(409);
    expect(await post("/login", { email: "twice@x.com", password: "ok" })).toBe(200);
  });
});

describe("forgot-password limits", () => {
  it("5 requests per account then 429, but a colleague on the same address is not blocked", async () => {
    for (let i = 0; i < 5; i++) expect(await post("/forgot", { email: "a@x.com" })).toBe(200);
    expect(await post("/forgot", { email: "a@x.com" })).toBe(429);
    expect(await post("/forgot", { email: "b@x.com" })).toBe(200);
  });
  it("the email is matched case-insensitively", async () => {
    for (let i = 0; i < 5; i++) expect(await post("/forgot", { email: "Case@X.com" })).toBe(200);
    expect(await post("/forgot", { email: "case@x.com" })).toBe(429);
  });
});

describe("reset-password limit is a per-address ceiling only", () => {
  it("allows normal use well past the old 10 requests", async () => {
    for (let i = 0; i < 30; i++) expect(await post("/reset")).toBe(200);
  });
});

describe("RedisRateLimitStore", () => {
  function fakeClient() {
    const data = new Map<string, { n: number; exp: number }>();
    const live = (k: string) => {
      const e = data.get(k);
      if (e && e.exp !== -1 && e.exp < Date.now()) data.delete(k);
      return data.get(k);
    };
    return {
      data,
      multi() {
        const ops: Array<() => number> = [];
        const chain = {
          incr(k: string) { ops.push(() => { const e = live(k) ?? { n: 0, exp: -1 }; e.n++; data.set(k, e); return e.n; }); return chain; },
          pttl(k: string) { ops.push(() => { const e = live(k); return !e ? -2 : e.exp === -1 ? -1 : e.exp - Date.now(); }); return chain; },
          async exec() { return ops.map((f) => [null, f()]); },
        };
        return chain;
      },
      async pexpire(k: string, ms: number) { const e = live(k); if (e) e.exp = Date.now() + ms; return 1; },
      async decr(k: string) { const e = live(k); if (e) e.n--; return e?.n ?? 0; },
      async del(k: string) { data.delete(k); return 1; },
    };
  }

  it("counts hits, starts the window on the first hit, and gives hits back", async () => {
    const client = fakeClient();
    const store = new RedisRateLimitStore("t:", client as any);
    store.init({ windowMs: 60_000 } as any);
    expect((await store.increment("k")).totalHits).toBe(1);
    const second = await store.increment("k");
    expect(second.totalHits).toBe(2);
    expect(second.resetTime!.getTime()).toBeGreaterThan(Date.now());
    expect(second.resetTime!.getTime()).toBeLessThanOrEqual(Date.now() + 60_000);
    await store.decrement("k");
    expect((await store.increment("k")).totalHits).toBe(2);
    await store.resetKey("k");
    expect((await store.increment("k")).totalHits).toBe(1);
    expect(client.data.has("t:k")).toBe(true);
  });

  it("repairs a key that lost its expiry so it cannot block forever", async () => {
    const client = fakeClient();
    client.data.set("t:stuck", { n: 50, exp: -1 });
    const store = new RedisRateLimitStore("t:", client as any);
    store.init({ windowMs: 1000 } as any);
    await store.increment("stuck");
    expect(client.data.get("t:stuck")!.exp).toBeGreaterThan(0);
  });
});
