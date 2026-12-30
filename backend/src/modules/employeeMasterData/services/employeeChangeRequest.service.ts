import {
  EmployeeChangeRequestStatus,
  EmployeeChangeRequestType,
  Prisma,
} from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import { BaseService } from "../../../core/BaseService";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { Logger } from "../../../utils/logger";
import { NotificationService } from "../../hris/services/notification.service";
import { CandidateLeHistoryRepository } from "../../onboarding/repositories/candidateLeHistory.repository";
import { UserRepository } from "../../user/repositories/user.repository";
import { EmployeeChangeRequestRepository } from "../repository/employeeChangeRequest.repository";
import { EmployeeMasterDataRepository } from "../repository/employeeMasterData.repository";
import {
  CandidateLeHistoryInput,
  EmployeeBillingUpdateInput,
  EmployeeVisaBillingInput,
} from "../validators/employeeBillingUpdate.schema";
import { EmployeeMasterDataService, VisaBillingChange } from "./employeeMasterData.service";

const logger = Logger.getInstance();

const BILLING_EMPLOYEE_FIELDS = [
  "fullName",
  "employeeNo",
  "nicOrPassport",
  "isExpat",
  "divisionCode",
  "subdivisionCode",
  "commencementDate",
  "joiningDate",
  "groupDateOfJoin",
  "activeCarder",
  "dateOfInactive",
] as const;

// Every field an update replaces, so a field cleared in the form still shows as a change.
const UPDATE_FIELDS: Partial<Record<EmployeeChangeRequestType, readonly string[]>> = {
  [EmployeeChangeRequestType.REJOIN_UPDATE]: [
    "employeeNo",
    "rejoinDate",
    "previousInactiveDate",
    "previousSubdivisionCode",
    "previousDesignationId",
    "remarks",
  ],
  [EmployeeChangeRequestType.INTERNAL_TRANSFER_UPDATE]: [
    "groupDateOfJoin",
    "transferDate",
    "fromSubdivisionCode",
    "toSubdivisionCode",
    "fromDesignationId",
    "toDesignationId",
    "previousInactiveDate",
    "remarks",
  ],
  [EmployeeChangeRequestType.HEALTH_CHECK_HISTORY_UPDATE]: [
    "healthCheckPassedDate",
    "healthCheckAppointment",
    "healthCheckAppointmentTime",
    "healthCheckResultStatus",
  ],
};

// LEP and RVP data goes to the Visa Team Head; everything else (HRM / ONB) to the Payroll Head.
const VISA_HEAD_TYPES: EmployeeChangeRequestType[] = [
  EmployeeChangeRequestType.BILLING_VISA_DATA,
  EmployeeChangeRequestType.CANDIDATE_LE_HISTORY,
];
const approverFor = (changeType: EmployeeChangeRequestType) =>
  VISA_HEAD_TYPES.includes(changeType) ? Role.VISA_TEAM_HEAD : Role.PAYROLL_HEAD;

const APPROVER_LABELS: Partial<Record<Role, string>> = {
  [Role.PAYROLL_HEAD]: "Payroll Head",
  [Role.VISA_TEAM_HEAD]: "Visa Team Head",
};

const REQUEST_URLS: Partial<Record<Role, string>> = {
  [Role.PAYROLL_HEAD]: "/payroll/employee-change-requests",
  [Role.VISA_TEAM_HEAD]: "/visa/team-head/employee-change-requests",
  [Role.PAYROLL_ANALYST]: "/payroll/employee-change-requests",
  [Role.HR_DATA_ANALYST]: "/hr-data-analyst/employee-change-requests",
};

const CHANGE_LABELS: Record<EmployeeChangeRequestType, string> = {
  BILLING_DATA: "HRM / ONB billing data edit",
  BILLING_VISA_DATA: "LEP / RVP billing data edit",
  CANDIDATE_LE_HISTORY: "candidate LEP data edit",
  REJOIN_ADD: "new rejoin record",
  REJOIN_UPDATE: "rejoin record edit",
  INTERNAL_TRANSFER_ADD: "new internal transfer record",
  INTERNAL_TRANSFER_UPDATE: "internal transfer record edit",
  HEALTH_CHECK_HISTORY_ADD: "new health check history record",
  HEALTH_CHECK_HISTORY_UPDATE: "health check history record edit",
};

