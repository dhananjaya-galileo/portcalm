import { CandidateRepository } from "../repositories/candidate.repository";
import { candidateNotInReviewError } from "../../../utils/workflowErrors";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";


import { BaseService } from "../../../core/BaseService";
import { WorkflowRepository } from "../repositories/workflow.repository";
import { Role } from "../../../config/roles";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import {
  ApprovalAction,
  OnboardingStatus,
  Prisma,
  CandidateEventType,
  EventStatus,
} from "../../../../prisma/generated/prisma/client";
import { S3Service } from "../../../services/s3.service";
import { ENV } from "../../../config/env";
// import { CandidateCreationAuditService } from "../../audit/services/candidateCreationAudit.service";
import {
  BulkUpdateResult,
  SubDivisionBulkUpdateDto,
} from "../validators/subDivisionBulkUpdate.schema";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { DepartmentRepository } from "../repositories/department.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import * as fs from "fs";
import * as path from "path";
import { randomUUID } from "crypto";
import pLimit from "p-limit";
import { DocumentService } from "../../templateEngine/services/document.service";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { DepartmentService } from "./department.service";
import { CryptoService } from "../../../config/crypto";
import { PasswordResetTokenRepository } from "../../user/repositories/passwordResetToken.repository";
import {
  buildDateParts,
  formatSalary,
  formatShift,
  periodLabel,
  probationLabel,
  salaryInWords,
} from "../../../utils/date";
import { DivisionService } from "./division.service";
import { LeWorkOrderService } from "../../visa/services/leWorkorder.service";
import { CandidateService } from "./candidate.service";
import { AppNotificationService } from "./onboarding.notification.service";
import { UserSignService } from "../../user/services/userSign.service";
import { DieRequestService } from "../../visa/services/dieRequest.service";
import { PettyCashService } from "../../pettyCash/services/pettyCash.service";
import { HcuWorkOrderService } from "../../visa/services/hcuWorkorder.service";
import { capitalizeWords, splitAddress } from "../../../utils/stringFormat.util";
import { logAudit } from "../../audit/hooks/manualAuditHook";
import { DocumentSignatoryRuleRepository } from "../../documentSignatory/repository/documentSignatoryRule.repository";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
// import { GenerateOfferLetterDto } from "../../visa-reports/dtos/offerLetter.dto";

const MAX_BULK_SIGNATORY_DOCUMENTS = 50;

/**
 * Thrown when a signatory document is already signed. Bulk signing reports these as
 * "skipped" rather than "failed": after a timed-out request the server may already have
 * signed them, so a retry of the same selection is safe.
 */
class DocumentAlreadySignedError extends ErrorHandler {
  constructor(message: string) {
    super(message, 400);
  }
}

// Maps the acting user's Role to the exact `signatory` label stored on DocumentSignatoryRule
// (see client/src/components/modules/shared/DocumentSignatoryRulesPage.tsx SIGNATORY_OPTIONS).
const ROLE_SIGNATORY_LABEL: Record<string, string> = {
  SENIOR_MANAGER_HR: "Senior Manager HR",
  GM: "General Manager",
  GENERAL_HR_MANAGER: "General HR Manager",
  HR_MANAGER: "Manager HR",
  CEO: "CEO",
  COO: "COO",
};

/** Finds the active DocumentSignatoryRule whose salary band covers the given salary for this document type. */
function resolveSignatoryRule(
  rules: {
    id: string;
    documentName: string;
    fromSalary: unknown;
    toSalary: unknown;
    signatory: string;
    isActive: boolean;
  }[],
  documentType: string,
  salary: number,
) {
  return rules.find(
    (r) =>
      r.isActive &&
      r.documentName === documentType &&
      salary >= Number(r.fromSalary) &&
      (r.toSalary === null || salary <= Number(r.toSalary)),
  );
}

export interface SignatoryDocumentQuery {
  search?: string;
  documentType?: string;
  page?: number;
  limit?: number;
}

/**
 * Applies the search/document-type filters and page slicing shared by the pending and
 * approved signatory document lists. Runs in application code (not the DB) because the
 * source rows are already resolved in memory against the live DocumentSignatoryRule set.
 */
function filterAndPaginateSignatoryDocuments<
  T extends {
    fullName?: string;
    email?: string | null;
    nicOrPassport?: string | null;
    employeeId?: string | null;
    documentType: string;
  },
>(entries: T[], query: SignatoryDocumentQuery) {
  const { search, documentType } = query;
  const limit = Math.max(1, query.limit ?? 10);

  let filtered = entries;
  if (documentType && documentType !== "all") {
    filtered = filtered.filter((entry) => entry.documentType === documentType);
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter((entry) =>
      [entry.fullName, entry.email, entry.nicOrPassport, entry.employeeId]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q)),
    );
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, query.page ?? 1), totalPages);
  const data = filtered.slice((page - 1) * limit, page * limit);

  return { data, pagination: { page, limit, total, totalPages } };
}

export class SeniorManagerHrService extends BaseService {
  private candidateRepository = new CandidateRepository();
  private userSignService = new UserSignService();
  private divisionRepository = new DivisionsRepository();
  private workflowRepository = new WorkflowRepository();
  private s3Service = new S3Service();
  private userRepository = new UserRepository();
  private departmentService = new DepartmentService();
  private divisionService = new DivisionService();
  private leWorkOrderService = new LeWorkOrderService();
  private candidateService = new CandidateService();
  private appNotificationService = new AppNotificationService();
  private userRepo = new UserRepository();
  private documentSignatoryRuleRepo = new DocumentSignatoryRuleRepository();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();

  /**
   * Dashboard summary for Senior Manager HR (and optionally GM): counts + recent activity.
   */
  async getDashboardSummary(userId: string, role: string) {
    const relevantFormIds =
      await this.workflowRepository.getFormsAtOrPassedOrReturnedStepByRole(
        role,
      );

    const total = relevantFormIds.length;

    if (relevantFormIds.length === 0) {
      return {
        counts: {
          total: 0,
          pending: 0,
          approved: 0,
          reverted: 0,
        },
        recentActivity: [],
        lastUpdated: new Date().toISOString(),
      };
    }

    const [statusCounts, recentTransactions] = await Promise.all([
      this.workflowRepository.getFormCountsByStatus(relevantFormIds),
      this.workflowRepository.getRecentApprovalTransactions(
        relevantFormIds,
        10,
      ),
    ]);

    const pending = statusCounts.PENDING ?? 0;
    const approved = statusCounts.APPROVED ?? 0;
    const reverted = statusCounts.REJECTED ?? 0;

    type TxWithRelations = (typeof recentTransactions)[number] & {
      form?: { candidateName: string; status: string } | null;
      user?: { id: string; name: string; email: string } | null;
    };
    const recentActivity = (recentTransactions as TxWithRelations[]).map(
      (tx) => ({
        id: tx.id,
        candidateId: tx.formId,
        candidateName: tx.form?.candidateName ?? "",
        formStatus: tx.form?.status ?? null,
        action: tx.action,
        role: tx.role,
        actedBy: tx.user
          ? { id: tx.user.id, name: tx.user.name, email: tx.user.email }
          : null,
        actedAt: tx.actedAt,
        comment: tx.comment ?? undefined,
      }),
    );

    return {
      counts: {
        total,
        pending,
        approved,
        reverted,
      },
      recentActivity,
      lastUpdated: new Date().toISOString(),
    };
  }

  async getAllCandidateForSeniorManagerHr(
    userId: string,
    role: string,
    status?: ApprovalAction,
  ) {
    // Get form IDs that are at, have passed, or been returned at the Senior Manager HR step
    // This dynamically finds the step order based on the workflow
    const relevantFormIds =
      await this.workflowRepository.getFormsAtOrPassedOrReturnedStepByRole(
        role,
        // "LOCAL", // or make this dynamic too
      );

    if (relevantFormIds.length === 0) {
      return [];
    }

    // Get candidate details
    const candidates =
      await this.candidateRepository.getAllCandidatesByIds(relevantFormIds);

    if (status) {
      let filteredCandidates;

      if (status === "PENDING") {
        // For PENDING, we need to get the step order for each form's workflow
        const formsWithSteps = await this.workflowRepository.getFormsAtRoleStep(
          role,
          // "LOCAL",
        );

        // Group by step order and verify
        const verificationPromises = [];
        const stepOrderGroups = new Map<number, string[]>();

        for (const form of formsWithSteps) {
          if (relevantFormIds.includes(form.formId)) {
            if (!stepOrderGroups.has(form.stepOrder)) {
              stepOrderGroups.set(form.stepOrder, []);
            }
            stepOrderGroups.get(form.stepOrder)!.push(form.formId);
          }
        }

        // Verify for each step order group
        for (const [stepOrder, formIds] of stepOrderGroups) {
          verificationPromises.push(
            this.workflowRepository.verifyAndGetMatchingFormsByCurrentStep({
              formIds,
              currentStepOrder: stepOrder,
            }),
          );
        }

        const results = await Promise.all(verificationPromises);
        filteredCandidates = results.flat();
      } else {
        // For APPROVED/REJECTED, we can still use the existing method
        filteredCandidates =
          await this.workflowRepository.getLastApprovalTransactionPerForm(
            relevantFormIds,
            role,
            status,
          );
      }

      const formIdSet = new Set(filteredCandidates.map((fc) => fc.formId));

      const matchedCandidates = candidates.filter((candidate) =>
        formIdSet.has(candidate.id),
      );

      // Fetch onboarding forms to attach status
      const [localForms, expatForms] = await Promise.all([
        this.workflowRepository.getFormsByCandidateType("LOCAL"),
        this.workflowRepository.getFormsByCandidateType("EXPAT"),
      ]);
      const onboardingForms = [...localForms, ...expatForms];

      return matchedCandidates.map((candidate) => {
        const form = onboardingForms.find((f) => f.id === candidate.id);
        return form ? { ...candidate, status: form.status } : candidate;
      });
    }

    // Get onboarding forms for status mapping (both LOCAL and EXPAT so expat candidates get status)
    const [localForms, expatForms] = await Promise.all([
      this.workflowRepository.getFormsByCandidateType("LOCAL"),
      this.workflowRepository.getFormsByCandidateType("EXPAT"),
    ]);
    const onboardingForms = [...localForms, ...expatForms];

    // Merge the data with approval flow information
    return candidates.map((candidate) => {
      const form = onboardingForms.find((f) => f.id === candidate.id);

      if (!form) {
        return {
          ...candidate,
          timeline: [],
          currentStep: null,
        };
      }

      return {
        ...candidate,
        status: form.status,
      };
    });
  }

