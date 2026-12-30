import { describe, it, expect } from "vitest";
import { candidateNotInReviewError } from "../workflowErrors";

describe("candidateNotInReviewError (PP-1337, PP-1165)", () => {
  it("hides the internal role key and says what to do", () => {
    const e = candidateNotInReviewError("SENIOR_MANAGER_HR");
    expect(e.message).not.toMatch(/SENIOR_MANAGER_HR|_/);
    expect(e.message).toContain("senior manager hr");
    expect(e.message).toContain("refresh");
  });
  it("keeps status 400 and is an operational error (shown to the user)", () => {
    const e = candidateNotInReviewError("VISA_APPROVER");
    expect(e.statusCode).toBe(400);
    expect(e.isOperational).toBe(true);
  });
  it("copes with an empty role", () => {
    expect(candidateNotInReviewError("").message).toContain("no longer waiting");
  });
});
