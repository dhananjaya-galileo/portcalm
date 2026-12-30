import { describe, it, expect } from "vitest";
import { assertFileTypeForDocument, replacementFileKey } from "../documentFileType.util";

describe("assertFileTypeForDocument (PP-1262)", () => {
  it("accepts JPG and PNG for a profile photo", () => {
    expect(() => assertFileTypeForDocument("PROFILE-PHOTO", "image/png")).not.toThrow();
    expect(() => assertFileTypeForDocument("PROFILE-PHOTO", "image/jpeg")).not.toThrow();
    expect(() => assertFileTypeForDocument("PROFILE_PHOTO", "image/jpg")).not.toThrow();
  });

  it("rejects a PDF for a profile photo with status 400", () => {
    expect(() => assertFileTypeForDocument("PROFILE-PHOTO", "application/pdf")).toThrow(
      "Profile photo must be a JPG or PNG image",
    );
    try {
      assertFileTypeForDocument("PROFILE-PHOTO", "application/pdf");
    } catch (e) {
      expect((e as { statusCode?: number }).statusCode).toBe(400);
    }
  });

  it("does not restrict other document types", () => {
    expect(() => assertFileTypeForDocument("PASSPORT", "application/pdf")).not.toThrow();
    expect(() => assertFileTypeForDocument("PASSPORT", "image/png")).not.toThrow();
  });
});

describe("replacementFileKey (PP-1262)", () => {
  it("gives a PNG that replaces a PDF a .png key, keeping the rest of the key", () => {
    expect(replacementFileKey("sonar/sandbox/dummy/abc123.pdf", "image/png")).toBe("sonar/sandbox/dummy/abc123.png");
  });

  it("keeps the key when the extension already matches (jpg and jpeg count as the same)", () => {
    expect(replacementFileKey("a/b/photo.png", "image/png")).toBe("a/b/photo.png");
    expect(replacementFileKey("a/b/photo.jpeg", "image/jpeg")).toBe("a/b/photo.jpeg");
    expect(replacementFileKey("a/b/photo.JPG", "image/jpg")).toBe("a/b/photo.JPG");
  });

  it("keeps the key for an unknown type, and adds an extension to a key without one", () => {
    expect(replacementFileKey("a/b/file.pdf", "application/zip")).toBe("a/b/file.pdf");
    expect(replacementFileKey("a/b/file", "image/png")).toBe("a/b/file.png");
  });
});
