import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The monthly internal transfer report returns every division's transfers with
 * NIC / passport numbers and is not scoped by division. Division Head and
 * Division ER must not be able to call it (audit finding C4, step 1).
 */
const source = readFileSync(
  join(__dirname, "../routes/payroll.routes.ts"),
  "utf8",
).replace(/\r\n/g, "\n");

function roleList(name: string): string {
  const match = source.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
  expect(match, `${name} must exist`).not.toBeNull();
  return match![1];
}

describe("internal transfer report access", () => {
  it("does not include Division Head or Division ER", () => {
    const roles = roleList("TRANSFER_REPORT_ROLES");
    expect(roles).not.toContain("DIVISION_HEAD");
    expect(roles).not.toContain("DIVISION_ER");
    expect(roles).toContain("PAYROLL_HEAD");
    expect(roles).toContain("SUPER_ADMIN");
  });

  it.each(["preview", "export"])(
    "protects the %s route with the narrower role list",
    (route) => {
      const block = source.match(
        new RegExp(
          `"/reports/internal-transfers/${route}",([\\s\\S]*?)AsyncErrorHandler`,
        ),
      );
      expect(block).not.toBeNull();
      expect(block![1]).toContain("authenticate");
      expect(block![1]).toContain("requireRole(TRANSFER_REPORT_ROLES)");
      expect(block![1]).not.toContain("requireRole(REPORT_ROLES)");
    },
  );
});
