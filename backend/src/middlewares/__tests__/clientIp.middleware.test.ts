import express from "express";
import type { AddressInfo } from "net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { useCloudflareClientIp } from "../clientIp.middleware";

const servers: ReturnType<express.Express["listen"]>[] = [];

const start = async (enabled: boolean) => {
  const app = express();
  app.set("trust proxy", 1);
  app.use(useCloudflareClientIp(enabled));
  app.get("/ip", (req, res) => res.json({ ip: req.ip }));
  const server = await new Promise<ReturnType<express.Express["listen"]>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/ip`;
};

const ipFor = async (url: string, headers: Record<string, string>) =>
  (await (await fetch(url, { headers })).json()).ip as string;

let on = "";
let off = "";
beforeAll(async () => {
  on = await start(true);
  off = await start(false);
});
afterAll(() => servers.forEach((s) => s.close()));

describe("useCloudflareClientIp", () => {
  it("uses CF-Connecting-IP, not a planted X-Forwarded-For entry", async () => {
    // Cloudflare appends the real address to whatever the client sent in X-Forwarded-For
    const ip = await ipFor(on, {
      "x-forwarded-for": "1.2.3.4, 203.0.113.9",
      "cf-connecting-ip": "203.0.113.9",
    });
    expect(ip).toBe("203.0.113.9");
  });

  it("ignores a CF-Connecting-IP that is not an IP address", async () => {
    const ip = await ipFor(on, { "cf-connecting-ip": "not-an-ip", "x-forwarded-for": "198.51.100.7" });
    expect(ip).toBe("198.51.100.7");
  });

  it("does nothing when it is not enabled (the header could be sent by anyone)", async () => {
    const ip = await ipFor(off, { "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "198.51.100.7" });
    expect(ip).toBe("198.51.100.7");
  });

  it("falls back to the normal address when the header is missing", async () => {
    const ip = await ipFor(on, {});
    expect(ip).toMatch(/127\.0\.0\.1/);
  });
});
