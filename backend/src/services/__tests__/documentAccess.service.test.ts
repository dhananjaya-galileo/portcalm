import { beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "../../config/roles";
import { DOCUMENT_TYPES } from "../../config/documentTypes.config";
import { ROLE_DOCUMENT_ACCESS } from "../../config/documentAccess.config";

const m = vi.hoisted(() => ({
  findOwnerByKeys: vi.fn(),
  findSubject: vi.fn(),
  isSupervisorOf: vi.fn(),
  divisionScope: vi.fn(),
  hrbpScope: vi.fn(),
}));

vi.mock("../../repositories/documentOwner.repository", () => ({
  findOwnerByKeys: m.findOwnerByKeys,
  findSubject: m.findSubject,
  isSupervisorOf: m.isSupervisorOf,
}));
vi.mock("../../modules/user/repositories/divisions.repository", () => ({
  DivisionsRepository: class {
    getDivisionAndSubDivisionCodesByUserId = m.divisionScope;
  },
}));
vi.mock("../../modules/onboarding/repositories/hrbpData.repository", () => ({
  HrbpDataRepository: class {
    getDivisionAndSubDivisionCodesByUserId = m.hrbpScope;
  },
}));

import { canAccessOwner } from "../documentAccess.service";

const me = (role: Role, email = "me@example.test") => ({ id: "U-me", email, role });
const KEYS = ["candidates/C1/NIC_1.pdf"];
const subject = (over = {}) => ({
  emails: ["owner@example.test"],
  divisionCode: "PRODX",
  subdivisionCode: "LOBX",
  transferSubdivisionCodes: [],
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.findOwnerByKeys.mockResolvedValue({ kind: "candidate", id: "C1" });
  m.findSubject.mockResolvedValue(subject());
  m.isSupervisorOf.mockResolvedValue(false);
  m.divisionScope.mockResolvedValue({ productCodes: ["PRODX"], lobCodes: ["LOBX"] });
  m.hrbpScope.mockResolvedValue({ productCodes: ["PRODX"], lobCodes: ["LOBX"] });
});

describe("canAccessOwner", () => {
  it("candidate: own file allowed, someone else's denied", async () => {
    expect((await canAccessOwner(me(Role.CANDIDATE, "owner@example.test"), KEYS, "NIC")).allowed).toBe(true);
    expect((await canAccessOwner(me(Role.CANDIDATE), KEYS, "NIC")).allowed).toBe(false);
  });

  it("email match is case-insensitive", async () => {
    expect((await canAccessOwner(me(Role.CANDIDATE, "OWNER@Example.test"), KEYS, "NIC")).allowed).toBe(true);
  });

  it("employee gets the file of the linked candidate record (shared email)", async () => {
    m.findSubject.mockResolvedValue(subject({ emails: ["me@example.test", "old@example.test"] }));
    expect((await canAccessOwner(me(Role.EMPLOYEE), KEYS, "PASSPORT")).allowed).toBe(true);
  });

  it("own user file (signature) allowed for any role by user id", async () => {
    m.findOwnerByKeys.mockResolvedValue({ kind: "user", id: "U-me" });
    expect((await canAccessOwner(me(Role.DIVISION_ER), ["user/U-me/USER-SIGN_1.png"], "USER-SIGN")).allowed).toBe(true);
  });

  it("supervisor sees PERFORMANCE files of a mapped subordinate only", async () => {
    m.findSubject.mockResolvedValue(subject({ employeeRowId: "E9" }));
    m.isSupervisorOf.mockResolvedValue(true);
    expect((await canAccessOwner(me(Role.EMPLOYEE), KEYS, DOCUMENT_TYPES.PERFORMANCE_PROBATION)).allowed).toBe(true);
    expect((await canAccessOwner(me(Role.EMPLOYEE), KEYS, "NIC")).allowed).toBe(false);
    m.isSupervisorOf.mockResolvedValue(false);
    expect((await canAccessOwner(me(Role.EMPLOYEE), KEYS, DOCUMENT_TYPES.PERFORMANCE_PROBATION)).allowed).toBe(false);
  });

  it("division roles: same sub-division allowed, other denied", async () => {
    for (const role of [Role.DIVISION_ER, Role.DIVISION_HEAD, Role.DIVISION_PAYROLL_APPROVER]) {
      expect((await canAccessOwner(me(role), KEYS, "NIC")).allowed).toBe(true);
    }
    m.divisionScope.mockResolvedValue({ productCodes: ["PRODX"], lobCodes: ["LOBY"] });
    const r = await canAccessOwner(me(Role.DIVISION_ER), KEYS, "NIC");
    expect(r).toEqual({ allowed: false, reason: "out-of-scope" });
  });

  it("division scope falls back to product code when the person has no sub-division", async () => {
    m.findSubject.mockResolvedValue(subject({ subdivisionCode: undefined }));
    expect((await canAccessOwner(me(Role.DIVISION_ER), KEYS, "NIC")).allowed).toBe(true);
    m.divisionScope.mockResolvedValue({ productCodes: ["PRODY"], lobCodes: ["LOBX"] });
    expect((await canAccessOwner(me(Role.DIVISION_ER), KEYS, "NIC")).allowed).toBe(false);
  });

  it("HRBP and client-service roles use the HRBP scope (member assignments included)", async () => {
    for (const role of [Role.HRBP, Role.HRBP_HEAD, Role.CLIENT_SERVICE_HEAD, Role.CLIENT_SERVICE_TEAM]) {
      expect((await canAccessOwner(me(role), KEYS, "NIC")).allowed).toBe(true);
    }
    expect(m.hrbpScope).toHaveBeenCalled();
    expect(m.divisionScope).not.toHaveBeenCalled();
    m.hrbpScope.mockResolvedValue({ productCodes: [], lobCodes: ["LOBY"] });
    expect((await canAccessOwner(me(Role.HRBP), KEYS, "NIC")).allowed).toBe(false);
  });

  it("internal transfer: the receiving side may see the file while a transfer exists", async () => {
    m.findSubject.mockResolvedValue(subject({ subdivisionCode: "LOBOLD", transferSubdivisionCodes: ["LOBOLD", "LOBX"] }));
    expect((await canAccessOwner(me(Role.DIVISION_HEAD), KEYS, "NIC")).allowed).toBe(true);
  });

  it("unknown key is denied for a non-super-admin", async () => {
    m.findOwnerByKeys.mockResolvedValue(null);
    expect(await canAccessOwner(me(Role.HR_OPS), KEYS, "NIC")).toEqual({ allowed: false, reason: "owner-not-found" });
  });

  it("shared (batch) file: organisation-wide roles allowed, scoped and self roles denied", async () => {
    m.findOwnerByKeys.mockResolvedValue({ kind: "shared" });
    expect((await canAccessOwner(me(Role.FINANCE_TEAM), ["PCEC/B1/X_1.pdf"], "PCEC")).allowed).toBe(true);
    for (const role of [Role.CANDIDATE, Role.EMPLOYEE, Role.DIVISION_ER, Role.HRBP]) {
      expect((await canAccessOwner(me(role), ["PCEC/B1/X_1.pdf"], "PCEC")).allowed).toBe(false);
    }
  });

  it("super admin passes without any lookup", async () => {
    expect((await canAccessOwner(me(Role.SUPER_ADMIN), KEYS, "NIC")).allowed).toBe(true);
    expect(m.findOwnerByKeys).not.toHaveBeenCalled();
  });

  it("a scope lookup error propagates to the caller", async () => {
    m.divisionScope.mockRejectedValue(new Error("No division is assigned"));
    await expect(canAccessOwner(me(Role.DIVISION_ER), KEYS, "NIC")).rejects.toThrow();
  });

  // Allow-path matrix: every role that may download documents at all.
  const SELF = new Set<string>([Role.CANDIDATE, Role.EMPLOYEE]);
  const rolesWithDocs = (Object.values(Role) as Role[]).filter(
    (r) => (ROLE_DOCUMENT_ACCESS[r]?.size ?? 0) > 0,
  );
  it.each(rolesWithDocs)("role %s can open a file it is entitled to", async (role) => {
    // Another person's file inside the role's scope (self roles: their own file).
    const email = SELF.has(role) ? "owner@example.test" : "me@example.test";
    const r = await canAccessOwner(me(role, email), KEYS, "NIC");
    expect(r.allowed).toBe(true);
  });
});
