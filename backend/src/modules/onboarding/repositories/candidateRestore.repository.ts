// candidateRestore.repository.ts
// Credential restore shared by restore, reopen approval and Re-Onboarding approval.
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import {
  isTaggedCancelWithdraw,
  untagUniqueFields,
} from "../utils/cancelWithdrawTagger";

type UniqueFields = {
  nicOrPassport: string;
  email: string;
  contactNumber: string;
  tinNumber?: string | null;
  employeeId?: string | null;
};

const hasCancelTag = (f: {
  nicOrPassport?: string | null;
  email?: string | null;
  contactNumber?: string | null;
  tinNumber?: string | null;
  employeeId?: string | null;
}) =>
  isTaggedCancelWithdraw(f.nicOrPassport) ||
  isTaggedCancelWithdraw(f.email) ||
  isTaggedCancelWithdraw(f.contactNumber) ||
  isTaggedCancelWithdraw(f.tinNumber) ||
  isTaggedCancelWithdraw(f.employeeId);

export class CandidateRestoreRepository {
  /**
   * Pre-flight collision checks across Candidate, Employee and User so restored
   * credentials do not violate unique constraints. The messages name the field and
   * the division only: never the value or another person's name.
   */
  async assertNoUniqueCollisions(
    candidateId: string,
    original: UniqueFields,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const conflictingCandidate = await client.candidate.findFirst({
      where: {
        id: { not: candidateId },
        isDeleted: false,
        OR: [
          { nicOrPassport: original.nicOrPassport },
          { email: original.email },
          { contactNumber: original.contactNumber },
          ...(original.tinNumber ? [{ tinNumber: original.tinNumber }] : []),
          ...(original.employeeId ? [{ employeeId: original.employeeId }] : []),
        ],
      },
      select: {
        email: true,
        contactNumber: true,
        tinNumber: true,
        employeeId: true,
        divisionCode: true,
      },
    });

    if (conflictingCandidate) {
      let conflictField = "NIC/Passport";
      if (conflictingCandidate.email.toLowerCase() === original.email.toLowerCase()) {
        conflictField = "Email";
      } else if (conflictingCandidate.contactNumber === original.contactNumber) {
        conflictField = "Contact number";
      } else if (original.tinNumber && conflictingCandidate.tinNumber === original.tinNumber) {
        conflictField = "TIN number";
      } else if (original.employeeId && conflictingCandidate.employeeId === original.employeeId) {
        conflictField = "Employee ID";
      }
      throw new ErrorHandler(
        `Cannot restore candidate: ${conflictField} is currently in use by another active candidate in division ${conflictingCandidate.divisionCode}.`,
        409,
      );
    }

    const conflictingEmployee = await client.employee.findFirst({
      where: {
        id: { not: candidateId },
        candidateId: { not: candidateId },
        isDeleted: false,
        OR: [
          { nicOrPassport: original.nicOrPassport },
          { email: original.email },
          { contactNumber: original.contactNumber },
          ...(original.tinNumber ? [{ tinNumber: original.tinNumber }] : []),
          ...(original.employeeId ? [{ employeeId: original.employeeId }] : []),
        ],
      },
      select: { divisionCode: true },
    });

    if (conflictingEmployee) {
      throw new ErrorHandler(
        `Cannot restore candidate: a unique credential is in use by an active employee in division ${conflictingEmployee.divisionCode}.`,
        409,
      );
    }

    const conflictingUser = await client.user.findFirst({
      where: { email: original.email, isActive: true },
      select: { id: true },
    });

    if (conflictingUser) {
      throw new ErrorHandler(
        "Cannot restore candidate: the email is already registered to an active user account.",
        409,
      );
    }
  }

  /**
   * Removes the cancel/withdraw tag from the candidate, the employee row and the
   * user login, and reactivates them. Does nothing to the tags when none are set.
   * Call inside the caller's transaction.
   */
  async restoreCredentials(
    candidateId: string,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const candidate = await tx.candidate.findUnique({ where: { id: candidateId } });
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);

    const tagged = hasCancelTag(candidate);
    const original = untagUniqueFields({
      nicOrPassport: candidate.nicOrPassport,
      email: candidate.email,
      contactNumber: candidate.contactNumber,
      tinNumber: candidate.tinNumber,
      employeeId: candidate.employeeId,
    });

    if (tagged) {
      await this.assertNoUniqueCollisions(candidateId, original, tx);
    }

    await tx.candidate.update({
      where: { id: candidateId },
      data: tagged
        ? {
            nicOrPassport: original.nicOrPassport,
            email: original.email,
            contactNumber: original.contactNumber,
            ...(original.tinNumber ? { tinNumber: original.tinNumber } : {}),
            ...(original.employeeId ? { employeeId: original.employeeId } : {}),
            activeCarder: true,
          }
        : { activeCarder: true },
    });

    const existingEmployee = await tx.employee.findFirst({
      where: {
        OR: [
          { id: candidateId },
          { candidateId },
          { nicOrPassport: candidate.nicOrPassport },
          { nicOrPassport: original.nicOrPassport },
        ],
      },
    });

    if (existingEmployee) {
      const restoredEmployee = hasCancelTag(existingEmployee)
        ? untagUniqueFields({
            nicOrPassport: existingEmployee.nicOrPassport,
            email: existingEmployee.email,
            contactNumber: existingEmployee.contactNumber,
            tinNumber: existingEmployee.tinNumber,
            employeeId: existingEmployee.employeeId,
          })
        : {};
      await tx.employee.update({
        where: { id: existingEmployee.id },
        data: {
          ...restoredEmployee,
          activeCarder: true,
          dateOfInactive: null,
          reasonForInactive: null,
        },
      });
    }

    await tx.user.updateMany({
      where: { email: candidate.email },
      data: tagged ? { email: original.email, isActive: true } : { isActive: true },
    });
  }

  /** True when any of the candidate's unique fields still carries the cancel tag. */
  async hasTaggedCredentials(candidateId: string): Promise<{
    tagged: boolean;
    original: UniqueFields;
  } | null> {
    const c = await prisma.candidate.findUnique({ where: { id: candidateId } });
    if (!c) return null;
    return {
      tagged: hasCancelTag(c),
      original: untagUniqueFields({
        nicOrPassport: c.nicOrPassport,
        email: c.email,
        contactNumber: c.contactNumber,
        tinNumber: c.tinNumber,
        employeeId: c.employeeId,
      }),
    };
  }
}
