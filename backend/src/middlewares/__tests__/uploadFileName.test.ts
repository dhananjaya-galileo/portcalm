import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import fs from "fs";
import type { Server } from "http";
import { uploadLocalStorage } from "../upload.middleware";

// A document name with "/" ("KYC Document (PP/DL/NIC)") was cut to "NIC)" because busboy keeps only the
// text after the last "/" of the multipart file name. Runs the real multer through a real HTTP request.
describe("upload middleware keeps the whole file name", () => {
  let server: Server;
  let base = "";
  let seen: string | undefined;

  beforeAll(async () => {
    const app = express();
    app.post("/up", uploadLocalStorage.single("OD"), (req, res) => {
      seen = req.file?.originalname;
      if (req.file?.path) fs.unlink(req.file.path, () => undefined);
      res.json({ ok: true });
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    const addr = server.address();
    base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const send = async (name: string) => {
    seen = undefined;
    const form = new FormData();
    form.append("OD", new Blob(["%PDF-1.4"], { type: "application/pdf" }), name);
    return fetch(`${base}/up`, { method: "POST", body: form });
  };

  it("keeps a name that contains slashes as one name (slashes become dashes)", async () => {
    const res = await send("KYC Document (PP/DL/NIC).pdf");
    expect(res.status).toBe(200);
    expect(seen).toBe("KYC Document (PP-DL-NIC).pdf");
  });

  it("keeps the long education label whole", async () => {
    await send("Education Certificates (GCE O/L, GCE A/L, and other educational certificates).pdf");
    expect(seen).toBe("Education Certificates (GCE O-L, GCE A-L, and other educational certificates).pdf");
  });

  it("leaves a plain name unchanged", async () => {
    await send("passport.pdf");
    expect(seen).toBe("passport.pdf");
  });
});