  /**
   * Candidates with an unapproved document whose type is configured in
   * DocumentSignatoryRule and whose salary-based rule resolves to the acting user's role.
   * The document types to check and who signs each are both sourced live from
   * DocumentSignatoryRule (admin-configured) — nothing is hardcoded here, so adding a new
   * rule for a new document type surfaces it on the right dashboard with no code change.
   * "Pending" is CandidateDocument.isApproved === false; this is independent of onboarding
   * workflow step/status.
   */
  async getPendingSignatoryDocuments(role: string, query: SignatoryDocumentQuery = {}) {
    const emptyResult = {
      data: [] as unknown[],
      pagination: { page: 1, limit: query.limit ?? 10, total: 0, totalPages: 1 },
      documentTypes: [] as string[],
    };
    const signatoryLabel = ROLE_SIGNATORY_LABEL[role];
    if (!signatoryLabel) return emptyResult;

    const rules = await this.documentSignatoryRuleRepo.findAll();
    const documentTypes = Array.from(new Set(rules.map((r) => r.documentName)));
    if (documentTypes.length === 0) return emptyResult;

    // General Employment Contract and Allowance Entitlement are uploaded post-onboarding,
    // onto EmployeeDocument — every other signatory document type (e.g. Offer Letter Local)
    // still lives on CandidateDocument.
    const employeeDocumentTypes = documentTypes.filter(
      (type) =>
        type === DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT ||
        type === DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT ||
        type === DOCUMENT_TYPES.TERMINATION_LETTER ||
        type === DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED,
    );
    const candidateDocumentTypes = documentTypes.filter(
      (type) =>
        type !== DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT &&
        type !== DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT &&
        type !== DOCUMENT_TYPES.TERMINATION_LETTER &&
        type !== DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED,
    );

    // Offer Letter (Local) should only surface once the candidate's onboarding has
    // actually reached the Senior Manager HR workflow step — the salary-band rule can
    // resolve to a later signatory (e.g. General HR Manager) while the candidate hasn't
    // gotten that far yet, which would otherwise show the row too early.
    const [candidates, employees, formIdsAtSeniorManagerHrStep] = await Promise.all([
      this.candidateRepository.getCandidatesWithPendingDocumentsByType(candidateDocumentTypes),
      this.employeeMasterDataRepository.getEmployeesWithPendingDocumentsByType(
        employeeDocumentTypes,
      ),
      candidateDocumentTypes.includes(DOCUMENT_TYPES.OFFER_LETTER_LOCAL)
        ? this.workflowRepository.getFormIdsCurrentlyAtRoleStep(Role.SENIOR_MANAGER_HR, "LOCAL")
        : Promise.resolve(new Set<string>()),
    ]);

    const resolveEntries = (records: any[]) =>
      records.flatMap((record: any) => {
        const salary = Number(record.basicSalary) || 0;
        const { documents, ...recordWithoutDocuments } = record;

        return (documents ?? [])
          .filter((doc: any) => !doc.isApproved)
          .filter(
            (doc: any) =>
              doc.documentType !== DOCUMENT_TYPES.OFFER_LETTER_LOCAL ||
              formIdsAtSeniorManagerHrStep.has(record.id),
          )
          .map((doc: any) => {
            const matchedRule = resolveSignatoryRule(rules, doc.documentType, salary);
            return {
              ...recordWithoutDocuments,
              documentType: doc.documentType,
              fileKey: doc.fileKey ?? null,
              resolvedSignatory: matchedRule?.signatory ?? null,
              matchedRuleId: matchedRule?.id ?? null,
            };
          })
          .filter((doc: any) => doc.resolvedSignatory === signatoryLabel);
      });

    const allEntries = [...resolveEntries(candidates), ...resolveEntries(employees)];
    const availableDocumentTypes = Array.from(
      new Set(allEntries.map((entry: any) => entry.documentType)),
    );
    return {
      ...filterAndPaginateSignatoryDocuments(allEntries, query),
      documentTypes: availableDocumentTypes,
    };
  }

  /**
   * Documents this role has already signed off on. Unlike the pending list (which resolves
   * the *expected* signatory from DocumentSignatoryRule), "approved" is decided by ground
   * truth: CandidateDocument.approvedBy stores the id of the user who actually signed it, so
   * we look up that user's current role and only include documents where it matches the
   * acting user's role — not by re-resolving the rule, which may have changed since signing.
   */
  async getApprovedSignatoryDocuments(role: string, query: SignatoryDocumentQuery = {}) {
    const emptyResult = {
      data: [] as unknown[],
      pagination: { page: 1, limit: query.limit ?? 10, total: 0, totalPages: 1 },
      documentTypes: [] as string[],
    };
    const signatoryLabel = ROLE_SIGNATORY_LABEL[role];
    if (!signatoryLabel) return emptyResult;

    const rules = await this.documentSignatoryRuleRepo.findAll();
    const documentTypes = Array.from(new Set(rules.map((r) => r.documentName)));
    if (documentTypes.length === 0) return emptyResult;

    // General Employment Contract and Allowance Entitlement are uploaded post-onboarding,
    // onto EmployeeDocument — every other signatory document type (e.g. Offer Letter Local)
    // still lives on CandidateDocument.
    const employeeDocumentTypes = documentTypes.filter(
      (type) =>
        type === DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT ||
        type === DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT ||
        type === DOCUMENT_TYPES.TERMINATION_LETTER ||
        type === DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED,
    );
    const candidateDocumentTypes = documentTypes.filter(
      (type) =>
        type !== DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT &&
        type !== DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT &&
        type !== DOCUMENT_TYPES.TERMINATION_LETTER &&
        type !== DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED,
    );

    const [candidates, employees] = await Promise.all([
      this.candidateRepository.getCandidatesWithApprovedDocumentsByType(candidateDocumentTypes),
      this.employeeMasterDataRepository.getEmployeesWithApprovedDocumentsByType(
        employeeDocumentTypes,
      ),
    ]);

    const records = [...candidates, ...employees];

    const approverIds = Array.from(
      new Set(
        records.flatMap((r: any) =>
          (r.documents ?? []).map((d: any) => d.approvedBy).filter(Boolean),
        ),
      ),
    ) as string[];
    if (approverIds.length === 0) return emptyResult;

    const approvers = await this.userRepo.findRolesByIds(approverIds);
    const approverRoleById = new Map(approvers.map((u) => [u.id, u.role]));

    const allEntries = records.flatMap((record: any) => {
      const salary = Number(record.basicSalary) || 0;
      const { documents, ...recordWithoutDocuments } = record;

      return (documents ?? [])
        .filter(
          (doc: any) => doc.isApproved && approverRoleById.get(doc.approvedBy) === role,
        )
        .map((doc: any) => {
          const matchedRule = resolveSignatoryRule(rules, doc.documentType, salary);
          return {
            ...recordWithoutDocuments,
            documentType: doc.documentType,
            fileKey: doc.fileKey ?? null,
            // Ground truth is the actual approver's role (signatoryLabel), not the
            // re-resolved rule — the rule may have changed since this doc was signed.
            resolvedSignatory: signatoryLabel,
            matchedRuleId: matchedRule?.id ?? null,
            approvedAt: doc.approvedAt ?? null,
          };
        });
    });

    const availableDocumentTypes = Array.from(
      new Set(allEntries.map((entry: any) => entry.documentType)),
    );
    return {
      ...filterAndPaginateSignatoryDocuments(allEntries, query),
      documentTypes: availableDocumentTypes,
    };
  }

  /**
   * Signs and approves a local candidate's Offer Letter on behalf of the acting user,
   * who must be the signatory the DocumentSignatoryRule resolves to for that candidate's
   * basic salary (re-verified here, not trusted from the client). Fills the "%sign"
   * placeholder in the offer letter DOCX with the signer's name/title and, if provided,
   * their signature image — falling back to the signature saved on their profile.
   * Candidate-facing placeholders (name, dates, candidate signature) are left intact
   * for the acceptance step. Marks the CandidateDocument row isApproved: true, which
   * unblocks the Senior Manager HR workflow approval step (see _processCandidateApproval).
   */
  async signAndApproveOfferLetter(
    candidateId: string,
    approvedBy: { id: string; role: string; email: string; name: string },
    signedFile?: Express.Multer.File,
    existingSignatureTempPath?: string,
  ) {
    const signatoryLabel = ROLE_SIGNATORY_LABEL[approvedBy.role];
    if (!signatoryLabel) {
      throw new ErrorHandler("Your role is not authorized to sign offer letters", 403);
    }

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);
    if ((candidate as any).isExpat) {
      throw new ErrorHandler(
        "Sign and approve is only available for local candidate offer letters",
        400,
      );
    }

    const documentType = DOCUMENT_TYPES.OFFER_LETTER_LOCAL;
    const salary = Number((candidate as any).basicSalary) || 0;

    const rules = await this.documentSignatoryRuleRepo.findAll();
    const matchedRule = resolveSignatoryRule(rules, documentType, salary);

    if (!matchedRule || matchedRule.signatory !== signatoryLabel) {
      throw new ErrorHandler(
        "You are not the designated signatory for this offer letter",
        403,
      );
    }

    const offerLetterDoc =
      await this.candidateRepository.findDocumentByDocTypeAndCandidateId(
        documentType,
        candidateId,
      );
    if (!offerLetterDoc) {
      throw new ErrorHandler("Offer letter has not been generated yet", 400);
    }
    if (offerLetterDoc.isApproved) {
      throw new DocumentAlreadySignedError("Offer letter has already been signed and approved");
    }

    let signatureTempPath: string | undefined = existingSignatureTempPath;
    let tempDocxPath: string | undefined;

    const cleanup = () => {
      if (!existingSignatureTempPath && signatureTempPath && fs.existsSync(signatureTempPath))
        fs.unlinkSync(signatureTempPath);
      if (tempDocxPath && fs.existsSync(tempDocxPath)) fs.unlinkSync(tempDocxPath);
    };

