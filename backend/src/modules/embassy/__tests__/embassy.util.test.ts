import { describe, expect, it } from "vitest";
import { EMBASSY_DATA } from "../../../constants/embassy.data";
import {
  countryVariants,
  getEmbassySelectionError,
  normalizeCountry,
  resolveEmbassyAddress,
  sameCountry,
} from "../embassy.util";

describe("country matching", () => {
  it("ignores case and spaces", () => {
    expect(sameCountry(" nepal ", "Nepal")).toBe(true);
    expect(sameCountry("Nepal", "Pakistan")).toBe(false);
  });

  it("treats the old key Turky and Turkey as one country", () => {
    expect(normalizeCountry("Turky")).toBe("turkey");
    expect(sameCountry("Turky", "Turkey")).toBe(true);
    expect(countryVariants("Turkey")).toEqual(expect.arrayContaining(["Turkey", "turky"]));
  });

  it("an empty country never matches", () => {
    expect(sameCountry("", "")).toBe(false);
    expect(sameCountry(null, "Nepal")).toBe(false);
  });
});

describe("getEmbassySelectionError", () => {
  const embassy = { country: "Pakistan", isActive: true };

  it("accepts an active embassy of the same country", () => {
    expect(getEmbassySelectionError(embassy, "Pakistan")).toBeNull();
  });

  it("rejects an unknown, inactive or wrong-country embassy", () => {
    expect(getEmbassySelectionError(null, "Pakistan")).toMatch(/does not exist/);
    expect(getEmbassySelectionError({ ...embassy, isActive: false }, "Pakistan")).toMatch(/no longer active/);
    expect(getEmbassySelectionError(embassy, "Nepal")).toMatch(/does not belong/);
  });
});

describe("resolveEmbassyAddress", () => {
  it("uses the embassy chosen on the application", () => {
    const addr = resolveEmbassyAddress(
      { country: "Pakistan", addressLine1: "New Road 1", addressLine2: "Lahore" },
      "Pakistan",
      EMBASSY_DATA,
    );
    expect(addr).toEqual({ addressLine1: "New Road 1", addressLine2: "Lahore" });
  });

  it("falls back to the old per-country address when nothing was chosen", () => {
    const addr = resolveEmbassyAddress(null, "Bangladesh", EMBASSY_DATA);
    expect(addr.addressLine1).toBe(EMBASSY_DATA.Bangladesh.addressLine1);
    expect(addr.addressLine2).toBe(EMBASSY_DATA.Bangladesh.addressLine2);
  });

  it("falls back when the chosen embassy belongs to another country (country changed later)", () => {
    const addr = resolveEmbassyAddress(
      { country: "Nepal", addressLine1: "Kathmandu", addressLine2: null },
      "Pakistan",
      EMBASSY_DATA,
    );
    expect(addr.addressLine1).toBe(EMBASSY_DATA.Pakistan.addressLine1);
  });

  it("finds the Turkey address even though the old key is spelled Turky", () => {
    const addr = resolveEmbassyAddress(null, "Turkey", EMBASSY_DATA);
    expect(addr.addressLine1).toBe(EMBASSY_DATA.Turky.addressLine1);
  });

  it("returns the default address for a country with no embassy", () => {
    expect(resolveEmbassyAddress(null, "Japan", EMBASSY_DATA)).toEqual({
      addressLine1: "Embassy of Sri Lanka",
      addressLine2: "Japan",
    });
  });
});
