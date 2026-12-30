import { BaseService } from "../../../core/BaseService";
import { HrbpHeadDataRepository } from "../repositories/hrbpHead.repository";
import { ClientServiceRepository } from "../repositories/clientService.repository";
import { HrbpHeadService } from "./hrbpHead.service";
import { HrbpService } from "./hrbp.service";
import { WorkflowRepository } from "../repositories/workflow.repository";
import {
  ClientServiceCancellationsQuery,
  ClientServiceCandidatesQuery,
  ClientServiceDashboardQuery,
  ClientServiceEmployeesQuery,
  ClientServiceHealthChecksQuery,
  ClientServicePoliceClearanceQuery,
  ClientServiceRenewalsQuery,
  ClientServiceRvApplicationsQuery,
  ClientServiceVisaApplicationsQuery,
  ClientServiceVisaCancellationsQuery,
} from "../validators/clientService.schema";
import { getDivisionAndSubdivisionNameMaps } from "../../../utils/division-subdivision.helper";
import {
  canonicalNationality,
  matchesNationality,
  nationalityFilterValues,
} from "../../../utils/nationalityAliases";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import {
  generatePoliceClearanceReportExcel,
  PoliceClearanceDetailRow,
} from "../utils/policeClearanceReportExcel";
import {
  classifyDependantApplication,
  classifyVisaApplication,
  classifyVisaHolder,
  isIssuanceStage,
  isPendingPoliceClearanceLetter,
  BATCH_TYPES,
  BATCHED_STAGES,
  BatchKind,
  BatchedStage,
  HOLDER_KINDS,
  HolderKind,
  ISSUANCE_STAGES,
  IssuanceStage,
  PipelineResult,
  resolveCurrentlyWithRole,
  VISA_APPLICATION_STAGE_LABELS,
  VISA_APPLICATION_STAGES,
  VisaApplicationStage,
} from "../utils/visaApplicationPipeline";
import { generateVisaApplicationsReportExcel } from "../utils/visaApplicationsReportExcel";
import {
  classifyHealthCheck,
  HEALTH_CHECK_STAGE_LABELS,
  HEALTH_CHECK_STAGES,
  HEALTH_CHECK_TYPE_LABELS,
  HEALTH_CHECK_TYPES,
  HealthCheckStage,
  HealthCheckType,
  REPORT_TIMEZONE,
  toDayKey,
} from "../utils/healthCheckReport";
import {
  generateHealthChecksReportExcel,
  HealthChecksDetailRow,
} from "../utils/healthChecksReportExcel";
import { generateReportTablesPdf, PdfTable } from "../utils/reportTablePdf";
import { generateReportTablesExcel } from "../utils/reportTableExcel";
import {
  classifyRvApplication,
  RV_APPLICATION_STAGE_LABELS,
  RV_APPLICATION_STAGES,
  RV_APPLICATION_TYPE_LABELS,
  RV_APPLICATION_TYPES,
  RvApplicationStage,
  RvApplicationType,
} from "../utils/rvApplicationReport";
import {
  classifyRenewal,
  RENEWAL_STAGE_LABELS,
  RENEWAL_STAGES,
  RenewalStage,
} from "../utils/renewalReport";
import {
  bucketForRole,
  CANCELLATION_BUCKET_LABELS,
  CANCELLATION_BUCKETS,
  CANCELLATION_OUTCOMES,
  CANCELLATION_SOURCE_LABELS,
  CANCELLATION_SOURCES,
  CancellationBucket,
  CancellationOutcome,
  CancellationSource,
  outcomeFor,
} from "../utils/cancellationReport";
import { Role } from "../../../config/roles";
import {
  classifyVisaCancellation,
  VISA_CANCELLATION_STAGE_LABELS,
  VISA_CANCELLATION_STAGES,
  VisaCancellationStage,
} from "../utils/visaCancellationReport";
import {
  classifyRequest,
  REQUEST_STAGE_LABELS,
  REQUEST_STAGES,
  RequestStage,
} from "../utils/requestPipeline";

interface BaseReportRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  agingDays: number | null;
  link: { kind: "candidate" | "employee"; id: string };
}

type ApplicantKind = "MAIN_APPLICANT" | "DEPENDANT";

/** The visa holder an LE / EV issuance row is about (null on application rows). */
interface VisaHolderInfo {
  kind: HolderKind;
  name: string;
  relation: string | null;
  /** Dependant added to an existing employee, not onboarded with the candidate. */
  addedLater: boolean;
}

interface VisaCancellationRow extends BaseReportRow {
  rvNumber: string | null;
  exitType: string;
  reason: string | null;
  lastWorkingDay: string;
  exitStatus: string;
  batchNumber: string | null;
  submittedToDieDate: string | null;
  stages: VisaCancellationStage[];
}

interface LeReapplyRow extends BaseReportRow {
  submittedDate: string;
  newCommencementDate: string | null;
  currentWith: string | null;
  leBatchNo: string | null;
  pcecRequestNo: string | null;
  leIssuedDate: string | null;
  correction: { reason: string | null; returnedByRole: string | null } | null;
  cancelRemark: string | null;
  stages: RequestStage[];
}

interface CancellationRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  candidateType: "LOCAL" | "EXPAT";
  source: CancellationSource;
  by: CancellationBucket;
  byRole: string | null;
  outcome: CancellationOutcome;
  remark: string | null;
  dateKey: string | null;
  link: { kind: "candidate" | "employee"; id: string };
}

interface RenewalRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  nationality: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  stages: RenewalStage[];
  currentWith: string | null;
  rvNumber: string | null;
  rvExpiryDate: string | null;
  daysToExpiry: number | null;
  contractEndDate: string | null;
  renewalSubmittedDate: string | null;
  pcecRequestNo: string | null;
  correction: { reason: string | null; returnedByRole: string | null; returnedAt: Date } | null;
  agingDays: number | null;
  link: { kind: "employee"; id: string };
}

interface RvApplicationRow {
  id: string;
  name: string;
  mainApplicantName: string;
  employeeNo: string | null;
  passportNumber: string | null;
  relation: string | null;
  nationality: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  type: RvApplicationType;
  stages: RvApplicationStage[];
  batchNo: string;
  requestNo: string | null;
  submittedDate: string;
  issuedDate: string | null;
  rvNumber: string | null;
  rvExpiryDate: string | null;
  agingDays: number | null;
  link: { kind: "employee"; id: string };
}

interface HealthCheckRow extends HealthChecksDetailRow {
  id: string;
  mainApplicantName: string;
  divisionCode: string | null;
  subDivisionCode: string;
  hcDate: Date | null;
  hcDayKey: string | null;
  isHistory: boolean;
  link: { kind: "candidate" | "employee"; id: string };
}

/**
 * Read-only view of employees / candidates for Client Service Head & Team.
 *
 * Data is scoped to the Division / Sub-Division(s) assigned to the caller (see
 * HrbpHeadDataRepository.getDivisionAndSubDivisionCodesByUserId). Listing and
 * shaping is delegated to HrbpHeadService (one-way dependency) so both roles
 * stay consistent; this service adds scope enforcement on detail lookups.
 *
 * Field parity with HRBP Head — including NIC/passport, bank details and
 * compensation — is an explicit, confirmed product decision for this role
 * (see PR discussion), overriding backend.md's general "never return NIC/
 * passport/bank info" rule for CLIENT_SERVICE_HEAD/TEAM specifically. Do not
 * silently narrow this back without the same explicit sign-off.
 */
export class ClientServiceService extends BaseService {
  private hrbpHeadService = new HrbpHeadService();
  private hrbpService = new HrbpService();
  private scopeRepo = new HrbpHeadDataRepository();
  private repo = new ClientServiceRepository();
  private workflowRepo = new WorkflowRepository();

  private async assertInScope(
    userId: string,
    org: { divisionCode: string | null; subdivisionCode: string | null } | null,
    notFoundMessage: string,
  ) {
    // 404 (not 403) for out-of-scope records so ids can't be probed.
    if (!org) this.throwError(notFoundMessage, 404);

    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const inScope =
      !!org.divisionCode &&
      !!org.subdivisionCode &&
      productCodes.includes(org.divisionCode) &&
      lobCodes.includes(org.subdivisionCode);

    if (!inScope) this.throwError(notFoundMessage, 404);
  }

  async getAssignedScope(userId: string, role?: string) {
    // The HR Data Analyst has no Client Service assignment — their reports
    // cover every division (see HrbpHeadDataRepository's scope resolution).
    const subDivisions =
      role === Role.HR_DATA_ANALYST
        ? await this.repo.getAllActiveSubDivisions()
        : await this.repo.getAssignedSubDivisions(userId);
    return subDivisions.map((s) => ({
      subDivisionId: s.id,
      subDivisionCode: s.lobCode,
      subDivisionName: s.lobName,
      divisionId: s.division.id,
      divisionCode: s.division.productCode,
      divisionName: s.division.companyName,
    }));
  }

  async getEmployees(userId: string, query: ClientServiceEmployeesQuery) {
    const result = await this.hrbpHeadService.getAllEmployees(userId, {
      page: query.page,
      limit: query.limit,
      search: query.search,
      divisionCode: query.divisionCode,
      subDivisionCode: query.subDivisionCode,
      employmentStatus: query.employmentStatus,
      department: query.department,
      designation: query.designation,
      activeCarder:
        query.activeCarder === undefined || query.activeCarder === "all"
          ? undefined
          : query.activeCarder === "true",
      isExpat:
        query.isExpat === undefined ? undefined : query.isExpat === "true",
      includeFilterOptions: query.includeFilterOptions === "true",
      fromDate: query.fromDate || undefined,
      toDate: query.toDate || undefined,
      nationality: query.nationality,
    });
    return result;
  }

  async getCandidates(userId: string, query: ClientServiceCandidatesQuery) {
    const result = await this.hrbpHeadService.getAllCandidates(userId, {
      page: query.page,
      limit: query.limit,
      search: query.search,
      divisionCode: query.divisionCode,
      subDivisionCode: query.subDivisionCode,
      candidateType: query.candidateType,
      status: query.status,
      currentRole: query.currentRole,
      fromDate: query.fromDate || undefined,
      toDate: query.toDate || undefined,
      summaryScope: "unfiltered",
      nationality: query.nationality,
    });

    return result;
  }

  /**
   * Same aggregate shape HRBP Head's own dashboard uses (pure counts, no
   * per-person fields) — reused as-is so the dashboard UI is identical.
   */
  async getDashboardSummary(userId: string, query: ClientServiceDashboardQuery = {}) {
    return this.hrbpHeadService.getDashboardSummary(userId, { nationality: query.nationality });
  }

