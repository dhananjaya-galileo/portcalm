import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { DeclinedCandidateArchiveRepository } from "../repositories/declinedCandidateArchive.repository";

/** Bump whenever the shape of `candidateSnapshot` changes, so old archives stay parseable by a restore routine. */
const SNAPSHOT_SCHEMA_VERSION = 1;

/**
 * Archives a candidate who declined their offer letter — snapshots every
 * piece of data linked to them into one JSON blob (structured so it can be
 * replayed back into the live tables later), then purges the candidate and
 * everything that points at them.
 */
export class DeclinedCandidateArchiveService extends BaseService {
  private archiveRepository = new DeclinedCandidateArchiveRepository();

  async archiveAndPurge(
    candidateId: string,
    context: { reason: string; declinedBy: string },
  ) {
    const candidate = await this.archiveRepository.findCandidateForArchive(
      candidateId,
    );
    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const onboardingWorkflow = await this.archiveRepository.findOnboardingWorkflow(
      candidateId,
    );
    const loginAccount = await this.archiveRepository.findLoginAccount(
      candidate.email,
    );

    const {
      visaImmigration,
      emergencyContacts,
      languageSkills,
      computerSkills,
      previousEmployments,
      educations,
      personalReferences,
      documents,
      allowances,
      variablePays,
      joiningConfirmation,
      pcecCoverLetterApproval,
      billingTransactions,
      candidateEvents,
      pcecRequestItems,
      rvRequestItems,
      dieRequestCandidates,
      leBatchItems,
      hcuBatchItems,
      rvBatchItems,
      coolingPeriods,
      employees,
      department,
      designation,
      ...candidateScalars
    } = candidate as any;

    const snapshot = {
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      archivedAt: new Date().toISOString(),
      reason: context.reason,
      originalCandidateId: candidateId,

      candidate: candidateScalars,

      relations: {
        visaImmigration,
        emergencyContacts,
        languageSkills,
        computerSkills,
        previousEmployments,
        educations,
        personalReferences,
        documents,
        allowances,
        variablePays,
        joiningConfirmation,
        pcecCoverLetterApproval,
        billingTransactions,
        candidateEvents,
        pcecRequestItems,
        rvRequestItems,
        dieRequestCandidates,
        leBatchItems,
        hcuBatchItems,
        rvBatchItems,
        coolingPeriods,
        employees,
        department,
        designation,
      },

      onboardingWorkflow,
      loginAccount,
    };

    const archive = await this.executeInTransaction(async (tx) => {
      const created = await this.archiveRepository.createArchive(
        {
          candidateId,
          candidateEmail: candidate.email,
          candidateNicOrPassport: candidate.nicOrPassport,
          candidateFullName: candidate.fullName,
          candidateSnapshot: snapshot,
          declinedReason: context.reason,
          declinedBy: context.declinedBy,
        },
        tx,
      );

      // Order matters: clear everything that blocks the Candidate FK
      // (nothing has onDelete: Cascade back to Candidate for these) before
      // deleting the candidate itself, which then cascades the rest.
      await this.archiveRepository.deleteCandidateEventTree(candidateId, tx);
      await this.archiveRepository.deleteOnboardingWorkflow(candidateId, tx);

      if (loginAccount) {
        await this.archiveRepository.deletePasswordResetTokens(
          loginAccount.id,
          tx,
        );
        await this.archiveRepository.deleteLoginAccount(loginAccount.id, tx);
      }

      await this.archiveRepository.deleteCandidate(candidateId, tx);

      return created;
    }, "archiveAndPurgeDeclinedCandidate");

    return archive;
  }

  /* -------------------------------------------------------------------------- */
  /*                                READ (listing)                              */
  /* -------------------------------------------------------------------------- */

  async list(params: { page: number; limit: number; search?: string }) {
    const { records, total } = await this.archiveRepository.findManyPaginated(
      params,
    );

    return {
      data: records,
      pagination: {
        total,
        page: params.page,
        limit: params.limit,
        totalPages: Math.ceil(total / params.limit) || 1,
      },
    };
  }

  async getById(id: string) {
    const archive = await this.archiveRepository.findById(id);
    if (!archive) {
      throw new ErrorHandler("Archive record not found", 404);
    }
    return archive;
  }
}