const VISA_FIELD_LABELS: Record<string, string> = {
  landingEndorsementIssuedDate: "LE Issued Date",
  residenceVisaApplicationType: "RV Application Type",
  residenceVisaIssuedDate: "RV Issued Date",
  residenceVisaPaymentDate: "RV Payment Date",
  residenceVisaValidityPeriod: "RV Validity Period",
  passportFullName: "Passport Full Name",
  passportNumber: "Passport Number",
};

const CANDIDATE_VISA_FIELD_LABELS: Record<string, string> = {
  landingEndorsementType: "LE Type",
  landingEndorsementIssuedDate: "LE Issued Date",
  passportFullName: "Passport Full Name",
  passportNumber: "Passport Number",
};

const PREVIOUS_RV_FIELD_LABELS: Record<string, string> = {
  visaNumber: "Visa Number",
  residenceVisaApplicationType: "Application Type",
  issuedDate: "Issued Date",
  expiryDate: "Expiry Date",
  visaPaymentDate: "Payment Date",
  residenceVisaValidityPeriod: "Validity Period",
};

const PAGE_LIMIT_MAX = 100;

type DisplayChange = { label: string; before: unknown; after: unknown };
type LeHistoryChanges = NonNullable<VisaBillingChange["leHistories"]>;
type CandidateVisaChange = {
  id: string;
  fields: Record<string, unknown>;
  leHistories: LeHistoryChanges;
};

// Stored dates and submitted date strings must compare equal when they are the same day.
function comparable(value: unknown): string | number | boolean | null {
  if (value === undefined || value === null || value === "") return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string") {
    return /^\d{4}-\d{2}-\d{2}T/.test(value) ? value.slice(0, 10) : value;
  }
  return value as number | boolean;
}

function pickComparable(record: Record<string, unknown>, fields: readonly string[]) {
  return Object.fromEntries(fields.map((f) => [f, comparable(record[f])]));
}

function visaLabel(visa: { relationWithCandidate?: string | null; passportFullName?: string | null }) {
  const relation = visa.relationWithCandidate ?? "SELF";
  return relation === "SELF" ? "Self" : `${relation} (${visa.passportFullName ?? "—"})`;
}

function changedFields(
  current: Record<string, unknown>,
  submitted: Record<string, unknown>,
  labels: Record<string, string>,
  labelPrefix: string,
) {
  const fields: Record<string, unknown> = {};
  const changes: DisplayChange[] = [];
  for (const [field, label] of Object.entries(labels)) {
    if (submitted[field] === undefined) continue;
    const before = comparable(current[field]);
    if (comparable(submitted[field]) === before) continue;
    fields[field] = submitted[field];
    changes.push({ label: `${labelPrefix} – ${label}`, before, after: submitted[field] });
  }
  return { fields, changes };
}

// Rows left out of the submitted list were removed in the form.
function diffLeHistories(
  existing: { id: string; leIssueDate: Date }[],
  submitted: { id?: string; leIssueDate: string }[],
  labelPrefix: string,
) {
  const existingById = new Map(existing.map((h) => [h.id, h]));
  const result: LeHistoryChanges = { add: [], update: [], remove: [] };
  const changes: DisplayChange[] = [];
  const label = `${labelPrefix} – LE History`;

  for (const row of submitted) {
    if (!row.id) {
      result.add.push(row.leIssueDate);
      changes.push({ label, before: null, after: row.leIssueDate });
      continue;
    }
    const current = existingById.get(row.id);
    if (!current) throw new ErrorHandler("LE history record not found", 400);
    if (comparable(current.leIssueDate) !== comparable(row.leIssueDate)) {
      result.update.push({ id: row.id, leIssueDate: row.leIssueDate });
      changes.push({ label, before: comparable(current.leIssueDate), after: row.leIssueDate });
    }
  }
  const submittedIds = new Set(submitted.map((h) => h.id));
  for (const row of existing) {
    if (submittedIds.has(row.id)) continue;
    result.remove.push(row.id);
    changes.push({ label, before: comparable(row.leIssueDate), after: null });
  }
  return { result, changes };
}

const hasLeChanges = (le: LeHistoryChanges) =>
  le.add.length > 0 || le.update.length > 0 || le.remove.length > 0;

export class EmployeeChangeRequestService extends BaseService {
  private repository = new EmployeeChangeRequestRepository();
  private employeeRepository = new EmployeeMasterDataRepository();
  private candidateLeHistoryRepository = new CandidateLeHistoryRepository();
  private employeeService = new EmployeeMasterDataService();
  private userRepository = new UserRepository();
  private notificationService = new NotificationService();

