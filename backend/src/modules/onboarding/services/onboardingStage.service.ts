import { Role } from "../../../config/roles";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { CandidateRepository } from "../repositories/candidate.repository";
import { PcecCoverLetterApprovalRepository } from "../repositories/pcecCoverLetterApproval.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { DieRequestRepository } from "../../visa/repository/dieRequest.repository";
import { LeWorkOrderRepository } from "../../visa/repository/leWorkorder.repository";
import { PcecRepository } from "../../visa/repository/pcec.repository";
import { HcuWorkOrderRepository } from "../../visa/repository/hcuWorkorder.repository";
import { RvWorkOrderRepository } from "../../visa/repository/rvWorkorder.repository";
import {
  buildLocalOnboardingTimeline,
  buildExpatOnboardingTimeline,
} from "../utils/onboardingTimeline";

/**
 * Computes each candidate's current Local/Expat onboarding timeline stage key
 * (see onboardingTimeline.ts's LOCAL_TIMELINE_STAGES / EXPAT_TIMELINE_STAGES),
 * batched — one query per data source instead of per candidate — so the stage
 * filter on onboarding list pages (HRBP, HRBP Head, …) stays a single bulk
 * request regardless of how many candidates are in scope. Callers should only
 * invoke this when a stage filter is actually active.
 *
 * Shared across every role's candidate-list service instead of each
 * duplicating it — this is a trimmed slice of candidate.service.ts's
 * getCandidateById input-assembly (same Candidate / batch / document state,
 * bulk-fetched for many candidates at once instead of one); that method can't
 * be reused as-is here without an N+1 query per candidate in the list.
 */
export class OnboardingStageService {
  private candidateRepo = new CandidateRepository();
  private employeeMasterDataRepo = new EmployeeMasterDataRepository();
  private pcecApprovalRepo = new PcecCoverLetterApprovalRepository();
  private dieRequestRepo = new DieRequestRepository();
  private leWorkOrderRepo = new LeWorkOrderRepository();
  private pcecRepo = new PcecRepository();
  private hcuWorkOrderRepo = new HcuWorkOrderRepository();
  private rvWorkOrderRepo = new RvWorkOrderRepository();

