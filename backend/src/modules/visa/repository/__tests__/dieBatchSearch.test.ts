import { describe, it, expect, vi, beforeEach } from "vitest";

const findMany = vi.fn().mockResolvedValue([]);
const count = vi.fn().mockResolvedValue(0);
vi.mock("../../../../lib/prisma", () => ({
  prisma: { dieRequestCandidate: { findMany: (...a: unknown[]) => findMany(...a), count: (...a: unknown[]) => count(...a) } },
}));

import { DieRequestRepository } from "../dieRequest.repository";

describe("DIE batch candidate search (PP-1302)", () => {
  beforeEach(() => { findMany.mockClear(); count.mockClear(); });

  it("applies the search and nationality to the page query AND the total", async () => {
    await new DieRequestRepository().getDieBatchCandidates("b1", 2, 25, { search: "Kumar  Perera", nationality: "Indonesian" });
    const pageWhere = findMany.mock.calls[0][0].where;
    const countWhere = count.mock.calls[0][0].where;
    expect(countWhere).toEqual(pageWhere);                          // pagination total follows the filter
    expect(pageWhere.candidate.nationality).toBe("Indonesian");
    expect(pageWhere.candidate.AND).toHaveLength(2);                // one clause per word
    expect(pageWhere.candidate.isDeleted).toBe(false);
    expect(JSON.stringify(pageWhere.candidate.AND[0])).toContain("Kumar");
  });

  it("with no filters it is the plain batch query", async () => {
    await new DieRequestRepository().getDieBatchCandidates("b1", 1, 25);
    const where = findMany.mock.calls[0][0].where;
    expect(where).toEqual({ dieRequestBatchId: "b1", candidate: { isDeleted: false } });
  });
});
