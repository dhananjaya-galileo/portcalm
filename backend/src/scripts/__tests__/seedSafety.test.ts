import { describe, expect, it } from "vitest";
import { generatePassword, seedBlockers } from "../seedSafety";

const ok = {
  NODE_ENV: "development",
  BACKEND_BASE_URL: "http://localhost:5000/api/v1",
  ADMIN_EMAIL: "admin@example.invalid",
  ADMIN_PASSWORD: "x",
} as NodeJS.ProcessEnv;

describe("seedBlockers", () => {
  it("allows a local development setup", () => {
    expect(seedBlockers(ok)).toEqual([]);
  });

  it("refuses any other NODE_ENV", () => {
    for (const env of ["production", "uat", "test", undefined]) {
      expect(seedBlockers({ ...ok, NODE_ENV: env } as NodeJS.ProcessEnv)).toHaveLength(1);
    }
  });

  it("requires the admin password and the other settings", () => {
    expect(seedBlockers({ ...ok, ADMIN_PASSWORD: undefined } as NodeJS.ProcessEnv).join()).toMatch(/ADMIN_PASSWORD/);
    expect(seedBlockers({ NODE_ENV: "development" } as NodeJS.ProcessEnv)).toHaveLength(3);
  });
});

describe("generatePassword", () => {
  it("makes long, different, letters-and-digits passwords", () => {
    const a = generatePassword();
    const b = generatePassword();
    expect(a).toHaveLength(16);
    expect(a).toMatch(/^[A-Za-z0-9]+$/);
    expect(a).not.toBe(b);
  });
});
