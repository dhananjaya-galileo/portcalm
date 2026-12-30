import { prisma } from "../../../lib/prisma";

export class PoliceClearanceRepository {
  /**
   * Id of the candidate that owns a police clearance document, but only when that candidate
   * is inside the caller's division (and sub-division when the caller has any).
   * Returns null when the document belongs to somebody outside the scope.
   */
  async findCandidateIdInScope(
    doc: { candidateId: string | null; visaImmigrationId: string | null },
    productCodes: string[],
    lobCodes: string[],
  ): Promise<string | null> {
    if (productCodes.length === 0) return null;
    if (!doc.candidateId && !doc.visaImmigrationId) return null;

    const candidate = await prisma.candidate.findFirst({
      where: {
        isDeleted: false,
        ...(doc.candidateId
          ? { id: doc.candidateId }
          : { visaImmigration: { some: { id: doc.visaImmigrationId as string } } }),
        divisionCode: { in: productCodes },
        ...(lobCodes.length > 0 ? { subdivisionCode: { in: lobCodes } } : {}),
      },
      select: { id: true },
    });
    return candidate?.id ?? null;
  }
}
