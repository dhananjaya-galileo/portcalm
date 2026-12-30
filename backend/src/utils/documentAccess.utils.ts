import { Role } from "../config/roles";
import { DOCUMENT_TYPES } from "../config/documentTypes.config";
import { ROLE_DOCUMENT_ACCESS } from "../config/documentAccess.config";
import { prisma } from "../lib/prisma";

const DIVISION_ROLES = new Set<Role>([Role.DIVISION_ER, Role.DIVISION_HEAD]);

export const OFFER_LETTER_DOC_TYPES = new Set([
  DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
  DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
]);

export function isDivisionRole(role: Role): boolean {
  return DIVISION_ROLES.has(role);
}

export function isOfferLetterDocType(docType: string): boolean {
  return (
    docType === DOCUMENT_TYPES.OFFER_LETTER_EXPAT ||
    docType === DOCUMENT_TYPES.OFFER_LETTER_LOCAL
  );
}

/** True when Sr. Manager HR has signed the candidate's offer letter (isApproved on document). */
export async function hasSignedOfferLetterForCandidate(
  candidateId: string,
): Promise<boolean> {
  const candidate = await prisma.candidate.findUnique({
    where: { id: candidateId },
    select: { isExpat: true },
  });
  if (!candidate) return false;

  const docType = candidate.isExpat
    ? DOCUMENT_TYPES.OFFER_LETTER_EXPAT
    : DOCUMENT_TYPES.OFFER_LETTER_LOCAL;

  const signedOffer = await prisma.candidateDocument.findFirst({
    where: {
      candidateId,
      documentType: docType,
      isApproved: true,
      visaImmigrationId: null,
    },
  });

  return !!signedOffer;
}

/**
 * Resolve document types a role may see for a candidate.
 * Division ER/Head receive offer letter types only after Sr. Manager HR signs.
 */
export async function resolveAllowedDocTypes(
  role: Role,
  candidateId?: string,
): Promise<Set<string> | undefined> {
  const base = ROLE_DOCUMENT_ACCESS[role];
  if (!base) return undefined;

  if (!candidateId || !isDivisionRole(role)) {
    return new Set(base);
  }

  const candidate = await prisma.candidate.findUnique({
    where: { id: candidateId },
    select: { isExpat: true },
  });
  if (!candidate) return new Set(base);

  const docType = candidate.isExpat
    ? DOCUMENT_TYPES.OFFER_LETTER_EXPAT
    : DOCUMENT_TYPES.OFFER_LETTER_LOCAL;

  const signedOffer = await prisma.candidateDocument.findFirst({
    where: {
      candidateId,
      documentType: docType,
      isApproved: true,
      visaImmigrationId: null,
    },
  });

  if (!signedOffer) {
    return new Set(base);
  }

  return new Set([...base, docType]);
}

/** Division ER/Head may view a specific offer letter file only when it is signed (isApproved). */
export async function canDivisionRoleAccessOfferLetterFile(
  fileKey: string,
): Promise<boolean> {
  const doc = await prisma.candidateDocument.findFirst({
    where: { fileKey },
    select: { isApproved: true, documentType: true },
  });

  return (
    !!doc &&
    doc.isApproved === true &&
    isOfferLetterDocType(doc.documentType)
  );
}