  /**
   * Holds a billing edit, keeping only what actually changed. One save can raise two
   * requests, because HRM / ONB fields and LEP / RVP fields have different approvers.
   */
  async submitBillingChange(
    employeeId: string,
    data: EmployeeBillingUpdateInput,
    requestedById: string,
  ) {
    const employee = await this.employeeRepository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const { visas, ...billingData } = data;
    const selfVisa = employee.visaImmigration.find(
      (v) => (v.relationWithCandidate ?? "SELF") === "SELF",
    );
    const current: Record<string, unknown> = {
      ...pickComparable(employee as Record<string, unknown>, BILLING_EMPLOYEE_FIELDS),
      healthCheckPassedDate: comparable(selfVisa?.healthCheckPassedDate),
    };

    const payload: Record<string, unknown> = {};
    const previousValues: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(billingData)) {
      if (value === undefined || comparable(value) === current[field]) continue;
      payload[field] = value;
      previousValues[field] = current[field];
    }

    const visaChanges = this.diffEmployeeVisas(employee.visaImmigration, visas ?? []);
    const hasBillingChange = Object.keys(payload).length > 0;
    if (!hasBillingChange && visaChanges.visas.length === 0) {
      throw new ErrorHandler("No changes to submit", 400);
    }

    // Checked up front so a duplicate can't leave only half of the save submitted.
    if (hasBillingChange) {
      await this.ensureNoPendingDuplicate({
        employeeId,
        changeType: EmployeeChangeRequestType.BILLING_DATA,
      });
    }
    if (visaChanges.visas.length > 0) {
      await this.ensureNoPendingDuplicate({
        employeeId,
        changeType: EmployeeChangeRequestType.BILLING_VISA_DATA,
      });
    }

    const approvers: string[] = [];
    if (hasBillingChange) {
      await this.createRequest({
        employeeId,
        subjectName: employee.fullName,
        changeType: EmployeeChangeRequestType.BILLING_DATA,
        payload,
        previousValues,
        requestedById,
      });
      approvers.push("HRM / ONB changes to the Payroll Head");
    }
    if (visaChanges.visas.length > 0) {
      await this.createRequest({
        employeeId,
        subjectName: employee.fullName,
        changeType: EmployeeChangeRequestType.BILLING_VISA_DATA,
        payload: { visas: visaChanges.visas },
        previousValues: { changes: visaChanges.changes },
        requestedById,
      });
      approvers.push("LEP / RVP changes to the Visa Team Head");
    }

