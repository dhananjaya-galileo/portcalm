import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  repo: {
    list: vi.fn(),
    findById: vi.fn(),
    findByCountryAndName: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  logAudit: vi.fn(),
}));

vi.mock("../embassy.repository", () => ({
  EmbassyRepository: vi.fn(function () {
    return m.repo;
  }),
}));
vi.mock("../../audit/hooks/manualAuditHook", () => ({ logAudit: m.logAudit }));

import { EmbassyService } from "../embassy.service";
import { prepareEmbassySelections } from "../embassy.selection";

describe("EmbassyService", () => {
  let service: EmbassyService;
  beforeEach(() => {
    vi.clearAllMocks();
    service = new EmbassyService();
  });

  it("the dropdown list only asks for active embassies of the country", async () => {
    m.repo.list.mockResolvedValue([]);
    await service.listActive("Nepal");
    expect(m.repo.list).toHaveBeenCalledWith({ country: "Nepal", includeInactive: false });
  });

  it("refuses a duplicate name for the same country", async () => {
    m.repo.findByCountryAndName.mockResolvedValue({ id: "x" });
    await expect(
      service.create({ country: "Nepal", name: "A", addressLine1: "B" }, { id: "u1" }),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(m.repo.create).not.toHaveBeenCalled();
  });

  it("creates and audits", async () => {
    m.repo.findByCountryAndName.mockResolvedValue(null);
    m.repo.create.mockResolvedValue({ id: "e1" });
    await service.create({ country: "Nepal", name: "A", addressLine1: "B" }, { id: "u1" });
    expect(m.repo.create).toHaveBeenCalledWith(expect.objectContaining({ createdBy: "u1", addressLine2: null }));
    expect(m.logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "CREATE_EMBASSY", entityId: "e1" }));
  });

  it("deactivating is audited as DEACTIVATE_EMBASSY and nothing is deleted", async () => {
    m.repo.findById.mockResolvedValue({ id: "e1", country: "Nepal", name: "A", isActive: true });
    m.repo.update.mockResolvedValue({ id: "e1", isActive: false });
    await service.update("e1", { isActive: false }, { id: "u1" });
    expect(m.logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "DEACTIVATE_EMBASSY" }));
  });

  it("refuses a rename that clashes with another embassy of the country", async () => {
    m.repo.findById.mockResolvedValue({ id: "e1", country: "Nepal", name: "A", isActive: true });
    m.repo.findByCountryAndName.mockResolvedValue({ id: "e2" });
    await expect(service.update("e1", { name: "B" }, { id: "u1" })).rejects.toMatchObject({ statusCode: 409 });
  });

  it("update of a missing embassy is a 404", async () => {
    m.repo.findById.mockResolvedValue(null);
    await expect(service.update("nope", { name: "B" }, { id: "u1" })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("prepareEmbassySelections", () => {
  beforeEach(() => vi.clearAllMocks());

  it("drops the embassy for a role that may not choose one", async () => {
    const rows = await prepareEmbassySelections([{ departureCountry: "Nepal", embassyId: "e1" }], "HRBP");
    expect(rows).toEqual([{ departureCountry: "Nepal" }]);
    expect(m.repo.findById).not.toHaveBeenCalled();
  });

  it("accepts an active embassy of the same country for Division ER", async () => {
    m.repo.findById.mockResolvedValue({ country: "Nepal", isActive: true });
    const rows = [{ departureCountry: "Nepal", embassyId: "e1" }];
    await expect(prepareEmbassySelections(rows, "DIVISION_ER")).resolves.toEqual(rows);
  });

  it("rejects an embassy of another country, so changing the country forces a new choice", async () => {
    m.repo.findById.mockResolvedValue({ country: "Nepal", isActive: true });
    await expect(
      prepareEmbassySelections([{ departureCountry: "Pakistan", embassyId: "e1" }], "DIVISION_ER"),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("leaves rows without an embassy alone, including null (clear)", async () => {
    const rows = [{ departureCountry: "Nepal", embassyId: null }, { departureCountry: "Nepal" }];
    await expect(prepareEmbassySelections(rows, "DIVISION_HEAD")).resolves.toEqual(rows);
    expect(m.repo.findById).not.toHaveBeenCalled();
  });
});
