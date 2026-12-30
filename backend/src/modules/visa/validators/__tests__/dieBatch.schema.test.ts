import { describe, it, expect } from "vitest";
import { DieBatchCandidatesQuerySchema } from "../dieBatch.schema";

describe("DieBatchCandidatesQuerySchema (PP-1302)", () => {
  it("applies defaults and trims the search text", () => {
    expect(DieBatchCandidatesQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
    expect(DieBatchCandidatesQuerySchema.parse({ search: "  Kumar  ", nationality: " Indonesian " })).toMatchObject({
      search: "Kumar",
      nationality: "Indonesian",
    });
  });

  it("coerces numeric query strings", () => {
    expect(DieBatchCandidatesQuerySchema.parse({ page: "3", limit: "25" })).toMatchObject({ page: 3, limit: 25 });
  });

  it("rejects bad page, limit and over-long search", () => {
    expect(() => DieBatchCandidatesQuerySchema.parse({ page: "0" })).toThrow();
    expect(() => DieBatchCandidatesQuerySchema.parse({ limit: "501" })).toThrow();
    expect(() => DieBatchCandidatesQuerySchema.parse({ search: "x".repeat(101) })).toThrow();
  });
});