    try {
      if (!signatureTempPath) {
        if (signedFile) {
          const fileBuffer = await fs.promises.readFile(signedFile.path);
          signatureTempPath = path.resolve(
            __dirname,
            `temp_doc_signatory_sign_${randomUUID()}.png`,
          );
          fs.writeFileSync(signatureTempPath, fileBuffer);
        } else {
          const profileSignBuffer = await this.userSignService.getUserSignBuffer(
            approvedBy.id,
          );
          if (profileSignBuffer) {
            signatureTempPath = path.resolve(
              __dirname,
              `temp_doc_signatory_sign_${randomUUID()}.png`,
            );
            fs.writeFileSync(signatureTempPath, profileSignBuffer);
          } else {
            throw new ErrorHandler(
              "Please attach a signature, or upload one to your profile first.",
              400,
            );
          }
        }
      }

      const { buffer: offerLetterDocxBuffer } = await this.s3Service.getFileByKey(
        offerLetterDoc.fileKey,
      );

      tempDocxPath = path.resolve(__dirname, `temp_offer_letter_${randomUUID()}.docx`);
      fs.writeFileSync(tempDocxPath, offerLetterDocxBuffer);

      const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(
        approvedBy.id,
      );

      const signedDocxBuffer = DocumentService.generateDocxWithSignature(
        tempDocxPath,
        {
          sign_name: approvedBy.name,
          sign_deg: approverRoleDisplayName,
          "%sign": "<%%sign%>",
          candidate_name: "<%candidate_name%>",
          commencement_date: "<%commencement_date%>",
          acceptance_date: "<%acceptance_date%>",
          candidate_signature: "<%%candidate_signature%>",
        },
        signatureTempPath ? { sign: signatureTempPath } : undefined,
      );

      await this.s3Service.uploadFile({
        key: offerLetterDoc.fileKey,
        body: signedDocxBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      await this.candidateRepository.addCandidateDocument(candidateId, {
        documentType,
        fileName: documentType,
        fileKey: offerLetterDoc.fileKey,
        fileSize: signedDocxBuffer.length,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        isApproved: true,
        approvedBy: approvedBy.id,
      });

      return { candidateId, documentType, signedBy: approvedBy.name };
    } finally {
      cleanup();
    }
  }

  /**
   * Signs and approves an employee's General Employment Contract on behalf of the acting
   * user, who must be the signatory the DocumentSignatoryRule resolves to for that
   * employee's basic salary (re-verified here, not trusted from the client). Fills the
   * "%sign" placeholder in the contract DOCX with the signer's name/title and, if provided,
   * their signature image — falling back to the signature saved on their profile.
   * Mirrors signAndApproveOfferLetter, but the General Employment Contract has no
   * candidate-facing placeholders left to preserve (see Local_General_Contract.docx),
   * so it is fully finalized once signed. Marks the EmployeeDocument row isApproved: true.
   */
  async signAndApproveGeneralContract(
    employeeId: string,
    approvedBy: { id: string; role: string; email: string; name: string },
    signedFile?: Express.Multer.File,
    existingSignatureTempPath?: string,
  ) {
    const signatoryLabel = ROLE_SIGNATORY_LABEL[approvedBy.role];
    if (!signatoryLabel) {
      throw new ErrorHandler("Your role is not authorized to sign this contract", 403);
    }

    const employee = await this.employeeMasterDataRepository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const documentType = DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT;
    const salary = Number((employee as any).basicSalary) || 0;

    const rules = await this.documentSignatoryRuleRepo.findAll();
    const matchedRule = resolveSignatoryRule(rules, documentType, salary);

    if (!matchedRule || matchedRule.signatory !== signatoryLabel) {
      throw new ErrorHandler(
        "You are not the designated signatory for this contract",
        403,
      );
    }

    const contractDoc =
      await this.employeeMasterDataRepository.findDocumentByDocTypeAndEmployeeId(
        documentType,
        employeeId,
      );
    if (!contractDoc) {
      throw new ErrorHandler("General Employment Contract has not been generated yet", 400);
    }
    if (contractDoc.isApproved) {
      throw new DocumentAlreadySignedError("General Employment Contract has already been signed and approved");
    }

    let signatureTempPath: string | undefined = existingSignatureTempPath;
    let tempDocxPath: string | undefined;

    const cleanup = () => {
      if (!existingSignatureTempPath && signatureTempPath && fs.existsSync(signatureTempPath))
        fs.unlinkSync(signatureTempPath);
      if (tempDocxPath && fs.existsSync(tempDocxPath)) fs.unlinkSync(tempDocxPath);
    };

    try {
      if (!signatureTempPath) {
        if (signedFile) {
          const fileBuffer = await fs.promises.readFile(signedFile.path);
          signatureTempPath = path.resolve(
            __dirname,
            `temp_doc_signatory_sign_${randomUUID()}.png`,
          );
          fs.writeFileSync(signatureTempPath, fileBuffer);
        } else {
          const profileSignBuffer = await this.userSignService.getUserSignBuffer(
            approvedBy.id,
          );
          if (profileSignBuffer) {
            signatureTempPath = path.resolve(
              __dirname,
              `temp_doc_signatory_sign_${randomUUID()}.png`,
            );
            fs.writeFileSync(signatureTempPath, profileSignBuffer);
          } else {
            throw new ErrorHandler(
              "Please attach a signature, or upload one to your profile first.",
              400,
            );
          }
        }
      }

      const { buffer: contractDocxBuffer } = await this.s3Service.getFileByKey(
        contractDoc.fileKey,
      );

      tempDocxPath = path.resolve(__dirname, `temp_general_contract_${randomUUID()}.docx`);
      fs.writeFileSync(tempDocxPath, contractDocxBuffer);

      const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(
        approvedBy.id,
      );

      const signedDocxBuffer = DocumentService.generateDocxWithSignature(
        tempDocxPath,
        {
          sign_name: approvedBy.name,
          sign_deg: approverRoleDisplayName,
          "%sign": "<%%sign%>",
        },
        signatureTempPath ? { sign: signatureTempPath } : undefined,
      );

      await this.s3Service.uploadFile({
        key: contractDoc.fileKey,
        body: signedDocxBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      await this.employeeMasterDataRepository.addEmployeeDocument(employeeId, {
        documentType,
        fileName: documentType,
        fileKey: contractDoc.fileKey,
        fileSize: signedDocxBuffer.length,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        isApproved: true,
        approvedBy: approvedBy.id,
      });

      return { employeeId, documentType, signedBy: approvedBy.name };
    } finally {
      cleanup();
    }
  }

  async signAndApproveAllowanceLetter(
    employeeId: string,
    approvedBy: { id: string; role: string; email: string; name: string },
    signedFile?: Express.Multer.File,
    existingSignatureTempPath?: string,
  ) {
    const signatoryLabel = ROLE_SIGNATORY_LABEL[approvedBy.role];
    if (!signatoryLabel) {
      throw new ErrorHandler("Your role is not authorized to sign this letter", 403);
    }

    const employee = await this.employeeMasterDataRepository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const documentType = DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT;

    const basicSalary = Number((employee as any).basicSalary) || 0;
    const allowances = await prisma.employeeAllowance.findMany({
      where: { employeeId },
    });
    const totalAllowance = allowances.reduce(
      (sum, a) => sum + (Number((a as any).amount) || 0),
      0,
    );
    const combinedTotal = basicSalary + totalAllowance;

    const rules = await this.documentSignatoryRuleRepo.findAll();
    const matchedRule = resolveSignatoryRule(rules, documentType, combinedTotal);

    if (!matchedRule || matchedRule.signatory !== signatoryLabel) {
      throw new ErrorHandler("You are not the designated signatory for this letter", 403);
    }

    const letterDoc =
      await this.employeeMasterDataRepository.findDocumentByDocTypeAndEmployeeId(
        documentType,
        employeeId,
      );
    if (!letterDoc) {
      throw new ErrorHandler("Allowance letter has not been generated yet", 400);
    }
    if (letterDoc.isApproved) {
      throw new DocumentAlreadySignedError("Allowance letter has already been signed and approved");
    }

    let signatureTempPath: string | undefined = existingSignatureTempPath;
    let tempDocxPath: string | undefined;

    const cleanup = () => {
      if (!existingSignatureTempPath && signatureTempPath && fs.existsSync(signatureTempPath))
        fs.unlinkSync(signatureTempPath);
      if (tempDocxPath && fs.existsSync(tempDocxPath)) fs.unlinkSync(tempDocxPath);
    };

    try {
      if (!signatureTempPath) {
        if (signedFile) {
          const fileBuffer = await fs.promises.readFile(signedFile.path);
          signatureTempPath = path.resolve(
            __dirname,
            `temp_doc_signatory_sign_${randomUUID()}.png`,
          );
          fs.writeFileSync(signatureTempPath, fileBuffer);
        } else {
          const profileSignBuffer = await this.userSignService.getUserSignBuffer(
            approvedBy.id,
          );
          if (profileSignBuffer) {
            signatureTempPath = path.resolve(
              __dirname,
              `temp_doc_signatory_sign_${randomUUID()}.png`,
            );
            fs.writeFileSync(signatureTempPath, profileSignBuffer);
          } else {
            throw new ErrorHandler(
              "Please attach a signature, or upload one to your profile first.",
              400,
            );
          }
        }
      }

      const { buffer: letterDocxBuffer } = await this.s3Service.getFileByKey(
        letterDoc.fileKey,
      );

      tempDocxPath = path.resolve(__dirname, `temp_allowance_letter_${randomUUID()}.docx`);
      fs.writeFileSync(tempDocxPath, letterDocxBuffer);

      const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(
        approvedBy.id,
      );

      const signedDocxBuffer = DocumentService.generateDocxWithSignature(
        tempDocxPath,
        {
          // The Allowance letter template uses sign_name, signature_role and the approver_sign image
          sign_name: approvedBy.name,
          signature_role: approverRoleDisplayName,
          sign_deg: approverRoleDisplayName,
        },
        signatureTempPath ? { approver_sign: signatureTempPath } : undefined,
      );

      await this.s3Service.uploadFile({
        key: letterDoc.fileKey,
        body: signedDocxBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      await this.employeeMasterDataRepository.addEmployeeDocument(employeeId, {
        documentType,
        fileName: documentType,
        fileKey: letterDoc.fileKey,
        fileSize: signedDocxBuffer.length,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        isApproved: true,
        approvedBy: approvedBy.id,
      });

      if ((employee as any).email) {
        await emailQueueService.queueAllowanceLetter({
          email: (employee as any).email,
          employeeName: (employee as any).fullName,
          attachmentBuffer: signedDocxBuffer.toString("base64"),
          attachmentFilename: `Allowance_Letter_${(employee as any).fullName}.docx`,
          attachmentMimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });
      }

      return { employeeId, documentType, signedBy: approvedBy.name };
    } finally {
      cleanup();
    }
  }

  async signAndApproveTerminationLetter(
    employeeId: string,
    approvedBy: { id: string; role: string; email: string; name: string },
    signedFile?: Express.Multer.File,
    existingSignatureTempPath?: string,
    documentType: string = DOCUMENT_TYPES.TERMINATION_LETTER,
  ) {
    const signatoryLabel = ROLE_SIGNATORY_LABEL[approvedBy.role];
    if (!signatoryLabel) {
      throw new ErrorHandler("Your role is not authorized to sign this letter", 403);
    }

    const employee = await this.employeeMasterDataRepository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const salary = Number((employee as any).basicSalary) || 0;

    const rules = await this.documentSignatoryRuleRepo.findAll();
    const matchedRule = resolveSignatoryRule(rules, documentType, salary);

    if (!matchedRule || matchedRule.signatory !== signatoryLabel) {
      throw new ErrorHandler(
        "You are not the designated signatory for this termination letter",
        403,
      );
    }

    const letterDoc =
      await this.employeeMasterDataRepository.findDocumentByDocTypeAndEmployeeId(
        documentType,
        employeeId,
      );
    if (!letterDoc) {
      throw new ErrorHandler("Termination letter has not been generated yet", 400);
    }
    if (letterDoc.isApproved) {
      throw new DocumentAlreadySignedError("Termination letter has already been signed and approved");
    }

    let signatureTempPath: string | undefined = existingSignatureTempPath;
    let tempDocxPath: string | undefined;

    const cleanup = () => {
      if (!existingSignatureTempPath && signatureTempPath && fs.existsSync(signatureTempPath))
        fs.unlinkSync(signatureTempPath);
      if (tempDocxPath && fs.existsSync(tempDocxPath)) fs.unlinkSync(tempDocxPath);
    };

    try {
      if (!signatureTempPath) {
        if (signedFile) {
          const fileBuffer = await fs.promises.readFile(signedFile.path);
          signatureTempPath = path.resolve(
            __dirname,
            `temp_doc_signatory_sign_${randomUUID()}.png`,
          );
          fs.writeFileSync(signatureTempPath, fileBuffer);
        } else {
          const profileSignBuffer = await this.userSignService.getUserSignBuffer(
            approvedBy.id,
          );
          if (profileSignBuffer) {
            signatureTempPath = path.resolve(
              __dirname,
              `temp_doc_signatory_sign_${randomUUID()}.png`,
            );
            fs.writeFileSync(signatureTempPath, profileSignBuffer);
          } else {
            throw new ErrorHandler(
              "Please attach a signature, or upload one to your profile first.",
              400,
            );
          }
        }
      }

      const { buffer: letterDocxBuffer } = await this.s3Service.getFileByKey(
        letterDoc.fileKey,
      );

      tempDocxPath = path.resolve(__dirname, `temp_termination_letter_${randomUUID()}.docx`);
      fs.writeFileSync(tempDocxPath, letterDocxBuffer);

      const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(
        approvedBy.id,
      );

      const signedDocxBuffer = DocumentService.generateDocxWithSignature(
        tempDocxPath,
        {
          sign_name: approvedBy.name,
          sign_deg: approverRoleDisplayName,
          "%sign": "<%%sign%>",
          "%ceo_sign": "<%%ceo_sign%>",
        },
        signatureTempPath
          ? { sign: signatureTempPath, ceo_sign: signatureTempPath }
          : undefined,
      );

      await this.s3Service.uploadFile({
        key: letterDoc.fileKey,
        body: signedDocxBuffer,
        contentType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      await this.employeeMasterDataRepository.addEmployeeDocument(employeeId, {
        documentType,
        fileName: documentType,
        fileKey: letterDoc.fileKey,
        fileSize: signedDocxBuffer.length,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        isApproved: true,
        approvedBy: approvedBy.id,
      });

      await prisma.confirmationChangeLog.updateMany({
        where: {
          employeeId,
          documentType,
          documentFileKey: letterDoc.fileKey,
        },
        data: {
          signedDocumentFileKey: letterDoc.fileKey,
          approvedBySeniorManagerId: approvedBy.id,
          approvedBySeniorManagerAt: new Date(),
        },
      });

      return { employeeId, documentType, signedBy: approvedBy.name };
    } finally {
      cleanup();
    }
  }

  /**
   * Bulk signs and approves multiple pending signatory documents.
   */
  async bulkSignAndApproveSignatoryDocuments(
    items: { id: string; documentType: string }[],
    approvedBy: { id: string; role: string; email: string; name: string },
    signedFile?: Express.Multer.File,
  ) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new ErrorHandler("No documents provided for signing", 400);
    }
    if (items.length > MAX_BULK_SIGNATORY_DOCUMENTS) {
      throw new ErrorHandler(
        `You can sign and approve up to ${MAX_BULK_SIGNATORY_DOCUMENTS} documents at a time`,
        400,
      );
    }

    const signatoryLabel = ROLE_SIGNATORY_LABEL[approvedBy.role];
    if (!signatoryLabel) {
      throw new ErrorHandler("Your role is not authorized to sign documents", 403);
    }

    let signatureTempPath: string | undefined;
    const cleanupSignature = () => {
      if (signatureTempPath && fs.existsSync(signatureTempPath)) {
        try {
          fs.unlinkSync(signatureTempPath);
        } catch { }
      }
    };

    try {
      if (signedFile) {
        const fileBuffer = await fs.promises.readFile(signedFile.path);
        signatureTempPath = path.resolve(
          __dirname,
          `temp_bulk_doc_sign_${randomUUID()}.png`,
        );
        fs.writeFileSync(signatureTempPath, fileBuffer);
      } else {
        const profileSignBuffer = await this.userSignService.getUserSignBuffer(
          approvedBy.id,
        );
        if (profileSignBuffer) {
          signatureTempPath = path.resolve(
            __dirname,
            `temp_bulk_doc_sign_${randomUUID()}.png`,
          );
          fs.writeFileSync(signatureTempPath, profileSignBuffer);
        } else {
          throw new ErrorHandler(
            "Please attach a signature, or upload one to your profile first.",
            400,
          );
        }
      }

      const results: {
        id: string;
        documentType: string;
        success: boolean;
        skipped?: boolean;
        error?: string;
      }[] = [];

      for (const item of items) {
        try {
          if (item.documentType === DOCUMENT_TYPES.OFFER_LETTER_LOCAL) {
            await this.signAndApproveOfferLetter(
              item.id,
              approvedBy,
              undefined,
              signatureTempPath,
            );
          } else if (
            item.documentType === DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT
          ) {
            await this.signAndApproveGeneralContract(
              item.id,
              approvedBy,
              undefined,
              signatureTempPath,
            );
          } else if (
            item.documentType === DOCUMENT_TYPES.CONFIRM_ALLOWANCE_ENTITLEMENT
          ) {
            await this.signAndApproveAllowanceLetter(
              item.id,
              approvedBy,
              undefined,
              signatureTempPath,
            );
          } else if (
            item.documentType === DOCUMENT_TYPES.TERMINATION_LETTER ||
            item.documentType === DOCUMENT_TYPES.TERMINATION_LETTER_DETAILED
          ) {
            await this.signAndApproveTerminationLetter(
              item.id,
              approvedBy,
              undefined,
              signatureTempPath,
              item.documentType,
            );
          } else {
            throw new ErrorHandler(`Unsupported document type: ${item.documentType}`, 400);
          }
          results.push({ id: item.id, documentType: item.documentType, success: true });
        } catch (err: any) {
          if (err instanceof DocumentAlreadySignedError) {
            results.push({
              id: item.id,
              documentType: item.documentType,
              success: false,
              skipped: true,
              error: err.message,
            });
            continue;
          }
          if (!(err instanceof ErrorHandler)) {
            console.error(`Bulk sign failed for ${item.documentType} ${item.id}:`, err);
          }
          results.push({
            id: item.id,
            documentType: item.documentType,
            success: false,
            error:
              err instanceof ErrorHandler
                ? err.message
                : "Failed to sign document",
          });
        }
      }

      const succeeded = results.filter((r) => r.success).length;
      const skipped = results.filter((r) => r.skipped).length;
      const failed = results.filter((r) => !r.success && !r.skipped).length;

      return {
        total: items.length,
        succeeded,
        skipped,
        failed,
        results,
      };
    } finally {
      cleanupSignature();
    }
  }

  async getAllDivisions(userId: string) {
    const divisions = await this.divisionRepository.getAllDivisions();
    return divisions;
  }

  async getSubDivisionsByDivision(productCode: string) {
    return this.divisionRepository.getSubDivisionsByDivisionProductCode(productCode);
  }

  async bulkUpdateSubDivisions(
    userId: string,
    dto: SubDivisionBulkUpdateDto,
  ): Promise<BulkUpdateResult> {
    const { subdivisions } = dto;

    console.log("subdivisions", subdivisions);

    const result: BulkUpdateResult = {
      success: true,
      totalRequested: subdivisions.length,
      totalUpdated: 0,
      updated: [],
      failed: [],
    };

    // Extract all subdivision IDs
    const subDivisionIds = subdivisions.map((u) => u.id);

    // Validate subdivisions exist
    const existingSubDivisions =
      await this.divisionRepository.getSubDivisionsByIds(subDivisionIds);

    const existingIdsMap = new Map(
      existingSubDivisions.map((sd) => [sd.id, sd]),
    );

    // Collect all user IDs to validate
    const allUserIds: string[] = [];
    subdivisions.forEach((update) => {
      if (update.hrbpId) allUserIds.push(update.hrbpId);
      update.hrbpIds?.forEach((id) => allUserIds.push(id));
      if (update.hrbpHeadId) allUserIds.push(update.hrbpHeadId);
      if (update.clientServiceHeadId)
        allUserIds.push(update.clientServiceHeadId);
      if (update.clientServiceTeamId)
        allUserIds.push(update.clientServiceTeamId);
      update.clientServiceTeamIds?.forEach((id) => allUserIds.push(id));
      if (update.divisionErId) allUserIds.push(update.divisionErId);
      if (update.divisionHeadId) allUserIds.push(update.divisionHeadId);
    });

    // Validate all user IDs exist
    const uniqueUserIds = [...new Set(allUserIds)];
    const validUserIds =
      uniqueUserIds.length > 0
        ? await this.divisionRepository.validateUserIds(uniqueUserIds)
        : [];
    const validUserIdSet = new Set(validUserIds);

    // Separate valid and invalid updates
    const validUpdates: Array<{
      id: string;
      lobCode: string;
      hrbpId?: string | null;
      hrbpIds?: string[] | null;
      hrbpHeadId?: string | null;
      clientServiceHeadId?: string | null;
      clientServiceTeamId?: string | null;
      clientServiceTeamIds?: string[] | null;
      divisionErId?: string | null;
      divisionHeadId?: string | null;
      shiftTime?: string[];
    }> = [];

    for (const update of subdivisions) {
      const existing = existingIdsMap.get(update.id);

      // Check if subdivision exists
      if (!existing) {
        result.failed.push({
          id: update.id,
          lobCode: update.lobCode,
          reason: "Subdivision not found",
        });
        continue;
      }

      // Validate user IDs if provided
      const invalidUsers: string[] = [];
      if (update.hrbpId && !validUserIdSet.has(update.hrbpId)) {
        invalidUsers.push(`HRBP (${update.hrbpId})`);
      }
      update.hrbpIds
        ?.filter((id) => !validUserIdSet.has(id))
        .forEach((id) => invalidUsers.push(`HRBP (${id})`));
      if (update.hrbpHeadId && !validUserIdSet.has(update.hrbpHeadId)) {
        invalidUsers.push(`HRBP Head (${update.hrbpHeadId})`);
      }
      if (
        update.clientServiceHeadId &&
        !validUserIdSet.has(update.clientServiceHeadId)
      ) {
        invalidUsers.push(`Client Service Head (${update.clientServiceHeadId})`);
      }
      if (
        update.clientServiceTeamId &&
        !validUserIdSet.has(update.clientServiceTeamId)
      ) {
        invalidUsers.push(`Client Service Team (${update.clientServiceTeamId})`);
      }
      update.clientServiceTeamIds
        ?.filter((id) => !validUserIdSet.has(id))
        .forEach((id) => invalidUsers.push(`Client Service Team (${id})`));
      if (update.divisionErId && !validUserIdSet.has(update.divisionErId)) {
        invalidUsers.push(`Division ER (${update.divisionErId})`);
      }
      if (update.divisionHeadId && !validUserIdSet.has(update.divisionHeadId)) {
        invalidUsers.push(`Division Head (${update.divisionHeadId})`);
      }

      if (invalidUsers.length > 0) {
        result.failed.push({
          id: update.id,
          lobCode: existing.lobCode,
          reason: `Invalid user IDs: ${invalidUsers.join(", ")}`,
        });
        continue;
      }

      // With a full HRBP list, the first one is the primary HRBP (hrbpId),
      // which existing jobs and notifications still read.
      const hrbpIds =
        update.hrbpIds === undefined ? undefined : [...new Set(update.hrbpIds ?? [])];

      validUpdates.push({
        id: update.id,
        lobCode: existing.lobCode ?? update.lobCode ?? "",
        hrbpId: hrbpIds === undefined ? update.hrbpId : (hrbpIds[0] ?? null),
        hrbpIds,
        hrbpHeadId: update.hrbpHeadId,
        clientServiceHeadId: update.clientServiceHeadId,
        clientServiceTeamId: update.clientServiceTeamId,
        clientServiceTeamIds: update.clientServiceTeamIds,
        divisionErId: update.divisionErId,
        divisionHeadId: update.divisionHeadId,
        shiftTime: update.shiftTime,
      });
    }

    // Enforce unique Division Head / Division ER: each person can only be assigned to one sub-division
    const divisionHeadCount = new Map<string, number>();
    const divisionErCount = new Map<string, number>();
    validUpdates.forEach((u) => {
      if (u.divisionHeadId) {
        divisionHeadCount.set(
          u.divisionHeadId,
          (divisionHeadCount.get(u.divisionHeadId) ?? 0) + 1,
        );
      }
      if (u.divisionErId) {
        divisionErCount.set(
          u.divisionErId,
          (divisionErCount.get(u.divisionErId) ?? 0) + 1,
        );
      }
    });
    const duplicateDivisionHeads = new Set(
      [...divisionHeadCount.entries()]
        .filter(([, count]) => count > 1)
        .map(([id]) => id),
    );
    const duplicateDivisionErs = new Set(
      [...divisionErCount.entries()]
        .filter(([, count]) => count > 1)
        .map(([id]) => id),
    );
    const stillValid: typeof validUpdates = [];
    validUpdates.forEach((u) => {
      if (u.divisionHeadId && duplicateDivisionHeads.has(u.divisionHeadId)) {
        result.failed.push({
          id: u.id,
          lobCode: u.lobCode,
          reason:
            "Division Head can only be assigned to one sub-division. This person is selected for another sub-division in your list.",
        });
        return;
      }
      if (u.divisionErId && duplicateDivisionErs.has(u.divisionErId)) {
        result.failed.push({
          id: u.id,
          lobCode: u.lobCode,
          reason:
            "Division ER can only be assigned to one sub-division. This person is selected for another sub-division in your list.",
        });
        return;
      }
      stillValid.push(u);
    });
    validUpdates.length = 0;
    validUpdates.push(...stillValid);

    // Check if any Division Head / Division ER we're assigning is already assigned to another sub-division (not in this update)
    if (validUpdates.length > 0) {
      const divisionHeadIds = [
        ...new Set(
          validUpdates
            .map((u) => u.divisionHeadId)
            .filter((id): id is string => !!id),
        ),
      ];
      const divisionErIds = [
        ...new Set(
          validUpdates
            .map((u) => u.divisionErId)
            .filter((id): id is string => !!id),
        ),
      ];
      const excludeIds = validUpdates.map((u) => u.id);
      const conflicts =
        await this.divisionRepository.checkdivisionErAssignments(
          { divisionHeadIds, divisionErIds },
          excludeIds,
        );
      const conflictHeadByUserId = new Map(
        conflicts.conflictingdivisionHeads.map((c) => [c.userId, c]),
      );
      const conflictErByUserId = new Map(
        conflicts.conflictingdivisionErs.map((c) => [c.userId, c]),
      );
      const stillValid2: typeof validUpdates = [];
      validUpdates.forEach((u) => {
        if (u.divisionHeadId) {
          const conflict = conflictHeadByUserId.get(u.divisionHeadId);
          if (conflict) {
            result.failed.push({
              id: u.id,
              lobCode: u.lobCode,
              reason: `This Division Head is already assigned to sub-division ${conflict.lobCode} (${conflict.lobName}). Each Division Head can only be assigned to one sub-division.`,
            });
            return;
          }
        }
        if (u.divisionErId) {
          const conflict = conflictErByUserId.get(u.divisionErId);
          if (conflict) {
            result.failed.push({
              id: u.id,
              lobCode: u.lobCode,
              reason: `This Division ER is already assigned to sub-division ${conflict.lobCode} (${conflict.lobName}). Each Division ER can only be assigned to one sub-division.`,
            });
            return;
          }
        }
        stillValid2.push(u);
      });
      validUpdates.length = 0;
      validUpdates.push(...stillValid2);
    }

    // Perform bulk update in a transaction
    if (validUpdates.length > 0) {
      const beforeSubs = await prisma.subDivisions.findMany({
        where: { id: { in: validUpdates.map((u) => u.id) } },
        select: {
          id: true,
          lobName: true,
          lobCode: true,
          hrbpId: true,
          hrbpHeadId: true,
          clientServiceHeadId: true,
          clientServiceTeamId: true,
          clientServiceTeamMembers: { select: { userId: true } },
          divisionHeadId: true,
          divisionErId: true,
        },
      });
      const beforeById = new Map(beforeSubs.map((s) => [s.id, s]));

      try {
        await this.executeInTransaction(async (tx) => {
          await this.divisionRepository.bulkUpdateSubDivisions(
            validUpdates.map((u) => ({
              id: u.id,
              hrbpId: u.hrbpId,
              hrbpIds: u.hrbpIds,
              hrbpHeadId: u.hrbpHeadId,
              clientServiceHeadId: u.clientServiceHeadId,
              clientServiceTeamId: u.clientServiceTeamId,
              clientServiceTeamIds: u.clientServiceTeamIds,
              divisionErId: u.divisionErId,
              divisionHeadId: u.divisionHeadId,
              shiftTime: u.shiftTime,
            })),
            tx,
          );
        }, "Bulk update subdivisions");

        await this.logHrAssignmentAudits(beforeById, validUpdates);

        result.totalUpdated = validUpdates.length;
        result.updated = validUpdates.map((u) => ({
          id: u.id,
          lobCode: u.lobCode,
        }));
      } catch (error) {
        for (const update of validUpdates) {
          result.failed.push({
            id: update.id,
            lobCode: update.lobCode,
            reason: `Transaction failed: ${(error as Error).message}`,
          });
        }
        result.success = false;
      }
    }

    // Set overall success status
    result.success = result.failed.length === 0;

    return result;
  }

  private async logHrAssignmentAudits(
    beforeById: Map<
      string,
      {
        id: string;
        lobName: string;
        lobCode: string;
        hrbpId: string | null;
        hrbpHeadId: string | null;
        clientServiceHeadId: string | null;
        clientServiceTeamId: string | null;
        clientServiceTeamMembers: { userId: string }[];
        divisionHeadId: string | null;
        divisionErId: string | null;
      }
    >,
    updates: Array<{
      id: string;
      lobCode: string;
      hrbpId?: string | null;
      hrbpHeadId?: string | null;
      clientServiceHeadId?: string | null;
      clientServiceTeamId?: string | null;
      clientServiceTeamIds?: string[] | null;
      divisionErId?: string | null;
      divisionHeadId?: string | null;
    }>,
  ): Promise<void> {
    // Effective team list: the member table plus the legacy single field.
    const beforeTeam = (b: {
      clientServiceTeamId: string | null;
      clientServiceTeamMembers: { userId: string }[];
    }) =>
      [
        ...new Set([
          ...b.clientServiceTeamMembers.map((m) => m.userId),
          ...(b.clientServiceTeamId ? [b.clientServiceTeamId] : []),
        ]),
      ].sort();
    const afterTeam = (
      u: { clientServiceTeamId?: string | null; clientServiceTeamIds?: string[] | null },
      before: Parameters<typeof beforeTeam>[0],
    ) =>
      u.clientServiceTeamIds !== undefined
        ? [...new Set(u.clientServiceTeamIds ?? [])].sort()
        : u.clientServiceTeamId !== undefined
          ? u.clientServiceTeamId
            ? [u.clientServiceTeamId]
            : []
          : beforeTeam(before);

    const userIds = new Set<string>();
    for (const before of beforeById.values()) {
      if (before.hrbpId) userIds.add(before.hrbpId);
      if (before.hrbpHeadId) userIds.add(before.hrbpHeadId);
      if (before.clientServiceHeadId) userIds.add(before.clientServiceHeadId);
      if (before.clientServiceTeamId) userIds.add(before.clientServiceTeamId);
      before.clientServiceTeamMembers.forEach((m) => userIds.add(m.userId));
      if (before.divisionHeadId) userIds.add(before.divisionHeadId);
      if (before.divisionErId) userIds.add(before.divisionErId);
    }
    for (const update of updates) {
      if (update.hrbpId) userIds.add(update.hrbpId);
      if (update.hrbpHeadId) userIds.add(update.hrbpHeadId);
      if (update.clientServiceHeadId) userIds.add(update.clientServiceHeadId);
      if (update.clientServiceTeamId) userIds.add(update.clientServiceTeamId);
      update.clientServiceTeamIds?.forEach((id) => userIds.add(id));
      if (update.divisionHeadId) userIds.add(update.divisionHeadId);
      if (update.divisionErId) userIds.add(update.divisionErId);
    }

    const users =
      userIds.size > 0
        ? await prisma.user.findMany({
          where: { id: { in: [...userIds] } },
          select: { id: true, name: true },
        })
        : [];
    const userNameById = new Map(users.map((u) => [u.id, u.name]));

    const toSnapshot = (
      lobName: string,
      lobCode: string,
      ids: {
        hrbpId?: string | null;
        hrbpHeadId?: string | null;
        clientServiceHeadId?: string | null;
        team: string[];
        divisionHeadId?: string | null;
        divisionErId?: string | null;
      },
    ) => ({
      lobName,
      lobCode,
      hrbp: ids.hrbpId ? userNameById.get(ids.hrbpId) ?? ids.hrbpId : null,
      hrbpHead: ids.hrbpHeadId
        ? userNameById.get(ids.hrbpHeadId) ?? ids.hrbpHeadId
        : null,
      clientServiceHead: ids.clientServiceHeadId
        ? userNameById.get(ids.clientServiceHeadId) ?? ids.clientServiceHeadId
        : null,
      clientServiceTeam: ids.team.length
        ? ids.team.map((id) => userNameById.get(id) ?? id).join(", ")
        : null,
      divisionHead: ids.divisionHeadId
        ? userNameById.get(ids.divisionHeadId) ?? ids.divisionHeadId
        : null,
      divisionEr: ids.divisionErId
        ? userNameById.get(ids.divisionErId) ?? ids.divisionErId
        : null,
    });

    for (const update of updates) {
      const before = beforeById.get(update.id);
      if (!before) continue;

      const hrChanged =
        (before.hrbpId ?? null) !== (update.hrbpId ?? null) ||
        (before.hrbpHeadId ?? null) !== (update.hrbpHeadId ?? null) ||
        (before.clientServiceHeadId ?? null) !==
        (update.clientServiceHeadId ?? null) ||
        beforeTeam(before).join(",") !== afterTeam(update, before).join(",") ||
        (before.divisionHeadId ?? null) !== (update.divisionHeadId ?? null) ||
        (before.divisionErId ?? null) !== (update.divisionErId ?? null);

      if (!hrChanged) continue;

      await logAudit({
        action: "UPDATE_HR_ASSIGNMENTS",
        entity: "SubDivision",
        entityId: update.id,
        before: toSnapshot(before.lobName, before.lobCode, {
          ...before,
          team: beforeTeam(before),
        }),
        after: toSnapshot(before.lobName, before.lobCode, {
          ...update,
          team: afterTeam(update, before),
        }),
      });
    }
  }

  async getDivisionById(id: string) {
    const divisionsRepository = new DivisionsRepository();
    const division = await divisionsRepository.getDivisionById(id);

    return division;
  }

  async getUsersByRole(role: string) {
    const divisionsRepository = new DivisionsRepository();
    const users =
      await divisionsRepository.getUsersByRoleForSeniorManagerHr(role);

    return users;
  }

  async seniorManagerApprove(
    candidateIds: string[],
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment?: string,
    signedFile?: Express.Multer.File,
    _loggedInUserName?: string,
  ) {
    if (!candidateIds || candidateIds.length === 0) {
      throw new ErrorHandler("Candidate IDs are required", 400);
    }

    const getApprover = await this.userRepository.findById(approvedBy.id);
    if (!getApprover) {
      throw new ErrorHandler("approver not found", 404);
    }

    // Prepare signature once for all candidates
    let signatureTempPath: string | undefined;

    const cleanupSignature = () => {
      if (signatureTempPath && fs.existsSync(signatureTempPath))
        fs.unlinkSync(signatureTempPath);
    };

    try {
      if (signedFile) {
        const fileBuffer = await fs.promises.readFile(signedFile.path);
        signatureTempPath = path.resolve(
          __dirname,
          `temp_sr_manager_sign_${randomUUID()}.png`,
        );
        fs.writeFileSync(signatureTempPath, fileBuffer);
      } else {
        const profileSignBuffer =
          await this.userSignService.getUserSignBuffer(approvedBy.id);
        if (profileSignBuffer) {
          signatureTempPath = path.resolve(
            __dirname,
            `temp_sr_manager_sign_${randomUUID()}.png`,
          );
          fs.writeFileSync(signatureTempPath, profileSignBuffer);
        } else {
          throw new ErrorHandler(
            "Please upload your signature in the Profile section first.",
            400,
          );
        }
      }

      // Each candidate is approved in its own transaction, so one failure must not
      // abort the rest of the batch (earlier candidates are already committed).
      // Candidates that have already moved past this step — e.g. approved by an
      // earlier request the browser gave up waiting on — are skipped rather than
      // failed, which makes re-submitting the same selection safe.
      const summary: {
        approved: string[];
        skipped: { candidateId: string; reason: string }[];
        failed: { candidateId: string; reason: string }[];
      } = { approved: [], skipped: [], failed: [] };

      // Candidates are independent (own transaction, own temp files), so process them
      // up to LIBREOFFICE_CONCURRENCY at a time — same dial DocumentService uses to cap
      // concurrent soffice spawns — instead of one at a time. Applies to local and expat
      // candidates alike; _processCandidateApproval branches on candidate.isExpat itself.
      const limit = pLimit(Math.max(1, Number(process.env.LIBREOFFICE_CONCURRENCY || "1")));

      await Promise.all(
        candidateIds.map((candidateId) =>
          limit(async () => {
            try {
              if (!(await this._isPendingAtRole(candidateId, approvedBy.role))) {
                summary.skipped.push({
                  candidateId,
                  reason: "Already approved or no longer pending at this step",
                });
                return;
              }

              await this._processCandidateApproval(
                candidateId,
                approvedBy,
                comment,
                signatureTempPath,
              );
              summary.approved.push(candidateId);
            } catch (error) {
              console.error(`Bulk approval failed for candidate ${candidateId}:`, error);
              summary.failed.push({
                candidateId,
                // Only operational (ErrorHandler) messages are safe to show the user.
                reason:
                  error instanceof ErrorHandler
                    ? error.message
                    : "Unexpected error while approving this candidate",
              });
            }
          }),
        ),
      );

      return summary;
    } finally {
      cleanupSignature();
    }
  }

  /** True when the candidate's onboarding form is currently at the given role's workflow step. */
  private async _isPendingAtRole(candidateId: string, role: Role): Promise<boolean> {
    const form = await this.workflowRepository.getOnboardingForm(candidateId);
    if (!form?.workflowId) return false;

    const currentStep = await this.workflowRepository.getCurrentWorkflowStep(candidateId);
    if (currentStep?.currentStepOrder == null) return false;

    const step = await this.workflowRepository.getWorkFlowStepByCurrentStep(
      currentStep.currentStepOrder,
      form.workflowId,
    );
    return step?.role === role;
  }

  private async _processCandidateApproval(
    candidateId: string,
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment: string | undefined,
    signatureTempPath: string | undefined,
  ) {
    const departmentRepository = new DepartmentRepository();
    const divisionsRepository = new DivisionsRepository();

    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler(`Candidate ${candidateId} not found`, 404);
    }

    const isExpat = !!(candidate as { isExpat?: boolean }).isExpat;

    if (!isExpat) {
      const offerLetterGenerated =
        await this.candidateRepository.hasOfferLetterGenerated(
          candidateId,
          false,
        );
      if (!offerLetterGenerated) {
        throw new ErrorHandler(
          "First generate the offer letter before approving.",
          400,
        );
      }

      // Offer letter signing has moved out of the Senior Manager HR approval step
      // (final signatory is now resolved dynamically via Document Signatory Rules,
      // not always Senior Manager HR) — see DocumentSignatoryRule. Until that flow
      // signs and approves the offer letter, block this approval step here.
      const offerLetterApproved =
        await this.candidateRepository.hasApprovedOfferLetter(
          candidateId,
          false,
        );
      if (!offerLetterApproved) {
        throw new ErrorHandler(
          "Offer letter must be signed and approved by the designated signatory before Senior Manager HR can approve.",
          400,
        );
      }
    }

    const approverRoleDisplayName = await this.userRepository.findUserRoleDisplayName(approvedBy.id);


    console.log("@@@@@@@@@@@@@@@@@@@@@@ approver name ", approverRoleDisplayName)

    // Populated inside the transaction below (expat path only), consumed after it commits —
    // see the addCandidateToDailyWorkOrder call after executeInTransaction. Calling that
    // service from inside this transaction would open a second, nested prisma.$transaction
    // while this one is still holding its connection, which can fail to get a connection in
    // time and force the whole approval to silently retry (see candidateRestamping.service.ts
    // for the same workaround).
    let leBatchInput:
      | { divisionId: string; subDivisionId: string; candidateId: string; entryType: string | null }
      | null = null;

    const updatedCandidate = await this.executeInTransaction(async (tx) => {
      const form = await this.workflowRepository.getOnboardingForm(
        candidateId,
        tx,
      );

      if (!form) throw new ErrorHandler("Candidate not found", 400);

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      const getCurrentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form?.workflowId as string,
          tx,
        );

      if (getCurrentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

      const updatedCandidate =
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: candidateId,
            stepOrder: getCurrentWorkflowRole.stepOrder,
            role: approvedBy.role,
            action: "APPROVED",
            actedBy: approvedBy.id,
            comment,
          },
          tx,
        );

      const nextStep = await this.workflowRepository.getNextStep(
        form.workflowId,
        updatedCandidate.stepOrder,
        tx,
      );

      if (nextStep) {
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStep.stepOrder,
            role: nextStep.role,
            action: "PENDING",
            actedBy: approvedBy.id,
          },
          tx,
        );
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "IN_PROGRESS",
          tx,
        );
        await this.workflowRepository.updateFormStep(
          updatedCandidate.formId,
          nextStep.stepOrder,
          tx,
        );
        if (nextStep.role === Role.CANDIDATE) {
          await tx.candidateEvent.updateMany({
            where: {
              candidateId,
              eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
              status: EventStatus.PENDING,
            },
            data: { status: EventStatus.APPROVED },
          });
        }
      } else {
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "APPROVED",
          tx,
        );
      }

      let tempDocxPath: string | undefined;

      const cleanupTempDocx = () => {
        if (tempDocxPath && fs.existsSync(tempDocxPath))
          fs.unlinkSync(tempDocxPath);
      };
      let signedPdfBuffer: Buffer | undefined;
      try {
        // Offer letter signing removed from this step (for now) — the final
        // signatory is resolved dynamically via Document Signatory Rules and is
        // no longer always Senior Manager HR. The offer letter must already be
        // approved by that point (enforced by the offerLetterApproved check
        // above) before reaching this method. Kept for reference:
        /*
        // Check if expat candidate already has an offer letter generated
        const offerLetterAlreadyExists = candidate.isExpat
          ? await this.candidateRepository.hasOfferLetter(candidateId)
          : false;

        if (!offerLetterAlreadyExists) {
          // Fetch existing offer letter DOCX from S3
          const targetDocType = candidate.isExpat
            ? DOCUMENT_TYPES.OFFER_LETTER_EXPAT
            : DOCUMENT_TYPES.OFFER_LETTER_LOCAL;
          const offerLetterDoc = candidate.documents
            ?.filter((doc) => doc.documentType === targetDocType)
            .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())[0];

          const offerLetterKey = offerLetterDoc?.fileKey ?? "";

          const { buffer: offerLetterDocxBuffer } =
            await this.s3Service.getFileByKey(offerLetterKey);

          const isPdf =
            offerLetterDocxBuffer[0] === 0x25 &&
            offerLetterDocxBuffer[1] === 0x50 &&
            offerLetterDocxBuffer[2] === 0x44 &&
            offerLetterDocxBuffer[3] === 0x46;
          if (isPdf) return updatedCandidate;

          // Save DOCX to temp file
          tempDocxPath = path.resolve(
            __dirname,
            `temp_offer_letter_${randomUUID()}.docx`,
          );
          fs.writeFileSync(tempDocxPath, offerLetterDocxBuffer);

          try {
            if (!candidate.isExpat) {
              // LOCAL candidate: fill SM signature into the DOCX and save as DOCX.
              // Acceptance section placeholders are preserved so the candidate can
              // fill them in (with their signature) at the acceptance step.
              const signedDocxBuffer = DocumentService.generateDocxWithSignature(
                tempDocxPath,
                {
                  sign_name: approvedBy.name,
                  sign_deg: approverRoleDisplayName,
                  "%sign": "<%%sign%>",
                  candidate_name: "<%candidate_name%>",
                  commencement_date: "<%commencement_date%>",
                  acceptance_date: "<%acceptance_date%>",
                  candidate_signature: "<%%candidate_signature%>",
                },
                signatureTempPath
                  ? { sign: signatureTempPath }
                  : undefined,
              );

              await this.s3Service.uploadFile({
                key: offerLetterKey,
                body: signedDocxBuffer,
                contentType:
                  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              });

              await this.candidateRepository.addCandidateDocument(candidateId, {
                documentType: DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
                fileName: `${DOCUMENT_TYPES.OFFER_LETTER_LOCAL}`,
                fileKey: offerLetterKey,
                fileSize: signedDocxBuffer.length,
                mimeType:
                  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                isApproved: true,
              });
            } else {
              // EXPAT candidate: convert to signed PDF as before (unchanged).
              signedPdfBuffer = await DocumentService.generatePdfWithSignature(
                tempDocxPath,
                { sign_name: approvedBy.name },
                signatureTempPath
                  ? { sign: signatureTempPath }
                  : undefined,
              );

              await this.s3Service.uploadFile({
                key: offerLetterKey,
                body: signedPdfBuffer,
                contentType: "application/pdf",
              });

              await this.candidateRepository.addCandidateDocument(candidateId, {
                documentType: DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
                fileName: `${DOCUMENT_TYPES.OFFER_LETTER_EXPAT}`,
                fileKey: offerLetterKey,
                fileSize: signedPdfBuffer.length,
                mimeType: "application/pdf",
                isApproved: true,
              });
            }
          } catch (error) {
            const message =
              error instanceof Error ? error.message : String(error);
            if (
              message.includes("LibreOffice") ||
              message.includes("bootstrap") ||
              message.includes("conversion failed")
            ) {
              throw new ErrorHandler(
                "Offer letter could not be generated because LibreOffice failed (e.g. corrupt configuration). Please repair or reinstall LibreOffice on the server, or contact support.",
                500,
              );
            }
            throw error;
          }
        }
        */
        if (!candidate.isExpat) {
          const getDesignation = await departmentRepository.getDesignationById(
            candidate.designationId,
          );

          const offerLetterDoc = await this.candidateRepository.getDocumentByType(
            candidateId,
            DOCUMENT_TYPES.OFFER_LETTER_LOCAL,
          );
          if (offerLetterDoc) {
            const { buffer } = await this.s3Service.getFileByKey(
              offerLetterDoc.fileKey,
            );

            const isPdf =
              buffer[0] === 0x25 &&
              buffer[1] === 0x50 &&
              buffer[2] === 0x44 &&
              buffer[3] === 0x46;

            if (isPdf) {
              signedPdfBuffer = buffer;
            } else {
              // The signed document is still DOCX at this stage — the candidate
              // acceptance section (candidate_name/commencement_date/acceptance_date/
              // candidate_signature) is intentionally left as unresolved template tags
              // so the real acceptance step (candidate.service.ts) can fill them in later.
              // Render a one-off PDF preview for this email only — don't persist it, so
              // the DOCX in S3 keeps those tags intact for that later step.
              const tempPreviewDocxPath = path.resolve(
                __dirname,
                `temp_offer_letter_preview_${randomUUID()}.docx`,
              );
              fs.writeFileSync(tempPreviewDocxPath, buffer);

              try {
                const commencementDateParts = buildDateParts(
                  candidate.commencementDate ?? new Date(),
                );
                const commencementDateStr = `${commencementDateParts.day}${commencementDateParts.suffix} ${commencementDateParts.monthyear}`;

                signedPdfBuffer = await DocumentService.generatePdfWithSignature(
                  tempPreviewDocxPath,
                  {
                    candidate_name: candidate.fullName ?? "",
                    commencement_date: commencementDateStr,
                    acceptance_date: "",
                  },
                );
              } finally {
                if (fs.existsSync(tempPreviewDocxPath))
                  fs.unlinkSync(tempPreviewDocxPath);
              }
            }
          }

          if (signedPdfBuffer) {
            let getAllEmails: {
              lobCode: string;
              hrbpEmail: string | null;
              hrbpHeadEmail: string | null;
              divisionErEmail: string | null;
              divisionHeadEmail: string | null;
            } | null = null;

            if (candidate.subdivisionCode)
              getAllEmails =
                await divisionsRepository.getAllSubdivisionEmailsByLobCode(
                  candidate.subdivisionCode,
                );

            let divisionDetails: {
              productCode: string;
              divisionHeadEmail: string | null;
            } | null = null;

            if (getAllEmails && getAllEmails.divisionErEmail == null) {
              divisionDetails =
                await divisionsRepository.getCompanyEmailByProductCode(
                  candidate.divisionCode,
                );
            }

            let ccEmails: string[] = [];

            if (getAllEmails?.hrbpEmail) ccEmails.push(getAllEmails.hrbpEmail);
            if (getAllEmails?.divisionErEmail)
              ccEmails.push(getAllEmails.divisionErEmail);

            // SEND SIGNED OFFER-LETTER TO CANDIDATE

            await emailQueueService.queueOfferLetter({
              email: candidate.email,
              candidateName: candidate.fullName,
              position: getDesignation?.title ?? candidate.positionAppliedFor,
              startDate: candidate.commencementDate
                ? candidate.commencementDate.toISOString().split("T")[0]
                : new Date().toISOString().split("T")[0],
              attachmentBuffer: signedPdfBuffer.toString("base64"),
              attachmentFilename: `Offer_Letter_${candidate.fullName}.pdf`,
              attachmentMimeType: "application/pdf",
              cc: ccEmails,
            });

            // Trigger Reset Password email simultaneously once the Offer Letter
            // has been formally signed off by the SM/GM.
            try {
              const candidateUser = await this.userRepo.findUserByEmail(
                candidate.email.trim().toLowerCase(),
                tx,
              );

              if (!candidateUser?.id) {
                console.warn(
                  `[reset-password] No User account found for candidate ${candidateId} (${candidate.email}); skipping reset email.`,
                );
              } else {
                const resetToken = CryptoService.generateToken();
                const tokenHash = CryptoService.hashToken(resetToken);
                const expiresAt = CryptoService.generateExpiry(
                  ENV.RESET_PASSWORD_EXPIRES_IN,
                );

                await PasswordResetTokenRepository.create(
                  {
                    userId: candidateUser.id,
                    tokenHash,
                    expiresAt,
                  },
                  tx,
                );

                const resetLink = `${ENV.FRONTEND_URL}/${resetToken}`;

                await emailQueueService.queuePasswordReset({
                  email: candidate.email,
                  userName: candidate.fullName,
                  resetLink,
                });

                console.log(
                  `[reset-password] Queued for candidate ${candidateId}, user ${candidateUser.id}`,
                );
              }
            } catch (resetErr) {
              console.error(
                `Failed to queue password reset email for candidate ${candidateId}:`,
                resetErr,
              );
            }

            if (divisionDetails?.divisionHeadEmail)
              await emailQueueService.queueOfferLetterIssued({
                email: divisionDetails?.divisionHeadEmail,
                candidateName: candidate.fullName,
                attachmentBuffer: signedPdfBuffer.toString("base64"),
                attachmentFilename: `Offer_Letter_${candidate.fullName}.pdf`,
                attachmentMimeType: "application/pdf",
                cc: ccEmails,
              });
          }
          return updatedCandidate;
        }



        //generate signed contract letter pdf
        const templatePath = path.resolve(
          __dirname,
          "../../visa/templates/Contract_Letter.docx",
        );

        const department = candidate?.departmentId
          ? await this.departmentService.getDepartmentById(candidate.departmentId)
          : null;

        const designation = await this.departmentService.getDesignationById(
          candidate?.designationId,
        );

        const division = await this.divisionService.getDivisionByDivisionCode(
          candidate?.divisionCode,
        );

        const jd_templatePath = department?.name
          ? path.resolve(
              __dirname,
              `../../visa/templates/jds/${department.name}.docx`,
            )
          : null;
        const issueDate = buildDateParts(new Date());
        const doc = buildDateParts(candidate?.commencementDate);
        const contractEndDateRaw = new Date(candidate.contractEndDate);
        contractEndDateRaw.setDate(contractEndDateRaw.getDate() - 1);
        const doe = buildDateParts(contractEndDateRaw);

        const subDivision = candidate.subdivisionCode
          ? await this.divisionService.getSubDivisionByLobCode(
            candidate.subdivisionCode,
          )
          : null;

        const signedContractLetterBuffer =
          await DocumentService.generatePdfWithSignature(
            templatePath,
            {
              id: issueDate.day,
              id_suffix: issueDate.suffix,
              id_my: issueDate.monthyear,
              name: capitalizeWords(candidate?.fullName),
              residential_address_line_1: splitAddress(candidate.permanentAddress || ""),
              residential_address_line_2: "",
              prefix: "Sir / Madam",
              position: designation?.title,
              main_division: division?.companyName,
              work_location: candidate?.workLocation,
              doc: doc.day,
              doc_suffix: doc.suffix,
              doc_my: doc.monthyear,
              doe: doe.day,
              doe_suffix: doe.suffix,
              doe_my: doe.monthyear,
              contract_period_year: periodLabel(
                candidate.commencementDate,
                candidate.contractEndDate,
              ),
              probation_period: probationLabel(
                Number(candidate.probationPeriod),
              ),
              salary: formatSalary(candidate.basicSalary),
              salary_in_words: salaryInWords(candidate.basicSalary),
              sign: signatureTempPath,
              sign_name: approvedBy.name,
              sign_deg: approverRoleDisplayName,
              working_hr: subDivision?.shiftTime?.length
                ? formatShift(subDivision.shiftTime)
                : [],
            },
            signatureTempPath ? { sign: signatureTempPath } : undefined
          );

        const pdfBuffer =
          jd_templatePath && fs.existsSync(jd_templatePath)
            ? await DocumentService.generatePdfWithJD(
                signedContractLetterBuffer,
                jd_templatePath,
              )
            : signedContractLetterBuffer;

        console.log("Generated PDF Buffer Length:", pdfBuffer.length);

        const existingContractDoc =
          await this.candidateRepository.getDocumentByType(
            candidateId,
            DOCUMENT_TYPES.VISA_PROCESS_CONTRACT,
          );

        if (!existingContractDoc) {
          // Plain-language message: the bulk summary shows it to the user, so it
          // must not carry the internal document type or candidate id.
          throw new ErrorHandler(
            "The contract document for this candidate has not been generated yet",
            400,
          );
        }

        const contractLetterKey = existingContractDoc.fileKey;

        console.log("Existing Contract Letter Key:", contractLetterKey);

        await this.s3Service.uploadFile({
          key: contractLetterKey,
          body: pdfBuffer,
          contentType: "application/pdf",
        });

        await this.candidateRepository.updateDocument(existingContractDoc.id, {
          fileSize: pdfBuffer.length,
          isApproved: true,
        });

        console.log("PDF successfully uploaded to S3");

        // Recommendation Letter (LE) is now generated at VISA_TEAM_HEAD approval,
        // right after the Contract Letter — see visaTeamHead.service.ts `approve()`.

        leBatchInput = {
          divisionId: division.id,
          subDivisionId: subDivision!.id,
          candidateId: candidate.id,
          entryType: candidate.entryType,
        };
        if (candidate.subdivisionCode) {
          const subdivisionEmails =
            await divisionsRepository.getAllSubdivisionEmailsByLobCode(
              candidate.subdivisionCode,
            );

          const toEmails = [
            subdivisionEmails?.hrbpEmail,
            subdivisionEmails?.hrbpHeadEmail,
            subdivisionEmails?.divisionErEmail,
            subdivisionEmails?.divisionHeadEmail,
          ].filter((email): email is string => !!email);

          if (toEmails.length > 0) {
            await emailQueueService.queueVisaReviewCompleted({
              email: toEmails,
              employeeName: candidate.fullName,
            });
          }
        }

        // =======================================================
        // 🔔 NOTIFICATION SECTION (ADDED - DO NOT REMOVE OTHERS)
        // =======================================================
        // For EXPAT candidates → Explicit notification to VISA_TEAM_HEAD
        if (candidate.isExpat) {
          console.log(
            "Sending notification to VISA_TEAM_HEAD for candidate",
            candidate.id,
          );
          await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
            title: "Expat Contract Approved",
            message: `${approvedBy.name} has approved expat candidate ${candidate.fullName}. Please proceed with visa processing and next required steps.`,
            candidateId: candidate.id,
            candidateName: candidate.fullName,
            approverName: approvedBy.name,
            event: "EXPAT_CONTRACT_APPROVED",
            redirectUrl: `/visa/team-head/total/${candidate.id}`,
          });
        } else if (!candidate.isExpat && candidate.email) {
          const user = await this.userRepo.findUserByEmail(candidate.email);
          if (user) {
            await this.appNotificationService.notifyUserById(user.id, {
              title: "Onboarding Completed 🎉",
              message: `Congratulations! Your onboarding process has been successfully completed and approved by ${approvedBy.name}.`,
              candidateId: candidateId,
              candidateName: candidate.fullName,
              approverName: approvedBy.name,
              event: "ONBOARDING_COMPLETED",
              redirectUrl: `/candidate/dashboard`,
            });
          }
        }



