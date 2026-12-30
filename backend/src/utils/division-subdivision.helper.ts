import { prisma } from "../lib/prisma";

export async function getDivisionAndSubdivisionNameMaps(
  divisionCodes: (string | null | undefined)[],
  subdivisionCodes: (string | null | undefined)[],
): Promise<{
  divisionMap: Record<string, string>;
  subdivisionMap: Record<string, string>;
}> {
  const uniqueDivisionCodes = [
    ...new Set(
      divisionCodes.filter(
        (code): code is string => Boolean(code),
      ),
    ),
  ];

  const uniqueSubdivisionCodes = [
    ...new Set(
      subdivisionCodes.filter(
        (code): code is string => Boolean(code),
      ),
    ),
  ];

  const [divisions, subdivisions] = await Promise.all([
    prisma.divisions.findMany({
      where: {
        productCode: {
          in: uniqueDivisionCodes,
        },
      },
      select: {
        productCode: true,
        companyName: true,
      },
    }),
    prisma.subDivisions.findMany({
      where: {
        lobCode: {
          in: uniqueSubdivisionCodes,
        },
      },
      select: {
        lobCode: true,
        lobName: true,
      },
    }),
  ]);

  return {
    divisionMap: Object.fromEntries(
      divisions.map((division) => [
        division.productCode,
        division.companyName,
      ]),
    ),
    subdivisionMap: Object.fromEntries(
      subdivisions.map((subdivision) => [
        subdivision.lobCode,
        subdivision.lobName,
      ]),
    ),
  };
}