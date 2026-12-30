import { describe, it, expect, beforeAll, vi } from "vitest";

// s3.service pulls in the AWS client config and the document engine, which validate real
// environment variables at import time; key generation needs neither.
vi.mock("../../config/s3.config", () => ({ s3Client: {} }));
vi.mock("../../modules/templateEngine/services/document.service", () => ({ DocumentService: {} }));

let S3Service: typeof import("../s3.service").S3Service;

beforeAll(async () => {
  process.env.AWS_BUCKET_NAME = "test-bucket";
  process.env.AWS_BUCKET_PREFIX = "";
  ({ S3Service } = await import("../s3.service"));
});

describe("S3 key generation (PP-1333)", () => {
  it("keeps document types that contain '/' in a single file name", () => {
    const key = new S3Service().generateEntityKey(
      "candidate",
      "abc-123",
      "Education Certificates (GCE O/L, GCE A/L, and other educational certificates)",
    );
    expect(key.split("/")).toHaveLength(3); // suffix / entityId / file
    const file = key.split("/").pop()!;
    expect(file).toMatch(/^Education Certificates \(GCE O-L, GCE A-L, and other educational certificates\)_\d+\.pdf$/);
  });

  it("leaves ordinary types unchanged and still numbers repeated uploads", () => {
    const s3 = new S3Service();
    expect(s3.generateEntityKey("candidate", "id1", "Birth Certificate").split("/").pop()).toMatch(/^Birth Certificate_\d+\.pdf$/);
    expect(s3.generateEntityKey("candidate", "id1", "Birth Certificate", 2).split("/").pop()).toMatch(/^Birth Certificate-2_\d+\.pdf$/);
  });
});
