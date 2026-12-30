import { describe, expect, it } from "vitest";
import { ENV } from "../env";

describe("DOCUMENT_ACCESS_MODE", () => {
  it("defaults to log-only when the variable is not set", () => {
    expect(process.env.DOCUMENT_ACCESS_MODE).toBeUndefined();
    expect(ENV.DOCUMENT_ACCESS_MODE).toBe("log");
  });
});