  async computeCurrentStageKeys(
    candidates: Array<{
      id: string;
      isExpat: boolean;
      createdAt: Date;
      divisionErMarkJoined: boolean;
      onBoardingReviewerConfirmed: boolean;
      joiningDate: Date | null;
      inductionDate: Date | null;
      inductionBooked: boolean;
      inductionBookedDate: Date | null;
      inductionCompleted: boolean;
      isPassportHandOvered: boolean | null;
      flightNumber: string | null;
      departureDateTime: Date | null;
      arrivalDateTime: Date | null;
    }>,
    forms: Array<{
      id: string;
      status: string;
      currentStepOrder: number;
      workflow: { steps: { stepOrder: number; role: string }[] };
      transactions: { role: string; action: string; comment: string | null; actedAt: Date }[];
    }>,
  ): Promise<Map<string, string | null>> {
    const ids = candidates.map((c) => c.id);
    const localIds = candidates.filter((c) => !c.isExpat).map((c) => c.id);
    const expatIds = candidates.filter((c) => c.isExpat).map((c) => c.id);

    const [
      candidateDocs,
      employeeDocs,
      joiningConfirmations,
      pcecCoverLetterApprovals,
      leBatchItems,
      pcecBatchItems,
      dieBatchItems,
      hcuBatchItems,
      rvBatchItems,
      selfCandidateVisaImmigration,
      selfEmployeeVisaImmigration,
    ] = await Promise.all([
      this.candidateRepo.getCandidateDocumentsByTypesAndIds(ids, [
        DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
        DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
        DOCUMENT_TYPES.LE_COVER_LETTER,
        DOCUMENT_TYPES.INVITATION_LETTER,
        DOCUMENT_TYPES.HEALTH_CHECK_BOOKING,
        DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT,
        DOCUMENT_TYPES.POLICE_CLEARANCE,
      ]),
      this.employeeMasterDataRepo.getDocumentsByTypesAndEmployeeIds(ids, [
        DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT,
        DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
        DOCUMENT_TYPES.REQUEST_DIE_RV,
      ]),
      this.candidateRepo.getJoiningConfirmationsByCandidateIds(localIds),
      this.pcecApprovalRepo.findByCandidateIds(expatIds),
      this.leWorkOrderRepo.findLatestBatchItemsByCandidateIds(expatIds),
      this.pcecRepo.findLatestBatchItemsByCandidateIds(expatIds),
      this.dieRequestRepo.findLatestBatchItemsByCandidateIds(expatIds),
      this.hcuWorkOrderRepo.findLatestBatchItemsByCandidateIds(expatIds),
      this.rvWorkOrderRepo.findLatestBatchItemsByCandidateIds(expatIds),
      this.candidateRepo.getSelfVisaImmigrationByCandidateIds(expatIds),
      this.employeeMasterDataRepo.findVisaImmigrationByEmployeeIds(expatIds),
    ]);

    // Latest row per (id, documentType) — addCandidateDocument/addEmployeeDocument
    // upsert by fileKey, so duplicates here are regenerations; keep the newest.
    const latestByKey = <T extends { uploadedAt: Date; documentType: string }>(
      docs: T[],
      idOf: (d: T) => string,
    ) => {
      const map = new Map<string, T>();
      for (const doc of docs) {
        const key = `${idOf(doc)}:${doc.documentType}`;
        const existing = map.get(key);
        if (!existing || new Date(doc.uploadedAt) > new Date(existing.uploadedAt)) {
          map.set(key, doc);
        }
      }
      return map;
    };
    const latestCandidateDoc = latestByKey(candidateDocs, (d) => d.candidateId as string);
    const latestEmployeeDoc = latestByKey(employeeDocs, (d) => d.employeeId as string);
    const joiningConfirmationById = new Map(joiningConfirmations.map((j) => [j.candidateId, j]));
    const pcecApprovalById = new Map(pcecCoverLetterApprovals.map((a) => [a.candidateId, a]));
    const leBatchById = new Map(leBatchItems.map((i) => [i.candidateId, i]));
    const pcecBatchById = new Map(pcecBatchItems.map((i) => [i.candidateId, i]));
    const dieBatchById = new Map(dieBatchItems.map((i) => [i.candidateId, i]));
    const hcuBatchById = new Map(hcuBatchItems.map((i) => [i.candidateId, i]));
    const rvBatchById = new Map(rvBatchItems.map((i) => [i.employeeId, i]));
    const selfCandidateVisaById = new Map(
      selfCandidateVisaImmigration.map((v) => [v.candidateId, v]),
    );
    const selfEmployeeVisaById = new Map(
      selfEmployeeVisaImmigration.map((v) => [v.employeeId, v]),
    );

    const result = new Map<string, string | null>();

    for (const form of forms) {
      const candidate = candidates.find((c) => c.id === form.id);
      if (!candidate) continue;

      const currentStep = form.workflow.steps.find(
        (s) => s.stepOrder === form.currentStepOrder,
      );

      if (candidate.isExpat) {
        const dieBatch = dieBatchById.get(candidate.id) ?? null;
        const leBatch = leBatchById.get(candidate.id) ?? null;
        const hcuBatch = hcuBatchById.get(candidate.id) ?? null;
        const rvBatch = rvBatchById.get(candidate.id) ?? null;
        const pcecBatch = pcecBatchById.get(candidate.id) ?? null;
        const pcecApproval = pcecApprovalById.get(candidate.id) ?? null;
        const selfVisa = selfCandidateVisaById.get(candidate.id) ?? null;
        const selfEmployeeVisa = selfEmployeeVisaById.get(candidate.id) ?? null;

        const leCoverLetterDoc = latestCandidateDoc.get(
          `${candidate.id}:${DOCUMENT_TYPES.LE_COVER_LETTER}`,
        );
        const invitationLetterDoc = latestCandidateDoc.get(
          `${candidate.id}:${DOCUMENT_TYPES.INVITATION_LETTER}`,
        );
        const hcuBookingDoc = latestCandidateDoc.get(
          `${candidate.id}:${DOCUMENT_TYPES.HEALTH_CHECK_BOOKING}`,
        );
        const hcuResultDoc = latestCandidateDoc.get(
          `${candidate.id}:${DOCUMENT_TYPES.HCU_HEALTH_CHECK_RECEIPT}`,
        );
        const passportAcknowledgementDoc = latestEmployeeDoc.get(
          `${candidate.id}:${DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT}`,
        );
        const reqDieRvDoc = latestEmployeeDoc.get(
          `${candidate.id}:${DOCUMENT_TYPES.REQUEST_DIE_RV}`,
        );
        const generalContractEmployeeDoc = latestEmployeeDoc.get(
          `${candidate.id}:${DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT}`,
        );

        const timeline = buildExpatOnboardingTimeline({
          form: {
            status: form.status,
            currentStepOrder: form.currentStepOrder,
            currentRole: currentStep?.role ?? null,
            transactions: form.transactions,
          },
          candidateCreatedAt: candidate.createdAt,
          pcecBatchApproved: !!pcecBatch?.isApproved,
          lePettyCashStatus: leBatch?.pettyCashStatus ?? null,
          lePettyCashIssuedAt: leBatch?.pettyCashIssuedAt ?? null,
          pcecCoverLetterApprovalStatus: pcecApproval?.status ?? null,
          pcecCoverLetterReviewedAt: pcecApproval?.reviewedAt ?? null,
          pcecCoverLetterUploadedAt: pcecApproval?.uploadedAt ?? null,
          leCoverLetterUploaded: !!leCoverLetterDoc,
          invitationLetterApproved: !!invitationLetterDoc?.isApproved,
          invitationLetterApprovedAt: invitationLetterDoc?.approvedAt ?? null,
          dieBatch: dieBatch
            ? { status: dieBatch.status, isApproved: dieBatch.isApproved }
            : null,
          flightDetailsEntered: !!(candidate.flightNumber || candidate.departureDateTime),
          arrivalDateToSriLanka:
            selfVisa?.arrivalDateToSriLanka ?? candidate.arrivalDateTime ?? null,
          hcuScheduledDate: selfVisa?.healthCheckAppointment ?? null,
          hcuVisaTeamConfirmed: !!selfVisa?.hcuAppointmentConfirm || !!hcuBookingDoc,
          hcuPettyCashStatus: hcuBatch?.pettyCashStatus ?? null,
          hcuPettyCashIssuedAt: hcuBatch?.pettyCashIssuedAt ?? null,
          hcuResultStatus: selfVisa?.healthCheckResultStatus ?? null,
          hcuResultDocUploadedAt: hcuResultDoc?.uploadedAt ?? null,
          isPassportHandOvered: !!candidate.isPassportHandOvered,
          passportAcknowledgementIssued: !!passportAcknowledgementDoc,
          passportAcknowledgementIssuedAt: passportAcknowledgementDoc?.uploadedAt ?? null,
          reqDieRvApproved: !!reqDieRvDoc?.isApproved,
          reqDieRvApprovedAt: reqDieRvDoc?.approvedAt ?? null,
          rvPettyCashStatus: rvBatch?.pettyCashStatus ?? null,
          rvPettyCashIssuedAt: rvBatch?.pettyCashIssuedAt ?? null,
          residenceVisaIssuedDate:
            selfEmployeeVisa?.residenceVisaIssuedDate ??
            selfVisa?.residenceVisaIssuedDate ??
            null,
          generalContractApproved: !!generalContractEmployeeDoc?.isApproved,
          generalContractApprovedAt: generalContractEmployeeDoc?.approvedAt ?? null,
          divisionErMarkJoined: candidate.divisionErMarkJoined,
          inductionDate: candidate.inductionDate,
          inductionBooked: candidate.inductionBooked,
          inductionBookedDate: candidate.inductionBookedDate,
          inductionCompleted: candidate.inductionCompleted,
          policeClearanceUploaded: !!latestCandidateDoc.get(
            `${candidate.id}:${DOCUMENT_TYPES.POLICE_CLEARANCE}`,
          ),
          epfEtfDocsUploaded: false,
          epfEtfRegistered: false,
        });

        const currentStage = timeline.stages.find((s) => s.status === "current");
        result.set(form.id, currentStage?.key ?? null);
        continue;
      }

      const candidateOfferTx = form.transactions.find(
        (t) =>
          t.role === Role.CANDIDATE &&
          (t.action === "APPROVED" || t.action === "REJECTED"),
      );
      const offerStatus: "PENDING" | "ACCEPTED" | "REJECTED" =
        candidateOfferTx?.action === "APPROVED"
          ? "ACCEPTED"
          : candidateOfferTx?.action === "REJECTED"
            ? "REJECTED"
            : "PENDING";

      const offerLetterDoc = latestCandidateDoc.get(
        `${candidate.id}:${DOCUMENT_TYPES.OFFER_LETTER_LOCAL}`,
      );
      const generalContractCandidateDoc = latestCandidateDoc.get(
        `${candidate.id}:${DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT}`,
      );
      const generalContractEmployeeDoc = latestEmployeeDoc.get(
        `${candidate.id}:${DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT}`,
      );
      const joiningConfirmation = joiningConfirmationById.get(candidate.id) ?? null;
      const generalContractApproved =
        !!generalContractCandidateDoc?.isApproved || !!generalContractEmployeeDoc?.isApproved;

      const timeline = buildLocalOnboardingTimeline({
        form: {
          status: form.status,
          currentStepOrder: form.currentStepOrder,
          currentRole: currentStep?.role ?? null,
          transactions: form.transactions,
        },
        offerStatus,
        candidateCreatedAt: candidate.createdAt,
        offerLetterUploadedAt: offerLetterDoc?.uploadedAt ?? null,
        offerLetterSigned: !!offerLetterDoc?.isApproved,
        offerLetterApprovedAt: offerLetterDoc?.approvedAt ?? null,
        divisionErMarkJoined: candidate.divisionErMarkJoined,
        joiningDate: candidate.joiningDate,
        joiningConfirmation: joiningConfirmation
          ? {
              divisionHeadConfirmed: joiningConfirmation.divisionHeadConfirmed,
              hrbpConfirmed: joiningConfirmation.hrbpConfirmed,
            }
          : null,
        divisionHeadConfirmedAt: joiningConfirmation?.divisionHeadConfirmedAt ?? null,
        hrbpConfirmedAt: joiningConfirmation?.hrbpConfirmedAt ?? null,
        onBoardingReviewerConfirmed: candidate.onBoardingReviewerConfirmed,
        generalContractUploadedAt: generalContractCandidateDoc?.uploadedAt ?? null,
        generalContractApproved,
        generalContractApprovedAt:
          generalContractCandidateDoc?.approvedAt ?? generalContractEmployeeDoc?.approvedAt ?? null,
        inductionDate: candidate.inductionDate,
        inductionBooked: candidate.inductionBooked,
        inductionBookedDate: candidate.inductionBookedDate,
        inductionCompleted: candidate.inductionCompleted,
        policeClearanceUploaded: false,
        gramaSevakaUploaded: false,
        bankDetailsUploaded: false,
        epfEtfDocsUploaded: false,
        epfEtfRegistered: false,
      });

      const currentStage = timeline.stages.find((s) => s.status === "current");
      result.set(form.id, currentStage?.key ?? null);
    }

    return result;
  }
}