        return updatedCandidate;
      } finally {
        cleanupTempDocx();
      }
    });

    if (leBatchInput) {
      await this.leWorkOrderService.addCandidateToDailyWorkOrder(leBatchInput);
    }

    return updatedCandidate;
  }

  //senior manager contract approve
  async seniorManagerContractApprove(
    candidateId: string,
    approvedBy: { id: string; role: Role; email: string; name: string },
    comment?: string,
    signedFile?: Express.Multer.File,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    const candidate = await this.candidateRepository.findById(candidateId);

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    const getApprover = await this.userRepository.findById(approvedBy.id);

    if (!getApprover) {
      throw new ErrorHandler("approver not found", 404);
    }

    return this.executeInTransaction(async (tx) => {
      const form = await this.workflowRepository.getOnboardingForm(
        candidateId,
        tx,
      );

      if (!form) {
        throw new ErrorHandler("Form not found", 404);
      }

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      const getCurrentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form?.workflowId as string,
          tx,
        );

      if (getCurrentWorkflowRole?.role !== approvedBy.role) {
        throw candidateNotInReviewError(approvedBy.role);
      }

      const updatedCandidate =
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: candidateId,
            stepOrder: getCurrentWorkflowRole.stepOrder,
            role: approvedBy.role,
            action: "APPROVED",
            actedBy: approvedBy.id,
            comment,
          },
          tx,
        );

      if (!form) {
        throw new ErrorHandler("Form not found", 404);
      }

      const nextStep = await this.workflowRepository.getNextStep(
        form.workflowId,
        updatedCandidate.stepOrder,
        tx,
      );

      if (nextStep) {
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: form.id,
            stepOrder: nextStep.stepOrder,
            role: nextStep.role,
            action: "PENDING",
            actedBy: approvedBy.id,
            // comment,
          },
          tx,
        );
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "IN_PROGRESS",
          tx,
        );
        await this.workflowRepository.updateFormStep(
          updatedCandidate.formId,
          nextStep.stepOrder,
          tx,
        );
        if (nextStep.role === Role.CANDIDATE) {
          await tx.candidateEvent.updateMany({
            where: {
              candidateId,
              eventType: CandidateEventType.OFFER_LETTER_CHANGE_REQUEST,
              status: EventStatus.PENDING,
            },
            data: { status: EventStatus.APPROVED },
          });
        }
      } else {
        await this.workflowRepository.updateFormStatus(
          updatedCandidate.formId,
          "APPROVED",
          tx,
        );
      }

      let signatureImageBase64: string | undefined;
      if (signedFile) {
        const fileBuffer = await fs.promises.readFile(signedFile.path);
        signatureImageBase64 = fileBuffer.toString("base64");
      } else {
        // Auto-fetch sign from profile
        const profileSignBuffer = await this.userSignService.getUserSignBuffer(
          approvedBy.id,
        );
        if (profileSignBuffer) {
          signatureImageBase64 = profileSignBuffer.toString("base64");
        } else {
          throw new ErrorHandler(
            "Please upload your signature in the Profile section first.",
            400,
          );
        }
      }

      return updatedCandidate;
    });
  }

  async reject(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string },
    comment: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    const form = await this.workflowRepository.getOnboardingForm(candidateId);

    const currentStep =
      await this.workflowRepository.getCurrentWorkflowStep(candidateId);

    const getCurrentWorkflowRole =
      await this.workflowRepository.getWorkFlowStepByCurrentStep(
        currentStep?.currentStepOrder as number,
        form?.workflowId as string,
      );

    if (getCurrentWorkflowRole?.role !== rejectedBy.role) {
      throw candidateNotInReviewError(rejectedBy.role);
    }

    const updatedCandidate =
      await this.workflowRepository.createApprovalTransaction({
        formId: candidateId,
        stepOrder: getCurrentWorkflowRole.stepOrder,
        role: rejectedBy.role,
        action: "REJECTED",
        actedBy: rejectedBy.id,
        comment,
      });

    if (!form) {
      throw new ErrorHandler("Form not found", 404);
    }

    await this.workflowRepository.updateFormStatus(
      updatedCandidate.formId,
      "REJECTED",
    );

    // Example: pretend DB update succeeded
    return updatedCandidate;
  }

  async requestCorrection(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string },
    comment: string,
  ) {
    if (!candidateId) {
      throw new ErrorHandler("Candidate ID is required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    const form = await this.workflowRepository.getOnboardingForm(candidateId);

    const currentStep =
      await this.workflowRepository.getCurrentWorkflowStep(candidateId);

    const getCurrentWorkflowRole =
      await this.workflowRepository.getWorkFlowStepByCurrentStep(
        currentStep?.currentStepOrder as number,
        form?.workflowId as string,
      );

    if (getCurrentWorkflowRole?.role !== rejectedBy.role) {
      throw candidateNotInReviewError(rejectedBy.role);
    }

    const updatedCandidate =
      await this.workflowRepository.createApprovalTransaction({
        formId: candidateId,
        stepOrder: getCurrentWorkflowRole.stepOrder,
        role: rejectedBy.role,
        action: "RETURNED",
        actedBy: rejectedBy.id,
        comment,
      });

    await this.workflowRepository.createApprovalTransaction({
      formId: candidateId,
      stepOrder: 2,
      role: "ONBOARDING_REVIEWER",
      action: "PENDING",
      actedBy: rejectedBy.id,
      comment,
    });

    if (!form) {
      throw new ErrorHandler("Form not found", 404);
    }

    // await this.workflowRepository.updateFormStatus(
    //   updatedCandidate.formId,
    //   "IN_PROGRESS",
    // );
    await this.workflowRepository.updateFormStep(updatedCandidate.formId, 2);
    // =======================================================
    // 🔔 NOTIFY DIVISION ER - CORRECTION REQUEST RECEIVED
    // =======================================================

    const candidate = await this.candidateRepository.findById(candidateId);
    await this.appNotificationService.notifyRole(Role.DIVISION_ER, {
      title: "Correction Request Received",
      message: `A correction has been requested for candidate ${candidate?.fullName ?? "(name unavailable)"}. Please review the comments and update the onboarding details.`,
      candidateId: candidateId,
      event: "CORRECTION_REQUESTED",
      redirectUrl: `/division-er/candidates/${candidateId}`,
      divisionCode: candidate?.divisionCode,
    });
    // Example: pretend DB update succeeded
    return updatedCandidate;
  }

  // DIVISION_ER / DIVISION_HEAD are not looked up here — routeToCreator sends those
  // through notifyCorrectionRequested, which sets its own redirectUrl.
  private readonly CORRECTION_REDIRECT_BY_ROLE: Record<string, (id: string) => string> = {
    ONBOARDING_REVIEWER: (id) => `/onboarding/reviewer/pending/${id}`,
    ONBOARDING_APPROVER: (id) => `/onboarding/approver/pending/${id}`,
    POEA_VISA_PROCESSOR: (id) => `/visa/poea/pending/${id}`,
    VISA_REVIEWER: (id) => `/visa/reviewer/pending/${id}`,
    VISA_APPROVER: (id) => `/visa/approver/pending/${id}`,
    VISA_TEAM_HEAD: (id) => `/visa/team-head/pending/${id}`,
  };

  /**
   * Bulk version of requestCorrection: sends multiple candidates back for
   * correction to a caller-selected earlier workflow role (rather than the
   * hardcoded ONBOARDING_REVIEWER used by the single-candidate flow).
   */
  async bulkRequestCorrection(
    candidateIds: string[],
    rejectedBy: { id: string; role: Role; email: string; name: string },
    targetRole: string,
    comment: string,
  ) {
    if (!candidateIds || candidateIds.length === 0) {
      throw new ErrorHandler("Candidate IDs are required", 400);
    }

    if (!comment) throw new ErrorHandler("Comment is required", 400);

    const results = [];
    for (const candidateId of candidateIds) {
      const result = await this._processCandidateCorrection(
        candidateId,
        rejectedBy,
        targetRole,
        comment,
      );
      results.push(result);
    }
    return results;
  }

  private async _processCandidateCorrection(
    candidateId: string,
    rejectedBy: { id: string; role: Role; email: string; name: string },
    targetRole: string,
    comment: string,
  ) {
    const candidate = await this.candidateRepository.findById(candidateId);
    if (!candidate) {
      throw new ErrorHandler(`Candidate ${candidateId} not found`, 404);
    }

    // Once the designated signatory has signed and approved the local offer
    // letter, that document is finalized — sending the candidate back for
    // correction at this point would leave an already-approved offer letter
    // out of sync with the corrected data.
    if (!(candidate as { isExpat?: boolean }).isExpat) {
      const offerLetterApproved =
        await this.candidateRepository.hasApprovedOfferLetter(candidateId, false);
      if (offerLetterApproved) {
        throw new ErrorHandler(
          "The local offer letter is already approved. You can't request correction for this candidate.",
          400,
        );
      }
    }

    // Division ER / Division Head aren't picked as "any available reviewer" —
    // route back to whoever actually onboarded (created) this candidate, same
    // as the single-candidate correction flow (onboarding.reviewer.service.ts /
    // onboarding.approver.service.ts requestCorrection).
    const routeToCreator =
      targetRole === Role.DIVISION_ER || targetRole === Role.DIVISION_HEAD;

    const returned = await this.executeInTransaction(async (tx) => {
      const form = await this.workflowRepository.getOnboardingForm(candidateId, tx);
      if (!form) throw new ErrorHandler(`Candidate ${candidateId} not found`, 404);

      const currentStep = await this.workflowRepository.getCurrentWorkflowStep(
        candidateId,
        tx,
      );

      const getCurrentWorkflowRole =
        await this.workflowRepository.getWorkFlowStepByCurrentStep(
          currentStep?.currentStepOrder as number,
          form.workflowId,
          tx,
        );

      if (getCurrentWorkflowRole?.role !== rejectedBy.role) {
        throw candidateNotInReviewError(rejectedBy.role);
      }

      const returnedTransaction =
        await this.workflowRepository.createApprovalTransaction(
          {
            formId: candidateId,
            stepOrder: getCurrentWorkflowRole.stepOrder,
            role: rejectedBy.role,
            action: "RETURNED",
            actedBy: rejectedBy.id,
            comment,
          },
          tx,
        );

      let targetStepOrder: number;
      let targetStepRole: string;

      if (routeToCreator) {
        const creator = await this.userRepository.findById(form.createdBy);
        const creatorStep = await this.workflowRepository.getWorkflowStepByCodeAndRole({
          workflowCode: form.workflow.code,
          role: creator?.role as string,
        });
        targetStepOrder = creatorStep.stepOrder;
        targetStepRole = creatorStep.role;
      } else {
        const targetStep = await this.workflowRepository.getStepOrderByFormIdAndRole(
          candidateId,
          targetRole,
          tx,
        );
        if (!targetStep) {
          throw new ErrorHandler(
            `Role '${targetRole}' is not part of this candidate's workflow`,
            400,
          );
        }
        targetStepOrder = targetStep.stepOrder;
        targetStepRole = targetRole;
      }

      await this.workflowRepository.createApprovalTransaction(
        {
          formId: candidateId,
          stepOrder: targetStepOrder,
          role: targetStepRole,
          action: "PENDING",
          actedBy: rejectedBy.id,
          comment,
        },
        tx,
      );

      await this.workflowRepository.updateFormStep(
        candidateId,
        targetStepOrder,
        tx,
      );

      return returnedTransaction;
    });

    if (routeToCreator) {
      const form = await this.workflowRepository.getOnboardingForm(candidateId);
      await this.appNotificationService.notifyCorrectionRequested(
        form?.createdBy as string,
        {
          id: candidateId,
          fullName: candidate.fullName,
          nameWithInitials: candidate.nameWithInitials,
          divisionCode: candidate.divisionCode,
          subdivisionCode: candidate.subdivisionCode,
        },
        { name: rejectedBy.name },
      );
    } else {
      await this.appNotificationService.notifyRole(targetRole as Role, {
        title: "Correction Request Received",
        message: `A correction has been requested for candidate ${candidate.fullName} by ${rejectedBy.name}. Please review the comments and update the onboarding details.`,
        candidateId,
        event: "CORRECTION_REQUESTED",
        redirectUrl: this.CORRECTION_REDIRECT_BY_ROLE[targetRole]?.(candidateId),
        divisionCode: candidate?.divisionCode,
      });
    }

    return returned;
  }

  async getSidebarStats() {
    const dieService = new DieRequestService();
    const pettyCashService = new PettyCashService();
    const hcuService = new HcuWorkOrderService();

    const [
      dieStats,
      executiveCounts,
      pendingPettyCash,
      passportPending,
      pendingGmPerformance,
      pendingGmAllowance,
      renewals,
      pendingGmServiceLetters,
      pendingGmVisaCancellations,
      pendingBehavioralLetters,
      pendingUnauthorizedAbsence,
    ] = await Promise.all([
      dieService.getBatchInfo(),
      this.candidateRepository.getExecutiveSidebarCounts(),
      pettyCashService.getPendingCountByRole(Role.SENIOR_MANAGER_HR),
      hcuService.getPassportAcknowledgementPendingCount(),
      prisma.confirmationChangeLog.count({
        where: {
          documentFileKey: { not: null },
          approvedBySeniorManagerId: null,
          signedDocumentFileKey: null,
        },
      }),
      prisma.contractAllowanceLetter.count({
        where: {
          documentFileKey: { not: null },
          isApprovedByGm: false,
        },
      }),
      prisma.performanceReview.findMany({
        where: {
          type: "CONTRACT_RENEWAL",
        },
        select: { evaluationData: true },
      }),
      prisma.employeeDiscontinuation.count({
        where: {
          status: "PENDING_GM_SIGN_OFF",
          isGmSignedServiceLetter: false,
        },
      }),
      prisma.visaCancellationBatch.count({
        where: {
          status: "PENDING",
        },
      }),
      prisma.behavioralIssue.count({
        where: {
          status: "PENDING_LETTER_APPROVAL",
          letterStatus: "PENDING_GM_APPROVAL",
        },
      }),
      prisma.unauthorizedAbsenceCase.count({
        where: {
          status: {
            in: [
              "FIRST_NOTICE_PENDING_GM_APPROVAL",
              "FINAL_NOTICE_PENDING_GM_APPROVAL",
              "TERMINATION_PENDING_GM_APPROVAL",
            ],
          },
        },
      }),
    ]);

    const pendingGmContractRenewal = renewals.filter((r) => {
      const evalData = (r.evaluationData as any) || {};
      return (
        evalData.contractRenewalDocKey &&
        evalData.contractRenewalStatus !== "APPROVED"
      );
    }).length;

    return {
      dieOpenBatches: dieStats.open || 0,
      invitationLetters: executiveCounts.invitationLetters || 0,
      rvPending: executiveCounts.rvPending || 0,
      pendingPettyCash: pendingPettyCash || 0,
      passportPending: passportPending || 0,
      pendingGmPerformance,
      pendingGmAllowance,
      pendingGmContractRenewal,
      pendingGmServiceLetters,
      pendingGmVisaCancellations,
      pendingBehavioralLetters,
      pendingUnauthorizedAbsence,
    };
  }
}
