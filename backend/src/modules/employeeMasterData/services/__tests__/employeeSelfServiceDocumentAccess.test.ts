import { describe, it, expect, vi, beforeEach } from "vitest";

const eventFindUnique = vi.fn();
const stageFindUnique = vi.fn();
vi.mock("../../../../lib/prisma", () => ({
  prisma: {
    employeeEvent: { findUnique: (...a: unknown[]) => eventFindUnique(...a) },
    employeeDocumentUploadRequest: { findUnique: (...a: unknown[]) => stageFindUnique(...a) },
  },
}));

const getScope = vi.fn();
vi.mock("../../../user/repositories/divisions.repository", () => ({
  DivisionsRepository: class {
    getDivisionAndSubDivisionCodesByUserId = (...a: unknown[]) => getScope(...a);
  },
}));
vi.mock("../../repository/employeeMasterData.repository", () => ({
  EmployeeMasterDataRepository: class {},
}));
vi.mock("../employeeMasterData.service", () => ({ EmployeeMasterDataService: class {} }));
vi.mock("../../../user/repositories/roles.repository", () => ({ RolesRepository: class {} }));
vi.mock("../../../../services/s3.service", () => ({
  S3Service: class {
    getFileStreamByPath = vi.fn().mockResolvedValue({ stream: {}, contentLength: 1 });
  },
}));

import { EmployeeSelfServiceService } from "../employeeSelfService.service";

const args = (role: string) => ({
  eventId: "e1",
  fileKey: "k/file.pdf",
  requesterUserId: "u1",
  requesterRole: role,
  requesterEmail: "er@example.test",
});

describe("getSelfServiceDocumentFile scope (PP-1248)", () => {
  beforeEach(() => {
    eventFindUnique.mockReset();
    stageFindUnique.mockReset();
    getScope.mockReset();
    eventFindUnique.mockResolvedValue({
      id: "e1",
      employeeId: "emp1",
      eventType: "VISA_TRANSFER",
      employee: { id: "emp1", email: "x@example.test", divisionCode: "D1", subdivisionCode: "S1" },
    });
    stageFindUnique.mockResolvedValue({ documents: [{ fileKey: "k/file.pdf", fileName: "file.pdf" }] });
  });

  it.each(["DIVISION_ER", "HRBP"])("%s with no assigned division or sub-division gets 403", async (role) => {
    getScope.mockResolvedValue({ productCodes: [], lobCodes: [] });
    await expect(new EmployeeSelfServiceService().getSelfServiceDocumentFile(args(role))).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("a division that is not the employee's gets 403", async () => {
    getScope.mockResolvedValue({ productCodes: ["D2"], lobCodes: [] });
    await expect(
      new EmployeeSelfServiceService().getSelfServiceDocumentFile(args("DIVISION_ER")),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("the employee's own division is allowed", async () => {
    getScope.mockResolvedValue({ productCodes: ["D1"], lobCodes: [] });
    const res = await new EmployeeSelfServiceService().getSelfServiceDocumentFile(args("DIVISION_ER"));
    expect(res.fileName).toBe("file.pdf");
  });
});
