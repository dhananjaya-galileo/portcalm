import { beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "../../config/roles";
import { DOCUMENT_TYPES } from "../../config/documentTypes.config";
import { ROLE_DOCUMENT_ACCESS } from "../../config/documentAccess.config";

const m = vi.hoisted(() => ({
  env: { DOCUMENT_ACCESS_MODE: "log" as "log" | "enforce" },
  canAccessOwner: vi.fn(),
  signedOffer: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("../../config/env", () => ({ ENV: m.env }));
vi.mock("../../services/documentAccess.service", () => ({ canAccessOwner: m.canAccessOwner }));
vi.mock("../../lib/prisma", () => ({ prisma: {} }));
vi.mock("../../utils/documentAccess.utils", async (orig) => ({
  ...(await orig<typeof import("../../utils/documentAccess.utils")>()),
  canDivisionRoleAccessOfferLetterFile: m.signedOffer,
}));
vi.mock("../../utils/logger", () => ({
  Logger: { getInstance: () => ({ info: vi.fn(), warn: m.warn, error: vi.fn() }) },
}));

// A plain document type the candidate role is not allowed to see.
const HIDDEN_TYPE = Object.values(DOCUMENT_TYPES).find(
  (v) => /^[A-Z]{2,}$/.test(v) && !ROLE_DOCUMENT_ACCESS[Role.CANDIDATE].has(v),
) as string;

import { validateDocumentAccess } from "../documentAccess.middleware";

function run(role: Role, key: unknown) {
  const req: any = { query: { key }, user: { id: "U1", email: "u@example.test", role } };
  const res: any = { locals: {}, status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  return validateDocumentAccess()(req, res, next).then(() => ({ res, next }));
}

beforeEach(() => {
  vi.resetAllMocks();
  m.env.DOCUMENT_ACCESS_MODE = "log";
  m.canAccessOwner.mockResolvedValue({ allowed: true, reason: "x" });
});

describe("validateDocumentAccess owner check", () => {
  it("allowed owner: passes and exposes the served key", async () => {
    const { res, next } = await run(Role.HR_OPS, " candidates/C1/NIC_1.pdf ");
    expect(next).toHaveBeenCalled();
    expect(res.locals.fileKey).toBe("candidates/C1/NIC_1.pdf");
    expect(m.canAccessOwner).toHaveBeenCalledWith(
      expect.objectContaining({ id: "U1", role: Role.HR_OPS }),
      expect.arrayContaining(["candidates/C1/NIC_1.pdf"]),
      "NIC",
    );
  });

  it("log mode: a failed owner check is recorded but the request passes", async () => {
    m.canAccessOwner.mockResolvedValue({ allowed: false, reason: "out-of-scope" });
    const { res, next } = await run(Role.DIVISION_ER, "candidates/C1/NIC_1.pdf");
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
    expect(m.warn).toHaveBeenCalledWith(
      "[DocumentAccess] owner check failed",
      expect.objectContaining({ reason: "out-of-scope", mode: "log", docType: "NIC" }),
    );
  });

  it("log mode: a resolver error never blocks", async () => {
    m.canAccessOwner.mockRejectedValue(new Error("db down"));
    const { next } = await run(Role.HRBP, "candidates/C1/NIC_1.pdf");
    expect(next).toHaveBeenCalled();
  });

  it("log mode: unsafe key is logged, not blocked", async () => {
    const { next } = await run(Role.HR_OPS, "candidates/../x/NIC_1.pdf");
    expect(next).toHaveBeenCalled();
    expect(m.canAccessOwner).not.toHaveBeenCalled();
    expect(m.warn).toHaveBeenCalledWith(
      "[DocumentAccess] owner check failed",
      expect.objectContaining({ reason: "unsafe-key" }),
    );
  });

  it("enforce mode: failed owner check returns 403", async () => {
    m.env.DOCUMENT_ACCESS_MODE = "enforce";
    m.canAccessOwner.mockResolvedValue({ allowed: false, reason: "self-only" });
    const { res, next } = await run(Role.CANDIDATE, "candidates/C2/NIC_1.pdf");
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it("enforce mode: resolver error and unsafe key return 403", async () => {
    m.env.DOCUMENT_ACCESS_MODE = "enforce";
    m.canAccessOwner.mockRejectedValue(new Error("db down"));
    expect((await run(Role.HRBP, "candidates/C1/NIC_1.pdf")).res.status).toHaveBeenCalledWith(403);
    expect((await run(Role.HR_OPS, "a/../b/NIC_1.pdf")).res.status).toHaveBeenCalledWith(403);
  });

  it("enforce mode: allowed owner still passes", async () => {
    m.env.DOCUMENT_ACCESS_MODE = "enforce";
    const { next } = await run(Role.CANDIDATE, "candidates/C1/NIC_1.pdf");
    expect(next).toHaveBeenCalled();
  });

  it("type check is unchanged: a type the role cannot see is 403 in both modes", async () => {
    expect(HIDDEN_TYPE).toBeTruthy();
    for (const mode of ["log", "enforce"] as const) {
      m.env.DOCUMENT_ACCESS_MODE = mode;
      const { res, next } = await run(Role.CANDIDATE, `candidates/C1/${HIDDEN_TYPE}_1.pdf`);
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
    }
    expect(m.canAccessOwner).not.toHaveBeenCalled();
  });

  it("division role: unsigned offer letter is 403 by type; signed one still goes through the owner check", async () => {
    // Division ER cannot see offer letters by type (only after Sr Manager HR signs).
    expect(ROLE_DOCUMENT_ACCESS[Role.DIVISION_ER].has("OFFER-LOCAL")).toBe(false);
    m.signedOffer.mockResolvedValue(false);
    const unsigned = await run(Role.DIVISION_ER, "candidates/C1/OFFER-LOCAL_1.pdf");
    expect(unsigned.res.status).toHaveBeenCalledWith(403);
    expect(m.canAccessOwner).not.toHaveBeenCalled();

    m.env.DOCUMENT_ACCESS_MODE = "enforce";
    m.signedOffer.mockResolvedValue(true);
    m.canAccessOwner.mockResolvedValue({ allowed: false, reason: "out-of-scope" });
    const otherDivision = await run(Role.DIVISION_ER, "candidates/C1/OFFER-LOCAL_1.pdf");
    expect(otherDivision.res.status).toHaveBeenCalledWith(403);
    m.canAccessOwner.mockResolvedValue({ allowed: true, reason: "in-scope" });
    expect((await run(Role.DIVISION_ER, "candidates/C1/OFFER-LOCAL_1.pdf")).next).toHaveBeenCalled();
  });

  it("missing or non-string key is 400", async () => {
    expect((await run(Role.HR_OPS, undefined)).res.status).toHaveBeenCalledWith(400);
    expect((await run(Role.HR_OPS, ["a", "b"])).res.status).toHaveBeenCalledWith(400);
  });
});
