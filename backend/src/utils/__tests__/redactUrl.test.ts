import { describe, it, expect } from "vitest";
import { redactUrl } from "../redactUrl";

describe("redactUrl", () => {
  it("masks token and key values, keeps the rest", () => {
    expect(redactUrl("/api/v1/x?token=abc.def.ghi&page=2")).toBe("/api/v1/x?token=***&page=2");
    expect(redactUrl("/a?page=2&KEY=secret")).toBe("/a?page=2&KEY=***");
    expect(redactUrl("/a?token=one&key=two#frag")).toBe("/a?token=***&key=***#frag");
  });
  it("leaves urls without secrets alone", () => {
    expect(redactUrl("/api/v1/users/me")).toBe("/api/v1/users/me");
    expect(redactUrl("/a?mytoken=1&tokens=2")).toBe("/a?mytoken=1&tokens=2");
  });
});
