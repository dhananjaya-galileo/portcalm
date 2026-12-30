import express from "express";
import type { AddressInfo } from "net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { memoryUploadSingle } from "../upload.middleware";

let server: ReturnType<express.Express["listen"]>;
let base = "";

beforeAll(async () => {
  const app = express();
  app.post("/sign", memoryUploadSingle("signature"), (req: any, res) =>
    res.json({ ok: true, size: req.file?.size ?? 0 }),
  );
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

const send = (name: string, type: string, bytes: number, field = "signature") => {
  const form = new FormData();
  form.append(field, new Blob([new Uint8Array(bytes)], { type }), name);
  return fetch(`${base}/sign`, { method: "POST", body: form });
};

describe("memoryUploadSingle (signature uploads)", () => {
  it("accepts a small PNG", async () => {
    const res = await send("sign.png", "image/png", 1024);
    expect(res.status).toBe(200);
    expect((await res.json()).size).toBe(1024);
  });

  it("rejects a file over 5 MB with 400", async () => {
    const res = await send("big.png", "image/png", 5 * 1024 * 1024 + 1);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/too large/i);
  });

  it("rejects a disallowed type or extension with 400", async () => {
    expect((await send("run.exe", "application/octet-stream", 100)).status).toBe(400);
    expect((await send("page.html", "text/html", 100)).status).toBe(400);
    expect((await send("fake.png.exe", "image/png", 100)).status).toBe(400);
  });

  it("rejects a file in an unexpected field with 400", async () => {
    expect((await send("sign.png", "image/png", 100, "other")).status).toBe(400);
  });
});