  /**
   * Nationalities of candidates / employees in the caller's scope, for the
   * nationality filter — standard labels, each listed once.
   */
  async getNationalities(userId: string) {
    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const raw = await this.repo.findDistinctNationalities(productCodes, lobCodes);

    const byKey = new Map<string, string>();
    for (const value of raw) {
      if (!value?.trim()) continue;
      const label = canonicalNationality(value);
      if (!byKey.has(label.toLowerCase())) byKey.set(label.toLowerCase(), label);
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b));
  }

  /** Divisions + assigned sub-divisions, for the division/sub-division filter dropdowns. */
  async getDivisions(userId: string) {
    return this.hrbpService.getAllDivisions(userId);
  }

  async getEmployeeDetails(userId: string, employeeId: string) {
    await this.assertInScope(
      userId,
      await this.repo.findEmployeeOrgCodes(employeeId),
      "EMPLOYEE_NOT_FOUND",
    );

    // Passed through as-is (department/designation stay nested objects) so
    // this feeds the exact same frontend detail view HRBP Head uses.
    return this.hrbpHeadService.getEmployeeDetails(userId, employeeId);
  }

  async getCandidateDetails(userId: string, candidateId: string) {
    await this.assertInScope(
      userId,
      await this.repo.findCandidateOrgCodes(candidateId),
      "CANDIDATE_NOT_FOUND",
    );

    // Passed through as-is (department/designation stay nested objects) so
    // this feeds the exact same frontend detail view HRBP Head uses.
    const [candidate, workflow] = await Promise.all([
      this.hrbpHeadService.getReview(candidateId),
      this.hrbpHeadService.getCandidateWorkflowDetails(candidateId),
    ]);

    return { candidate, workflow };
  }

  /**
   * Missing police clearance report for the caller's scope, broken down per
   * sub-division. A candidate is listed once they have accepted the offer
   * (the point from which the upload is due) and still have no police
   * clearance on file; rejected / cancelled onboardings are excluded.
   */
  async getPoliceClearanceReport(
    userId: string,
    query: ClientServicePoliceClearanceQuery,
    options: { paginate?: boolean } = {},
  ) {
    const { paginate = true } = options;
    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    // Narrow to the requested division / sub-division, never beyond scope.
    const scopedProducts = query.divisionCode
      ? productCodes.filter((c) => c === query.divisionCode)
      : productCodes;
    const scopedLobs = query.subDivisionCode
      ? lobCodes.filter((c) => c === query.subDivisionCode)
      : lobCodes;
    const nationalities = nationalityFilterValues(query.nationality);

    const candidates = await this.repo.findCandidatesWithoutPoliceClearance(
      scopedProducts,
      scopedLobs,
      nationalities,
    );

    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        candidates.map((c) => c.divisionCode),
        candidates.map((c) => c.subdivisionCode),
      );

    let rows = candidates.map((c) => {
      const selfMissing = c.documents.length === 0;
      const missingDependents = c.visaImmigration
        .filter((vi) => vi.documents.length === 0)
        .map((vi) => ({
          id: vi.id,
          name: vi.passportFullName,
          relation: vi.relationWithCandidate,
        }));

      return {
        candidateId: c.id,
        candidateName: c.fullName,
        candidateType: c.isExpat ? "EXPAT" : "LOCAL",
        nationality: c.nationality ?? null,
        positionAppliedFor: c.positionAppliedFor,
        email: c.email,
        contactNumber: c.contactNumber,
        divisionCode: c.divisionCode,
        divisionName: divisionMap[c.divisionCode ?? ""] ?? c.divisionCode ?? "",
        subDivisionCode: c.subdivisionCode ?? "",
        subDivisionName:
          subdivisionMap[c.subdivisionCode ?? ""] ?? c.subdivisionCode ?? "",
        selfMissing,
        missingDependents,
      };
    });

    if (query.candidateType) {
      rows = rows.filter((r) => r.candidateType === query.candidateType);
    }

    rows.sort(
      (a, b) =>
        a.subDivisionName.localeCompare(b.subDivisionName) ||
        a.candidateName.localeCompare(b.candidateName),
    );

    const bySubDivision = new Map<
      string,
      {
        divisionName: string;
        divisionCode: string;
        subDivisionName: string;
        subDivisionCode: string;
        missingCount: number;
      }
    >();
    for (const r of rows) {
      const entry = bySubDivision.get(r.subDivisionCode) ?? {
        divisionName: r.divisionName,
        divisionCode: r.divisionCode ?? "",
        subDivisionName: r.subDivisionName,
        subDivisionCode: r.subDivisionCode,
        missingCount: 0,
      };
      entry.missingCount += 1;
      bySubDivision.set(r.subDivisionCode, entry);
    }

    const totals = { missing: rows.length };
    const subDivisions = [...bySubDivision.values()];

    if (!paginate) {
      return {
        generatedAt: new Date(),
        totals,
        subDivisions,
        rows,
      };
    }

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, totalPages);
    const pageRows = rows.slice((page - 1) * query.limit, page * query.limit);

    return {
      generatedAt: new Date(),
      totals,
      subDivisions,
      rows: pageRows,
      pagination: { page, limit: query.limit, total, totalPages },
    };
  }

  /**
   * "New Visa Applications" report: every expat candidate in the caller's
   * scope placed on the visa pipeline (Division Head → Visa Review / Approval
   * / Head → PC letter → WO confirmation → PCEC → DIE → LE / EV issued).
   * Computed live from workflow + batch state, so a correction drops off as
   * soon as the division resubmits.
   *
   * Totals and the sub-division breakdown honour the division / search
   * filters; `stage` only narrows the listed rows.
   */
  async getVisaApplicationsReport(
    userId: string,
    query: ClientServiceVisaApplicationsQuery,
    options: { paginate?: boolean } = {},
  ) {
    const { paginate = true } = options;
    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const scopedProducts = query.divisionCode
      ? productCodes.filter((c) => c === query.divisionCode)
      : productCodes;
    const scopedLobs = query.subDivisionCode
      ? lobCodes.filter((c) => c === query.subDivisionCode)
      : lobCodes;
    const nationalities = nationalityFilterValues(query.nationality);

    const [
      candidates,
      dependantForms,
      employeePcecItems,
      employeeDieItems,
      employeeDependantVisas,
    ] = await Promise.all([
      this.repo.findVisaPipelineCandidates(scopedProducts, scopedLobs, nationalities),
      this.repo.findDependantPipelineForms(scopedProducts, scopedLobs, nationalities),
      this.repo.findPendingEmployeePcecItems(scopedProducts, scopedLobs, nationalities),
      this.repo.findPendingEmployeeDieItems(scopedProducts, scopedLobs, nationalities),
      this.repo.findEmployeeDependantVisaHolders(scopedProducts, scopedLobs, nationalities),
    ]);
    const forms = await this.workflowRepo.getFormsWithFullHistoryByIds(
      candidates.map((c) => c.id),
    );
    const formById = new Map(forms.map((f) => [f.id, f]));

    const dependantEmployees = [
      ...dependantForms.flatMap((f) => (f.employee ? [f.employee] : [])),
      ...employeePcecItems.flatMap((i) => (i.employee ? [i.employee] : [])),
      ...employeeDieItems.flatMap((i) => (i.employee ? [i.employee] : [])),
      ...employeeDependantVisas.map((v) => v.employee),
    ];
    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        [
          ...candidates.map((c) => c.divisionCode),
          ...dependantEmployees.map((e) => e.divisionCode),
        ],
        [
          ...candidates.map((c) => c.subdivisionCode),
          ...dependantEmployees.map((e) => e.subdivisionCode),
        ],
      );

    const now = new Date();
    const search = query.search?.trim().toLowerCase();
    const daysSinceDate = (d: Date) =>
      Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86_400_000));

    // Per-holder LE / EV issuance of each listed candidate, plus when the
    // candidate was first sent to DIE (aging of holders not yet issued).
    const candidateHolders = new Map<
      string,
      { holders: PipelineResult["holders"]; sentToDieAt: Date | null }
    >();

    const allRows = candidates.flatMap((c) => {
      const form = formById.get(c.id);
      const pcDocs = {
        hasSelfPoliceClearance: c.documents.some(
          (d) => d.documentType === DOCUMENT_TYPES.POLICE_CLEARANCE,
        ),
        hasApprovedPoliceClearanceLetter: c.documents.some(
          (d) => d.documentType === DOCUMENT_TYPES.OFFER_LETTER_EXPAT,
        ),
        visaImmigration: c.visaImmigration,
      };
      // Rejected / cancelled applications belong to the cancellations report,
      // but still count as Pending PC Letter — the Visa Team Head's pending
      // tab lists them regardless of workflow state.
      const outsidePipeline =
        !form || form.status === "REJECTED" || form.status === "CANCELLED";
      if (outsidePipeline && !isPendingPoliceClearanceLetter(pcDocs)) {
        return [];
      }

      const self = c.visaImmigration.find(
        (v) => v.relationWithCandidate === "SELF",
      );
      const passportNumber = self?.passportNumber ?? c.nicOrPassport ?? null;

      if (search) {
        const haystack = [
          c.fullName,
          c.employeeNo,
          c.nicOrPassport,
          ...c.visaImmigration.map((v) => v.passportNumber),
        ];
        if (!haystack.some((v) => v?.toLowerCase().includes(search))) return [];
      }

      const currentRole = form
        ? (form.workflow.steps.find((s) => s.stepOrder === form.currentStepOrder)
            ?.role ?? null)
        : null;

      const { holders, ...result } = classifyVisaApplication({
        form: {
          status: form?.status ?? "NOT_STARTED",
          currentStepOrder: form?.currentStepOrder ?? 0,
          currentRole,
          transactions: form?.transactions ?? [],
        },
        candidate: {
          createdAt: c.createdAt,
          entryType: c.entryType,
          hasOpenLeReapply: c.candidateEvents.length > 0,
          isLeVisaIssued: c.isLeVisaIssued,
          isEntryVisaIssued: c.isEntryVisaIssued,
          isRvIssued: c.isRvIssued,
          ...pcDocs,
          hasApprovedSelfPoliceClearance: c.documents.some(
            (d) => d.documentType === DOCUMENT_TYPES.POLICE_CLEARANCE && d.isApproved,
          ),
          pcecBatches: c.pcecRequestItems.map((i) => i.pcecBatch),
          dieBatches: c.dieRequestCandidates.map((d) => d.dieRequestBatch),
          woConfirmation: c.pcecCoverLetterApproval && {
            ...c.pcecCoverLetterApproval,
            isHold: c.documents.some(
              (d) => d.documentType === DOCUMENT_TYPES.PCEC_COVER_LETTER && d.isHold,
            ),
          },
        },
        now,
        expiryWindowDays: query.expiryWindowDays,
      });
      // Outside the live pipeline only the PC-letter stage applies.
      if (outsidePipeline) result.stages = ["PENDING_PC_LETTER"];
      else {
        const dieDates = c.dieRequestCandidates.map((d) => d.createdAt.getTime());
        candidateHolders.set(c.id, {
          holders,
          sentToDieAt: dieDates.length ? new Date(Math.min(...dieDates)) : null,
        });
      }

      const pendingPcec = result.stages.includes("PENDING_PCEC")
        ? c.pcecRequestItems.find((i) => i.pcecBatch.status === "OPEN" && !i.pcecBatch.isApproved)
        : undefined;
      const pendingDie = result.stages.includes("PENDING_DIE")
        ? c.dieRequestCandidates.find((d) => d.dieRequestBatch.status === "OPEN")
        : undefined;

      return [
        {
          id: c.id,
          applicantType: "MAIN_APPLICANT" as ApplicantKind,
          link: { kind: "candidate", id: c.id } as BaseReportRow["link"],
          candidateName: c.fullName,
          dependants: [] as string[],
          pcecBatchType: (pendingPcec ? "CANDIDATE" : null) as BatchKind | null,
          pcecRequestNo: pendingPcec?.pcecBatch.requestNo ?? null,
          dieBatchType: (pendingDie?.dieRequestBatch.batchType ?? null) as BatchKind | null,
          diePcecRefNo: pendingDie?.dieRequestBatch.pcecRefNo ?? null,
          batchPurpose: null as string | null,
          employeeNo: c.employeeNo,
          passportNumber,
          nationality: c.nationality ?? null,
          divisionCode: c.divisionCode,
          divisionName: divisionMap[c.divisionCode ?? ""] ?? c.divisionCode ?? "",
          subDivisionCode: c.subdivisionCode ?? "",
          subDivisionName:
            subdivisionMap[c.subdivisionCode ?? ""] ?? c.subdivisionCode ?? "",
          formStatus: form?.status ?? "NOT_STARTED",
          currentRole: resolveCurrentlyWithRole(currentRole, result.stages),
          holder: null as VisaHolderInfo | null,
          ...result,
        },
      ];
    });

    // Dependant onboarding: one row per in-flight form, shown under the
    // employee the dependants are being added to.
    const dependantRows = dependantForms.flatMap((f) => {
      const e = f.employee;
      if (!e) return [];
      if (search) {
        const haystack = [
          e.fullName,
          e.employeeNo,
          e.nicOrPassport,
          ...e.visaImmigration.flatMap((v) => [v.passportFullName, v.passportNumber]),
        ];
        if (!haystack.some((v) => v?.toLowerCase().includes(search))) return [];
      }

      const currentRole =
        f.workflow.steps.find((s) => s.stepOrder === f.currentStepOrder)?.role ?? null;
      const result = classifyDependantApplication({
        form: {
          status: f.status,
          currentStepOrder: f.currentStepOrder,
          currentRole,
          transactions: f.transactions,
        },
        now,
      });

      return [
        {
          id: f.id,
          applicantType: "DEPENDANT" as ApplicantKind,
          link: { kind: "employee", id: e.id } as BaseReportRow["link"],
          candidateName: e.fullName,
          dependants: e.visaImmigration
            .map((v) => v.passportFullName)
            .filter((n): n is string => !!n),
          pcecBatchType: null as BatchKind | null,
          pcecRequestNo: null as string | null,
          dieBatchType: null as BatchKind | null,
          diePcecRefNo: null as string | null,
          batchPurpose: null as string | null,
          employeeNo: e.employeeNo,
          passportNumber: e.nicOrPassport,
          nationality: e.nationality ?? null,
          divisionCode: e.divisionCode,
          divisionName: divisionMap[e.divisionCode] ?? e.divisionCode,
          subDivisionCode: e.subdivisionCode ?? "",
          subDivisionName:
            subdivisionMap[e.subdivisionCode ?? ""] ?? e.subdivisionCode ?? "",
          formStatus: f.status as string,
          currentRole,
          holder: null as VisaHolderInfo | null,
          woCancelReason: null,
          leExpiryDate: null,
          evExpiryDate: null,
          ...result,
        },
      ];
    });
    allRows.push(...dependantRows);

    // Existing employees waiting in a PCEC / DIE batch — dependant onboarding
    // or RV renewal / restamping. They are not new applications, so they only
    // feed that stage's count and view, never the application totals.
    type EmployeeBatchItem = {
      id: string;
      createdAt: Date;
      employee: (typeof employeePcecItems)[number]["employee"];
    };
    const toEmployeeBatchRow = (
      i: EmployeeBatchItem,
      stage: BatchedStage,
      batch: { batchType: string; refNo: string | null; purpose: string | null },
    ) => {
      const e = i.employee;
      if (!e) return [];
      if (search) {
        const haystack = [
          e.fullName,
          e.employeeNo,
          e.nicOrPassport,
          ...e.visaImmigration.flatMap((v) => [v.passportFullName, v.passportNumber]),
        ];
        if (!haystack.some((v) => v?.toLowerCase().includes(search))) return [];
      }
      const isDependantBatch = batch.batchType === "DEPENDANT";
      const self = e.visaImmigration.find((v) => v.relationWithCandidate === "SELF");
      const batchType = batch.batchType as BatchKind;

      return [
        {
          id: i.id,
          applicantType: (isDependantBatch ? "DEPENDANT" : "MAIN_APPLICANT") as ApplicantKind,
          link: { kind: "employee", id: e.id } as BaseReportRow["link"],
          candidateName: e.fullName,
          dependants: isDependantBatch
            ? e.visaImmigration
                .filter((v) => v.relationWithCandidate && v.relationWithCandidate !== "SELF")
                .map((v) => v.passportFullName)
                .filter((n): n is string => !!n)
            : [],
          pcecBatchType: stage === "PENDING_PCEC" ? batchType : null,
          pcecRequestNo: stage === "PENDING_PCEC" ? batch.refNo : null,
          dieBatchType: stage === "PENDING_DIE" ? batchType : null,
          diePcecRefNo: stage === "PENDING_DIE" ? batch.refNo : null,
          batchPurpose: batch.purpose,
          employeeNo: e.employeeNo,
          passportNumber: self?.passportNumber ?? e.nicOrPassport,
          nationality: e.nationality ?? null,
          divisionCode: e.divisionCode,
          divisionName: divisionMap[e.divisionCode] ?? e.divisionCode,
          subDivisionCode: e.subdivisionCode ?? "",
          subDivisionName:
            subdivisionMap[e.subdivisionCode ?? ""] ?? e.subdivisionCode ?? "",
          formStatus: "APPROVED",
          currentRole: null as string | null,
          holder: null as VisaHolderInfo | null,
          stages: [stage] as VisaApplicationStage[],
          correction: null,
          woCancelReason: null,
          leExpiryDate: null,
          evExpiryDate: null,
          // Waiting since the employee was added to the batch.
          agingDays: Math.max(0, Math.floor((now.getTime() - i.createdAt.getTime()) / 86_400_000)),
        },
      ];
    };
    const employeeBatchRows = [
      ...employeePcecItems.flatMap((i) =>
        toEmployeeBatchRow(i, "PENDING_PCEC", {
          batchType: i.pcecBatch.batchType,
          refNo: i.pcecBatch.requestNo,
          purpose: i.pcecBatch.purpose,
        }),
      ),
      ...employeeDieItems.flatMap((i) =>
        toEmployeeBatchRow(i, "PENDING_DIE", {
          batchType: i.dieRequestBatch.batchType,
          refNo: i.dieRequestBatch.pcecRefNo,
          purpose: null,
        }),
      ),
    ];

    // LE / EV issuance is reported per visa holder: one row for the candidate
    // and each dependant onboarded with them (their visa records carry the
    // issue date), aged from issue — or from DIE submission while not issued.
    const candidateHolderRows = allRows.flatMap((r) => {
      const entry = r.link.kind === "candidate" ? candidateHolders.get(r.id) : undefined;
      if (!entry) return [];
      return entry.holders
        .filter((h) => h.stages.length > 0)
        .map((h) => {
          const isSelf = h.visa.relationWithCandidate === "SELF";
          const issuedAt = h.visa.landingEndorsementIssuedDate ?? entry.sentToDieAt;
          return {
            ...r,
            id: h.visa.id,
            applicantType: (isSelf ? "MAIN_APPLICANT" : "DEPENDANT") as ApplicantKind,
            passportNumber: h.visa.passportNumber as string | null,
            nationality: isSelf ? r.nationality : (h.visa.passportNationality ?? r.nationality),
            holder: {
              kind: isSelf ? "CANDIDATE" : "DEPENDANT",
              name: isSelf ? r.candidateName : h.visa.passportFullName,
              relation: h.visa.relationWithCandidate,
              addedLater: false,
            } as VisaHolderInfo | null,
            pcecBatchType: null,
            pcecRequestNo: null,
            dieBatchType: null,
            diePcecRefNo: null,
            correction: null,
            woCancelReason: null,
            stages: h.stages,
            leExpiryDate: h.leExpiryDate,
            evExpiryDate: h.evExpiryDate,
            agingDays: issuedAt ? daysSinceDate(issuedAt) : r.agingDays,
          };
        });
    });

    // Dependants added to an existing employee after onboarding. Records
    // copied over from the employee's own onboarding are already counted
    // above as candidate holders, so they are skipped by passport.
    const employeeHolderRows = employeeDependantVisas.flatMap((v) => {
      const e = v.employee;
      const onboardedPassports = new Set(
        e.candidate?.visaImmigration.map((p) => p.passportNumber) ?? [],
      );
      if (onboardedPassports.has(v.passportNumber)) return [];
      if (search) {
        const haystack = [e.fullName, e.employeeNo, v.passportFullName, v.passportNumber];
        if (!haystack.some((s) => s?.toLowerCase().includes(search))) return [];
      }

      const rvIssued = !!v.isRvIssued || !!v.residenceVisaIssuedDate;
      const die =
        e.dieRequestCandidate.find((d) => d.dieRequestBatch.batchType === "DEPENDANT") ?? null;
      const result = classifyVisaHolder({
        visa: v,
        // Dependant LE / EV follows the employee's entry type, LE when unset —
        // as on the dependant invitation letter.
        entryType: e.entryType ?? "LE",
        issueFlags: null,
        inDie: !!die && !rvIssued,
        expiryClosed: rvIssued,
        now,
        expiryWindowDays: query.expiryWindowDays,
      });
      if (!result.stages.length) return [];

      const agingFrom = v.landingEndorsementIssuedDate ?? die?.createdAt ?? null;
      return [
        {
          id: v.id,
          applicantType: "DEPENDANT" as ApplicantKind,
          link: { kind: "employee", id: e.id } as BaseReportRow["link"],
          candidateName: e.fullName,
          dependants: [] as string[],
          pcecBatchType: null as BatchKind | null,
          pcecRequestNo: null as string | null,
          dieBatchType: null as BatchKind | null,
          diePcecRefNo: null as string | null,
          batchPurpose: null as string | null,
          employeeNo: e.employeeNo,
          passportNumber: v.passportNumber,
          nationality: v.passportNationality ?? e.nationality ?? null,
          divisionCode: e.divisionCode,
          divisionName: divisionMap[e.divisionCode] ?? e.divisionCode,
          subDivisionCode: e.subdivisionCode ?? "",
          subDivisionName:
            subdivisionMap[e.subdivisionCode ?? ""] ?? e.subdivisionCode ?? "",
          formStatus: "APPROVED",
          currentRole: null as string | null,
          holder: {
            kind: "DEPENDANT",
            name: v.passportFullName,
            relation: v.relationWithCandidate,
            addedLater: true,
          } as VisaHolderInfo | null,
          stages: result.stages,
          correction: null,
          woCancelReason: null,
          leExpiryDate: result.leExpiryDate,
          evExpiryDate: result.evExpiryDate,
          agingDays: agingFrom ? daysSinceDate(agingFrom) : 0,
        },
      ];
    });
    // Candidates / employee holders were fetched when they or any dependant
    // match; keep each row by its own nationality (a dependant's passport).
    const keepByNationality = <T extends { nationality: string | null }>(list: T[]) =>
      list.splice(
        0,
        list.length,
        ...list.filter((r) => matchesNationality(r.nationality, nationalities)),
      );
    keepByNationality(allRows);
    keepByNationality(candidateHolderRows);
    keepByNationality(employeeHolderRows);
    const holderRows = [...candidateHolderRows, ...employeeHolderRows];
    type ReportRow =
      | (typeof allRows)[number]
      | (typeof employeeBatchRows)[number]
      | (typeof holderRows)[number];

    const emptyCounts = () =>
      Object.fromEntries(VISA_APPLICATION_STAGES.map((s) => [s, 0])) as Record<
        VisaApplicationStage,
        number
      >;

    const totals = emptyCounts();
    const bySubDivision = new Map<
      string,
      {
        divisionName: string;
        divisionCode: string;
        subDivisionName: string;
        subDivisionCode: string;
        total: number;
        dependantTotal: number;
        counts: Record<VisaApplicationStage, number>;
      }
    >();
    const subDivisionEntry = (r: ReportRow) => {
      const entry = bySubDivision.get(r.subDivisionCode) ?? {
        divisionName: r.divisionName,
        divisionCode: r.divisionCode ?? "",
        subDivisionName: r.subDivisionName,
        subDivisionCode: r.subDivisionCode,
        total: 0,
        dependantTotal: 0,
        counts: emptyCounts(),
      };
      bySubDivision.set(r.subDivisionCode, entry);
      return entry;
    };
    const countStage = (
      entry: ReturnType<typeof subDivisionEntry>,
      s: VisaApplicationStage,
    ) => {
      entry.counts[s] += 1;
      totals[s] += 1;
    };
    for (const r of allRows) {
      const entry = subDivisionEntry(r);
      if (r.applicantType === "DEPENDANT") entry.dependantTotal += 1;
      else entry.total += 1;
      // Issuance stages are counted per holder below.
      for (const s of r.stages) if (!isIssuanceStage(s)) countStage(entry, s);
    }
    // Employee batch rows and holder rows only feed their stage counts,
    // never the application totals.
    for (const r of [...employeeBatchRows, ...holderRows]) {
      const entry = subDivisionEntry(r);
      for (const s of r.stages) countStage(entry, s);
    }

    const holderTotals = Object.fromEntries(
      ISSUANCE_STAGES.map((stage) => [
        stage,
        Object.fromEntries(
          HOLDER_KINDS.map((k) => [
            k,
            holderRows.filter((r) => r.stages.includes(stage) && r.holder?.kind === k).length,
          ]),
        ),
      ]),
    ) as Record<IssuanceStage, Record<HolderKind, number>>;

    // Batch type of a row within a PCEC / DIE view (null = not in that stage).
    const batchTypeIn = (r: (typeof allRows)[number], stage: BatchedStage) =>
      stage === "PENDING_PCEC" ? r.pcecBatchType : r.dieBatchType;
    const batchedRows = (stage: BatchedStage) => [
      ...allRows.filter((r) => r.stages.includes(stage)),
      ...employeeBatchRows.filter((r) => r.stages.includes(stage)),
    ];
    const batchTotals = Object.fromEntries(
      BATCHED_STAGES.map((stage) => {
        const stageRows = batchedRows(stage);
        return [
          stage,
          Object.fromEntries(
            BATCH_TYPES.map((t) => [t, stageRows.filter((r) => batchTypeIn(r, stage) === t).length]),
          ),
        ];
      }),
    ) as Record<BatchedStage, Record<BatchKind, number>>;

    const batchedStage = BATCHED_STAGES.find((s) => s === query.stage);
    const issuanceStage = query.stage && isIssuanceStage(query.stage) ? query.stage : undefined;
    let rows: ReportRow[] = batchedStage
      ? batchedRows(batchedStage).filter(
          (r) => !query.batchType || batchTypeIn(r, batchedStage) === query.batchType,
        )
      : issuanceStage
        ? holderRows.filter(
            (r) =>
              r.stages.includes(issuanceStage) &&
              (!query.holderType || r.holder?.kind === query.holderType),
          )
        : query.stage
          ? allRows.filter((r) => r.stages.includes(query.stage!))
          : allRows;
    // Longest-waiting first so aging items surface at the top.
    rows = rows.sort(
      (a, b) =>
        b.agingDays - a.agingDays || a.candidateName.localeCompare(b.candidateName),
    );

    const subDivisions = [...bySubDivision.values()].sort((a, b) =>
      a.subDivisionName.localeCompare(b.subDivisionName),
    );
    const base = {
      generatedAt: now,
      expiryWindowDays: query.expiryWindowDays,
      totalApplications: allRows.length - dependantRows.length,
      totalDependantApplications: dependantRows.length,
      totals,
      batchTotals,
      holderTotals,
      subDivisions,
    };

    if (!paginate) return { ...base, rows };

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, totalPages);
    return {
      ...base,
      rows: rows.slice((page - 1) * query.limit, page * query.limit),
      pagination: { page, limit: query.limit, total, totalPages },
    };
  }

  async exportVisaApplicationsReport(
    userId: string,
    query: ClientServiceVisaApplicationsQuery,
  ) {
    const report = await this.getVisaApplicationsReport(userId, query, {
      paginate: false,
    });
    if (query.format === "xlsx") {
      return generateVisaApplicationsReportExcel(
        report.totals,
        report.subDivisions,
        report.rows,
      );
    }

    const label = (s: VisaApplicationStage) => VISA_APPLICATION_STAGE_LABELS[s];
    return generateReportTablesPdf(
      "New Visa Applications",
      `${report.totalApplications} applications · expiring window ${report.expiryWindowDays} days · generated ${toDayKey(report.generatedAt)} (${REPORT_TIMEZONE})`,
      [
        {
          title: "Summary",
          columns: [
            { header: "Stage", width: 3 },
            { header: "Count", width: 1 },
          ],
          rows: VISA_APPLICATION_STAGES.map((s) => [label(s), report.totals[s]]),
        },
        {
          title: "By Sub-Division",
          columns: [
            { header: "Division", width: 2.5 },
            { header: "Sub-Division", width: 2.5 },
            { header: "Applications", width: 1.2 },
            { header: "Div Head", width: 1 },
            { header: "Visa", width: 1 },
            { header: "Correction", width: 1.1 },
            { header: "PC Letter", width: 1 },
            { header: "PCEC", width: 1 },
            { header: "DIE", width: 1 },
            { header: "Issued", width: 1 },
            { header: "Expiring", width: 1 },
            { header: "Reapply Due", width: 1.1 },
            { header: "Dependants", width: 1.1 },
          ],
          rows: report.subDivisions.map((s) => {
            const c = s.counts;
            return [
              s.divisionName,
              s.subDivisionName,
              s.total,
              c.PENDING_DIVISION_HEAD,
              c.PENDING_VISA_REVIEW + c.PENDING_VISA_APPROVAL + c.PENDING_VISA_HEAD,
              c.CORRECTION_WITH_DIVISION,
              c.PENDING_PC_LETTER,
              c.PENDING_PCEC,
              c.PENDING_DIE,
              c.LE_ISSUED + c.EV_ISSUED,
              c.LE_EXPIRING + c.EV_EXPIRING,
              c.LE_EXPIRED + c.EV_EXPIRED,
              s.dependantTotal,
            ];
          }),
        },
        {
          title: "Applications",
          columns: [
            { header: "Candidate", width: 2.4 },
            { header: "Emp No", width: 1.1 },
            { header: "Passport", width: 1.4 },
            { header: "Nationality", width: 1.3 },
            { header: "Sub-Division", width: 2 },
            { header: "With", width: 1.6 },
            { header: "Stages", width: 3.2 },
            { header: "Remark", width: 3 },
            { header: "Aging (days)", width: 1 },
          ],
          rows: report.rows.map((r) => [
            r.holder
              ? r.holder.kind === "DEPENDANT"
                ? `${r.holder.name} (${r.holder.relation ?? "Dependant"} of ${r.candidateName})`
                : r.holder.name
              : r.applicantType === "DEPENDANT"
                ? `${r.candidateName} (Dependants${r.dependants.length ? `: ${r.dependants.join(", ")}` : ""})`
                : r.candidateName,
            r.employeeNo ?? "",
            r.passportNumber ?? "",
            r.nationality ?? "",
            r.subDivisionName,
            r.currentRole ?? "",
            r.stages.map(label).join(", "),
            r.correction
              ? `Returned by ${r.correction.returnedByRole}: ${r.correction.reason ?? "No reason given"}`
              : (r.woCancelReason ?? ""),
            r.agingDays,
          ]),
        },
      ],
    );
  }

  /**
   * Health Checks report: one row per health check (main applicant or
   * dependent) for candidates and employees in scope — current bookings plus
   * archived HC history from past renewal cycles, so completed counts stay
   * right in daily / monthly views.
   *
   * Totals, type totals, sub-division breakdown and timeline honour the
   * division / search / type / period filters; `stage` only narrows the list.
   */
  async getHealthChecksReport(
    userId: string,
    query: ClientServiceHealthChecksQuery,
    options: { paginate?: boolean } = {},
  ) {
    const { paginate = true } = options;
    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const scopedProducts = query.divisionCode
      ? productCodes.filter((c) => c === query.divisionCode)
      : productCodes;
    const scopedLobs = query.subDivisionCode
      ? lobCodes.filter((c) => c === query.subDivisionCode)
      : lobCodes;
    const nationalities = nationalityFilterValues(query.nationality);

    const [candidates, employees] = await Promise.all([
      this.repo.findHealthCheckCandidates(scopedProducts, scopedLobs, nationalities),
      this.repo.findHealthCheckEmployees(scopedProducts, scopedLobs, nationalities),
    ]);

    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        [...candidates, ...employees].map((p) => p.divisionCode),
        [...candidates, ...employees].map((p) => p.subdivisionCode),
      );

    const now = new Date();
    const fmt = (d: Date | null) => (d ? toDayKey(d) : null);

    type Person = (typeof candidates)[number] | (typeof employees)[number];
    type Visa = Person["visaImmigration"][number];

    const allRows: HealthCheckRow[] = [];

    const pushVisaRows = (
      person: Person,
      kind: "candidate" | "employee",
      purpose: "NEW" | "RENEWAL",
      mainInBatch: boolean,
    ) => {
      const isScheduled = (v: Visa) => !!v.healthCheckAppointment && !!v.healthCheckAppointmentTime;
      // HCU slot-confirm lists the main applicant when ANY of their visa
      // records (self or dependant) has an HC date + time; the row then shows
      // that record's schedule.
      const scheduledVisa = (person.visaImmigration as Visa[]).find(isScheduled) ?? null;

      for (const vi of person.visaImmigration as Visa[]) {
        const isSelf = vi.relationWithCandidate === "SELF" || vi.relationWithCandidate === null;

        // Same rules as the Division ER LE Arrival & HCU "Not Available" tabs
        // (CandidateRepository.get*WithLeVisaIssuedByScopePaginated): the main
        // applicant's flag lives on the person, a dependant's on its visa record.
        const slotNotAvailable = isSelf
          ? !!person.hcuSlotNotAvailable && (kind === "candidate" || !!person.isLeVisaIssued)
          : kind === "employee" && !!vi.hcuSlotNotAvailable && !!person.isLeVisaIssued;

        // Same rules as the Visa Team HCU slot-confirm "Pending" tabs
        // (CandidateRepository.get*ForHcuSlotConfirmPaginated). Candidates are
        // already HCU-eligible; candidate dependants have no slot-confirm tab.
        const awaitingSlotConfirm = isSelf
          ? !!scheduledVisa &&
            !!person.arrivalDateTime &&
            (kind === "candidate" || !!person.isLeVisaIssued) &&
            !person.hcuAppointmentConfirm
          : kind === "employee" &&
            isScheduled(vi) &&
            !!vi.arrivalDateTime &&
            !!person.isLeVisaIssued &&
            !vi.hcuAppointmentConfirm;

        const hasActivity =
          !!vi.healthCheckAppointment ||
          !!vi.healthCheckResultStatus ||
          !!vi.healthCheckPassedDate ||
          slotNotAvailable ||
          awaitingSlotConfirm;
        if (!hasActivity && !(isSelf && mainInBatch)) continue;

        // Main applicant awaiting on a dependant's schedule shows that schedule,
        // as the slot-confirm page does.
        const scheduleVisa =
          isSelf && awaitingSlotConfirm && !isScheduled(vi) ? scheduledVisa! : vi;

        const result = classifyHealthCheck({
          isDependent: !isSelf,
          purpose,
          appointmentDate: vi.healthCheckAppointment,
          bookingConfirmed:
            !!vi.hcuAppointmentConfirm || (isSelf && !!person.hcuAppointmentConfirm),
          slotNotAvailable,
          awaitingSlotConfirm,
          resultStatus: vi.healthCheckResultStatus,
          passedDate: vi.healthCheckPassedDate,
          now,
        });

        allRows.push({
          id: vi.id,
          name: isSelf ? person.fullName : vi.passportFullName,
          mainApplicantName: person.fullName,
          employeeNo: person.employeeNo,
          passportNumber: vi.passportNumber,
          relation: isSelf ? "SELF" : vi.relationWithCandidate,
          // A dependant's own nationality is the one on their passport.
          nationality: (isSelf ? person.nationality : vi.passportNationality) ?? null,
          divisionCode: person.divisionCode,
          divisionName: divisionMap[person.divisionCode ?? ""] ?? person.divisionCode ?? "",
          subDivisionCode: person.subdivisionCode ?? "",
          subDivisionName:
            subdivisionMap[person.subdivisionCode ?? ""] ?? person.subdivisionCode ?? "",
          appointmentDate: fmt(scheduleVisa.healthCheckAppointment),
          appointmentTime:
            scheduleVisa.hcuBookedAppointmentTime ?? scheduleVisa.healthCheckAppointmentTime ?? null,
          resultStatus: vi.healthCheckResultStatus,
          completedDate: fmt(vi.healthCheckPassedDate),
          hcDayKey: fmt(result.hcDate),
          isHistory: false,
          link: { kind, id: person.id },
          ...result,
        });
      }
    };

    for (const c of candidates) {
      const purpose = c.hcuBatchItems.some((i) => i.batch.purpose === "RENEWAL")
        ? "RENEWAL"
        : "NEW";
      const mainInBatch = c.hcuBatchItems.some((i) => i.batch.batchType !== "DEPENDANT");
      pushVisaRows(c, "candidate", purpose, mainInBatch);
    }

    for (const e of employees) {
      // Latest HCU batch (an employee can be in several across renewals)
      const batch = e.HcuBatchItem[0]?.batch;
      // An employee with archived HC history has been through a cycle before,
      // so their current HC is a renewal even before the HCU batch exists.
      const purpose =
        batch?.purpose === "RENEWAL" || e.healthCheckHistories.length > 0
          ? "RENEWAL"
          : "NEW";
      pushVisaRows(e, "employee", purpose, !!batch && batch.batchType !== "DEPENDANT");

      for (const h of e.healthCheckHistories) {
        const relation = h.visaImmigration?.relationWithCandidate ?? "SELF";
        const isSelf = relation === "SELF";
        const result = classifyHealthCheck({
          isDependent: !isSelf,
          purpose: h.isInitial ? "NEW" : "RENEWAL",
          appointmentDate: h.healthCheckAppointment,
          bookingConfirmed: true,
          slotNotAvailable: false,
          awaitingSlotConfirm: false,
          resultStatus: h.healthCheckResultStatus,
          passedDate: h.healthCheckPassedDate,
          now,
        });
        allRows.push({
          id: `history-${h.id}`,
          name: isSelf ? e.fullName : (h.visaImmigration?.passportFullName ?? e.fullName),
          mainApplicantName: e.fullName,
          employeeNo: e.employeeNo,
          passportNumber: h.visaImmigration?.passportNumber ?? null,
          relation,
          nationality:
            (isSelf ? e.nationality : (h.visaImmigration?.passportNationality ?? e.nationality)) ??
            null,
          divisionCode: e.divisionCode,
          divisionName: divisionMap[e.divisionCode ?? ""] ?? e.divisionCode ?? "",
          subDivisionCode: e.subdivisionCode ?? "",
          subDivisionName:
            subdivisionMap[e.subdivisionCode ?? ""] ?? e.subdivisionCode ?? "",
          appointmentDate: fmt(h.healthCheckAppointment),
          appointmentTime: null,
          resultStatus: h.healthCheckResultStatus,
          completedDate: fmt(h.healthCheckPassedDate),
          hcDayKey: fmt(result.hcDate),
          isHistory: true,
          link: { kind: "employee", id: e.id },
          ...result,
        });
      }
    }

    // ---- filters that shape every count (not just the list) ----
    const search = query.search?.trim().toLowerCase();
    let filtered = allRows.filter((r) => {
      // Main applicant by their own nationality, a dependant by their passport's.
      if (!matchesNationality(r.nationality, nationalities)) return false;
      if (query.type && r.type !== query.type) return false;
      if (query.view !== "all" && query.date) {
        if (!r.hcDayKey) return false;
        if (query.view === "month" && r.hcDayKey.slice(0, 7) !== query.date.slice(0, 7))
          return false;
        if (query.view === "day" && r.hcDayKey !== query.date) return false;
      }
      if (search) {
        const haystack = [r.name, r.mainApplicantName, r.employeeNo, r.passportNumber];
        if (!haystack.some((v) => v?.toLowerCase().includes(search))) return false;
      }
      return true;
    });

    const emptyStageCounts = () =>
      Object.fromEntries(HEALTH_CHECK_STAGES.map((s) => [s, 0])) as Record<
        HealthCheckStage,
        number
      >;
    const emptyTypeCounts = () =>
      Object.fromEntries(HEALTH_CHECK_TYPES.map((t) => [t, 0])) as Record<
        HealthCheckType,
        number
      >;

    const totals = emptyStageCounts();
    const typeTotals = emptyTypeCounts();
    const bySubDivision = new Map<
      string,
      {
        divisionName: string;
        divisionCode: string;
        subDivisionName: string;
        subDivisionCode: string;
        total: number;
        counts: Record<HealthCheckStage, number>;
        typeCounts: Record<HealthCheckType, number>;
      }
    >();
    // Daily buckets for a month view, monthly buckets otherwise.
    const timelineKey = (dayKey: string) =>
      query.view === "month" ? dayKey : dayKey.slice(0, 7);
    const timelineMap = new Map<
      string,
      { period: string; toBeConducted: number; completed: number; failed: number }
    >();

    for (const r of filtered) {
      const entry = bySubDivision.get(r.subDivisionCode) ?? {
        divisionName: r.divisionName,
        divisionCode: r.divisionCode ?? "",
        subDivisionName: r.subDivisionName,
        subDivisionCode: r.subDivisionCode,
        total: 0,
        counts: emptyStageCounts(),
        typeCounts: emptyTypeCounts(),
      };
      entry.total += 1;
      entry.typeCounts[r.type] += 1;
      typeTotals[r.type] += 1;
      for (const s of r.stages) {
        entry.counts[s] += 1;
        totals[s] += 1;
      }
      bySubDivision.set(r.subDivisionCode, entry);

      if (r.hcDayKey && query.view !== "day") {
        const key = timelineKey(r.hcDayKey);
        const t = timelineMap.get(key) ?? {
          period: key,
          toBeConducted: 0,
          completed: 0,
          failed: 0,
        };
        if (r.stages.includes("TO_BE_CONDUCTED")) t.toBeConducted += 1;
        if (r.stages.includes("COMPLETED")) t.completed += 1;
        if (r.stages.includes("FAILED")) t.failed += 1;
        timelineMap.set(key, t);
      }
    }

    const timeline = [...timelineMap.values()]
      .sort((a, b) => a.period.localeCompare(b.period))
      // Monthly view keeps the most recent two years of buckets.
      .slice(query.view === "month" ? 0 : -24);

    const totalHealthChecks = filtered.length;
    if (query.stage) {
      filtered = filtered.filter((r) => r.stages.includes(query.stage!));
    }
    // Soonest / most overdue first, completed last.
    const rows = filtered.sort(
      (a, b) =>
        Number(a.stages.includes("TO_BE_CONDUCTED") ? 0 : 1) -
          Number(b.stages.includes("TO_BE_CONDUCTED") ? 0 : 1) ||
        (a.hcDayKey ?? "9999").localeCompare(b.hcDayKey ?? "9999") ||
        a.name.localeCompare(b.name),
    );

    const base = {
      generatedAt: now,
      timezone: REPORT_TIMEZONE,
      view: query.view,
      date: query.date ?? null,
      totalHealthChecks,
      totals,
      typeTotals,
      subDivisions: [...bySubDivision.values()].sort((a, b) =>
        a.subDivisionName.localeCompare(b.subDivisionName),
      ),
      timeline,
    };

    if (!paginate) return { ...base, rows };

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, totalPages);
    return {
      ...base,
      rows: rows.slice((page - 1) * query.limit, page * query.limit),
      pagination: { page, limit: query.limit, total, totalPages },
    };
  }

  async exportHealthChecksReport(
    userId: string,
    query: ClientServiceHealthChecksQuery,
  ) {
    const report = await this.getHealthChecksReport(userId, query, {
      paginate: false,
    });

    if (query.format === "xlsx") {
      return generateHealthChecksReportExcel(
        report.totals,
        report.typeTotals,
        report.subDivisions,
        report.timeline,
        report.rows,
      );
    }

    const viewLabel =
      query.view === "all"
        ? "All dates"
        : query.view === "month"
          ? `Month ${query.date}`
          : `Day ${query.date}`;
    return generateReportTablesPdf(
      "Health Checks",
      `${viewLabel} · ${report.totalHealthChecks} health checks · generated ${toDayKey(report.generatedAt)} (${REPORT_TIMEZONE})`,
      [
        {
          title: "Summary",
          columns: [
            { header: "Metric", width: 3 },
            { header: "Count", width: 1 },
          ],
          rows: [
            ...HEALTH_CHECK_STAGES.map((s) => [HEALTH_CHECK_STAGE_LABELS[s], report.totals[s]]),
            ...HEALTH_CHECK_TYPES.map((t) => [
              `Type: ${HEALTH_CHECK_TYPE_LABELS[t]}`,
              report.typeTotals[t],
            ]),
          ],
        },
        {
          title: "By Sub-Division",
          columns: [
            { header: "Division", width: 3 },
            { header: "Sub-Division", width: 3 },
            { header: "Total", width: 1 },
            { header: "To Be Conducted", width: 1.5 },
            { header: "Booked Forward", width: 1.5 },
            { header: "Result Pending", width: 1.5 },
            { header: "Completed", width: 1 },
            { header: "Failed", width: 1 },
            { header: "New", width: 1 },
            { header: "Renewal", width: 1 },
            { header: "Dependent", width: 1 },
          ],
          rows: report.subDivisions.map((s) => [
            s.divisionName,
            s.subDivisionName,
            s.total,
            s.counts.TO_BE_CONDUCTED,
            s.counts.BOOKED_FORWARD,
            s.counts.OVERDUE,
            s.counts.COMPLETED,
            s.counts.FAILED,
            s.typeCounts.NEW,
            s.typeCounts.RENEWAL,
            s.typeCounts.DEPENDENT,
          ]),
        },
        {
          title: query.view === "month" ? "Daily" : "Monthly",
          columns: [
            { header: "Period", width: 2 },
            { header: "To Be Conducted", width: 2 },
            { header: "Completed", width: 2 },
            { header: "Failed", width: 2 },
          ],
          rows: report.timeline.map((t) => [t.period, t.toBeConducted, t.completed, t.failed]),
        },
        {
          title: "Health Checks",
          columns: [
            { header: "Name", width: 3 },
            { header: "Emp No", width: 1.3 },
            { header: "Passport", width: 1.5 },
            { header: "Relation", width: 1 },
            { header: "Nationality", width: 1.3 },
            { header: "Sub-Division", width: 2.2 },
            { header: "Type", width: 1 },
            { header: "Status", width: 3 },
            { header: "Appointment", width: 1.5 },
            { header: "Result", width: 1.2 },
            { header: "Completed", width: 1.3 },
          ],
          rows: report.rows.map((r) => [
            r.name,
            r.employeeNo ?? "",
            r.passportNumber ?? "",
            r.relation ?? "",
            r.nationality ?? "",
            r.subDivisionName,
            HEALTH_CHECK_TYPE_LABELS[r.type],
            r.stages.map((s) => HEALTH_CHECK_STAGE_LABELS[s]).join(", "),
            [r.appointmentDate, r.appointmentTime].filter(Boolean).join(" "),
            r.resultStatus ?? "",
            r.completedDate ?? "",
          ]),
        },
      ],
    );
  }

  /**
   * RV Applications report: one row per RV application in scope — the main
   * applicant from their latest EMPLOYEE RV batch item, each dependent from
   * the latest DEPENDANT item — placed on Visa Team → DIE → issued, plus
   * whether the passport is currently held by the Visa Team.
   *
   * Counts, sub-division breakdown and timeline honour division / search /
   * type / period filters; `stage` only narrows the list. A row falls in a
   * period when it was submitted or issued in it.
   */
  async getRvApplicationsReport(
    userId: string,
    query: ClientServiceRvApplicationsQuery,
    options: { paginate?: boolean } = {},
  ) {
    const { paginate = true } = options;
    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const scopedProducts = query.divisionCode
      ? productCodes.filter((c) => c === query.divisionCode)
      : productCodes;
    const scopedLobs = query.subDivisionCode
      ? lobCodes.filter((c) => c === query.subDivisionCode)
      : lobCodes;
    const nationalities = nationalityFilterValues(query.nationality);

    const employees = await this.repo.findRvApplicationEmployees(
      scopedProducts,
      scopedLobs,
      nationalities,
    );
    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        employees.map((e) => e.divisionCode),
        employees.map((e) => e.subdivisionCode),
      );

    const now = new Date();
    const dayKey = (d: Date | null) => (d ? toDayKey(d) : null);
    const allRows: RvApplicationRow[] = [];

    for (const e of employees) {
      // Documents of the current contract cycle only (renewals re-issue them).
      const sameCycle = (d: { contractEndDate: Date | null }) =>
        !d.contractEndDate ||
        !e.contractEndDate ||
        d.contractEndDate.getTime() === e.contractEndDate.getTime();
      const cycleDocs = e.documents.filter(sameCycle);
      const letterApproved = (type: string) =>
        cycleDocs.some((d) => d.documentType === type && d.isApproved);

      const base = {
        mainApplicantName: e.fullName,
        employeeNo: e.employeeNo,
        nationality: e.nationality ?? null,
        divisionCode: e.divisionCode,
        divisionName: divisionMap[e.divisionCode ?? ""] ?? e.divisionCode ?? "",
        subDivisionCode: e.subdivisionCode ?? "",
        subDivisionName: subdivisionMap[e.subdivisionCode ?? ""] ?? e.subdivisionCode ?? "",
        link: { kind: "employee" as const, id: e.id },
      };

      // Items are newest first — the first of each batch type is the current application.
      const selfItem = e.rvBatchItems.find((i) => i.batch.batchType === "EMPLOYEE");
      const dependantItem = e.rvBatchItems.find((i) => i.batch.batchType === "DEPENDANT");

      const pushRow = (
        item: NonNullable<typeof selfItem>,
        vi: (typeof e.visaImmigration)[number] | undefined,
        isDependent: boolean,
      ) => {
        const requestBatch = item.rvRequestItem?.rvRequestBatch ?? null;
        const result = classifyRvApplication({
          isDependent,
          purpose: item.batch.purpose,
          submittedAt: item.createdAt,
          requestBatch,
          letterApproved: letterApproved(
            isDependent ? DOCUMENT_TYPES.REQUEST_DIE_RV_DEPENDANT : DOCUMENT_TYPES.REQUEST_DIE_RV,
          ),
          issuedDate: vi?.residenceVisaIssuedDate ?? null,
          hasRvStamp: cycleDocs.some(
            (d) =>
              d.documentType === DOCUMENT_TYPES.RV_STAMP &&
              (isDependent
                ? d.visaImmigrationId === vi?.id
                : !d.visaImmigrationId || d.visaImmigrationId === vi?.id),
          ),
          passportHandedOver: isDependent
            ? !!vi?.isPassportHandOvered
            : !!e.isPassportHandOvered || !!vi?.isPassportHandOvered,
          passportCollected: isDependent
            ? !!vi?.isPassportCollected
            : !!e.isPassportCollected || !!vi?.isPassportCollected,
          now,
        });

        allRows.push({
          ...base,
          id: `${item.id}-${vi?.id ?? "self"}`,
          name: isDependent ? (vi?.passportFullName ?? e.fullName) : e.fullName,
          passportNumber: vi?.passportNumber ?? null,
          relation: isDependent ? (vi?.relationWithCandidate ?? null) : "SELF",
          nationality: isDependent ? (vi?.passportNationality ?? e.nationality) : e.nationality,
          batchNo: item.batch.batchNo,
          requestNo: requestBatch?.requestNo ?? null,
          submittedDate: toDayKey(item.createdAt),
          issuedDate: dayKey(vi?.residenceVisaIssuedDate ?? null),
          rvNumber: vi?.residenceVisaNumber ?? null,
          rvExpiryDate: dayKey(vi?.residenceVisaExpiryDate ?? null),
          ...result,
        });
      };

      if (selfItem) {
        const selfVi = e.visaImmigration.find(
          (v) => v.relationWithCandidate === "SELF" || v.relationWithCandidate === null,
        );
        pushRow(selfItem, selfVi, false);
      }
      if (dependantItem) {
        for (const vi of e.visaImmigration) {
          if (vi.relationWithCandidate === "SELF" || vi.relationWithCandidate === null) continue;
          pushRow(dependantItem, vi, true);
        }
      }
    }

    // ---- filters that shape every count (not just the list) ----
    const search = query.search?.trim().toLowerCase();
    const inPeriod = (key: string | null) => {
      if (!key || !query.date) return false;
      return query.view === "month"
        ? key.slice(0, 7) === query.date.slice(0, 7)
        : key === query.date;
    };
    let filtered = allRows.filter((r) => {
      // Main applicant by their own nationality, a dependant by their passport's.
      if (!matchesNationality(r.nationality, nationalities)) return false;
      if (query.type && r.type !== query.type) return false;
      if (query.view !== "all" && !inPeriod(r.submittedDate) && !inPeriod(r.issuedDate))
        return false;
      if (search) {
        const haystack = [r.name, r.mainApplicantName, r.employeeNo, r.passportNumber];
        if (!haystack.some((v) => v?.toLowerCase().includes(search))) return false;
      }
      return true;
    });

    const emptyStageCounts = () =>
      Object.fromEntries(RV_APPLICATION_STAGES.map((s) => [s, 0])) as Record<
        RvApplicationStage,
        number
      >;
    const emptyTypeCounts = () =>
      Object.fromEntries(RV_APPLICATION_TYPES.map((t) => [t, 0])) as Record<
        RvApplicationType,
        number
      >;

    const totals = emptyStageCounts();
    const typeTotals = emptyTypeCounts();
    const bySubDivision = new Map<
      string,
      {
        divisionName: string;
        divisionCode: string;
        subDivisionName: string;
        subDivisionCode: string;
        counts: Record<RvApplicationStage, number>;
        typeCounts: Record<RvApplicationType, number>;
      }
    >();
    // Daily buckets for a month view, monthly buckets otherwise.
    const bucket = (key: string) => (query.view === "month" ? key : key.slice(0, 7));
    const timelineMap = new Map<string, { period: string; submitted: number; issued: number }>();
    const bump = (key: string | null, field: "submitted" | "issued") => {
      if (!key || query.view === "day") return;
      if (query.view === "month" && !inPeriod(key)) return;
      const k = bucket(key);
      const t = timelineMap.get(k) ?? { period: k, submitted: 0, issued: 0 };
      t[field] += 1;
      timelineMap.set(k, t);
    };

    for (const r of filtered) {
      const entry = bySubDivision.get(r.subDivisionCode) ?? {
        divisionName: r.divisionName,
        divisionCode: r.divisionCode ?? "",
        subDivisionName: r.subDivisionName,
        subDivisionCode: r.subDivisionCode,
        counts: emptyStageCounts(),
        typeCounts: emptyTypeCounts(),
      };
      entry.typeCounts[r.type] += 1;
      typeTotals[r.type] += 1;
      for (const s of r.stages) {
        entry.counts[s] += 1;
        totals[s] += 1;
      }
      bySubDivision.set(r.subDivisionCode, entry);
      bump(r.submittedDate, "submitted");
      if (r.stages.includes("ISSUED")) bump(r.issuedDate, "issued");
    }

    const timeline = [...timelineMap.values()]
      .sort((a, b) => a.period.localeCompare(b.period))
      .slice(query.view === "month" ? 0 : -24);

    if (query.stage) filtered = filtered.filter((r) => r.stages.includes(query.stage!));
    // Longest-waiting first; issued ones after, newest issue first.
    const rows = filtered.sort(
      (a, b) =>
        (b.agingDays ?? -1) - (a.agingDays ?? -1) ||
        (b.issuedDate ?? "").localeCompare(a.issuedDate ?? "") ||
        a.name.localeCompare(b.name),
    );

    const result = {
      generatedAt: now,
      timezone: REPORT_TIMEZONE,
      view: query.view,
      date: query.date ?? null,
      totals,
      typeTotals,
      subDivisions: [...bySubDivision.values()].sort((a, b) =>
        a.subDivisionName.localeCompare(b.subDivisionName),
      ),
      timeline,
    };

    if (!paginate) return { ...result, rows };

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, totalPages);
    return {
      ...result,
      rows: rows.slice((page - 1) * query.limit, page * query.limit),
      pagination: { page, limit: query.limit, total, totalPages },
    };
  }

  async exportRvApplicationsReport(
    userId: string,
    query: ClientServiceRvApplicationsQuery,
  ) {
    const report = await this.getRvApplicationsReport(userId, query, { paginate: false });
    const label = (s: RvApplicationStage) => RV_APPLICATION_STAGE_LABELS[s];

    const tables: PdfTable[] = [
      {
        title: "Summary",
        columns: [
          { header: "Metric", width: 3 },
          { header: "Count", width: 1 },
        ],
        rows: [
          ...RV_APPLICATION_STAGES.map((s) => [label(s), report.totals[s]]),
          ...RV_APPLICATION_TYPES.map((t) => [
            `Type: ${RV_APPLICATION_TYPE_LABELS[t]}`,
            report.typeTotals[t],
          ]),
        ],
      },
      {
        title: "By Sub-Division",
        columns: [
          { header: "Division", width: 3 },
          { header: "Sub-Division", width: 3 },
          ...RV_APPLICATION_STAGES.map((s) => ({ header: label(s), width: 1.5 })),
          ...RV_APPLICATION_TYPES.map((t) => ({
            header: RV_APPLICATION_TYPE_LABELS[t],
            width: 1,
          })),
        ],
        rows: report.subDivisions.map((s) => [
          s.divisionName,
          s.subDivisionName,
          ...RV_APPLICATION_STAGES.map((st) => s.counts[st]),
          ...RV_APPLICATION_TYPES.map((t) => s.typeCounts[t]),
        ]),
      },
      {
        title: query.view === "month" ? "Daily" : "Monthly",
        columns: [
          { header: "Period", width: 2 },
          { header: "Submitted", width: 2 },
          { header: "Issued", width: 2 },
        ],
        rows: report.timeline.map((t) => [t.period, t.submitted, t.issued]),
      },
      {
        title: "RV Applications",
        columns: [
          { header: "Name", width: 3 },
          { header: "Emp No", width: 1.3 },
          { header: "Passport", width: 1.5 },
          { header: "Relation", width: 1 },
          { header: "Nationality", width: 1.3 },
          { header: "Sub-Division", width: 2.2 },
          { header: "Type", width: 1 },
          { header: "Status", width: 3 },
          { header: "Submitted", width: 1.3 },
          { header: "Issued", width: 1.3 },
          { header: "RV No", width: 1.5 },
          { header: "Waiting (days)", width: 1.2 },
        ],
        rows: report.rows.map((r) => [
          r.name,
          r.employeeNo ?? "",
          r.passportNumber ?? "",
          r.relation ?? "",
          r.nationality ?? "",
          r.subDivisionName,
          RV_APPLICATION_TYPE_LABELS[r.type],
          r.stages.filter((s) => s !== "SUBMITTED").map(label).join(", "),
          r.submittedDate,
          r.issuedDate ?? "",
          r.rvNumber ?? "",
          r.agingDays ?? "",
        ]),
      },
    ];

    if (query.format === "xlsx") return generateReportTablesExcel(tables);

    const viewLabel =
      query.view === "all"
        ? "All dates"
        : query.view === "month"
          ? `Month ${query.date}`
          : `Day ${query.date}`;
    return generateReportTablesPdf(
      "RV Applications",
      `${viewLabel} · ${report.totals.SUBMITTED} applications · generated ${toDayKey(report.generatedAt)} (${REPORT_TIMEZONE})`,
      tables,
    );
  }

  /**
   * Renewals report: one row per active expat employee in scope — RV
   * expired / expiring, due for the division to submit, or with a RENEWAL in
   * flight (approval step, correction with reason, Visa Team / PCEC / DIE).
   *
   * Counts, sub-division breakdown and timeline honour division / search /
   * period filters (period = RV expiry date); `stage` only narrows the list.
   */
  async getRenewalsReport(
    userId: string,
    query: ClientServiceRenewalsQuery,
    options: { paginate?: boolean } = {},
  ) {
    const { paginate = true } = options;
    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const scopedProducts = query.divisionCode
      ? productCodes.filter((c) => c === query.divisionCode)
      : productCodes;
    const scopedLobs = query.subDivisionCode
      ? lobCodes.filter((c) => c === query.subDivisionCode)
      : lobCodes;
    const nationalities = nationalityFilterValues(query.nationality);

    const employees = await this.repo.findRenewalEmployees(
      scopedProducts,
      scopedLobs,
      nationalities,
    );
    const { divisionMap, subdivisionMap } =
      await getDivisionAndSubdivisionNameMaps(
        employees.map((e) => e.divisionCode),
        employees.map((e) => e.subdivisionCode),
      );

    const now = new Date();
    const allRows: RenewalRow[] = employees.map((e) => {
      const self = e.visaImmigration[0];
      const event = e.employeeEvents[0] ?? null;
      const approval = event?.approval ?? null;
      const eventStart = event?.createdAt ?? null;

      // Only PCEC / DIE membership from this renewal cycle counts.
      const pcecItem = eventStart
        ? e.pcecRequestItem.find((i) => i.createdAt >= eventStart)
        : undefined;
      const dieItem = eventStart
        ? e.dieRequestCandidate.find((d) => d.createdAt >= eventStart) ?? null
        : null;

      const result = classifyRenewal({
        now,
        expiryWindowDays: query.expiryWindowDays,
        currentRv: {
          expiryDate: self?.residenceVisaExpiryDate ?? null,
          issuedDate: self?.residenceVisaIssuedDate ?? null,
        },
        archivedExpiryDate: self?.previousResidenceVisas[0]?.expiryDate ?? null,
        contractEndDate: e.contractEndDate,
        event: event
          ? {
              status: event.status,
              createdAt: event.createdAt,
              pendingRole: approval?.pendingAt.role.name ?? null,
              lastActionAt: approval?.transactions[0]?.actedAt ?? null,
            }
          : null,
        pcec: pcecItem
          ? {
              approved: pcecItem.pcecBatch.isApproved,
              lettersGenerated: pcecItem.pcecBatch.documentKeys.length > 0,
            }
          : null,
        pcecCleared: !!e.isPcecCleared,
        die: dieItem
          ? {
              approved: dieItem.dieRequestBatch.isApproved,
              submitted:
                !!dieItem.dieRequestBatch.requestLetterKey ||
                dieItem.dieRequestBatch.documentKeys.length > 0 ||
                dieItem.dieRequestBatch.status === "CLOSED",
            }
          : null,
      });

      // The correction reason is the comment on the rejection that sent it back.
      const rejection =
        event?.status === "REJECTED"
          ? approval?.transactions.find((t) => t.action === "REJECTED")
          : undefined;
      const rejectedByRole = rejection
        ? (approval?.template.steps.find((s) => s.stepOrder === rejection.stepOrder)?.role
            .name ?? null)
        : null;

      const stageWith = result.stages.find(
        (s) => !["RV_EXPIRED", "RV_EXPIRING", "RENEWED"].includes(s),
      );
      const currentWith =
        stageWith === "PENDING_OTHER_APPROVAL"
          ? (approval?.pendingAt.role.displayName ?? approval?.pendingAt.role.name ?? null)
          : stageWith
            ? RENEWAL_STAGE_LABELS[stageWith]
            : null;

      return {
        id: e.id,
        name: e.fullName,
        employeeNo: e.employeeNo,
        passportNumber: self?.passportNumber ?? e.nicOrPassport ?? null,
        nationality: e.nationality ?? null,
        divisionCode: e.divisionCode,
        divisionName: divisionMap[e.divisionCode ?? ""] ?? e.divisionCode ?? "",
        subDivisionCode: e.subdivisionCode ?? "",
        subDivisionName: subdivisionMap[e.subdivisionCode ?? ""] ?? e.subdivisionCode ?? "",
        stages: result.stages,
        currentWith,
        rvNumber: result.inProgress
          ? (self?.previousResidenceVisas[0]?.visaNumber ?? self?.residenceVisaNumber ?? null)
          : (self?.residenceVisaNumber ?? null),
        rvExpiryDate: result.rvExpiryDate ? toDayKey(result.rvExpiryDate) : null,
        daysToExpiry: result.daysToExpiry,
        contractEndDate: e.contractEndDate ? toDayKey(e.contractEndDate) : null,
        renewalSubmittedDate: result.inProgress && eventStart ? toDayKey(eventStart) : null,
        pcecRequestNo: pcecItem?.pcecBatch.requestNo ?? null,
        correction: rejection
          ? {
              reason: rejection.comment,
              returnedByRole: rejectedByRole,
              returnedAt: rejection.actedAt,
            }
          : null,
        agingDays: result.agingDays,
        link: { kind: "employee" as const, id: e.id },
      };
    });

    // ---- filters that shape every count (not just the list) ----
    const search = query.search?.trim().toLowerCase();
    const inPeriod = (key: string | null) => {
      if (!key || !query.date) return false;
      return query.view === "month"
        ? key.slice(0, 7) === query.date.slice(0, 7)
        : key === query.date;
    };
    let filtered = allRows.filter((r) => {
      // Nothing to report for an employee whose RV is fine and has no renewal.
      if (r.stages.length === 0) return false;
      if (query.view !== "all" && !inPeriod(r.rvExpiryDate)) return false;
      if (search) {
        const haystack = [r.name, r.employeeNo, r.passportNumber];
        if (!haystack.some((v) => v?.toLowerCase().includes(search))) return false;
      }
      return true;
    });

    const emptyCounts = () =>
      Object.fromEntries(RENEWAL_STAGES.map((s) => [s, 0])) as Record<RenewalStage, number>;

    const totals = emptyCounts();
    const bySubDivision = new Map<
      string,
      {
        divisionName: string;
        divisionCode: string;
        subDivisionName: string;
        subDivisionCode: string;
        total: number;
        counts: Record<RenewalStage, number>;
      }
    >();
    // RV expiries per day (month view) or per month; how many are covered.
    const timelineMap = new Map<
      string,
      { period: string; expiring: number; inProgress: number; notSubmitted: number }
    >();

    for (const r of filtered) {
      const entry = bySubDivision.get(r.subDivisionCode) ?? {
        divisionName: r.divisionName,
        divisionCode: r.divisionCode ?? "",
        subDivisionName: r.subDivisionName,
        subDivisionCode: r.subDivisionCode,
        total: 0,
        counts: emptyCounts(),
      };
      entry.total += 1;
      for (const s of r.stages) {
        entry.counts[s] += 1;
        totals[s] += 1;
      }
      bySubDivision.set(r.subDivisionCode, entry);

      if (r.rvExpiryDate && query.view !== "day") {
        const key = query.view === "month" ? r.rvExpiryDate : r.rvExpiryDate.slice(0, 7);
        const t = timelineMap.get(key) ?? {
          period: key,
          expiring: 0,
          inProgress: 0,
          notSubmitted: 0,
        };
        t.expiring += 1;
        if (r.renewalSubmittedDate) t.inProgress += 1;
        if (r.stages.includes("PENDING_DIVISION_SUBMIT")) t.notSubmitted += 1;
        timelineMap.set(key, t);
      }
    }

    const timeline = [...timelineMap.values()].sort((a, b) =>
      a.period.localeCompare(b.period),
    );

    const totalEmployees = filtered.length;
    if (query.stage) filtered = filtered.filter((r) => r.stages.includes(query.stage!));
    // Soonest / most overdue expiry first.
    const rows = filtered.sort(
      (a, b) =>
        (a.daysToExpiry ?? Number.MAX_SAFE_INTEGER) - (b.daysToExpiry ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name),
    );

    const base = {
      generatedAt: now,
      timezone: REPORT_TIMEZONE,
      expiryWindowDays: query.expiryWindowDays,
      view: query.view,
      date: query.date ?? null,
      totalEmployees,
      totals,
      subDivisions: [...bySubDivision.values()].sort((a, b) =>
        a.subDivisionName.localeCompare(b.subDivisionName),
      ),
      timeline,
    };

    if (!paginate) return { ...base, rows };

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, totalPages);
    return {
      ...base,
      rows: rows.slice((page - 1) * query.limit, page * query.limit),
      pagination: { page, limit: query.limit, total, totalPages },
    };
  }

  async exportRenewalsReport(userId: string, query: ClientServiceRenewalsQuery) {
    const report = await this.getRenewalsReport(userId, query, { paginate: false });
    const label = (s: RenewalStage) => RENEWAL_STAGE_LABELS[s];

    const tables: PdfTable[] = [
      {
        title: "Summary",
        columns: [
          { header: "Metric", width: 3 },
          { header: "Count", width: 1 },
        ],
        rows: RENEWAL_STAGES.map((s) => [label(s), report.totals[s]]),
      },
      {
        title: "By Sub-Division",
        columns: [
          { header: "Division", width: 2.5 },
          { header: "Sub-Division", width: 2.5 },
          { header: "Total", width: 1 },
          ...RENEWAL_STAGES.map((s) => ({ header: label(s), width: 1.2 })),
        ],
        rows: report.subDivisions.map((s) => [
          s.divisionName,
          s.subDivisionName,
          s.total,
          ...RENEWAL_STAGES.map((st) => s.counts[st]),
        ]),
      },
      {
        title: query.view === "month" ? "RV Expiry by Day" : "RV Expiry by Month",
        columns: [
          { header: "Period", width: 2 },
          { header: "RVs Expiring", width: 2 },
          { header: "Renewal In Progress", width: 2 },
          { header: "Not Yet Submitted", width: 2 },
        ],
        rows: report.timeline.map((t) => [t.period, t.expiring, t.inProgress, t.notSubmitted]),
      },
      {
        title: "Renewals",
        columns: [
          { header: "Name", width: 2.6 },
          { header: "Emp No", width: 1.2 },
          { header: "Passport", width: 1.4 },
          { header: "Nationality", width: 1.3 },
          { header: "Sub-Division", width: 2 },
          { header: "RV No", width: 1.4 },
          { header: "RV Expiry", width: 1.2 },
          { header: "Days Left", width: 0.9 },
          { header: "Status", width: 2.8 },
          { header: "Correction Reason", width: 2.6 },
          { header: "Waiting (days)", width: 1 },
        ],
        rows: report.rows.map((r) => [
          r.name,
          r.employeeNo ?? "",
          r.passportNumber ?? "",
          r.nationality ?? "",
          r.subDivisionName,
          r.rvNumber ?? "",
          r.rvExpiryDate ?? "",
          r.daysToExpiry ?? "",
          r.stages.map(label).join(", "),
          r.correction
            ? `${r.correction.reason ?? "No reason given"}${r.correction.returnedByRole ? ` (by ${r.correction.returnedByRole})` : ""}`
            : "",
          r.agingDays ?? "",
        ]),
      },
    ];

    if (query.format === "xlsx") return generateReportTablesExcel(tables);

    const viewLabel =
      query.view === "all"
        ? "All expiry dates"
        : query.view === "month"
          ? `Expiring in ${query.date}`
          : `Expiring on ${query.date}`;
    return generateReportTablesPdf(
      "RV Renewals",
      `${viewLabel} · expiring window ${query.expiryWindowDays} days · ${report.totalEmployees} employees · generated ${toDayKey(report.generatedAt)} (${REPORT_TIMEZONE})`,
      tables,
    );
  }

  /**
   * Cancelled / Rejected report: every closed item in scope with the remark
   * it was closed with, grouped by who closed it (Division / Visa Team /
   * PCEC / DIE / HR-management / candidate / system).
   *
   * Counts, sub-division breakdown and timeline honour division / search /
   * source / outcome / type / period filters; `by` only narrows the list.
   */
  async getCancellationsReport(
    userId: string,
    query: ClientServiceCancellationsQuery,
    options: { paginate?: boolean } = {},
  ) {
    const { paginate = true } = options;
    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const scopedProducts = query.divisionCode
      ? productCodes.filter((c) => c === query.divisionCode)
      : productCodes;
    const scopedLobs = query.subDivisionCode
      ? lobCodes.filter((c) => c === query.subDivisionCode)
      : lobCodes;
    const nationalities = nationalityFilterValues(query.nationality);

    const closedForms = await this.repo.findClosedOnboardingForms();
    const [formCandidates, woRejections, candidateEvents, employeeEvents] = await Promise.all([
      this.repo.findCandidatesInScopeByIds(
        closedForms.map((f) => f.id),
        scopedProducts,
        scopedLobs,
        nationalities,
      ),
      this.repo.findRejectedWoConfirmations(scopedProducts, scopedLobs, nationalities),
      this.repo.findCancelledCandidateEvents(scopedProducts, scopedLobs, nationalities),
      this.repo.findCancelledEmployeeEvents(scopedProducts, scopedLobs, nationalities),
    ]);

    const people = [
      ...formCandidates,
      ...woRejections.map((w) => w.candidate),
      ...candidateEvents.map((e) => e.candidate),
      ...employeeEvents.map((e) => e.employee),
    ];
    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      people.map((p) => p.divisionCode),
      people.map((p) => p.subdivisionCode),
    );

    const personFields = (p: (typeof people)[number]) => ({
      name: p.fullName,
      employeeNo: p.employeeNo,
      passportNumber: p.nicOrPassport,
      nationality: p.nationality ?? null,
      divisionCode: p.divisionCode,
      divisionName: divisionMap[p.divisionCode ?? ""] ?? p.divisionCode ?? "",
      subDivisionCode: p.subdivisionCode ?? "",
      subDivisionName: subdivisionMap[p.subdivisionCode ?? ""] ?? p.subdivisionCode ?? "",
    });

    const allRows: CancellationRow[] = [];

    const candidateById = new Map(formCandidates.map((c) => [c.id, c]));
    for (const f of closedForms) {
      const c = candidateById.get(f.id);
      if (!c) continue;
      const tx = f.transactions[0];
      const action = tx?.action ?? (f.status === "CANCELLED" ? "CANCELLED" : "REJECTED");
      allRows.push({
        id: `form-${f.id}`,
        ...personFields(c),
        candidateType: f.candidateType,
        source: "ONBOARDING",
        by: bucketForRole(tx?.role),
        byRole: tx?.role ?? null,
        outcome: outcomeFor(action, tx?.comment ?? null),
        remark: tx?.comment ?? null,
        dateKey: tx ? toDayKey(tx.actedAt) : null,
        link: { kind: "candidate", id: c.id },
      });
    }

    for (const w of woRejections) {
      const closedAt = w.reviewedAt ?? w.updatedAt;
      allRows.push({
        id: `wo-${w.candidate.id}`,
        ...personFields(w.candidate),
        candidateType: w.candidate.isExpat ? "EXPAT" : "LOCAL",
        source: "WO_CONFIRMATION",
        by: "BY_DIVISION",
        byRole: Role.DIVISION_HEAD,
        outcome: "CANCELLED",
        remark: w.notes,
        dateKey: toDayKey(closedAt),
        link: { kind: "candidate", id: w.candidate.id },
      });
    }

    for (const e of candidateEvents) {
      const tx = e.approval?.transactions[0];
      allRows.push({
        id: `cevent-${e.id}`,
        ...personFields(e.candidate),
        candidateType: e.candidate.isExpat ? "EXPAT" : "LOCAL",
        source: e.eventType === "LE_REAPPLY" ? "LE_REAPPLY" : "RESTAMPING",
        // Candidate event cancellation is a Division ER action (see CandidateLeReapplyService).
        by: tx?.user.role ? bucketForRole(tx.user.role) : "BY_DIVISION",
        byRole: tx?.user.role ?? Role.DIVISION_ER,
        outcome: "CANCELLED",
        remark: tx?.comment ?? null,
        dateKey: toDayKey(tx?.actedAt ?? e.createdAt),
        link: { kind: "candidate", id: e.candidate.id },
      });
    }

    for (const e of employeeEvents) {
      const tx = e.approval?.transactions[0];
      allRows.push({
        id: `eevent-${e.id}`,
        ...personFields(e.employee),
        candidateType: e.employee.isExpat ? "EXPAT" : "LOCAL",
        source: e.eventType === "RENEWAL" ? "RENEWAL" : "RESTAMPING",
        by: tx?.user.role ? bucketForRole(tx.user.role) : "BY_DIVISION",
        byRole: tx?.user.role ?? null,
        outcome: "CANCELLED",
        remark: tx?.comment ?? null,
        dateKey: toDayKey(tx?.actedAt ?? e.createdAt),
        link: { kind: "employee", id: e.employee.id },
      });
    }

    // ---- filters that shape every count (not just the list) ----
    const search = query.search?.trim().toLowerCase();
    let filtered = allRows.filter((r) => {
      if (query.source && r.source !== query.source) return false;
      if (query.outcome && r.outcome !== query.outcome) return false;
      if (query.candidateType && r.candidateType !== query.candidateType) return false;
      if (query.view !== "all" && query.date) {
        if (!r.dateKey) return false;
        if (query.view === "month" && r.dateKey.slice(0, 7) !== query.date.slice(0, 7))
          return false;
        if (query.view === "day" && r.dateKey !== query.date) return false;
      }
      if (search) {
        const haystack = [r.name, r.employeeNo, r.passportNumber, r.remark];
        if (!haystack.some((v) => v?.toLowerCase().includes(search))) return false;
      }
      return true;
    });

    const emptyBucketCounts = () =>
      Object.fromEntries(CANCELLATION_BUCKETS.map((b) => [b, 0])) as Record<
        CancellationBucket,
        number
      >;
    const totals = emptyBucketCounts();
    const outcomeTotals = Object.fromEntries(
      CANCELLATION_OUTCOMES.map((o) => [o, 0]),
    ) as Record<CancellationOutcome, number>;
    const sourceTotals = Object.fromEntries(
      CANCELLATION_SOURCES.map((s) => [s, 0]),
    ) as Record<CancellationSource, number>;
    const bySubDivision = new Map<
      string,
      {
        divisionName: string;
        divisionCode: string;
        subDivisionName: string;
        subDivisionCode: string;
        total: number;
        counts: Record<CancellationBucket, number>;
      }
    >();
    const timelineMap = new Map<
      string,
      { period: string; total: number; counts: Record<CancellationBucket, number> }
    >();

    for (const r of filtered) {
      totals[r.by] += 1;
      outcomeTotals[r.outcome] += 1;
      sourceTotals[r.source] += 1;

      const entry = bySubDivision.get(r.subDivisionCode) ?? {
        divisionName: r.divisionName,
        divisionCode: r.divisionCode ?? "",
        subDivisionName: r.subDivisionName,
        subDivisionCode: r.subDivisionCode,
        total: 0,
        counts: emptyBucketCounts(),
      };
      entry.total += 1;
      entry.counts[r.by] += 1;
      bySubDivision.set(r.subDivisionCode, entry);

      if (r.dateKey && query.view !== "day") {
        const key = query.view === "month" ? r.dateKey : r.dateKey.slice(0, 7);
        const t = timelineMap.get(key) ?? {
          period: key,
          total: 0,
          counts: emptyBucketCounts(),
        };
        t.total += 1;
        t.counts[r.by] += 1;
        timelineMap.set(key, t);
      }
    }

    const totalClosed = filtered.length;
    if (query.by) filtered = filtered.filter((r) => r.by === query.by);
    // Most recent first.
    const rows = filtered.sort(
      (a, b) =>
        (b.dateKey ?? "").localeCompare(a.dateKey ?? "") || a.name.localeCompare(b.name),
    );

    const base = {
      generatedAt: new Date(),
      timezone: REPORT_TIMEZONE,
      view: query.view,
      date: query.date ?? null,
      totalClosed,
      totals,
      outcomeTotals,
      sourceTotals,
      subDivisions: [...bySubDivision.values()].sort((a, b) =>
        a.subDivisionName.localeCompare(b.subDivisionName),
      ),
      timeline: [...timelineMap.values()]
        .sort((a, b) => a.period.localeCompare(b.period))
        .slice(query.view === "month" ? 0 : -24),
    };

    if (!paginate) return { ...base, rows };

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, totalPages);
    return {
      ...base,
      rows: rows.slice((page - 1) * query.limit, page * query.limit),
      pagination: { page, limit: query.limit, total, totalPages },
    };
  }

  async exportCancellationsReport(userId: string, query: ClientServiceCancellationsQuery) {
    const report = await this.getCancellationsReport(userId, query, { paginate: false });
    const bucketLabel = (b: CancellationBucket) => CANCELLATION_BUCKET_LABELS[b];

    const tables: PdfTable[] = [
      {
        title: "Summary",
        columns: [
          { header: "Metric", width: 3 },
          { header: "Count", width: 1 },
        ],
        rows: [
          ...CANCELLATION_BUCKETS.map((b) => [bucketLabel(b), report.totals[b]]),
          ...CANCELLATION_OUTCOMES.map((o) => [
            `Outcome: ${o.charAt(0)}${o.slice(1).toLowerCase()}`,
            report.outcomeTotals[o],
          ]),
          ...CANCELLATION_SOURCES.map((s) => [
            `Type: ${CANCELLATION_SOURCE_LABELS[s]}`,
            report.sourceTotals[s],
          ]),
        ],
      },
      {
        title: "By Sub-Division",
        columns: [
          { header: "Division", width: 2.5 },
          { header: "Sub-Division", width: 2.5 },
          { header: "Total", width: 1 },
          ...CANCELLATION_BUCKETS.map((b) => ({ header: bucketLabel(b), width: 1.2 })),
        ],
        rows: report.subDivisions.map((s) => [
          s.divisionName,
          s.subDivisionName,
          s.total,
          ...CANCELLATION_BUCKETS.map((b) => s.counts[b]),
        ]),
      },
      {
        title: query.view === "month" ? "Daily" : "Monthly",
        columns: [
          { header: "Period", width: 1.5 },
          { header: "Total", width: 1 },
          ...CANCELLATION_BUCKETS.map((b) => ({ header: bucketLabel(b), width: 1.2 })),
        ],
        rows: report.timeline.map((t) => [
          t.period,
          t.total,
          ...CANCELLATION_BUCKETS.map((b) => t.counts[b]),
        ]),
      },
      {
        title: "Cancelled - Rejected",
        columns: [
          { header: "Name", width: 2.5 },
          { header: "Emp No", width: 1.1 },
          { header: "Nationality", width: 1.3 },
          { header: "Sub-Division", width: 2 },
          { header: "Type", width: 2 },
          { header: "Outcome", width: 1.1 },
          { header: "By", width: 1.5 },
          { header: "Role", width: 1.6 },
          { header: "Date", width: 1.2 },
          { header: "Remark", width: 4 },
        ],
        rows: report.rows.map((r) => [
          r.name,
          r.employeeNo ?? "",
          r.nationality ?? "",
          r.subDivisionName,
          CANCELLATION_SOURCE_LABELS[r.source],
          r.outcome,
          bucketLabel(r.by),
          r.byRole ?? "",
          r.dateKey ?? "",
          r.remark ?? "",
        ]),
      },
    ];

    if (query.format === "xlsx") return generateReportTablesExcel(tables);

    const viewLabel =
      query.view === "all"
        ? "All dates"
        : query.view === "month"
          ? `Month ${query.date}`
          : `Day ${query.date}`;
    return generateReportTablesPdf(
      "Cancelled / Rejected",
      `${viewLabel} · ${report.totalClosed} items · generated ${toDayKey(report.generatedAt)} (${REPORT_TIMEZONE})`,
      tables,
    );
  }

  /**
   * Visa Cancellation & LE Reapply report. Totals for both lists are always
   * returned (division / search filters applied); the sub-division table and
   * rows are for the selected `tab`, and `stage` narrows those rows.
   */
  async getVisaCancellationsReport(
    userId: string,
    query: ClientServiceVisaCancellationsQuery,
    options: { paginate?: boolean } = {},
  ) {
    const { paginate = true } = options;
    const { productCodes, lobCodes } =
      await this.scopeRepo.getDivisionAndSubDivisionCodesByUserId(userId);

    const scopedProducts = query.divisionCode
      ? productCodes.filter((c) => c === query.divisionCode)
      : productCodes;
    const scopedLobs = query.subDivisionCode
      ? lobCodes.filter((c) => c === query.subDivisionCode)
      : lobCodes;
    const nationalities = nationalityFilterValues(query.nationality);

    const [discontinuations, leEvents] = await Promise.all([
      this.repo.findExpatDiscontinuations(scopedProducts, scopedLobs, nationalities),
      this.repo.findLeReapplyEvents(scopedProducts, scopedLobs, nationalities),
    ]);

    const people = [
      ...discontinuations.map((d) => d.employee),
      ...leEvents.map((e) => e.candidate),
    ];
    const { divisionMap, subdivisionMap } = await getDivisionAndSubdivisionNameMaps(
      people.map((p) => p.divisionCode),
      people.map((p) => p.subdivisionCode),
    );
    const personFields = (p: (typeof people)[number]) => ({
      name: p.fullName,
      employeeNo: p.employeeNo,
      nationality: p.nationality ?? null,
      divisionCode: p.divisionCode,
      divisionName: divisionMap[p.divisionCode ?? ""] ?? p.divisionCode ?? "",
      subDivisionCode: p.subdivisionCode ?? "",
      subDivisionName: subdivisionMap[p.subdivisionCode ?? ""] ?? p.subdivisionCode ?? "",
    });

    const now = new Date();

    const vcRows: VisaCancellationRow[] = discontinuations.map((d) => {
      const batch = d.visaCancellationBatchEmployee?.batch ?? null;
      const result = classifyVisaCancellation({
        now,
        createdAt: d.createdAt,
        serviceLetterSignedAt: d.gmSignedAt,
        isServiceLetterSigned: d.isGmSignedServiceLetter,
        batch,
      });
      const self = d.employee.visaImmigration[0];
      return {
        id: d.id,
        ...personFields(d.employee),
        passportNumber: self?.passportNumber ?? d.employee.nicOrPassport ?? null,
        rvNumber: self?.residenceVisaNumber ?? null,
        exitType: d.resignationId ? "Resignation" : "Termination / Discontinuation",
        reason: d.reason,
        lastWorkingDay: toDayKey(d.lastWorkingDay),
        exitStatus: d.status,
        batchNumber: batch?.batchNumber ?? null,
        submittedToDieDate: batch?.gmApprovedAt ? toDayKey(batch.gmApprovedAt) : null,
        stages: result.stages,
        agingDays: result.agingDays,
        link: { kind: "employee" as const, id: d.employee.id },
      };
    });

    // Latest LE reapply per candidate (events arrive newest first).
    const seen = new Set<string>();
    const leRows: LeReapplyRow[] = [];
    for (const e of leEvents) {
      if (seen.has(e.candidate.id)) continue;
      seen.add(e.candidate.id);

      const c = e.candidate;
      const approval = e.approval;
      const self = c.visaImmigration[0];
      const cycleLeItems = c.leBatchItems.filter((i) => i.createdAt >= e.createdAt);
      const pcecItem = cycleLeItems
        .flatMap((i) => i.pcecRequestItems)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      const dieItem = c.dieRequestCandidates.find((d) => d.createdAt >= e.createdAt);
      const leIssuedDate = self?.landingEndorsementIssuedDate ?? null;

      const { stage, agingDays } = classifyRequest({
        now,
        event: {
          status: e.status,
          createdAt: e.createdAt,
          pendingRole: approval?.pendingAt.role.name ?? null,
          lastActionAt: approval?.transactions[0]?.actedAt ?? null,
        },
        pcec: pcecItem
          ? {
              approved: pcecItem.pcecBatch.isApproved,
              lettersGenerated: pcecItem.pcecBatch.documentKeys.length > 0,
            }
          : null,
        die: dieItem
          ? {
              approved: dieItem.dieRequestBatch.isApproved,
              submitted:
                !!dieItem.dieRequestBatch.requestLetterKey ||
                dieItem.dieRequestBatch.documentKeys.length > 0 ||
                dieItem.dieRequestBatch.status === "CLOSED",
            }
          : null,
        // Final approval clears the old LE; a new issue date means it's done.
        completed: !!leIssuedDate || !!c.isLeVisaIssued,
      });

      const rejection =
        e.status === "REJECTED"
          ? approval?.transactions.find((t) => t.action === "REJECTED")
          : undefined;
      const cancellation =
        e.status === "CANCELLED"
          ? approval?.transactions.find((t) => t.action === "CANCELLED")
          : undefined;

      leRows.push({
        id: e.id,
        ...personFields(c),
        passportNumber: self?.passportNumber ?? c.nicOrPassport ?? null,
        submittedDate: toDayKey(e.createdAt),
        newCommencementDate: e.leReapplyRequest
          ? toDayKey(e.leReapplyRequest.newCommencementDate)
          : null,
        currentWith:
          stage === "PENDING_OTHER_APPROVAL"
            ? (approval?.pendingAt.role.displayName ?? approval?.pendingAt.role.name ?? null)
            : null,
        leBatchNo: cycleLeItems[0]?.batch.batchNo ?? null,
        pcecRequestNo: pcecItem?.pcecBatch.requestNo ?? null,
        leIssuedDate: leIssuedDate ? toDayKey(leIssuedDate) : null,
        correction: rejection
          ? {
              reason: rejection.comment,
              returnedByRole:
                approval?.template.steps.find((s) => s.stepOrder === rejection.stepOrder)
                  ?.role.name ?? null,
            }
          : null,
        cancelRemark: cancellation?.comment ?? null,
        stages: [stage],
        agingDays,
        link: { kind: "candidate" as const, id: c.id },
      });
    }

    const search = query.search?.trim().toLowerCase();
    const matches = (r: { name: string; employeeNo: string | null; passportNumber: string | null }) =>
      !search ||
      [r.name, r.employeeNo, r.passportNumber].some((v) => v?.toLowerCase().includes(search));
    const vcFiltered = vcRows.filter(matches);
    const leFiltered = leRows.filter(matches);

    const countStages = <S extends string>(keys: readonly S[], rows: { stages: S[] }[]) => {
      const counts = Object.fromEntries(keys.map((k) => [k, 0])) as Record<S, number>;
      for (const r of rows) for (const s of r.stages) counts[s] += 1;
      return counts;
    };

    const bySubDivision = <S extends string>(keys: readonly S[], rows: (BaseReportRow & { stages: S[] })[]) => {
      const map = new Map<
        string,
        {
          divisionName: string;
          divisionCode: string;
          subDivisionName: string;
          subDivisionCode: string;
          total: number;
          counts: Record<S, number>;
        }
      >();
      for (const r of rows) {
        const entry = map.get(r.subDivisionCode) ?? {
          divisionName: r.divisionName,
          divisionCode: r.divisionCode ?? "",
          subDivisionName: r.subDivisionName,
          subDivisionCode: r.subDivisionCode,
          total: 0,
          counts: Object.fromEntries(keys.map((k) => [k, 0])) as Record<S, number>,
        };
        entry.total += 1;
        for (const s of r.stages) entry.counts[s] += 1;
        map.set(r.subDivisionCode, entry);
      }
      return [...map.values()].sort((a, b) => a.subDivisionName.localeCompare(b.subDivisionName));
    };

    const isVc = query.tab === "visa-cancellation";
    const tabRows: (VisaCancellationRow | LeReapplyRow)[] = isVc ? vcFiltered : leFiltered;
    const listed = (
      query.stage
        ? tabRows.filter((r) => (r.stages as string[]).includes(query.stage!))
        : tabRows
    ).sort(
      (a, b) =>
        (b.agingDays ?? -1) - (a.agingDays ?? -1) || a.name.localeCompare(b.name),
    );

    const base = {
      generatedAt: now,
      timezone: REPORT_TIMEZONE,
      tab: query.tab,
      visaCancellationTotals: countStages(VISA_CANCELLATION_STAGES, vcFiltered),
      leReapplyTotals: countStages(REQUEST_STAGES, leFiltered),
      subDivisions: isVc
        ? bySubDivision(VISA_CANCELLATION_STAGES, vcFiltered)
        : bySubDivision(REQUEST_STAGES, leFiltered),
    };

    if (!paginate) return { ...base, rows: listed };

    const total = listed.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const page = Math.min(query.page, totalPages);
    return {
      ...base,
      rows: listed.slice((page - 1) * query.limit, page * query.limit),
      pagination: { page, limit: query.limit, total, totalPages },
    };
  }

  async exportVisaCancellationsReport(
    userId: string,
    query: ClientServiceVisaCancellationsQuery,
  ) {
    // Export always carries both lists in full.
    const [vc, le] = await Promise.all([
      this.getVisaCancellationsReport(
        userId,
        { ...query, tab: "visa-cancellation", stage: undefined },
        { paginate: false },
      ),
      this.getVisaCancellationsReport(
        userId,
        { ...query, tab: "le-reapply", stage: undefined },
        { paginate: false },
      ),
    ]);
    const vcRows = vc.rows as VisaCancellationRow[];
    const leRows = le.rows as LeReapplyRow[];

    const tables: PdfTable[] = [
      {
        title: "Summary",
        columns: [
          { header: "Metric", width: 3 },
          { header: "Count", width: 1 },
        ],
        rows: [
          ...VISA_CANCELLATION_STAGES.map((s) => [
            `Visa Cancellation: ${VISA_CANCELLATION_STAGE_LABELS[s]}`,
            vc.visaCancellationTotals[s],
          ]),
          ...REQUEST_STAGES.map((s) => [
            `LE Reapply: ${REQUEST_STAGE_LABELS[s]}`,
            le.leReapplyTotals[s],
          ]),
        ],
      },
      {
        title: "Visa Cancellation by Sub-Div",
        columns: [
          { header: "Division", width: 2.5 },
          { header: "Sub-Division", width: 2.5 },
          ...VISA_CANCELLATION_STAGES.map((s) => ({
            header: VISA_CANCELLATION_STAGE_LABELS[s],
            width: 1.4,
          })),
        ],
        rows: vc.subDivisions.map((s) => [
          s.divisionName,
          s.subDivisionName,
          ...VISA_CANCELLATION_STAGES.map((st) => (s.counts as Record<string, number>)[st]),
        ]),
      },
      {
        title: "Visa Cancellations",
        columns: [
          { header: "Name", width: 2.5 },
          { header: "Emp No", width: 1.1 },
          { header: "Passport", width: 1.4 },
          { header: "Nationality", width: 1.3 },
          { header: "Sub-Division", width: 2 },
          { header: "Exit Type", width: 1.8 },
          { header: "Last Working Day", width: 1.3 },
          { header: "Status", width: 2.4 },
          { header: "Batch", width: 2 },
          { header: "Sent to DIE", width: 1.2 },
          { header: "Waiting (days)", width: 1 },
        ],
        rows: vcRows.map((r) => [
          r.name,
          r.employeeNo ?? "",
          r.passportNumber ?? "",
          r.nationality ?? "",
          r.subDivisionName,
          r.exitType,
          r.lastWorkingDay,
          r.stages
            .filter((s) => s !== "TO_BE_CANCELLED")
            .map((s) => VISA_CANCELLATION_STAGE_LABELS[s])
            .join(", "),
          r.batchNumber ?? "",
          r.submittedToDieDate ?? "",
          r.agingDays ?? "",
        ]),
      },
      {
        title: "LE Reapply by Sub-Div",
        columns: [
          { header: "Division", width: 2.5 },
          { header: "Sub-Division", width: 2.5 },
          ...REQUEST_STAGES.map((s) => ({ header: REQUEST_STAGE_LABELS[s], width: 1.2 })),
        ],
        rows: le.subDivisions.map((s) => [
          s.divisionName,
          s.subDivisionName,
          ...REQUEST_STAGES.map((st) => (s.counts as Record<string, number>)[st]),
        ]),
      },
      {
        title: "LE Reapply",
        columns: [
          { header: "Name", width: 2.5 },
          { header: "Emp No", width: 1.1 },
          { header: "Passport", width: 1.4 },
          { header: "Nationality", width: 1.3 },
          { header: "Sub-Division", width: 2 },
          { header: "Submitted", width: 1.2 },
          { header: "Status", width: 2 },
          { header: "Remark", width: 3 },
          { header: "LE Issued", width: 1.2 },
          { header: "Waiting (days)", width: 1 },
        ],
        rows: leRows.map((r) => [
          r.name,
          r.employeeNo ?? "",
          r.passportNumber ?? "",
          r.nationality ?? "",
          r.subDivisionName,
          r.submittedDate,
          r.stages.map((s) => REQUEST_STAGE_LABELS[s]).join(", "),
          r.correction?.reason ?? r.cancelRemark ?? "",
          r.leIssuedDate ?? "",
          r.agingDays ?? "",
        ]),
      },
    ];

    if (query.format === "xlsx") return generateReportTablesExcel(tables);
    return generateReportTablesPdf(
      "Visa Cancellation & LE Reapply",
      `${vcRows.length} visa cancellations · ${leRows.length} LE reapply requests · generated ${toDayKey(new Date())} (${REPORT_TIMEZONE})`,
      tables,
    );
  }

  async exportPoliceClearanceReport(
    userId: string,
    query: ClientServicePoliceClearanceQuery,
  ) {
    const report = await this.getPoliceClearanceReport(userId, query, {
      paginate: false,
    });
    const detail: PoliceClearanceDetailRow[] = report.rows;
    if (query.format === "xlsx") {
      return generatePoliceClearanceReportExcel(report.subDivisions, detail);
    }

    return generateReportTablesPdf(
      "Missing Police Clearance",
      `${report.totals.missing} candidates · generated ${toDayKey(report.generatedAt)} (${REPORT_TIMEZONE})`,
      [
        {
          title: "By Sub-Division",
          columns: [
            { header: "Division", width: 3 },
            { header: "Sub-Division", width: 3 },
            { header: "Missing", width: 1 },
          ],
          rows: report.subDivisions.map((s) => [s.divisionName, s.subDivisionName, s.missingCount]),
        },
        {
          title: "Candidates",
          columns: [
            { header: "Candidate", width: 2.5 },
            { header: "Type", width: 1 },
            { header: "Position", width: 2 },
            { header: "Nationality", width: 1.3 },
            { header: "Sub-Division", width: 2.2 },
            { header: "Contact", width: 2.2 },
            { header: "Missing For", width: 3.5 },
          ],
          rows: report.rows.map((r) => [
            r.candidateName,
            r.candidateType,
            r.positionAppliedFor ?? "",
            r.nationality ?? "",
            r.subDivisionName,
            [r.email, r.contactNumber].filter(Boolean).join(" · "),
            [
              ...(r.selfMissing ? ["Candidate"] : []),
              ...r.missingDependents.map((d) => `${d.relation ?? "Dependent"}: ${d.name}`),
            ].join(", "),
          ]),
        },
      ],
    );
  }

  /**
   * Paginates through a list method in 10,000-row batches so exports never
   * truncate at the single-page cap.
   */
  private async collectAllPages<T>(
    fetchPage: (page: number, limit: number) => Promise<T[] | { items: T[] }>,
  ): Promise<T[]> {
    const batchSize = 10000;
    const all: T[] = [];
    for (let page = 1; ; page++) {
      const result = await fetchPage(page, batchSize);
      const batch = Array.isArray(result) ? result : result.items;
      all.push(...batch);
      if (Array.isArray(result) || batch.length < batchSize) {
        break;
      }
    }
    return all;
  }

  /**
   * Employee list export for Client Service — the same filters as the list,
   * with safe columns only (no NIC, bank or salary fields).
   */
  async exportEmployees(userId: string, query: ClientServiceEmployeesQuery & { format?: "xlsx" | "pdf" }) {
    const items = (await this.collectAllPages((page, limit) =>
      this.getEmployees(userId, { ...query, page, limit }),
    )) as {
      employeeNo: string | null;
      name: string;
      email: string | null;
      contactNumber: string | null;
      divisionName: string | null;
      subDivisionName: string | null;
      department: string | null;
      designation: string | null;
      employmentStatus: string;
      employmentType: string;
      isExpat: boolean;
      nationality: string | null;
      commencementDate: Date | null;
      activeCarder: boolean;
    }[];

    const tables: PdfTable[] = [
      {
        title: "Employees",
        columns: [
          { header: "Employee No", width: 1.2 },
          { header: "Name", width: 2.4 },
          { header: "Division", width: 2 },
          { header: "Sub-Division", width: 2 },
          { header: "Department", width: 1.6 },
          { header: "Designation", width: 1.8 },
          { header: "Status", width: 1.2 },
          { header: "Type", width: 1.2 },
          { header: "Local / Expat", width: 1 },
          { header: "Nationality", width: 1.2 },
          { header: "Commenced", width: 1.2 },
          { header: "Active Cadre", width: 0.9 },
          { header: "Email", width: 2.2 },
          { header: "Contact", width: 1.4 },
        ],
        rows: items.map((e) => [
          e.employeeNo ?? "",
          e.name,
          e.divisionName ?? "",
          e.subDivisionName ?? "",
          e.department ?? "",
          e.designation ?? "",
          e.employmentStatus,
          e.employmentType,
          e.isExpat ? "Expat" : "Local",
          e.nationality ?? "",
          e.commencementDate ? toDayKey(new Date(e.commencementDate)) : "",
          e.activeCarder ? "Yes" : "No",
          e.email ?? "",
          e.contactNumber ?? "",
        ]),
      },
    ];

    if (query.format === "pdf") {
      return generateReportTablesPdf(
        "Employees",
        `${items.length} employees · generated ${toDayKey(new Date())} (${REPORT_TIMEZONE})`,
        tables,
      );
    }
    return generateReportTablesExcel(tables);
  }

  /** Candidate list export for Client Service — same filters as the list, safe columns only. */
  async exportCandidates(userId: string, query: ClientServiceCandidatesQuery & { format?: "xlsx" | "pdf" }) {
    const items = await this.collectAllPages((page, limit) =>
      this.getCandidates(userId, { ...query, page, limit }),
    );

    const tables: PdfTable[] = [
      {
        title: "Candidates",
        columns: [
          { header: "Name", width: 2.4 },
          { header: "Employee No", width: 1.2 },
          { header: "Division", width: 2 },
          { header: "Sub-Division", width: 2 },
          { header: "Type", width: 1 },
          { header: "Nationality", width: 1.2 },
          { header: "Status", width: 1.2 },
          { header: "Currently With", width: 1.6 },
          { header: "Commencement", width: 1.3 },
          { header: "Work Location", width: 1.6 },
          { header: "Email", width: 2.2 },
          { header: "Contact", width: 1.4 },
        ],
        rows: items.map((c) => [
          c.candidateName,
          c.employeeNo ?? "",
          c.divisionName ?? "",
          c.subDivisionName ?? "",
          c.candidateType,
          c.nationality ?? "",
          c.status,
          c.currentRole ?? "",
          c.commencementDate ? toDayKey(new Date(c.commencementDate)) : "",
          c.workLocation ?? "",
          c.email ?? "",
          c.contactNumber ?? "",
        ]),
      },
    ];

    if (query.format === "pdf") {
      return generateReportTablesPdf(
        "Candidates",
        `${items.length} candidates · generated ${toDayKey(new Date())} (${REPORT_TIMEZONE})`,
        tables,
      );
    }
    return generateReportTablesExcel(tables);
  }
}
