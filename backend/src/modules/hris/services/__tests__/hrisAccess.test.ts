import { describe, it, expect, vi, beforeEach } from "vitest";

const repo = vi.hoisted(() => ({
  findSubdivisionCodesForUser: vi.fn(),
  isSupervisorOf: vi.fn(),
  findEmployeeIdByEmail: vi.fn(),
  findEmployeeAccessInfo: vi.fn(),
}));
vi.mock("../../repository/hris-access.repository", () => ({
  HrisAccessRepository: class {
    findSubdivisionCodesForUser = repo.findSubdivisionCodesForUser;
    isSupervisorOf = repo.isSupervisorOf;
    findEmployeeIdByEmail = repo.findEmployeeIdByEmail;
    findEmployeeAccessInfo = repo.findEmployeeAccessInfo;
  },
}));

import { HrisAccessService, HR_UNRESTRICTED_ROLES, SUBDIVISION_SCOPED_ROLES } from "../hris-access.service";
import { Role } from "../../../../config/roles";

const employee = { id: "emp-1", email: "Sam@Example.com", subdivisionCode: "601" };

describe("HrisAccessService", () => {
  const svc = new HrisAccessService();
  beforeEach(() => {
    vi.clearAllMocks();
    repo.findSubdivisionCodesForUser.mockResolvedValue([]);
    repo.isSupervisorOf.mockResolvedValue(false);
  });

  it("lets the employee act on their own record (e-mail match ignores case)", async () => {
    expect(await svc.canAccessEmployee({ id: "u1", role: Role.EMPLOYEE, email: "sam@example.com" }, employee, { self: true })).toBe(true);
  });

  it("refuses another employee", async () => {
    expect(await svc.canAccessEmployee({ id: "u2", role: Role.EMPLOYEE, email: "other@example.com" }, employee, { self: true })).toBe(false);
  });

  it("does not let an employee act as self when the option is off", async () => {
    expect(await svc.canAccessEmployee({ id: "u1", role: Role.EMPLOYEE, email: "sam@example.com" }, employee, {})).toBe(false);
  });

  it("lets a scoped role act only inside their own sub-divisions", async () => {
    repo.findSubdivisionCodesForUser.mockResolvedValue(["601"]);
    expect(await svc.canAccessEmployee({ id: "er", role: Role.DIVISION_ER }, employee, { scopedRoles: SUBDIVISION_SCOPED_ROLES })).toBe(true);
    repo.findSubdivisionCodesForUser.mockResolvedValue(["777"]);
    expect(await svc.canAccessEmployee({ id: "er", role: Role.DIVISION_ER }, employee, { scopedRoles: SUBDIVISION_SCOPED_ROLES })).toBe(false);
  });

  it("does not apply the sub-division rule to a role that is not listed", async () => {
    repo.findSubdivisionCodesForUser.mockResolvedValue(["601"]);
    expect(await svc.canAccessEmployee({ id: "x", role: Role.VISA_TEAM }, employee, { scopedRoles: SUBDIVISION_SCOPED_ROLES })).toBe(false);
  });

  it("lets unrestricted roles act on everyone", async () => {
    expect(await svc.canAccessEmployee({ id: "hr", role: Role.HR_OPS }, employee, { unrestrictedRoles: HR_UNRESTRICTED_ROLES })).toBe(true);
    expect(await svc.canAccessEmployee({ id: "c", role: Role.CANDIDATE }, employee, { unrestrictedRoles: HR_UNRESTRICTED_ROLES })).toBe(false);
  });

  it("lets the mapped supervisor act, and nobody else", async () => {
    repo.isSupervisorOf.mockResolvedValue(true);
    expect(await svc.canAccessEmployee({ id: "sup", role: Role.EMPLOYEE }, employee, { supervisor: true })).toBe(true);
    repo.isSupervisorOf.mockResolvedValue(false);
    expect(await svc.canAccessEmployee({ id: "sup2", role: Role.EMPLOYEE }, employee, { supervisor: true })).toBe(false);
  });

  it("assert throws 403 with the given message", async () => {
    await expect(svc.assertCanAccessEmployee({ id: "u", role: Role.EMPLOYEE, email: "no@x.com" }, employee, { self: true }, "nope"))
      .rejects.toMatchObject({ statusCode: 403, message: "nope" });
  });

  it("subdivisionScope limits only the sub-division roles", async () => {
    repo.findSubdivisionCodesForUser.mockResolvedValue(["601", "602"]);
    expect(await svc.subdivisionScope({ id: "hb", role: Role.HRBP })).toEqual(["601", "602"]);
    expect(await svc.subdivisionScope({ id: "ho", role: Role.HR_OPS })).toBeNull();
  });

  it("a review is visible to its supervisor (employee record id), but not to a stranger", async () => {
    repo.findEmployeeIdByEmail.mockResolvedValue("sup-emp");
    await expect(svc.assertCanViewReview({ id: "u", role: Role.EMPLOYEE, email: "sup@x.com" }, { employeeId: "emp-1", supervisorId: "sup-emp" })).resolves.toBeUndefined();
    repo.findEmployeeIdByEmail.mockResolvedValue("someone-else");
    repo.findEmployeeAccessInfo.mockResolvedValue({ ...employee, isDeleted: false });
    await expect(svc.assertCanViewReview({ id: "u", role: Role.EMPLOYEE, email: "z@x.com" }, { employeeId: "emp-1", supervisorId: "sup-emp" }))
      .rejects.toMatchObject({ statusCode: 403 });
  });
});
