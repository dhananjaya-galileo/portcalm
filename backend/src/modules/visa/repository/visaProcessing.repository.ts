// visa/repositories/visaProcessing.repository.ts
import { prisma } from "../../../lib/prisma";

export class VisaProcessingRepository {
  /**
   * Get expat candidates by IDs for visa processing
   */
  async getExpatCandidatesByIds(
    productCodes: string[],
    lobCodes: string[],
    candidateIds: string[],
  ) {
    if (!candidateIds || candidateIds.length === 0) {
      return [];
    }

    return await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        AND: [
          { id: { in: candidateIds } },
          { divisionCode: { in: productCodes } },
          {
            subdivisionCode: lobCodes.length > 0 ? { in: lobCodes } : undefined,
          },
          { isExpat: true },
          {
            OR: [
              { entryType: "LE" },
              { entryType: "ENTRY_VISA" },
              { entryType: null }, // Include candidates without entry type if needed
            ],
          },
        ],
      },
      include: {
        visaImmigration: {
          include: {
            previousPassports: true,
            previousResidenceVisas: true,
          },
        },
        documents: {
          where: {
            documentType: {
              in: ["PASSPORT", "VISA", "WORK_PERMIT", "OTHER_VISA_DOCS"],
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  /**
   * Get all expat candidates for visa processing (LE/ENTRY_VISA only)
   */
  async getAllExpatCandidatesForVisaProcessing(
    productCodes: string[],
    lobCodes: string[],
  ) {
    return await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        AND: [
          { divisionCode: { in: productCodes } },
          {
            subdivisionCode: lobCodes.length > 0 ? { in: lobCodes } : undefined,
          },
          { isExpat: true },
          {
            OR: [
              { entryType: "LE" },
              { entryType: "ENTRY_VISA" },
              { entryType: null }, // Include candidates without entry type if needed
            ],
          },
        ],
      },
      include: {
        visaImmigration: {
          include: {
            previousPassports: true,
            previousResidenceVisas: true,
          },
        },
        documents: {
          where: {
            documentType: {
              in: ["PASSPORT", "VISA", "WORK_PERMIT", "OTHER_VISA_DOCS"],
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  /**
   * Get candidates with their onboarding forms for debugging
   */
  async getCandidatesWithForms(productCodes: string[], lobCodes: string[]) {
    return await prisma.candidate.findMany({
      where: {
        isDeleted: false,
        AND: [
          { divisionCode: { in: productCodes } },
          {
            subdivisionCode: lobCodes.length > 0 ? { in: lobCodes } : undefined,
          },
          { isExpat: true },
        ],
      },
      include: {
        visaImmigration: true,
        // Include the OnboardingForm relationship
      },
    });
  }
}
