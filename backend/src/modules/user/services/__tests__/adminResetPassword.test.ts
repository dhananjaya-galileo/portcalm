import { beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "../../../../config/roles";

const { mockUserRepo, mockRevoke, mockAudit, mockHash } = vi.hoisted(() => ({
  mockUserRepo: {
    findById: vi.fn(),
    findUserRoleName: vi.fn(),
    update: vi.fn(),
  },
  mockRevoke: vi.fn(),
  mockAudit: vi.fn(),
  mockHash: vi.fn(),
}));

vi.mock("../../repositories/user.repository", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("../../repositories/user.repository")
  >();
  class MockUserRepository {
    findById = mockUserRepo.findById;
    findUserRoleName = mockUserRepo.findUserRoleName;
    update = mockUserRepo.update;
  }
  return { ...actual, UserRepository: MockUserRepository };
});
vi.mock("../../repositories/refreshToken.repository", () => ({
  default: { revokeAllByUserId: mockRevoke },
}));
vi.mock("../../../audit/hooks/manualAuditHook", () => ({
  logAudit: mockAudit,
}));
vi.mock("../../../../security/encryption/hash", () => ({
  default: { hashPassword: mockHash },
}));

import { AdminService } from "../admin.service";

const NEW_PASSWORD = "Sup3r-Secret-Pass!";

describe("AdminService.resetPasswordsByAdmin (PP-1314)", () => {
  const service = new AdminService();

  beforeEach(() => {
    vi.clearAllMocks();
    mockHash.mockResolvedValue("hashed-value");
    mockUserRepo.update.mockResolvedValue({});
    mockRevoke.mockResolvedValue({ count: 1 });
  });

  it("returns 404 for an unknown user", async () => {
    mockUserRepo.findById.mockResolvedValue(null);
    await expect(
      service.resetPasswordsByAdmin("missing", NEW_PASSWORD, {
        id: "hr-1",
        role: Role.HR_OPS,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(mockUserRepo.update).not.toHaveBeenCalled();
  });

  it("returns 404 for a deleted user", async () => {
    mockUserRepo.findById.mockResolvedValue({ id: "u1", isDeleted: true });
    await expect(
      service.resetPasswordsByAdmin("u1", NEW_PASSWORD, {
        id: "hr-1",
        role: Role.HR_OPS,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it("blocks HR Ops from resetting a Super Admin (403), nothing written", async () => {
    mockUserRepo.findById.mockResolvedValue({
      id: "sa-1",
      email: "sa@example.com",
      role: Role.SUPER_ADMIN,
      isDeleted: false,
    });
    mockUserRepo.findUserRoleName.mockResolvedValue(Role.SUPER_ADMIN);
    await expect(
      service.resetPasswordsByAdmin("sa-1", NEW_PASSWORD, {
        id: "hr-1",
        role: Role.HR_OPS,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mockHash).not.toHaveBeenCalled();
    expect(mockUserRepo.update).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it("lets HR Ops reset a normal user: updates, revokes sessions, audits without the password", async () => {
    mockUserRepo.findById.mockResolvedValue({
      id: "cand-1",
      email: "cand@example.com",
      role: Role.CANDIDATE,
      isDeleted: false,
    });
    mockUserRepo.findUserRoleName.mockResolvedValue(Role.CANDIDATE);

    const result = await service.resetPasswordsByAdmin("cand-1", NEW_PASSWORD, {
      id: "hr-1",
      role: Role.HR_OPS,
    });

    expect(result).toEqual({ userId: "cand-1", email: "cand@example.com" });
    expect(mockUserRepo.update).toHaveBeenCalledWith("cand-1", {
      passwordHash: "hashed-value",
      isAccepted: true,
    });
    expect(mockRevoke).toHaveBeenCalledWith("cand-1");
    expect(mockAudit).toHaveBeenCalledTimes(1);
    const audit = mockAudit.mock.calls[0][0];
    expect(audit).toMatchObject({
      action: "PASSWORD_RESET_BY_ADMIN",
      entity: "User",
      entityId: "cand-1",
      after: { resetBy: "hr-1", resetByRole: Role.HR_OPS },
    });
    expect(JSON.stringify(audit)).not.toContain(NEW_PASSWORD);
    expect(JSON.stringify(audit)).not.toContain("hashed-value");
  });

  it("lets a Super Admin reset another Super Admin", async () => {
    mockUserRepo.findById.mockResolvedValue({
      id: "sa-2",
      email: "sa2@example.com",
      role: Role.SUPER_ADMIN,
      isDeleted: false,
    });
    await service.resetPasswordsByAdmin("sa-2", NEW_PASSWORD, {
      id: "sa-1",
      role: Role.SUPER_ADMIN,
    });
    expect(mockUserRepo.update).toHaveBeenCalledTimes(1);
    expect(mockRevoke).toHaveBeenCalledWith("sa-2");
  });

  it("falls back to the user's role field when no role row exists", async () => {
    mockUserRepo.findById.mockResolvedValue({
      id: "sa-3",
      email: "sa3@example.com",
      role: Role.SUPER_ADMIN,
      isDeleted: false,
    });
    mockUserRepo.findUserRoleName.mockResolvedValue(null);
    await expect(
      service.resetPasswordsByAdmin("sa-3", NEW_PASSWORD, {
        id: "hr-1",
        role: Role.HR_OPS,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