    return { message: `Submitted for approval: ${approvers.join(" and ")}` };
  }

  /** Holds a candidate's LEP data edit for the Visa Team Head. */
  async submitCandidateLeHistory(
    candidateId: string,
    data: CandidateLeHistoryInput,
    requestedById: string,
  ) {
    const candidate = await this.candidateLeHistoryRepository.findCandidateWithLeHistories(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);
    if (candidate.employees) {
      throw new ErrorHandler(
        "This candidate has joined as an employee. Edit the employee record instead.",
        400,
      );
    }

    const visasById = new Map(candidate.visaImmigration.map((v) => [v.id, v]));
    const visas: CandidateVisaChange[] = [];
    const changes: DisplayChange[] = [];
    for (const submitted of data.visas) {
      const visa = visasById.get(submitted.id);
      if (!visa) throw new ErrorHandler("Visa record not found", 400);
      this.ensurePassportEditAllowed(visa, submitted);
      const label = visaLabel(visa);
      const { fields, changes: fieldChanges } = changedFields(
        visa,
        submitted,
        CANDIDATE_VISA_FIELD_LABELS,
        label,
      );
      const le = diffLeHistories(visa.leHistories, submitted.leHistories, label);
      if (Object.keys(fields).length === 0 && !hasLeChanges(le.result)) continue;
      visas.push({ id: visa.id, fields, leHistories: le.result });
      changes.push(...fieldChanges, ...le.changes);
    }
    if (visas.length === 0) throw new ErrorHandler("No changes to submit", 400);

    await this.ensureNoPendingDuplicate({
      candidateId,
      changeType: EmployeeChangeRequestType.CANDIDATE_LE_HISTORY,
    });
    await this.createRequest({
      candidateId,
      subjectName: candidate.fullName,
      changeType: EmployeeChangeRequestType.CANDIDATE_LE_HISTORY,
      payload: { visas },
      previousValues: { changes },
      requestedById,
    });
    return { message: "Submitted for Visa Team Head approval" };
  }

  /** Holds a rejoin, internal transfer or health check history add / update. */
  async submitRecordChange(args: {
    employeeId: string;
    changeType: EmployeeChangeRequestType;
    targetRecordId?: string;
    payload: Record<string, unknown>;
    requestedById: string;
  }) {
    const { employeeId, changeType, targetRecordId, payload, requestedById } = args;
    const employee = await this.employeeRepository.findById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const fields = UPDATE_FIELDS[changeType];
    let previousValues: Record<string, unknown> | undefined;
    if (fields) {
      const target = await this.findTargetRecord(changeType, targetRecordId!, employeeId);
      if (!target) throw new ErrorHandler("Record not found", 404);
      previousValues = pickComparable(target as Record<string, unknown>, fields);
      if (fields.every((f) => comparable(payload[f]) === previousValues![f])) {
        throw new ErrorHandler("No changes to submit", 400);
      }
      await this.ensureNoPendingDuplicate({ employeeId, changeType, targetRecordId });
    }

    return this.createRequest({
      employeeId,
      subjectName: employee.fullName,
      changeType,
      targetRecordId,
      payload,
      previousValues,
      requestedById,
    });
  }

  async list(
    query: { status?: "PENDING" | "REVIEWED"; page?: number; limit?: number },
    user: { id: string; role: string },
  ) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Number(query.limit) || 20, PAGE_LIMIT_MAX);
    const isApprover = user.role === Role.PAYROLL_HEAD || user.role === Role.VISA_TEAM_HEAD;
    const where: Prisma.EmployeeChangeRequestWhereInput = {
      ...(query.status === "PENDING" && { status: EmployeeChangeRequestStatus.PENDING }),
      ...(query.status === "REVIEWED" && {
        status: { not: EmployeeChangeRequestStatus.PENDING },
      }),
      // Approvers review what is routed to them; analysts follow their own requests.
      ...(isApprover ? { approverRole: user.role } : { requestedById: user.id }),
    };
    const { data, total } = await this.repository.list(
      where,
      { skip: (page - 1) * limit, take: limit },
      { createdAt: "desc" },
    );
    return {
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /** Applies the held change. If it can't be applied, the request stays pending. */
  async approve(id: string, reviewer: { id: string; role: string }, comment?: string) {
    const request = await this.findForReview(id, reviewer.role);

    await this.resolve(id, EmployeeChangeRequestStatus.APPROVED, reviewer.id, comment);
    try {
      await this.applyChange(request);
    } catch (error) {
      await this.repository.reopen(id);
      throw error;
    }

    await this.notifyRequester(request, "approved and applied", comment);
    return { message: "Change approved and applied" };
  }

  async reject(id: string, reviewer: { id: string; role: string }, comment: string) {
    const request = await this.findForReview(id, reviewer.role);

    await this.resolve(id, EmployeeChangeRequestStatus.REJECTED, reviewer.id, comment);
    await this.notifyRequester(request, "rejected", comment);
    return { message: "Change rejected" };
  }

  private async findForReview(id: string, reviewerRole: string) {
    const request = await this.repository.findById(id);
    if (!request) throw new ErrorHandler("Change request not found", 404);
    if (request.approverRole !== reviewerRole) {
      throw new ErrorHandler("This request is routed to a different approver", 403);
    }
    return request;
  }

  // Only dependents' passport details appear on the reports.
  private ensurePassportEditAllowed(
    visa: { relationWithCandidate?: string | null },
    input: { passportFullName?: string; passportNumber?: string },
  ) {
    const isSelf = (visa.relationWithCandidate ?? "SELF") === "SELF";
    if (isSelf && (input.passportFullName !== undefined || input.passportNumber !== undefined)) {
      throw new ErrorHandler("Passport details can only be edited for dependents", 400);
    }
  }

  private diffEmployeeVisas(
    existing: any[],
    submitted: NonNullable<EmployeeVisaBillingInput>,
  ) {
    const visasById = new Map(existing.map((v) => [v.id, v]));
    const visas: VisaBillingChange[] = [];
    const changes: DisplayChange[] = [];

    for (const input of submitted) {
      const visa = visasById.get(input.id);
      if (!visa) throw new ErrorHandler("Visa record not found", 400);
      const label = visaLabel(visa);

      this.ensurePassportEditAllowed(visa, input);

      const { fields, changes: fieldChanges } = changedFields(visa, input, VISA_FIELD_LABELS, label);
      changes.push(...fieldChanges);

      const previousById = new Map<string, any>(
        (visa.previousResidenceVisas ?? []).map((rv: any) => [rv.id, rv]),
      );
      const previousResidenceVisas: { id: string; fields: Record<string, unknown> }[] = [];
      const newPreviousResidenceVisas: Record<string, unknown>[] = [];
      for (const rvInput of input.previousResidenceVisas) {
        if (!rvInput.id) {
          const created = changedFields({}, rvInput, PREVIOUS_RV_FIELD_LABELS, `${label} – New Previous RV`);
          newPreviousResidenceVisas.push(created.fields);
          changes.push(...created.changes);
          continue;
        }
        const rv = previousById.get(rvInput.id);
        if (!rv) throw new ErrorHandler("Previous residence visa record not found", 400);
        const rvDiff = changedFields(rv, rvInput, PREVIOUS_RV_FIELD_LABELS, `${label} – Previous RV ${rv.visaNumber}`);
        if (rvDiff.changes.length === 0) continue;
        previousResidenceVisas.push({ id: rv.id, fields: rvDiff.fields });
        changes.push(...rvDiff.changes);
      }

      const le = diffLeHistories(visa.leHistories ?? [], input.leHistories, label);
      changes.push(...le.changes);

      if (
        Object.keys(fields).length > 0 ||
        previousResidenceVisas.length > 0 ||
        newPreviousResidenceVisas.length > 0 ||
        hasLeChanges(le.result)
      ) {
        visas.push({
          id: visa.id,
          fields,
          previousResidenceVisas,
          newPreviousResidenceVisas,
          leHistories: le.result,
        });
      }
    }
    return { visas, changes };
  }

  private async resolve(
    id: string,
    status: EmployeeChangeRequestStatus,
    reviewedById: string,
    comment?: string,
  ) {
    const resolved = await this.repository.resolvePending(id, {
      status,
      reviewedById,
      reviewedAt: new Date(),
      reviewComment: comment?.trim() || null,
    });
    if (!resolved) throw new ErrorHandler("This request has already been reviewed", 409);
  }

  // A second edit of the same thing could silently overwrite the first once approved.
  private async ensureNoPendingDuplicate(args: {
    employeeId?: string;
    candidateId?: string;
    changeType: EmployeeChangeRequestType;
    targetRecordId?: string;
  }) {
    const duplicate = await this.repository.findPendingDuplicate({
      ...(args.employeeId && { employeeId: args.employeeId }),
      ...(args.candidateId && { candidateId: args.candidateId }),
      changeType: args.changeType,
      targetRecordId: args.targetRecordId ?? null,
    });
    if (duplicate) {
      throw new ErrorHandler(
        `This change is already waiting for ${APPROVER_LABELS[approverFor(args.changeType)]} approval`,
        409,
      );
    }
  }

  private async createRequest(args: {
    employeeId?: string;
    candidateId?: string;
    subjectName: string | null;
    changeType: EmployeeChangeRequestType;
    targetRecordId?: string;
    payload: Record<string, unknown>;
    previousValues?: Record<string, unknown>;
    requestedById: string;
  }) {
    const { employeeId, candidateId, subjectName, changeType, targetRecordId, payload, previousValues, requestedById } = args;
    const approverRole = approverFor(changeType);

    const request = await this.repository.create({
      employeeId: employeeId ?? null,
      candidateId: candidateId ?? null,
      changeType,
      approverRole,
      targetRecordId: targetRecordId ?? null,
      payload: payload as Prisma.InputJsonValue,
      previousValues: (previousValues ?? undefined) as Prisma.InputJsonValue | undefined,
      requestedById,
    });

    await this.notify(await this.userRepository.findActiveIdsByRoles([approverRole]), {
      title: "Change waiting for approval",
      message: `A ${CHANGE_LABELS[changeType]} for ${subjectName ?? "a record"} needs your approval.`,
      employeeId: employeeId ?? null,
      isActionRequired: true,
      actionUrl: REQUEST_URLS[approverRole],
    });

    return request;
  }

  private findTargetRecord(
    changeType: EmployeeChangeRequestType,
    targetRecordId: string,
    employeeId: string,
  ) {
    switch (changeType) {
      case EmployeeChangeRequestType.REJOIN_UPDATE:
        return this.employeeRepository.findRejoinForEmployee(targetRecordId, employeeId);
      case EmployeeChangeRequestType.INTERNAL_TRANSFER_UPDATE:
        return this.employeeRepository.findInternalTransferForEmployee(targetRecordId, employeeId);
      case EmployeeChangeRequestType.HEALTH_CHECK_HISTORY_UPDATE:
        return this.employeeRepository.findHealthCheckHistoryForEmployee(targetRecordId, employeeId);
      default:
        return Promise.resolve(null);
    }
  }

  private applyChange(request: {
    employeeId: string | null;
    candidateId: string | null;
    changeType: EmployeeChangeRequestType;
    targetRecordId: string | null;
    payload: Prisma.JsonValue;
  }): Promise<unknown> {
    const { changeType, targetRecordId, candidateId } = request;
    const employeeId = request.employeeId!;
    const payload = request.payload as any;
    switch (changeType) {
      case EmployeeChangeRequestType.BILLING_DATA:
        return this.employeeService.updateEmployeeBillingData(employeeId, payload);
      case EmployeeChangeRequestType.BILLING_VISA_DATA:
        return this.employeeService.applyVisaBillingChanges(employeeId, payload.visas);
      case EmployeeChangeRequestType.CANDIDATE_LE_HISTORY:
        return this.applyCandidateLeHistory(candidateId!, payload.visas);
      case EmployeeChangeRequestType.REJOIN_ADD:
        return this.employeeService.addRejoinRecord(employeeId, payload);
      case EmployeeChangeRequestType.REJOIN_UPDATE:
        return this.employeeService.updateRejoinRecord(employeeId, targetRecordId!, payload);
      case EmployeeChangeRequestType.INTERNAL_TRANSFER_ADD:
        return this.employeeService.addInternalTransferRecord(employeeId, payload);
      case EmployeeChangeRequestType.INTERNAL_TRANSFER_UPDATE:
        return this.employeeService.updateInternalTransferRecord(employeeId, targetRecordId!, payload);
      case EmployeeChangeRequestType.HEALTH_CHECK_HISTORY_ADD:
        return this.employeeService.addHealthCheckHistory(employeeId, payload);
      case EmployeeChangeRequestType.HEALTH_CHECK_HISTORY_UPDATE:
        return this.employeeService.updateHealthCheckHistory(employeeId, targetRecordId!, payload);
    }
  }

  private async applyCandidateLeHistory(
    candidateId: string,
    visas: CandidateVisaChange[],
  ) {
    const candidate = await this.candidateLeHistoryRepository.findCandidateWithLeHistories(candidateId);
    if (!candidate) throw new ErrorHandler("Candidate not found", 404);
    if (candidate.employees) {
      throw new ErrorHandler(
        "This candidate has since joined as an employee. Edit the employee record instead.",
        400,
      );
    }
    const visaIds = new Set(candidate.visaImmigration.map((v) => v.id));

    await this.executeInTransaction(async (tx) => {
      for (const { id: visaImmigrationId, fields, leHistories } of visas) {
        if (!visaIds.has(visaImmigrationId)) {
          throw new ErrorHandler("Visa record not found", 400);
        }
        await this.candidateLeHistoryRepository.updateVisaFields(visaImmigrationId, fields, tx);
        await this.candidateLeHistoryRepository.applyChanges(
          candidateId,
          visaImmigrationId,
          leHistories,
          tx,
        );
      }
    }, "applyCandidateLeHistory");
  }

  private notifyRequester(
    request: {
      changeType: EmployeeChangeRequestType;
      employeeId: string | null;
      requestedById: string;
      employee: { fullName: string | null } | null;
      candidate: { fullName: string | null } | null;
      requestedBy: { role: string | null };
    },
    outcome: string,
    comment?: string,
  ) {
    const name = request.employee?.fullName ?? request.candidate?.fullName ?? "a record";
    return this.notify([request.requestedById], {
      title: `Change ${outcome.split(" ")[0]}`,
      message: `Your ${CHANGE_LABELS[request.changeType]} for ${name} was ${outcome}.${comment?.trim() ? ` Comment: ${comment.trim()}` : ""}`,
      employeeId: request.employeeId,
      isActionRequired: false,
      actionUrl: REQUEST_URLS[request.requestedBy.role as Role],
    });
  }

  // A failed notification must not undo a request that has already been saved or applied.
  private async notify(
    userIds: string[],
    data: {
      title: string;
      message: string;
      employeeId: string | null;
      isActionRequired: boolean;
      actionUrl?: string;
    },
  ) {
    if (userIds.length === 0) return;
    try {
      await this.notificationService.createForUsers(userIds, {
        ...data,
        type: "EMPLOYEE_CHANGE_REQUEST",
        priority: "MEDIUM",
      });
    } catch (error) {
      logger.error(`[EmployeeChangeRequest] Notification failed: ${String(error)}`);
    }
  }
}
