import ErrorHandler from "../../middlewares/errorHandler.middleware";
import { logAudit } from "../audit/hooks/manualAuditHook";
import { EmbassyRepository } from "./embassy.repository";
import type { CreateEmbassyInput, UpdateEmbassyInput } from "./embassy.validator";

export class EmbassyService {
  private repository = new EmbassyRepository();

  /** Embassies for the dropdown: only active ones, optionally for one country. */
  listActive(country?: string) {
    return this.repository.list({ country, includeInactive: false });
  }

  /** Maintenance list; inactive embassies are included when asked for. */
  list(params: { country?: string; includeInactive?: boolean }) {
    return this.repository.list(params);
  }

  async create(input: CreateEmbassyInput, actor: { id: string }) {
    const existing = await this.repository.findByCountryAndName(input.country, input.name);
    if (existing) {
      throw new ErrorHandler("An embassy with this name already exists for this country", 409);
    }
    const created = await this.repository.create({
      country: input.country,
      name: input.name,
      addressLine1: input.addressLine1,
      addressLine2: input.addressLine2 || null,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    await logAudit({ action: "CREATE_EMBASSY", entity: "Embassy", entityId: created.id, before: null, after: created });
    return created;
  }

  async update(id: string, input: UpdateEmbassyInput, actor: { id: string }) {
    const before = await this.repository.findById(id);
    if (!before) throw new ErrorHandler("Embassy not found", 404);

    const country = input.country ?? before.country;
    const name = input.name ?? before.name;
    if (input.country !== undefined || input.name !== undefined) {
      const clash = await this.repository.findByCountryAndName(country, name);
      if (clash && clash.id !== id) {
        throw new ErrorHandler("An embassy with this name already exists for this country", 409);
      }
    }

    const after = await this.repository.update(id, {
      ...(input.country !== undefined && { country: input.country }),
      ...(input.name !== undefined && { name: input.name }),
      ...(input.addressLine1 !== undefined && { addressLine1: input.addressLine1 }),
      ...(input.addressLine2 !== undefined && { addressLine2: input.addressLine2 || null }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
      updatedBy: actor.id,
    });

    const action =
      input.isActive === false && before.isActive
        ? "DEACTIVATE_EMBASSY"
        : input.isActive === true && !before.isActive
          ? "ACTIVATE_EMBASSY"
          : "UPDATE_EMBASSY";
    await logAudit({ action, entity: "Embassy", entityId: id, before, after });
    return after;
  }
}
