import { Prisma } from "../../../prisma/generated/prisma/client";
import { getPrismaClient } from "../../lib/prisma";
import { countryVariants } from "./embassy.util";

export class EmbassyRepository {
  /** All embassies, newest country first by name; `country` and `includeInactive` filter. */
  list(params: { country?: string; includeInactive?: boolean }, tx?: Prisma.TransactionClient) {
    const client = getPrismaClient(tx);
    return client.embassy.findMany({
      where: {
        ...(params.includeInactive ? {} : { isActive: true }),
        ...(params.country
          ? {
              OR: countryVariants(params.country).map((c) => ({
                country: { equals: c, mode: "insensitive" as const },
              })),
            }
          : {}),
      },
      orderBy: [{ country: "asc" }, { name: "asc" }],
    });
  }

  findById(id: string, tx?: Prisma.TransactionClient) {
    return getPrismaClient(tx).embassy.findUnique({ where: { id } });
  }

  findByCountryAndName(country: string, name: string, tx?: Prisma.TransactionClient) {
    return getPrismaClient(tx).embassy.findFirst({
      where: {
        country: { equals: country, mode: "insensitive" },
        name: { equals: name, mode: "insensitive" },
      },
    });
  }

  create(data: Prisma.EmbassyCreateInput, tx?: Prisma.TransactionClient) {
    return getPrismaClient(tx).embassy.create({ data });
  }

  update(id: string, data: Prisma.EmbassyUpdateInput, tx?: Prisma.TransactionClient) {
    return getPrismaClient(tx).embassy.update({ where: { id }, data });
  }
}
