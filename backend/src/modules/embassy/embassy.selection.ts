import { Prisma } from "../../../prisma/generated/prisma/client";
import ErrorHandler from "../../middlewares/errorHandler.middleware";
import { EmbassyRepository } from "./embassy.repository";
import { getEmbassySelectionError } from "./embassy.util";
import { EMBASSY_SELECT_ROLES } from "./embassy.roles";

type VisaRow = { departureCountry?: string | null; embassyId?: string | null };

/**
 * Called before an application is saved with visa rows (PP-1373).
 * - A role that may not pick an embassy cannot change it: the value is dropped from the
 *   request, so a form that does not carry it leaves the saved embassy untouched.
 * - Otherwise every chosen embassy must exist, be active and belong to the row's
 *   Departure Country (changing the country after picking an embassy fails here).
 * Returns the rows to save.
 */
export async function prepareEmbassySelections<T extends VisaRow>(
  rows: T[] | undefined,
  role: string,
  tx?: Prisma.TransactionClient,
): Promise<T[] | undefined> {
  if (!rows) return rows;

  if (!(EMBASSY_SELECT_ROLES as string[]).includes(role)) {
    return rows.map((row) => {
      if (row.embassyId === undefined) return row;
      const { embassyId: _dropped, ...rest } = row;
      return rest as T;
    });
  }

  const repository = new EmbassyRepository();
  for (const row of rows) {
    if (!row.embassyId) continue;
    const embassy = await repository.findById(row.embassyId, tx);
    const error = getEmbassySelectionError(embassy, row.departureCountry);
    if (error) throw new ErrorHandler(error, 400);
  }
  return rows;
}
