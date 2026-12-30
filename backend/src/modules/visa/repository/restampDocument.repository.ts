import { prisma } from "../../../lib/prisma";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";

/** Data access for the documents used in passport re-stamping submissions. */
export class RestampDocumentRepository {
  /**
   * Employees with their SELF visa record id and every passport-type upload
   * (re-stamp uploads of the new passport and the onboarding passport),
   * newest first.
   */
  async findEmployeesWithPassportDocuments(employeeIds: string[]) {
    if (employeeIds.length === 0) return [];
    return prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: {
        id: true,
        fullName: true,
        visaImmigration: {
          where: { relationWithCandidate: "SELF" },
          select: { id: true },
        },
        documents: {
          where: {
            documentType: {
              in: [DOCUMENT_TYPES.RE_STAMPING, DOCUMENT_TYPES.PASSPORT],
            },
          },
          orderBy: { uploadedAt: "desc" },
          select: {
            documentType: true,
            fileKey: true,
            visaImmigrationId: true,
            uploadedAt: true,
          },
        },
      },
    });
  }

  /**
   * Employees with what is needed to assemble their re-stamp submission
   * files: SELF visa record (RV issue date, latest passport change) and the
   * relevant uploads, newest first.
   */
  async findEmployeesWithSubmissionDocuments(employeeIds: string[]) {
    if (employeeIds.length === 0) return [];
    return prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: {
        id: true,
        fullName: true,
        visaImmigration: {
          where: { relationWithCandidate: "SELF" },
          select: {
            id: true,
            residenceVisaIssuedDate: true,
            previousPassports: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { createdAt: true },
            },
          },
        },
        documents: {
          where: {
            documentType: {
              in: [
                DOCUMENT_TYPES.RE_STAMPING,
                DOCUMENT_TYPES.PASSPORT,
                DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
                DOCUMENT_TYPES.RV_STAMP,
                DOCUMENT_TYPES.REQUEST_DIE_RV,
                DOCUMENT_TYPES.RESIDENT_VISA_APPLICATION,
                DOCUMENT_TYPES.POLICE_CLEARANCE,
                DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
                DOCUMENT_TYPES.MARRIAGE_CERTIFICATE,
              ],
            },
          },
          orderBy: { uploadedAt: "desc" },
          select: {
            documentType: true,
            fileKey: true,
            visaImmigrationId: true,
            uploadedAt: true,
          },
        },
      },
    });
  }

  /** Candidates with their own passport and re-stamp uploads, newest first. */
  async findCandidatesWithPassportDocuments(candidateIds: string[]) {
    if (candidateIds.length === 0) return [];
    return prisma.candidate.findMany({
      where: { id: { in: candidateIds } },
      select: {
        id: true,
        visaImmigration: {
          where: {
            OR: [{ relationWithCandidate: "SELF" }, { relationWithCandidate: null }],
          },
          select: { id: true },
        },
        documents: {
          where: {
            documentType: {
              in: [DOCUMENT_TYPES.RE_STAMPING, DOCUMENT_TYPES.PASSPORT],
            },
          },
          orderBy: { uploadedAt: "desc" },
          select: {
            documentType: true,
            fileKey: true,
            visaImmigrationId: true,
            uploadedAt: true,
          },
        },
      },
    });
  }
}
