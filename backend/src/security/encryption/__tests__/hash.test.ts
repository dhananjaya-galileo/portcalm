// Regression for audit finding 25: generated passwords must come from the
// crypto RNG, never Math.random().
import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "fs";
import path from "path";

const ri = vi.hoisted(() => ({ randomInt: vi.fn() }));
vi.mock("crypto", async (orig) => {
  const actual = await orig<typeof import("crypto")>();
  ri.randomInt.mockImplementation((n: number) => actual.randomInt(n));
  return { ...actual, default: { ...actual, randomInt: ri.randomInt }, randomInt: ri.randomInt };
});

import HashService from "../hash";

describe("HashService.generateRandomPassword (audit finding 25)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("draws every character from crypto.randomInt and never calls Math.random", () => {
    const spy = vi.spyOn(Math, "random");
    ri.randomInt.mockClear();
    const pw = HashService.generateRandomPassword(16);
    expect(pw).toHaveLength(16);
    expect(ri.randomInt).toHaveBeenCalledTimes(16);
    expect(spy).not.toHaveBeenCalled();
  });

  it("defaults to 12 characters from the documented charset", () => {
    const pw = HashService.generateRandomPassword();
    expect(pw).toHaveLength(12);
    expect(pw).toMatch(/^[A-Za-z0-9!@#$%^&*]+$/);
  });

  it("produces different passwords on successive calls", () => {
    const set = new Set(Array.from({ length: 20 }, () => HashService.generateRandomPassword()));
    expect(set.size).toBe(20);
  });

  it("source-text guard: hash.ts does not mention Math.random", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../hash.ts"), "utf8");
    expect(src).not.toMatch(/Math\.random/);
  });
});
