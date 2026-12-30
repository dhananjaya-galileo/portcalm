import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { WordpressApproveSchema } from "../../validators/wordpress.schema";

const source = readFileSync(join(__dirname, "../wordpress.routes.ts"), "utf8");

describe("POST /wordpress/approve stays protected (regression guard)", () => {
  it("has active authenticate, Super Admin check and validation, in that order", () => {
    const lines = source.split("\n").map((l) => l.trim());
    const idx = (s: string) => lines.indexOf(s);
    expect(idx("authenticate,")).toBeGreaterThan(-1);
    expect(idx("requireRole([Role.SUPER_ADMIN]),")).toBeGreaterThan(idx("authenticate,"));
    expect(idx("validate(WordpressApproveSchema),")).toBeGreaterThan(idx("requireRole([Role.SUPER_ADMIN]),"));
  });
});

describe("WordpressApproveSchema", () => {
  it("accepts the expected fields", () => {
    const r = WordpressApproveSchema.safeParse({ email: "a@b.com", fullName: "A B", divisionCode: "D1", isExpat: false });
    expect(r.success).toBe(true);
  });
  it("rejects a missing or malformed email", () => {
    expect(WordpressApproveSchema.safeParse({}).success).toBe(false);
    expect(WordpressApproveSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });
  it("drops unknown and privileged fields", () => {
    const r = WordpressApproveSchema.parse({ email: "a@b.com", role: "administrator", password: "x", nic_no: "123" });
    expect(r).toEqual({ email: "a@b.com" });
  });
});
