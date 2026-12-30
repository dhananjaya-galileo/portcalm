import * as path from "path";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { HcuWorkOrderRepository } from "../repository/hcuWorkorder.repository";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { PettyCashService } from "../../pettyCash/services/pettyCash.service";
import { ForexRateService } from "../../forexRate/forexRate.service";
import { getPrismaClient, prisma } from "../../../lib/prisma";
import { S3Service } from "../../../services/s3.service";
import { CandidateRepository } from "../../onboarding/repositories/candidate.repository";
import { DocumentService } from "../../templateEngine/services/document.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { RvWorkOrderService } from "./rvWorkorder.service";
import { VisaPenaltyService } from "./visaPenalty.service";
import { buildDateParts } from "../../../utils/date";
import { candidateAlreadyInHcuBatchError } from "../../../utils/hcuBatch.util";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import {
  HcuBatchPurpose,
  HcuBatchType,
  PettyCashRemarkType,
  PettyCashStatus,
  Prisma,
} from "../../../../prisma/generated/prisma/client";

export class HcuWorkOrderService {
  private repository = new HcuWorkOrderRepository();
  private divisionRepo = new DivisionsRepository();
  private pettyCashService = new PettyCashService();
  private forexRateService = new ForexRateService();
  private s3Service = new S3Service();
  private candidateRepository = new CandidateRepository();
  private rvWorkOrderService = new RvWorkOrderService();
  private visaPenaltyService = new VisaPenaltyService();
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();

  private async generateBatchNo(tx?: any) {
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];

    const now = new Date();
    const monthName = months[now.getMonth()];

    const lastBatch = await this.repository.getLastBatch(tx);

    let nextSequence = 1;

    if (lastBatch) {
      const parts = lastBatch.batchNo.split("/");
      const lastSeq = parseInt(parts[3]);
      nextSequence = lastSeq + 1;
    }

    const seqStr = String(nextSequence).padStart(5, "0");

