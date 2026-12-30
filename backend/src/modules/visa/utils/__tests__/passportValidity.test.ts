import { describe, it, expect } from "vitest";
import {
  passportValidityShortfallReason,
  requiredPassportValidityMonths,
} from "../passportValidity";
import { PASSPORT_VALIDITY_MONTHS_DEFAULTS } from "../../../config/validators/config.schema";

const NOW = new Date("2026-12-05T00:00:00Z");
const monthsFromNow = (m: number, dayOffset = 0) => {
  const d = new Date(NOW);
  d.setMonth(d.getMonth() + m);
  d.setDate(d.getDate() + dayOffset);
  return d;
};

describe("default passport validity rules", () => {
  it("is years x 12 + 6 months for 1-4 years", () => {
    expect(PASSPORT_VALIDITY_MONTHS_DEFAULTS).toEqual({ 1: 18, 2: 30, 3: 42, 4: 54 });
  });

  it("requiredPassportValidityMonths reads the rule for the years given", () => {
    const rules = PASSPORT_VALIDITY_MONTHS_DEFAULTS;
    expect([1, 2, 3, 4].map((y) => requiredPassportValidityMonths(rules, y as 1 | 2 | 3 | 4))).toEqual([
      18, 30, 42, 54,
    ]);
    expect(requiredPassportValidityMonths(rules, null)).toBe(18);
  });
});

describe("passportValidityShortfallReason", () => {
  const rules = PASSPORT_VALIDITY_MONTHS_DEFAULTS;

  it("rejects 40 months of passport for a 3-year renewal (needs 42)", () => {
    expect(passportValidityShortfallReason(monthsFromNow(40), NOW, rules, 3)).toBe(
      "Passport must be valid for 42 months for a 3-year renewal",
    );
  });

  it("accepts the same passport for a 1-year renewal (needs 18)", () => {
    expect(passportValidityShortfallReason(monthsFromNow(40), NOW, rules, 1)).toBeNull();
  });

  it("accepts exactly the required months and rejects one day less", () => {
    expect(passportValidityShortfallReason(monthsFromNow(54), NOW, rules, 4)).toBeNull();
    expect(passportValidityShortfallReason(monthsFromNow(54, -1), NOW, rules, 4)).toBe(
      "Passport must be valid for 54 months for a 4-year renewal",
    );
  });

  it("uses a configured rule instead of the default", () => {
    const custom = { ...rules, 2: 36 };
    expect(passportValidityShortfallReason(monthsFromNow(33), NOW, custom, 2)).toMatch(/36 months/);
  });

  it("reports a missing passport expiry", () => {
    expect(passportValidityShortfallReason(null, NOW, rules, 1)).toBe(
      "Passport expiry date not found for this employee",
    );
  });
});
