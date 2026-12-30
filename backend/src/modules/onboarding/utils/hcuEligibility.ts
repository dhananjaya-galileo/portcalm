import { Prisma } from "../../../../prisma/generated/prisma/client";

/**
 * Candidate is cleared for HCU: the visa for their entry type is issued and
 * its supporting document approved. Shared by the Visa Team HCU slot-confirm
 * list and the Client Service Health Checks report so both count the same
 * candidates.
 */
export const HCU_ELIGIBLE_CANDIDATE: Prisma.CandidateWhereInput = {
  OR: [
    {
      entryType: "LE",
      isLeVisaIssued: true,
      documents: { some: { documentType: "INVITE-LETTER", isApproved: true } },
    },
    {
      entryType: "ENTRY_VISA",
      isEntryVisaIssued: true,
      documents: { some: { documentType: "ENTRY_VISA_EMBASSY_STAMP", isApproved: true } },
    },
    {
      entryType: "POEA",
      hasPoeaApproval: true,
      documents: { some: { documentType: "ENTRY_VISA_EMBASSY_STAMP", isApproved: true } },
    },
  ],
};
