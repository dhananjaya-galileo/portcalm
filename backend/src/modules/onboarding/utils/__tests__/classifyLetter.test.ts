import { describe, it, expect } from "vitest";
import { classifyLetter } from "../otherRequestsReport";

describe("classifyLetter", () => {
  it("keeps the existing buckets", () => {
    expect(classifyLetter("COMPLETED")).toEqual(["LETTER", "LETTER_COMPLETED"]);
    expect(classifyLetter("PENDING_GENERATION")).toEqual(["LETTER", "LETTER_PENDING_GENERATION"]);
    expect(classifyLetter("PENDING_APPROVAL")).toEqual(["LETTER", "LETTER_PENDING_APPROVAL"]);
  });
  it("a rejected letter is closed: not counted as pending approval", () => {
    expect(classifyLetter("REJECTED")).toEqual(["LETTER"]);
  });
  it("a cancelled letter is closed: not counted as pending approval", () => {
    expect(classifyLetter("CANCELLED")).toEqual(["LETTER"]);
  });
});
