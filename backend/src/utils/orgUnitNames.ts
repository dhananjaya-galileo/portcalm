import { prisma } from "../lib/prisma";

export async function resolveOrgUnitNames(
  divisionCode?: string | null,
  subdivisionCode?: string | null,
): Promise<{ divisionName: string | null; subdivisionName: string | null }> {
  const [division, subdivision] = await Promise.all([
    divisionCode
      ? prisma.divisions.findFirst({
          where: { productCode: divisionCode },
          select: { companyName: true },
        })
      : Promise.resolve(null),
    subdivisionCode
      ? prisma.subDivisions.findFirst({
          where: { lobCode: subdivisionCode },
          select: { lobName: true },
        })
      : Promise.resolve(null),
  ]);

  return {
    divisionName: division?.companyName ?? null,
    subdivisionName: subdivision?.lobName ?? null,
  };
}
