import { describe, expect, it } from "vitest";
import { filterGmApprovable } from "../gmApprovable.util";

describe("filterGmApprovable", () => {
  const list = [
    { id: "a", onBoardingReviewerConfirmed: true },
    { id: "b", onBoardingReviewerConfirmed: true },
    { id: "c", onBoardingReviewerConfirmed: false },
    { id: "d", onBoardingReviewerConfirmed: null },
    { id: "e" },
  ];

  it("keeps only confirmed candidates whose contract is approved", () => {
    expect(filterGmApprovable(list, new Set(["a", "c", "d", "e"])).map((c) => c.id)).toEqual(["a"]);
  });

  it("hides a confirmed candidate whose contract is not approved", () => {
    expect(filterGmApprovable(list, new Set(["a"])).map((c) => c.id)).toEqual(["a"]);
    expect(filterGmApprovable(list, new Set()).map((c) => c.id)).toEqual([]);
  });
});
