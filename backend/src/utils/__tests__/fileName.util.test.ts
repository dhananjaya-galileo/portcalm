import { describe, expect, it } from "vitest";
import { toSingleSegmentName } from "../fileName.util";

describe("toSingleSegmentName", () => {
  it("keeps the whole label of a document name that contains slashes", () => {
    expect(toSingleSegmentName("KYC Document (PP/DL/NIC).pdf")).toBe("KYC Document (PP-DL-NIC).pdf");
    expect(
      toSingleSegmentName("Education Certificates (GCE O/L, GCE A/L, and other educational certificates).pdf"),
    ).toBe("Education Certificates (GCE O-L, GCE A-L, and other educational certificates).pdf");
  });

  it("replaces backslashes and runs of separators with one dash", () => {
    expect(toSingleSegmentName("a\\b.pdf")).toBe("a-b.pdf");
    expect(toSingleSegmentName("a//b.pdf")).toBe("a-b.pdf");
  });

  it("leaves a plain name unchanged and trims it", () => {
    expect(toSingleSegmentName("  passport.pdf ")).toBe("passport.pdf");
    expect(toSingleSegmentName("")).toBe("");
  });
});
