import { describe, it, expect, vi, beforeEach } from "vitest";

const { docFindUnique, docFindFirst, docUpdate, candFindFirst, candUpdate, getScope, uploadFile, logInfo } = vi.hoisted(
  () => ({
    docFindUnique: vi.fn(),
    docFindFirst: vi.fn(),
    docUpdate: vi.fn(),
    candFindFirst: vi.fn(),
    candUpdate: vi.fn(),
    getScope: vi.fn(),
    uploadFile: vi.fn(),
    logInfo: vi.fn(),
  }),
);
vi.mock("../../../../lib/prisma", () => ({
  prisma: {
    candidateDocument: {
      findUnique: (...a: unknown[]) => docFindUnique(...a),
      findFirst: (...a: unknown[]) => docFindFirst(...a),
      update: (...a: unknown[]) => docUpdate(...a),
    },
    candidate: {
      findFirst: (...a: unknown[]) => candFindFirst(...a),
      update: (...a: unknown[]) => candUpdate(...a),
    },
  },
}));

vi.mock("../../../user/repositories/divisions.repository", () => ({
  DivisionsRepository: class {
    getDivisionAndSubDivisionCodesByUserId = (...a: unknown[]) => getScope(...a);
  },
}));

const keySeq = { n: 0 };
vi.mock("../../../../services/s3.service", () => ({
  S3Service: class {
    generateEntityKey = () => `candidates/c1/POLICE-CLEARANCE_${++keySeq.n}.pdf`;
    uploadFile = (...a: unknown[]) => uploadFile(...a);
  },
}));

vi.mock("../../../../utils/logger", () => ({
  Logger: { getInstance: () => ({ info: logInfo, error: vi.fn(), warn: vi.fn(), debug: vi.fn() }) },
}));
vi.mock("fs/promises", () => ({
  default: { readFile: vi.fn().mockResolvedValue(Buffer.from("x")), unlink: vi.fn().mockResolvedValue(undefined) },
}));

import { DivisionService } from "../division.service";

const PCC = "POL-CLEAR";
const file = { path: "/tmp/x", originalname: "new.pdf", mimetype: "application/pdf", size: 10 } as any;

describe("police clearance approve, reject and replace (PP-1020)", () => {
  beforeEach(() => {
    [docFindUnique, docFindFirst, docUpdate, candFindFirst, candUpdate, getScope, uploadFile, logInfo].forEach((m) =>
      m.mockReset(),
    );
    uploadFile.mockResolvedValue(undefined);
    getScope.mockResolvedValue({ productCodes: ["D1"], lobCodes: [] });
  });

  it("approve is refused with 404 for a document outside the caller's division", async () => {
    docFindUnique.mockResolvedValue({ id: "d1", documentType: PCC, candidateId: "c9", visaImmigrationId: null });
    candFindFirst.mockResolvedValue(null);
    await expect(new DivisionService().approvePoliceClearance("u1", "d1")).rejects.toMatchObject({ statusCode: 404 });
    expect(docUpdate).not.toHaveBeenCalled();
    expect(candFindFirst.mock.calls[0][0].where).toMatchObject({ id: "c9", divisionCode: { in: ["D1"] } });
  });

  it("reject is refused with 404 for a document outside the caller's division", async () => {
    docFindUnique.mockResolvedValue({ id: "d1", documentType: PCC, candidateId: "c9", visaImmigrationId: null });
    candFindFirst.mockResolvedValue(null);
    await expect(new DivisionService().rejectPoliceClearance("u1", "d1", "no")).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(docUpdate).not.toHaveBeenCalled();
  });

  it("approve works inside the division, and a dependant document is checked through its visa record", async () => {
    docFindUnique.mockResolvedValue({ id: "d2", documentType: PCC, candidateId: null, visaImmigrationId: "v1" });
    candFindFirst.mockResolvedValue({ id: "c1" });
    docUpdate.mockResolvedValue({ id: "d2", isApproved: true });
    await new DivisionService().approvePoliceClearance("u1", "d2");
    expect(candFindFirst.mock.calls[0][0].where.visaImmigration).toEqual({ some: { id: "v1" } });
    expect(docUpdate).toHaveBeenCalled();
  });

  it("an empty division scope is refused", async () => {
    getScope.mockResolvedValue({ productCodes: [], lobCodes: [] });
    docFindUnique.mockResolvedValue({ id: "d1", documentType: PCC, candidateId: "c1", visaImmigrationId: null });
    await expect(new DivisionService().approvePoliceClearance("u1", "d1")).rejects.toMatchObject({ statusCode: 404 });
    expect(candFindFirst).not.toHaveBeenCalled();
  });

  it("replacing an approved report uses a new key, resets approval and logs the old key", async () => {
    candFindFirst.mockResolvedValue({ id: "c1" });
    docFindFirst.mockResolvedValue({ id: "d1", fileKey: "candidates/c1/OLD.pdf" });
    docUpdate.mockResolvedValue({ id: "d1" });
    await new DivisionService().uploadPoliceClearance("u1", "c1", file);
    const key = uploadFile.mock.calls[0][0].key;
    expect(key).not.toBe("candidates/c1/OLD.pdf");
    const data = docUpdate.mock.calls[0][0].data;
    expect(data).toMatchObject({ fileKey: key, isApproved: false, isRejected: false, approvedBy: null });
    expect(logInfo.mock.calls[0][1]).toMatchObject({ previousFileKey: "candidates/c1/OLD.pdf", newFileKey: key });
  });
});