    return `PCBPO/HCU/${monthName}/${seqStr}`;
  }

  /**
   * A candidate is paid for once. Throws if they are already in any HCU batch (open or
   * closed), e.g. when a stale page confirms the same candidate again after the batch closed.
   */
  async assertCandidateNotInBatch(candidateId: string) {
    const existing = await this.repository.findCandidateBatchItem(candidateId);
    if (existing) throw candidateAlreadyInHcuBatchError(existing.batch.batchNo);
  }

  async addCandidateWithBatch(divisionCode: string, subdivisionCode: string | null, candidateId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const division = await this.divisionRepo.getDivisionByCode(divisionCode);

    if (!division) {
      throw new ErrorHandler(`Division not found for code: ${divisionCode}`, 404);
    }

    const divisionId = division.id;

    // Resolve subDivisionId from subdivisionCode
    let subDivisionId: string | null = null;
    if (subdivisionCode) {
      const subDiv = await this.divisionRepo.getSubDivisionByLobCode(subdivisionCode);
      subDivisionId = subDiv?.id ?? null;
    }

    // STEP 1: Find or create OPEN work order for this division + subdivision
    let workOrder = await this.repository.findOpenWorkOrder(divisionId, subDivisionId);

    if (!workOrder) {
      workOrder = await this.repository.createWorkOrder({
        divisionId,
        subDivisionId,
        date: today,
      });
    }

    // STEP 2 & 3: Find-or-create the OPEN batch and add the candidate to it, all under a
    // lock keyed to this division+subdivision+day so concurrent callers can't race and
    // each mint their own single-item batch.
    const lockKey = `hcu-batch:${divisionId}:${subDivisionId}:CANDIDATE:ONBOARDING:${today.toISOString().slice(0, 10)}`;
    const { batch, batchItem } = await this.repository.withBatchLock(lockKey, async (tx) => {
      let batch = await this.repository.findOpenBatchForSubDivision(divisionId, subDivisionId, today, "CANDIDATE", "ONBOARDING", tx);

      if (!batch) {
        const batchNo = await this.generateBatchNo(tx);
        batch = await this.repository.createBatch(
          {
            divisionId,
            subDivisionId,
            hcuWorkOrderId: workOrder!.id,
            batchNo,
            batchDate: today,
            createdBy: "system",
          },
          tx,
        );
      }

      // A re-upload/replay of the booking confirmation must not add the candidate to the
      // same batch twice. Runs under the batch lock, so concurrent calls can't both miss it.
      const existingItem = await this.repository.findCandidateInBatch(batch.id, candidateId, tx);
      if (existingItem) {
        return { batch, batchItem: existingItem };
      }

      const batchItem = await this.repository.addCandidateToBatch(
        {
          batchId: batch.id,
          candidateId,
          amount: 75,
          glCode: "5250610037044",
        },
        tx,
      );

      return { batch, batchItem };
    });

    return {
      workOrderId: workOrder.id,
      batchId: batch.id,
      batchItemId: batchItem.id,
      batchNo: batch.batchNo,
    };
  }

  /**
   * Throws if the employee cannot be added to an HCU batch. Callers should run
   * this before saving anything, so a failed batch add can't leave a booking
   * confirmed with no batch.
   */
  async assertEmployeeCanJoinBatch(
    divisionCode: string | null | undefined,
    employeeId: string,
    batchType: "EMPLOYEE" | "DEPENDANT",
    purpose?: "ONBOARDING" | "RENEWAL",
  ) {
    if (!divisionCode) {
      throw new ErrorHandler(
        "Employee has no division assigned, so they cannot be added to an HCU batch. Please set the employee's division first.",
        400,
      );
    }

    const division = await this.divisionRepo.getDivisionByCode(divisionCode);
    if (!division) {
      throw new ErrorHandler(
        `Division not found for code "${divisionCode}", so the employee cannot be added to an HCU batch.`,
        400,
      );
    }

    const existing = await this.repository.findEmployeeInOpenBatch(employeeId, batchType, purpose);
    if (existing) {
      const batchLabel = batchType === "DEPENDANT" ? "dependant HCU batch" : "HCU batch";
      throw new ErrorHandler(
        `Employee is already in open ${batchLabel} ${existing.batch.batchNo}. They cannot be added to another one until it is closed.`,
        409,
      );
    }

    return division;
  }

  async addEmployeeWithBatch(
    divisionCode: string,
    subdivisionCode: string | null,
    employeeId: string,
    purpose: "ONBOARDING" | "RENEWAL" = "ONBOARDING",
  ) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const division = await this.assertEmployeeCanJoinBatch(divisionCode, employeeId, "EMPLOYEE", purpose);

    const divisionId = division.id;

    // Resolve subDivisionId from subdivisionCode
    let subDivisionId: string | null = null;
    if (subdivisionCode) {
      const subDiv = await this.divisionRepo.getSubDivisionByLobCode(subdivisionCode);
      subDivisionId = subDiv?.id ?? null;
    }

    let workOrder = await this.repository.findOpenWorkOrder(divisionId, subDivisionId);
    if (!workOrder) {
      workOrder = await this.repository.createWorkOrder({
        divisionId,
        subDivisionId,
        date: today,
      });
    }

    const lockKey = `hcu-batch:${divisionId}:${subDivisionId}:EMPLOYEE:${purpose}:${today.toISOString().slice(0, 10)}`;
    const { batch, batchItem } = await this.repository.withBatchLock(lockKey, async (tx) => {
      let batch = await this.repository.findOpenBatchForSubDivision(
        divisionId,
        subDivisionId,
        today,
        "EMPLOYEE",
        purpose,
        tx,
      );
      if (!batch) {
        const batchNo = await this.generateBatchNo(tx);
        batch = await this.repository.createBatch(
          {
            divisionId,
            subDivisionId,
            hcuWorkOrderId: workOrder!.id,
            batchNo,
            batchDate: today,
            createdBy: "system",
            batchType: "EMPLOYEE",
            purpose,
          },
          tx,
        );
      }

      const batchItem = await this.repository.addEmployeeToBatch(
        {
          batchId: batch.id,
          employeeId,
          amount: 75,
          glCode: "5250610037044",
        },
        tx,
      );

      return { batch, batchItem };
    });

    return {
      workOrderId: workOrder.id,
      batchId: batch.id,
      batchItemId: batchItem.id,
      batchNo: batch.batchNo,
    };
  }

  async addEmployeeToDependantBatch(divisionCode: string, subdivisionCode: string | null, employeeId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const division = await this.assertEmployeeCanJoinBatch(divisionCode, employeeId, "DEPENDANT");

    const divisionId = division.id;

    let subDivisionId: string | null = null;
    if (subdivisionCode) {
      const subDiv = await this.divisionRepo.getSubDivisionByLobCode(subdivisionCode);
      subDivisionId = subDiv?.id ?? null;
    }

    let workOrder = await this.repository.findOpenWorkOrder(divisionId, subDivisionId);
    if (!workOrder) {
      workOrder = await this.repository.createWorkOrder({
        divisionId,
        subDivisionId,
        date: today,
      });
    }

    const lockKey = `hcu-batch:${divisionId}:${subDivisionId}:DEPENDANT:ONBOARDING:${today.toISOString().slice(0, 10)}`;
    const { batch, batchItem } = await this.repository.withBatchLock(lockKey, async (tx) => {
      let batch = await this.repository.findOpenBatchForSubDivision(
        divisionId,
        subDivisionId,
        today,
        "DEPENDANT",
        undefined,
        tx,
      );
      if (!batch) {
        const batchNo = await this.generateBatchNo(tx);
        batch = await this.repository.createBatch(
          {
            divisionId,
            subDivisionId,
            hcuWorkOrderId: workOrder!.id,
            batchNo,
            batchDate: today,
            createdBy: "system",
            batchType: "DEPENDANT",
          },
          tx,
        );
      }

      const batchItem = await this.repository.addEmployeeToBatch(
        {
          batchId: batch.id,
          employeeId,
          amount: 75,
          glCode: "5250610037044",
        },
        tx,
      );

      return { batch, batchItem };
    });

    return {
      workOrderId: workOrder.id,
      batchId: batch.id,
      batchItemId: batchItem.id,
      batchNo: batch.batchNo,
    };
  }

  /**
   * Call after saving a dependant's HCU slot confirmation. If none of the
   * employee's dependants are left unconfirmed, pushes the employee into a
   * dependant HCU batch. Runs under a per-employee lock and re-counts after the
   * save, so parallel confirmations (e.g. "Confirm all") can't all skip the push
   * or push the employee twice.
   */
  async pushEmployeeToDependantBatchIfComplete(
    divisionCode: string,
    subdivisionCode: string | null,
    employeeId: string,
  ) {
    return this.repository.withBatchLock(`hcu-dependant-push:${employeeId}`, async (tx) => {
      const remaining = await this.repository.countUnconfirmedDependants(employeeId, tx);
      if (remaining > 0) return null;

      const existing = await this.repository.findEmployeeInOpenBatch(employeeId, "DEPENDANT", undefined, tx);
      if (existing) return null;

      return this.addEmployeeToDependantBatch(divisionCode, subdivisionCode, employeeId);
    });
  }

  async closeDailyWorkOrder(divisionId: string, subdivisionId: string | null) {
    const workOrder = await this.repository.findOpenWorkOrder(divisionId, subdivisionId);

    if (!workOrder) {
      throw new ErrorHandler("No open HCU workorder found for this division", 404);
    }

    return this.repository.closeWorkOrder(workOrder.id);
  }

  async getBatches() {
    return this.repository.getBatches();
  }

  async getBatchesPaginated(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: "all" | "OPEN" | "CLOSED";
  }) {
    return this.repository.getBatchesPaginated(params);
  }

  async getBatchesForUser(
    userId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      status?: "all" | "OPEN" | "CLOSED";
    },
  ) {
    const { productCodes, lobCodes } =
      await this.divisionRepo.getDivisionAndSubDivisionCodesByUserId(userId);
    const filteredCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const scopeAssigned = filteredCodes.length > 0;

    if (!scopeAssigned) {
      return {
        batches: [],
        totalCount: 0,
        totalPages: 0,
        scopeAssigned: false,
      };
    }

    const result = await this.repository.getBatchesByDivisionCodes(
      filteredCodes,
      params,
      filteredLobCodes.length > 0 ? filteredLobCodes : undefined,
    );
    return { ...result, scopeAssigned: true };
  }

  async getHcuBatchCandidates(batchId: string, page: number, limit: number) {
    const [batch, { items, totalCount }] = await Promise.all([
      prisma.hcuBatch.findUnique({
        where: { id: batchId },
        select: { id: true, batchType: true, purpose: true },
      }),
      this.repository.getHcuBatchCandidates(
        batchId,
        page,
        limit,
      ),
    ]);

    const isCandidateOnboarding =
      batch?.batchType === HcuBatchType.CANDIDATE &&
      batch?.purpose === HcuBatchPurpose.ONBOARDING;

    let formStatusMap = new Map<string, string>();
    if (isCandidateOnboarding) {
      const candidateIds = items
        .map((item) => item.candidateId || (item.candidate as any)?.id)
        .filter((id): id is string => Boolean(id));

      if (candidateIds.length > 0) {
        const onboardingForms = await prisma.onboardingForm.findMany({
          where: { id: { in: candidateIds } },
          select: { id: true, status: true },
        });
        formStatusMap = new Map(onboardingForms.map((f) => [f.id, f.status]));
      }
    }

    const candidates = items.map((item) => {
      type ViRecord = {
        id: string;
        relationWithCandidate?: string | null;
        passportFullName?: string | null;
        passportNumber?: string | null;
        passportNationality?: string | null;
        healthCheckAppointment?: Date | null;
        healthCheckAppointmentTime?: string | null;
        hcuBookedAppointmentTime?: string | null;
        healthCheckResultStatus?: string | null;
        arrivalDateToSriLanka?: Date | null;
        isHcuCleared?: boolean | null;
        hcuAppointmentConfirm?: boolean | null;
      };

      type DocRecord = {
        documentType?: string;
        isApproved?: boolean;
        fileKey?: string | null;
      };

      const c = item.candidate as typeof item.candidate & {
        visaImmigration?: ViRecord[];
        documents?: DocRecord[];
      };

      const { visaImmigration, documents, ...rest } = c;

      const docs = (documents ?? []) as DocRecord[];
      const hasDocumentsUploaded =
        docs.some((d) => d.documentType === DOCUMENT_TYPES.RV_STAMP) &&
        docs.some((d) => d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP);
      const hcuBookingFileKey =
        docs.find((d) => d.documentType === DOCUMENT_TYPES.HEALTH_CHECK_BOOKING)
          ?.fileKey ?? null;

      const allVi = visaImmigration ?? [];
      const selfVi =
        allVi.find(
          (vi) =>
            vi.relationWithCandidate === "SELF" ||
            vi.relationWithCandidate === null,
        ) ?? allVi[0];
      const dependents = allVi.filter(
        (vi) =>
          vi.relationWithCandidate !== "SELF" &&
          vi.relationWithCandidate !== null,
      );

      const candidateId = item.candidateId || (c as any)?.id;
      const onboardingFormStatus =
        isCandidateOnboarding && candidateId
          ? formStatusMap.get(candidateId) ?? null
          : null;
      const pettyCashRemarkType = isCandidateOnboarding
        ? (item as any).pettyCashRemarkType ?? null
        : null;

      return {
        hcuBatchItemId: item.id,
        amount: item.amount,
        glCode: item.glCode,
        pettyCashRemarkType,
        pettycashRemark: pettyCashRemarkType,
        onboardingFormStatus,
        ...rest,
        healthCheckAppointment: selfVi?.healthCheckAppointment ?? null,
        healthCheckAppointmentTime: selfVi?.healthCheckAppointmentTime ?? null,
        hcuBookedAppointmentTime: selfVi?.hcuBookedAppointmentTime ?? null,
        healthCheckResultStatus: selfVi?.healthCheckResultStatus ?? null,
        arrivalDateToSriLanka: selfVi?.arrivalDateToSriLanka ?? null,
        hasDocumentsUploaded,
        hcuBookingFileKey,
        visaImmigration: dependents,
      };
    });

    const statusCounts = await this.repository.getHcuBatchStatusCounts(
      batchId,
      {},
    );

    return {
      candidates,
      batchType: batch?.batchType,
      purpose: batch?.purpose,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
      statusCounts,
    };
  }

  async getHcuBatchCandidatesFiltered(
    batchId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "hcu-cleared";
      divisionErOnly?: boolean;
      subdivisionCodes?: string[];
    },
  ) {
    const [batch, result] = await Promise.all([
      prisma.hcuBatch.findUnique({
        where: { id: batchId },
        select: { id: true, batchType: true, purpose: true },
      }),
      this.repository.getHcuBatchCandidatesFiltered(
        batchId,
        params ?? {},
      ),
    ]);
    const { totalCount, totalPages } = result;

    const isCandidateOnboarding =
      batch?.batchType === HcuBatchType.CANDIDATE &&
      batch?.purpose === HcuBatchPurpose.ONBOARDING;

    const rawItems = result.items as unknown as Array<{
      id: string;
      candidateId?: string | null;
      pettyCashRemarkType?: PettyCashRemarkType | null;
      amount: number;
      glCode: string;
      candidate: Record<string, unknown> & {
        id?: string;
        visaImmigration?: Array<{
          id: string;
          relationWithCandidate?: string | null;
          passportFullName?: string | null;
          passportNumber?: string | null;
          passportNationality?: string | null;
          healthCheckAppointment?: Date | null;
          healthCheckAppointmentTime?: string | null;
          hcuBookedAppointmentTime?: string | null;
          healthCheckResultStatus?: string | null;
          arrivalDateToSriLanka?: Date | null;
          isHcuCleared?: boolean | null;
          hcuAppointmentConfirm?: boolean | null;
        }>;
        documents?: Array<{
          documentType?: string;
          isApproved?: boolean;
          fileKey?: string | null;
        }>;
      };
    }>;

    let formStatusMap = new Map<string, string>();
    if (isCandidateOnboarding) {
      const candidateIds = rawItems
        .map((item) => item.candidateId || item.candidate?.id)
        .filter((id): id is string => Boolean(id));

      if (candidateIds.length > 0) {
        const onboardingForms = await prisma.onboardingForm.findMany({
          where: { id: { in: candidateIds } },
          select: { id: true, status: true },
        });
        formStatusMap = new Map(onboardingForms.map((f) => [f.id, f.status]));
      }
    }

    type ViRecord = {
      id: string;
      relationWithCandidate?: string | null;
      passportFullName?: string | null;
      passportNumber?: string | null;
      passportNationality?: string | null;
      healthCheckAppointment?: Date | null;
      healthCheckAppointmentTime?: string | null;
      hcuBookedAppointmentTime?: string | null;
      healthCheckResultStatus?: string | null;
      arrivalDateToSriLanka?: Date | null;
      isHcuCleared?: boolean | null;
      hcuAppointmentConfirm?: boolean | null;
    };
    type DocRecord = {
      documentType?: string;
      isApproved?: boolean;
      fileKey?: string | null;
    };
    const candidates = rawItems.map((item) => {
      const c = item.candidate;
      const { visaImmigration, documents, ...rest } = c;
      const docs = (documents ?? []) as DocRecord[];
      const hasDocumentsUploaded =
        docs.some(
          (d: DocRecord) => d.documentType === DOCUMENT_TYPES.RV_STAMP,
        ) &&
        docs.some(
          (d: DocRecord) => d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP,
        );
      const hcuBookingFileKey =
        docs.find(
          (d: DocRecord) =>
            d.documentType === DOCUMENT_TYPES.HEALTH_CHECK_BOOKING,
        )?.fileKey ?? null;
      const allVi = (visaImmigration ?? []) as ViRecord[];
      const selfVi =
        allVi.find(
          (vi: ViRecord) =>
            vi.relationWithCandidate === "SELF" ||
            vi.relationWithCandidate === null,
        ) ?? allVi[0];
      const dependents = allVi.filter(
        (vi: ViRecord) =>
          vi.relationWithCandidate !== "SELF" &&
          vi.relationWithCandidate !== null,
      );

      const candidateId = item.candidateId || (c as any)?.id;
      const onboardingFormStatus =
        isCandidateOnboarding && candidateId
          ? formStatusMap.get(candidateId) ?? null
          : null;
      const pettyCashRemarkType = isCandidateOnboarding
        ? (item as any).pettyCashRemarkType ?? null
        : null;

      return {
        hcuBatchItemId: item.id,
        amount: item.amount,
        glCode: item.glCode,
        pettyCashRemarkType,
        pettycashRemark: pettyCashRemarkType,
        onboardingFormStatus,
        ...rest,
        healthCheckAppointment: selfVi?.healthCheckAppointment ?? null,
        healthCheckAppointmentTime: selfVi?.healthCheckAppointmentTime ?? null,
        hcuBookedAppointmentTime: selfVi?.hcuBookedAppointmentTime ?? null,
        healthCheckResultStatus: selfVi?.healthCheckResultStatus ?? null,
        arrivalDateToSriLanka: selfVi?.arrivalDateToSriLanka ?? null,
        hasDocumentsUploaded,
        hcuBookingFileKey,
        visaImmigration: dependents,
      };
    });
    const statusCounts = await this.repository.getHcuBatchStatusCounts(
      batchId,
      {
        search: params?.search,
        divisionErOnly: params?.divisionErOnly,
      },
    );

    return {
      candidates,
      batchType: batch?.batchType,
      purpose: batch?.purpose,
      totalCount,
      totalPages,
      statusCounts,
      pagination: {
        page: params?.page ?? 1,
        limit: params?.limit ?? 25,
        totalCount,
        totalPages,
      },
    };
  }

  async getBatchById(batchId: string) {
    return this.repository.getBatchById(batchId);
  }

  async getHcuBatchEmployees(
    batchId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "hcu-cleared";
    },
  ) {
    const result = await this.repository.getHcuBatchEmployeesWithDocCheck(
      batchId,
      params ?? {},
    );
    const { totalCount, totalPages, statusCounts } = result;

    const employees = result.items.map((item) => {
      const emp = item.employee as
        | (typeof item.employee & {
          isHcuDocCleared?: boolean;
          visaImmigration?: {
            id?: string;
            relationWithCandidate?: string | null;
            passportFullName?: string | null;
            passportNumber?: string | null;
            passportNationality?: string | null;
            healthCheckAppointment?: Date | null;
            healthCheckAppointmentTime?: string | null;
            hcuBookedAppointmentTime?: string | null;
            healthCheckResultStatus?: string | null;
            arrivalDateToSriLanka?: Date | null;
            arrivalDateTime?: Date | null;
            flightNumber?: string | null;
            isHcuCleared?: boolean | null;
            hcuAppointmentConfirm?: boolean | null;
            documents?: { documentType?: string; fileKey?: string | null }[];
          }[];
          documents?: {
            documentType?: string;
            contractEndDate?: Date | null;
            fileKey?: string | null;
          }[];
        })
        | null;
      const {
        documents: _docs,
        isHcuDocCleared: _isHcuDocCleared,
        visaImmigration,
        ...empRest
      } = emp ??
        ({} as {
          documents?: unknown;
          isHcuDocCleared?: boolean;
          visaImmigration?: unknown;
          [key: string]: unknown;
        });
      const docs = Array.isArray(_docs)
        ? (_docs as {
          documentType?: string;
          fileKey?: string | null;
        }[])
        : [];
      const hasDocumentsUploaded =
        docs.some((d) => d.documentType === DOCUMENT_TYPES.RV_STAMP) &&
        docs.some((d) => d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP);
      const hcuBookingFileKey =
        docs.find((d) => d.documentType === DOCUMENT_TYPES.HEALTH_CHECK_BOOKING)
          ?.fileKey ?? null;
      const viList = Array.isArray(visaImmigration)
        ? (visaImmigration as {
          id?: string;
          relationWithCandidate?: string | null;
          passportFullName?: string | null;
          passportNumber?: string | null;
          healthCheckAppointment?: Date | null;
          healthCheckAppointmentTime?: string | null;
          hcuBookedAppointmentTime?: string | null;
          healthCheckResultStatus?: string | null;
          arrivalDateTime?: Date | null;
          flightNumber?: string | null;
          isHcuCleared?: boolean | null;
          hcuAppointmentConfirm?: boolean | null;
          documents?: { documentType?: string; fileKey?: string | null }[];
        }[])
        : [];
      const selfVi = viList.find((v) => v.relationWithCandidate === "SELF");
      const dependents = viList.filter((v) => v.relationWithCandidate !== "SELF");
      return {
        hcuBatchItemId: item.id,
        amount: item.amount,
        glCode: item.glCode,
        ...empRest,
        hasDocumentsUploaded,
        hcuBookingFileKey,
        healthCheckAppointment: selfVi?.healthCheckAppointment ?? null,
        healthCheckAppointmentTime: selfVi?.healthCheckAppointmentTime ?? null,
        hcuBookedAppointmentTime: selfVi?.hcuBookedAppointmentTime ?? null,
        visaImmigration: dependents,
      };
    });

    return {
      employees,
      totalCount,
      totalPages,
      statusCounts,
      pagination: {
        page: params?.page ?? 1,
        limit: params?.limit ?? 25,
        totalCount,
        totalPages,
      },
    };
  }

  async getHcuBatchEmployeesFiltered(
    batchId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "booked" | "hcu-cleared";
      subdivisionCodes?: string[];
    },
  ) {
    const result = await this.repository.getHcuBatchEmployeesFiltered(
      batchId,
      params ?? {},
    );
    const { totalCount, totalPages } = result;

    const candidates = result.items.map((item) => {
      const emp = item.employee;
      return {
        hcuBatchItemId: item.id,
        amount: item.amount,
        glCode: item.glCode,
        ...emp,
      };
    });

    const statusCounts = await this.repository.getHcuBatchEmployeeStatusCounts(
      batchId,
      {
        search: params?.search,
      },
    );

    return {
      candidates,
      totalCount,
      totalPages,
      statusCounts,
      pagination: {
        page: params?.page ?? 1,
        limit: params?.limit ?? 25,
        totalCount,
        totalPages,
      },
    };
  }

  async getHcuBatchDependants(batchId: string, page: number, limit: number, search?: string) {
    const { items, totalCount } = await this.repository.getHcuBatchDependants(batchId, page, limit, search);
    const dependants = items.map((item) => ({
      id: item.id,
      passportFullName: item.passportFullName,
      passportNumber: item.passportNumber,
      passportNationality: item.passportNationality,
      relationWithCandidate: item.relationWithCandidate,
      gender: item.gender,
      dateOfBirth: item.dateOfBirth,
      departureCountry: item.departureCountry,
      employee: item.employee,
    }));
    return { dependants, totalCount, page, limit, totalPages: Math.ceil(totalCount / limit) };
  }

  async getHcuBatchInfo() {
    return this.repository.getHcuBatchInfo();
  }

  async closeHcuBatch(batchId: string, batchType: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT") {
    const batch = await this.repository.getBatchWithItems(batchId);

    if (!batch) throw new ErrorHandler("HCU batch not found", 404);
    if (batch.status === "CLOSED") throw new ErrorHandler("Batch is already closed", 409);

    const totalAmount =
      batchType === "DEPENDANT"
        ? batch.items.reduce((sum, item) => {
            const dependantCount =
              item.employee?.visaImmigration?.filter(
                (v) => v.relationWithCandidate !== "SELF",
              ).length ?? 0;
            return sum + item.amount * dependantCount;
          }, 0)
        : batch.items.reduce((sum, item) => sum + item.amount, 0);

    const latestFxRate = await this.forexRateService.findLatest("HCU");
    // if (!latestFxRate) {
    //   throw new ErrorHandler(
    //     "Cannot close HCU batch: no forex rate has been configured to convert the petty cash amount to LKR",
    //     400,
    //   );
    // }

    // const requiredLkr = new Prisma.Decimal(totalAmount).mul(new Prisma.Decimal(latestFxRate.rate));
    // const currentBalance = await this.pettyCashService.getRunningBalance();

    // if (currentBalance.lt(requiredLkr)) {
    //   throw new ErrorHandler(
    //     `Insufficient ledger balance to generate petty cash. Required LKR ${requiredLkr.toFixed(2)}, available LKR ${currentBalance.toFixed(2)}.`,
    //     400,
    //   );
    // }

    const pettyCash = await this.pettyCashService.create({
      workOrderType: "HCU",
      amountUsd: totalAmount,
      ...(latestFxRate && { fxRateId: latestFxRate.id }),
    });

    await this.repository.closeWithPettyCash(
      batchId,
      pettyCash.id,
      totalAmount,
    );

    return {
      batchId,
      pettyCashId: pettyCash.id,
      pettyCashRefNo: pettyCash.pettyCashRefNo,
      totalAmount,
    };
  }

  async getPassportAcknowledgementCandidatesFiltered(
    batchId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "ready" | "collected";
    },
  ) {
    const [batch, result] = await Promise.all([
      prisma.hcuBatch.findUnique({
        where: { id: batchId },
        select: { id: true, batchType: true, purpose: true },
      }),
      this.repository.getPassportAcknowledgementCandidatesFiltered(
        batchId,
        params ?? {},
      ),
    ]);
    const { items, totalCount, totalPages } = result;

    const isCandidateOnboarding =
      batch?.batchType === HcuBatchType.CANDIDATE &&
      batch?.purpose === HcuBatchPurpose.ONBOARDING;

    const typedItems = items as unknown as Array<{
      id: string;
      candidateId?: string | null;
      pettyCashRemarkType?: PettyCashRemarkType | null;
      amount: number;
      glCode: string;
      candidate: Record<string, unknown> & {
        id: string;
        visaImmigration?: Array<{
          id: string;
          relationWithCandidate?: string | null;
          passportFullName?: string | null;
          passportNumber?: string | null;
          passportNationality?: string | null;
          isLeVisaIssued?: boolean | null;
          isPcecCleared?: boolean | null;
          isRvIssued?: boolean | null;
          healthCheckResultStatus?: string | null;
        }>;
        documents?: Array<{
          documentType?: string;
          isApproved?: boolean;
          fileKey?: string | null;
          visaImmigrationId?: string | null;
        }>;
      };
    }>;

    // Bulk-fetch passport acknowledgement docs from EmployeeDocument.
    // When a candidate becomes an employee the doc is saved in EmployeeDocument
    // using candidateId as the employeeId (same UUID).
    const candidateIds = typedItems.map((item) => item.candidate.id as string);

    let formStatusMap = new Map<string, string>();
    if (isCandidateOnboarding && candidateIds.length > 0) {
      const onboardingForms = await prisma.onboardingForm.findMany({
        where: { id: { in: candidateIds } },
        select: { id: true, status: true },
      });
      formStatusMap = new Map(onboardingForms.map((f) => [f.id, f.status]));
    }

    const empPassportDocs = await prisma.employeeDocument.findMany({
      where: {
        employeeId: { in: candidateIds },
        documentType: DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
      },
      select: { employeeId: true, fileKey: true, visaImmigrationId: true },
    });

    // For dependant docs, resolve visaImmigrationId → passportNumber via EmployeeVisaImmigration
    const depVisaIds = empPassportDocs
      .filter((d) => d.visaImmigrationId)
      .map((d) => d.visaImmigrationId as string);

    const empVisaPassportMap: Record<string, string> = {}; // EmployeeVisaImmigration.id -> passportNumber
    if (depVisaIds.length > 0) {
      const empVisas = await prisma.employeeVisaImmigration.findMany({
        where: { id: { in: depVisaIds } },
        select: { id: true, passportNumber: true },
      });
      for (const v of empVisas) {
        if (v.passportNumber) empVisaPassportMap[v.id] = v.passportNumber;
      }
    }

    // Build per-candidate lookup maps
    const mainDocMap: Record<string, string> = {}; // candidateId -> fileKey
    const depDocMap: Record<string, Record<string, string>> = {}; // candidateId -> passportNumber -> fileKey

    for (const doc of empPassportDocs) {
      if (!doc.visaImmigrationId) {
        mainDocMap[doc.employeeId] = doc.fileKey;
      } else {
        const passportNo = empVisaPassportMap[doc.visaImmigrationId];
        if (passportNo) {
          if (!depDocMap[doc.employeeId]) depDocMap[doc.employeeId] = {};
          depDocMap[doc.employeeId][passportNo] = doc.fileKey;
        }
      }
    }

    const candidates = typedItems.map((item) => {
      const c = item.candidate;
      const candidateId = c.id as string;
      const docs = (c.documents ?? []) as Array<{
        documentType?: string;
        fileKey?: string | null;
        visaImmigrationId?: string | null;
      }>;
      const hasDocumentsUploaded =
        docs.some((d) => d.documentType === DOCUMENT_TYPES.RV_STAMP) &&
        docs.some((d) => d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP);
      const visaImmigration = (c.visaImmigration ?? []) as Array<
        Record<string, unknown>
      >;
      const enrichedVisaImmigration = visaImmigration.map((vi) => {
        const passportNo = (vi.passportNumber as string) ?? "";
        const depFileKey = depDocMap[candidateId]?.[passportNo] ?? null;
        return { ...vi, passportAcknowledgementFileKey: depFileKey };
      });
      const onboardingFormStatus =
        isCandidateOnboarding && candidateId
          ? formStatusMap.get(candidateId) ?? null
          : null;
      const pettyCashRemarkType = isCandidateOnboarding
        ? item.pettyCashRemarkType ?? null
        : null;

      return {
        ...c,
        visaImmigration: enrichedVisaImmigration,
        hcuBatchItemId: item.id,
        amount: item.amount,
        glCode: item.glCode,
        pettyCashRemarkType,
        pettycashRemark: pettyCashRemarkType,
        onboardingFormStatus,
        hasDocumentsUploaded,
        passportAcknowledgementFileKey: mainDocMap[candidateId] ?? null,
      };
    });
    return {
      candidates,
      batchType: batch?.batchType,
      purpose: batch?.purpose,
      totalCount,
      totalPages,
      pagination: {
        page: params?.page ?? 1,
        limit: params?.limit ?? 25,
        totalCount,
        totalPages,
      },
    };
  }
  async getPassportAcknowledgementPendingCount() {
    return this.repository.getPassportAcknowledgementPendingCount();
  }

  async getPassportAcknowledgementEmployeesFiltered(
    batchId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
      statusFilter?: "all" | "pending" | "ready" | "collected";
    },
  ) {
    const result =
      await this.repository.getPassportAcknowledgementEmployeesFiltered(
        batchId,
        params ?? {},
      );
    const { items, totalCount, totalPages } = result;

    if ("isDependantView" in result && result.isDependantView) {
      return {
        employees: items,
        totalCount,
        totalPages,
        pagination: {
          page: params?.page ?? 1,
          limit: params?.limit ?? 25,
          totalCount,
          totalPages,
        },
      };
    }

    const employees = (
      items as unknown as Array<{
        id: string;
        amount: number;
        glCode: string;
        employee: Record<string, unknown> & {
          documents?: Array<{
            documentType?: string;
            isApproved?: boolean;
            fileKey?: string | null;
            visaImmigrationId?: string | null;
          }>;
        };
      }>
    ).map((item) => {
      const emp = item.employee as Record<string, unknown> & {
        documents?: Array<{
          documentType?: string;
          isApproved?: boolean;
          fileKey?: string | null;
          visaImmigrationId?: string | null;
        }>;
      };
      const docs = (emp.documents ?? []) as Array<{
        documentType?: string;
        fileKey?: string | null;
        visaImmigrationId?: string | null;
        contractEndDate?: Date | string | null;
      }>;
      const hasDocumentsUploaded =
        docs.some((d) => d.documentType === DOCUMENT_TYPES.RV_STAMP) &&
        docs.some((d) => d.documentType === DOCUMENT_TYPES.RV_PAYMENT_SLIP);
      const employeeContractEnd = emp.contractEndDate as Date | string | null | undefined;
      const passportAckDoc = docs.find(
        (d) =>
          d.documentType === DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT &&
          !d.visaImmigrationId &&
          d.contractEndDate != null &&
          employeeContractEnd != null &&
          new Date(d.contractEndDate).getTime() === new Date(employeeContractEnd).getTime(),
      );
      const { documents: _docs, ...empRest } = emp;
      return {
        ...empRest,
        hcuBatchItemId: item.id,
        amount: item.amount,
        glCode: item.glCode,
        hasDocumentsUploaded,
        passportAcknowledgementFileKey: passportAckDoc?.fileKey ?? null,
      };
    });

    return {
      employees,
      totalCount,
      totalPages,
      pagination: {
        page: params?.page ?? 1,
        limit: params?.limit ?? 25,
        totalCount,
        totalPages,
      },
    };
  }

  async generatePassportAcknowledgement(candidateId: string) {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId, isDeleted: false },
    });

    if (!candidate) {
      throw new ErrorHandler("Candidate not found", 404);
    }

    // Regenerating an already handed-over acknowledgement must not add the
    // candidate to the RV batch again. Otherwise check they can go into an RV
    // batch before saving anything, so a failure doesn't leave the passport
    // handed over with no RV batch.
    const addToRvBatch = candidate.isPassportHandOvered !== true;
    if (addToRvBatch) {
      await this.rvWorkOrderService.assertEmployeeCanJoinBatch(
        candidate.divisionCode,
        candidate.subdivisionCode,
        candidateId,
        "EMPLOYEE",
        "ONBOARDING",
      );
    }

    const templatePath = path.resolve(
      __dirname,
      "../templates/Passport_Acknowledgement.docx",
    );

    const issueDate = buildDateParts(new Date());

    const pdfBuffer = await DocumentService.generatePdf(templatePath, {
      id: issueDate.day,
      id_suffix: issueDate.suffix,
      id_my: issueDate.monthyear,
      full_name: candidate.fullName,
      passport_no: candidate.nicOrPassport || "",
      nationality: candidate.nationality || "",
    });

    const s3Key = this.s3Service.generateEntityKey(
      "employees",
      candidateId,
      DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
    );

    await this.s3Service.uploadFile({
      key: s3Key,
      body: pdfBuffer,
      contentType:
        "application/pdf",
    });

    await this.employeeMasterDataRepository.addEmployeeDocument(candidateId, {
      documentType: DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT,
      fileName: `${DOCUMENT_TYPES.PASSPORT_ACKNOWLEDGEMENT}.pdf`,
      fileKey: s3Key,
      fileSize: pdfBuffer.length,
      mimeType:
        "application/pdf",
      contractEndDate: candidate.contractEndDate,
    });

    // Mark passport as handovered
    await prisma.candidate.update({
      where: { id: candidateId },
      data: { isPassportHandOvered: true },
    });


    // Add candidate to RV work order and batch
    let rvResult = null;
    if (addToRvBatch) {
      rvResult = await this.rvWorkOrderService.addEmployeeWithBatch(
        candidate.divisionCode,
        candidate.subdivisionCode!,
        candidateId,
      );
    }

    // The passport submission: check the penalty now, after the RV batch. The
    // candidate's employee record has the same id.
    const { penalty } = await this.visaPenaltyService.evaluateEmployeeAtPassportSubmission(candidateId);

    return {
      candidateId,
      fileKey: s3Key,
      rvWorkOrder: rvResult,
      penalty,
    };
  }

  /**
   * Handle candidate HCU batch item checks and updates when candidate onboarding is cancelled or withdrawn.
   * Checks the latest candidate HCU batch item where batchType is CANDIDATE and purpose is ONBOARDING.
   * - If petty cash is not yet generated for the HCU batch, sets pettyCashRemarkType to EXCLUDED_BEFORE_GENERATION.
   * - If petty cash is generated and the status is not ISSUED, sets pettyCashRemarkType to EXCLUDED_BEFORE_ISSUANCE
   *   and recalculates the petty cash amount by deducting this HCU batch item's amount.
   * - If petty cash has been issued and not settled, sets pettyCashRemarkType to PENDING_SETTLEMENT_RETURN.
   * - If petty cash has been issued and settled, leaves pettyCashRemarkType as null.
   */
  async handleCandidateCancelOrWithdraw(
    candidateId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = getPrismaClient(tx);

    const latestHcuBatchItem = await client.hcuBatchItem.findFirst({
      where: {
        candidateId,
        batch: {
          batchType: HcuBatchType.CANDIDATE,
          purpose: HcuBatchPurpose.ONBOARDING,
        },
      },
      include: {
        batch: {
          include: {
            pettyCash: {
              include: {
                fxRate: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (!latestHcuBatchItem) {
      return null;
    }

    const batch = latestHcuBatchItem.batch;

    // 1. If petty cash has not been generated for the HCU batch
    if (!batch?.pettyCashId) {
      return await client.hcuBatchItem.update({
        where: { id: latestHcuBatchItem.id },
        data: {
          pettyCashRemarkType: PettyCashRemarkType.EXCLUDED_BEFORE_GENERATION,
        },
      });
    }

    const pettyCash = batch.pettyCash;
    if (!pettyCash) {
      return null;
    }

    const isIssued =
      pettyCash.status === PettyCashStatus.ISSUED ||
      pettyCash.status === PettyCashStatus.OVERDUE ||
      Boolean(pettyCash.issuedAt);
    const isSettled =
      pettyCash.status === PettyCashStatus.SETTLED ||
      Boolean(pettyCash.settledAt);

    // 2. If petty cash is generated and status is not ISSUED (not yet issued and not settled)
    if (!isIssued && !isSettled) {
      // Prevent duplicate deduction if already excluded before issuance
      if (latestHcuBatchItem.pettyCashRemarkType === PettyCashRemarkType.EXCLUDED_BEFORE_ISSUANCE) {
        return latestHcuBatchItem;
      }

      // Add petty cash remark as EXCLUDED_BEFORE_ISSUANCE
      const updatedItem = await client.hcuBatchItem.update({
        where: { id: latestHcuBatchItem.id },
        data: {
          pettyCashRemarkType: PettyCashRemarkType.EXCLUDED_BEFORE_ISSUANCE,
        },
      });

      // Recalculate petty cash amount by deducting this HCU batch item's amount
      const itemAmount = latestHcuBatchItem.amount || 0;
      const deductUsd = new Prisma.Decimal(itemAmount);
      const currentUsd = new Prisma.Decimal(pettyCash.amountUsd ?? 0);
      const newAmountUsd = Prisma.Decimal.max(0, currentUsd.sub(deductUsd));

      let newAmountLkr: Prisma.Decimal;
      if (pettyCash.fxRate?.rate) {
        newAmountLkr = newAmountUsd.mul(new Prisma.Decimal(pettyCash.fxRate.rate));
      } else if (pettyCash.fxRateId) {
        const fxRate = await client.fxRate.findUnique({ where: { id: pettyCash.fxRateId } });
        newAmountLkr = fxRate
          ? newAmountUsd.mul(new Prisma.Decimal(fxRate.rate))
          : new Prisma.Decimal(0);
      } else if (currentUsd.gt(0)) {
        newAmountLkr = new Prisma.Decimal(pettyCash.amountLkr).mul(newAmountUsd.div(currentUsd));
      } else {
        newAmountLkr = new Prisma.Decimal(0);
      }

      await client.pettyCash.update({
        where: { id: pettyCash.id },
        data: {
          amountUsd: newAmountUsd,
          amountLkr: newAmountLkr,
        },
      });

      // Keep hcuBatch.totalAmount in sync
      const newBatchTotal = Math.max(0, (batch.totalAmount ?? 0) - itemAmount);
      await client.hcuBatch.update({
        where: { id: batch.id },
        data: {
          totalAmount: newBatchTotal,
        },
      });

      return updatedItem;
    }

    // 3. If petty cash has been issued and not settled
    if (isIssued && !isSettled) {
      return await client.hcuBatchItem.update({
        where: { id: latestHcuBatchItem.id },
        data: {
          pettyCashRemarkType: PettyCashRemarkType.PENDING_SETTLEMENT_RETURN,
        },
      });
    }

    // 4. If petty cash has been issued and settled -> leave remark null
    return null;
  }
}
