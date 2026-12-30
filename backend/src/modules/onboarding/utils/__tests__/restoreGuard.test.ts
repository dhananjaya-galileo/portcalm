import { describe, expect, it } from "vitest";
import { Role } from "../../../../config/roles";
import {
  DIRECT_RESTORE_ROLES,
  RESTORE_ENDPOINT_ROLES,
  getRestoreBlockReason,
} from "../restoreGuard";

const base = {
  mode: "DIRECT" as const,
  isExpat: false,
  hasLocalOfferLetter: false,
  isLeVisaIssued: false,
  hasPendingReOnboarding: false,
};

describe("getRestoreBlockReason", () => {
  it("allows a local candidate with no offer letter", () => {
    expect(getRestoreBlockReason(base)).toBeNull();
    expect(getRestoreBlockReason({ ...base, mode: "REOPEN_APPROVAL" })).toBeNull();
  });

  it("blocks a local candidate with an offer letter in both modes", () => {
    for (const mode of ["DIRECT", "REOPEN_APPROVAL"] as const) {
      expect(getRestoreBlockReason({ ...base, mode, hasLocalOfferLetter: true })).toMatch(
        /Offer Letter has already been issued/,
      );
    }
  });

  it("blocks an expat with LE issued on direct restore but allows the reopen approval", () => {
    const expat = { ...base, isExpat: true, isLeVisaIssued: true };
    expect(getRestoreBlockReason(expat)).toMatch(/LE has already been issued/);
    expect(getRestoreBlockReason({ ...expat, mode: "REOPEN_APPROVAL" })).toBeNull();
  });

  it("allows an expat whose LE is not issued", () => {
    expect(getRestoreBlockReason({ ...base, isExpat: true })).toBeNull();
  });

  it("ignores a local offer letter flag for an expat and an LE flag for a local", () => {
    expect(getRestoreBlockReason({ ...base, isExpat: true, hasLocalOfferLetter: true })).toBeNull();
    expect(getRestoreBlockReason({ ...base, isLeVisaIssued: true })).toBeNull();
  });

  it("blocks while a Re-Onboarding request is pending", () => {
    expect(getRestoreBlockReason({ ...base, hasPendingReOnboarding: true })).toMatch(/already pending/);
  });
});

describe("restore roles", () => {
  it("direct restore is Super Admin, Onboarding Head, GM-HR and Visa Team Head only", () => {
    expect([...DIRECT_RESTORE_ROLES].sort()).toEqual(
      [Role.SUPER_ADMIN, Role.ONBOARDING_HEAD, Role.GENERAL_HR_MANAGER, Role.VISA_TEAM_HEAD].sort(),
    );
  });

  it("HRBP, reviewers and GM cannot call the restore endpoint", () => {
    for (const r of [Role.HRBP, Role.HRBP_HEAD, Role.ONBOARDING_REVIEWER, Role.GM, Role.VISA_TEAM]) {
      expect(RESTORE_ENDPOINT_ROLES).not.toContain(r);
    }
    expect(RESTORE_ENDPOINT_ROLES).toContain(Role.DIVISION_ER);
  });
});
