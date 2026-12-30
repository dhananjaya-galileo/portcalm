import { BaseService } from "../../../core/BaseService";
import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { WorkflowRepository } from "../../onboarding/repositories/workflow.repository";
import { OnboardingStatus, ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { S3Service } from "../../../services/s3.service";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import { OnboardingStageService } from "../../onboarding/services/onboardingStage.service";

const VISA_WORKFLOW_CODES = [
  "VISA_PROCESSING_LE_ENTRY_VISA",
  "VISA_PROCESSING_POEA",
] as const;

export class SuperAdminVisaService extends BaseService {
  private workflowRepository = new WorkflowRepository();
  private candidateRepo = new CandidateRepository();
  private s3Service = new S3Service();
  private onboardingStageService = new OnboardingStageService();

  /**
   * Resolve the workflow IDs for the two visa processing workflows.
   * This is used to restrict forms to only those in visa processing,
   * preventing HR-onboarding-APPROVED forms from polluting the visa counts.
   */
  private async getVisaWorkflowIds(): Promise<Set<string>> {
    const workflows = await Promise.all(
      VISA_WORKFLOW_CODES.map((code) =>
        this.workflowRepository.getWorkflowByCode(code),
      ),
    );
    const ids = new Set<string>();
    for (const w of workflows) {
      if (w?.id) ids.add(w.id);
    }
    return ids;
  }

  /**
   * Get all expat candidates for super-admin, filtered by overall form status.
   * Only forms in the VISA_PROCESSING_LE_ENTRY_VISA or VISA_PROCESSING_POEA
   * workflows are considered.
   *
   * "PENDING"  → forms with status IN_PROGRESS or PENDING (pending at any role)
   * "APPROVED" → forms with status APPROVED (all steps done)
   * omitted    → all candidates currently in a visa processing workflow
   */
  async getAllCandidates(
    status?: "PENDING" | "APPROVED",
    stageFilter?: string,
  ) {
    const visaWorkflowIds = await this.getVisaWorkflowIds();

    const allExpat = await this.workflowRepository.getFormsByCandidateType("EXPAT");

    // Only forms that are actually in a visa processing workflow
    const visaForms = allExpat.filter((f) => visaWorkflowIds.has(f.workflowId));

    let candidateIds = visaForms.map((f) => f.id);

    if (stageFilter && stageFilter !== "all") {
      const workflowFormsForStage =
        await this.workflowRepository.getFormsWithFullHistoryByIds(candidateIds);
      const candidatesForStage =
        await this.candidateRepo.getCandidatesForOnboardingStageByIds(candidateIds);
      const stageKeyByCandidateId =
        await this.onboardingStageService.computeCurrentStageKeys(
          candidatesForStage,
          workflowFormsForStage,
        );
      candidateIds = candidateIds.filter(
        (id) => stageKeyByCandidateId.get(id) === stageFilter,
      );
    }

    const candidatesRaw =
      await this.candidateRepo.getAllCandidatesByIdsWithProfilePhoto(
        candidateIds,
      );

    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        candidatesRaw.map((c) => c.divisionCode),
        candidatesRaw.map((c) => c.subdivisionCode),
      );

    // Build a map of formId → current workflow stage (role the form is pending at,
    // who it was received from, and when)
    const workflowForms =
      await this.workflowRepository.getFormsWithFullHistoryByIds(candidateIds);
    const workflowMap = new Map<
      string,
      { currentWorkflowStage: string | null; receivedFrom: string | null; receivedAt: Date | null }
    >();
    for (const form of workflowForms) {
      // form.transactions is already ordered newest-first (see
      // getFormsWithFullHistoryByIds), so .find() here returns the most
      // recent match without needing a .reverse().
      const pendingTx = form.transactions.find(
        (tx) =>
          tx.action === ApprovalAction.PENDING &&
          tx.stepOrder === form.currentStepOrder,
      );

      const previousTx = pendingTx
        ? form.transactions.find(
          (tx) =>
            tx.stepOrder !== pendingTx.stepOrder &&
            tx.action !== ApprovalAction.PENDING &&
            new Date(tx.actedAt).getTime() <
            new Date(pendingTx.actedAt).getTime(),
        )
        : null;

      workflowMap.set(form.id, {
        currentWorkflowStage: pendingTx?.role ?? null,
        receivedFrom: previousTx?.role ?? null,
        receivedAt: pendingTx?.actedAt ?? null,
      });
    }

    const candidates = await Promise.all(
      candidatesRaw.map(
        async (
          c: (typeof candidatesRaw)[number] & {
            documents?: Array<{ fileKey: string }>;
          },
        ) => {
          const profileDoc = c.documents?.[0];
          let profilePhotoUrl: string | null = null;
          if (profileDoc?.fileKey) {
            try {
              profilePhotoUrl = await this.s3Service.getCandidateDownloadUrl({
                candidateId: c.id,
                fileRecord: { candidateId: c.id, s3Key: profileDoc.fileKey },
                expiresIn: 3600,
              });
            } catch {
              /* ignore */
            }
          }
          const { documents: _documents, ...rest } = c as typeof c & {
            documents?: Array<{ fileKey: string }>;
          };
          const workflow = workflowMap.get(c.id);
          return {
            ...rest,
            profilePhotoUrl,
            divisionName: divisionMap[c.divisionCode ?? ""] ?? null,
            subDivisionName: subdivisionMap[c.subdivisionCode ?? ""] ?? null,
            currentWorkflowStage: workflow?.currentWorkflowStage ?? null,
            receivedFrom: workflow?.receivedFrom ?? null,
            receivedAt: workflow?.receivedAt ?? null,
          } as typeof rest & {
            profilePhotoUrl: string | null;
            divisionName: string | null;
            subDivisionName: string | null;
            currentWorkflowStage: string | null;
            receivedFrom: string | null;
            receivedAt: Date | null;
          };
        },
      ),
    );

    // Only LE / ENTRY_VISA / POEA candidates
    const leEntryVisa = candidates.filter(
      (c) =>
        c.entryType === "LE" ||
        c.entryType === "ENTRY_VISA" ||
        c.entryType === "POEA",
    );

    // Build a map of formId → form status (only visa processing forms)
    const formStatusMap = new Map(visaForms.map((f) => [f.id, f.status]));

    if (!status) {
      return leEntryVisa.map((c) => ({
        ...c,
        status: formStatusMap.get(c.id) ?? null,
      }));
    }

    if (status === "PENDING") {
      return leEntryVisa
        .filter((c) => {
          const s = formStatusMap.get(c.id);
          return (
            s === OnboardingStatus.IN_PROGRESS || s === OnboardingStatus.PENDING
          );
        })
        .map((c) => ({ ...c, status: formStatusMap.get(c.id) ?? null }));
    }

    // APPROVED — form completed all steps in the visa processing workflow
    return leEntryVisa
      .filter((c) => formStatusMap.get(c.id) === OnboardingStatus.APPROVED)
      .map((c) => ({ ...c, status: formStatusMap.get(c.id) ?? null }));
  }

  /**
   * Dashboard summary for super-admin.
   * Counts ALL expat candidates currently in a visa processing workflow,
   * grouped by their form status (regardless of which role's step they are at).
   */
  async reopenAutoRejectedCandidate(formId: string, actedBy: string) {
    await this.workflowRepository.reopenAutoRejectedForm(formId, actedBy);
  }

  async getAutoRejectedCandidates(params: {
    page: number;
    limit: number;
    search?: string;
    status?: "REJECTED" | "CANCELLED" | "ALL";
  }) {
    const { forms, total } = await this.workflowRepository.getAutoRejectedCandidatesPaginated(params);

    const formIds = forms.map((f) => f.id);
    const candidates =
      formIds.length > 0
        ? await this.candidateRepo.getAllCandidatesByIds(formIds)
        : [];

    const candidateMap = new Map(candidates.map((c) => [c.id, c]));

    const data = forms.map((form) => {
      const candidate = candidateMap.get(form.id);
      const rejectedAt = form.transactions[0]?.actedAt ?? null;
      return {
        formId: form.id,
        candidateName: form.candidateName,
        email: candidate?.email ?? null,
        divisionCode: candidate?.divisionCode ?? null,
        subdivisionCode: candidate?.subdivisionCode ?? null,
        designation: candidate?.positionAppliedFor ?? null,
        employmentType: candidate?.employmentType ?? null,
        contactNumber: candidate?.contactNumber ?? null,
        employeeId: candidate?.employeeId ?? null,
        nationality: candidate?.nationality ?? null,
        status: form.status as "REJECTED" | "CANCELLED",
        rejectedAt,
      };
    });

    return {
      data,
      pagination: {
        total,
        page: params.page,
        limit: params.limit,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  }

  async getDashboardSummary() {
    const visaWorkflowIds = await this.getVisaWorkflowIds();

    const allExpat = await this.workflowRepository.getFormsByCandidateType("EXPAT");

    // Only forms in the visa processing workflows
    const visaForms = allExpat.filter((f) => visaWorkflowIds.has(f.workflowId));

    const candidateIds = visaForms.map((f) => f.id);
    const candidates =
      await this.candidateRepo.getAllCandidatesByIds(candidateIds);

    const leEntryVisaCandidateIds = candidates
      .filter(
        (c) =>
          c.entryType === "LE" ||
          c.entryType === "ENTRY_VISA" ||
          c.entryType === "POEA",
      )
      .map((c) => c.id);

    if (leEntryVisaCandidateIds.length === 0) {
      return {
        total: 0,
        pending: 0,
        approved: 0,
        reverted: 0,
        recentActivity: [],
        lastUpdated: new Date().toISOString(),
      };
    }

    const validForms = visaForms.filter((f) =>
      leEntryVisaCandidateIds.includes(f.id),
    );

    const recentTransactions =
      await this.workflowRepository.getRecentApprovalTransactions(
        leEntryVisaCandidateIds,
        10,
      );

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
      total: validForms.length,
      pending: validForms.filter(
        (f) => f.status === "IN_PROGRESS" || f.status === "PENDING",
      ).length,
      approved: validForms.filter((f) => f.status === "APPROVED").length,
      reverted: validForms.filter((f) => f.status === "REJECTED").length,
      recentActivity,
      lastUpdated: new Date().toISOString(),
    };
  }
}
