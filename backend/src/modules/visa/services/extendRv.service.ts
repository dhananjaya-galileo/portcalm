import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { prisma } from "../../../lib/prisma";
import { EmployeeMasterDataRepository } from "../../employeeMasterData/repository/employeeMasterData.repository";
import { PcecRepository } from "../repository/pcec.repository";
import { PcecService } from "./pcec.service";
import { DivisionService } from "../../onboarding/services/division.service";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { EmployeeEventType, ApprovalStatus, EventStatus, ResidenceVisaApplicationType } from "../../../../prisma/generated/prisma/enums";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { Role } from "../../../config/roles";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { ConfigRepository } from "../../config/repository/config.repository";
import { RenewalEventRepository } from "../repository/renewalEvent.repository";
import { Logger } from "../../../utils/logger";
import { getRvExtensionIneligibilityReason } from "../utils/rvExtensionEligibility";
import { passportValidityShortfallReason, requiredPassportValidityMonths } from "../utils/passportValidity";
import { isRenewalInProgress } from "../../onboarding/utils/renewalReport";
import { HrisAccessService } from "../../hris/services/hris-access.service";

const logger = Logger.getInstance();

// Division roles see only their own division's renewals — none if no division is
// assigned. Visa roles have no division scope and see every division.
const DIVISION_SCOPED_ROLES: string[] = [Role.DIVISION_HEAD, Role.DIVISION_ER];

function getRvRenewalRedirectUrl(roleName: string): string {
  if (roleName === Role.DIVISION_ER) return "/division-er/rv-renewal";
  if (roleName === Role.VISA_REVIEWER) return "/visa/reviewer/rv-renewal";
  if (roleName === Role.VISA_APPROVER) return "/visa/approver/rv-renewal";
  if (roleName === Role.VISA_TEAM_HEAD) return "/visa/team-head";
  if (roleName === Role.VISA_TEAM) return "/visa/team";
  return "/division-er/rv-renewal";
}

export class ExtendRvService {
  private employeeMasterDataRepository = new EmployeeMasterDataRepository();
  private pcecRepository = new PcecRepository();
  private pcecService = new PcecService();
  private divisionService = new DivisionService();
  private divisionsRepository = new DivisionsRepository();
  private appNotificationService = new AppNotificationService();
  private configRepository = new ConfigRepository();
  private renewalEventRepository = new RenewalEventRepository();

  /**
   * contractYears = renewal length requested. Without it (tracker checkbox, no
   * years chosen yet) the shortest rule (1 year) applies; submit re-checks with
   * the chosen years.
   */
  async checkEligibility(employeeId: string, contractYears?: 1 | 2 | 3 | 4) {
  const employee =
    await this.employeeMasterDataRepository.findByEmployeeId(employeeId);

  if (!employee) {
    throw new ErrorHandler("Employee not found", 404);
  }

  // Same rule as the Extend RV button on the employee page
  if (employee.activeCarder !== true || !employee.employeeNo || !employee.isExpat) {
    throw new ErrorHandler("RV extension is only available for active expat employees", 400);
  }

  const { contractEndDate, visaImmigration } = employee;

  const selfVisa = visaImmigration?.find(
    (v) => v.relationWithCandidate === "SELF",
  );

  // A renewal still running takes priority over the date checks below
  await this.assertNoRenewalInProgress(employee.id, selfVisa?.residenceVisaIssuedDate ?? null);

  // RV-expiry window N is set by Visa Team Head / Super Admin; 0 = no restriction.
  const reason = getRvExtensionIneligibilityReason({
    now: new Date(),
    contractEndDate,
    rvExpiryDate: selfVisa?.residenceVisaExpiryDate ?? null,
    passportExpiryDate: selfVisa?.passportDateExpiry ?? null,
    windowWeeks: await this.configRepository.getRvExtensionWindowWeeks(),
    // Passport validity rule for the requested renewal length (System Config)
    minPassportValidityMonths: requiredPassportValidityMonths(
      await this.configRepository.getPassportValidityRules(),
      contractYears ?? 1,
    ),
  });
  if (reason) throw new ErrorHandler(reason, 400);

  return {
    contractEndDate,
  };
}

  /**
   * Blocks a new request while the latest renewal is still running — including
   * one that's approved but whose new RV isn't issued yet — same rule as the tracker.
   */
  private async assertNoRenewalInProgress(employeeId: string, rvIssuedDate: Date | null) {
    const latest = await this.renewalEventRepository.findLatestRenewalEvent(employeeId);
    if (isRenewalInProgress(latest, rvIssuedDate)) {
      throw new ErrorHandler("Employee already has an RV renewal in progress", 409);
    }
  }

async submitExtendRvRequest(
    employeeId: string,
    contractEndDate: string,
    createdBy: string,
    visaData?: {
      residenceVisaApplicationType?: string | null;
      residenceVisaValidityPeriod?: string | null;
      residenceVisaExpiryDate?: string | null;
    },
    contractYears: 1 | 2 | 3 | 4 = 1,
  ) {
    const employee =
      await this.employeeMasterDataRepository.findByEmployeeId(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    // Passport must cover the requested renewal length (checked before any write)
    const passportReason = passportValidityShortfallReason(
      employee.visaImmigration?.find((v) => v.relationWithCandidate === "SELF")?.passportDateExpiry,
      new Date(),
      await this.configRepository.getPassportValidityRules(),
      contractYears,
    );
    if (passportReason) throw new ErrorHandler(passportReason, 400);

    // Block if the latest RENEWAL is still running (pending, in correction, or approved without a new RV)
    const selfVisa = employee.visaImmigration?.find((v) => v.relationWithCandidate === "SELF");
    await this.assertNoRenewalInProgress(employee.id, selfVisa?.residenceVisaIssuedDate ?? null);

    // Find active RENEWAL approval template
    const template = await prisma.approvalTemplate.findFirst({
      where: { eventType: EmployeeEventType.RENEWAL, isActive: true },
      include: { steps: { orderBy: { stepOrder: "asc" } } },
    });

    if (!template)
      throw new ErrorHandler(
        "No active approval template found for RENEWAL. Please configure one in Visa Approval settings.",
        400,
      );

    if (!template.steps || template.steps.length === 0)
      throw new ErrorHandler(
        "The RENEWAL approval template has no steps configured.",
        400,
      );

    const firstStep = template.steps[0];

    // RV extension only applies to the employee's own (SELF) visa immigration
    const selfVisaImmigration =
      await this.employeeMasterDataRepository.findVisaImmigrationByEmployeeId(employee.id);
    if (!selfVisaImmigration)
      throw new ErrorHandler("Self visa immigration record not found for this employee", 400);

    // Update contract end date and reset Employee-level status fields
    await this.employeeMasterDataRepository.updateContractEndDate(
      employee.id,
      employee.contractEndDate,
      new Date(contractEndDate),
    );

    // Add a health check history record for the self visa immigration.
    // Existing history is never overwritten — each extension appends a new record.
    if (selfVisaImmigration.healthCheckPassedDate) {
      const hasInitialHistory = await prisma.employeeHealthCheckHistory.findFirst({
        where: {
          employeeId: employee.id,
          isInitial: true,
        },
      });

      // Find the most recent health check report (optional)
      const report = await prisma.employeeDocument.findFirst({
        where: {
          employeeId: employee.id,
          visaImmigrationId: selfVisaImmigration.id,
          documentType: {
            in: [
              DOCUMENT_TYPES.HCU_PASSED_REPORT,
              DOCUMENT_TYPES.HCU_FAILED_REPORT,
            ],
          },
        },
        orderBy: {
          uploadedAt: "desc",
        },
      });

      await prisma.employeeHealthCheckHistory.create({
        data: {
          employeeId: employee.id,
          visaImmigrationId: selfVisaImmigration.id,
          reportDocumentId: report?.id,

          healthCheckAppointment: selfVisaImmigration.healthCheckAppointment,
          healthCheckAppointmentTime: selfVisaImmigration.healthCheckAppointmentTime,
          healthCheckPassedDate: selfVisaImmigration.healthCheckPassedDate,
          healthCheckResultStatus: selfVisaImmigration.healthCheckResultStatus,
          isInitial: !hasInitialHistory,
        },
      });
    }

    // Archive previous residence visa
    if (
      selfVisaImmigration.residenceVisaNumber &&
      selfVisaImmigration.residenceVisaIssuedDate &&
      selfVisaImmigration.residenceVisaExpiryDate
    ) {
      await prisma.employeePreviousResidenceVisa.create({
        data: {
          visaImmigrationId: selfVisaImmigration.id,
          visaNumber: selfVisaImmigration.residenceVisaNumber,
          issuedDate: selfVisaImmigration.residenceVisaIssuedDate,
          expiryDate: selfVisaImmigration.residenceVisaExpiryDate,
          visaPaymentDate: selfVisaImmigration.residenceVisaPaymentDate,
          residenceVisaApplicationType: selfVisaImmigration.residenceVisaApplicationType,
          residenceVisaValidityPeriod: selfVisaImmigration.residenceVisaValidityPeriod,
          passportNumber: selfVisaImmigration.passportNumber,
          passportDateIssued: selfVisaImmigration.passportDateIssued,
          passportDateExpiry: selfVisaImmigration.passportDateExpiry,
          passportPlaceIssued: selfVisaImmigration.passportPlaceIssued,
        },
      });
    }

    // Reset the self visa immigration record for RV extension (employee needs a new HCU)
    await this.employeeMasterDataRepository.resetVisaImmigrationForRvExtension(
      selfVisaImmigration.id,
      {
        residenceVisaApplicationType: visaData?.residenceVisaApplicationType ?? ResidenceVisaApplicationType.EXTENSION,
        residenceVisaValidityPeriod: visaData?.residenceVisaValidityPeriod,
        residenceVisaExpiryDate: visaData?.residenceVisaExpiryDate
          ? new Date(visaData.residenceVisaExpiryDate)
          : undefined,
      },
      true,
    );

    // Create EmployeeEvent + EmployeeApproval
    const event = await prisma.employeeEvent.create({
      data: {
        employeeId: employee.id,
        eventType: EmployeeEventType.RENEWAL,
        createdBy,
      },
    });

    const approval = await prisma.employeeApproval.create({
      data: {
        eventId: event.id,
        templateId: template.id,
        currentStep: firstStep.stepOrder,
        pendingAtId: firstStep.id,
        status: ApprovalStatus.PENDING,
      },
    });

    // 🔔 Notify the first approval step's role about the new renewal request
    const firstStepWithRole = await prisma.approvalTemplateStep.findUnique({
      where: { id: firstStep.id },
      include: { role: true },
    });
    if (firstStepWithRole?.role) {
      await this.appNotificationService.notifyRole(firstStepWithRole.role.name, {
        title: "RV Renewal Request Submitted",
        message: `${employee.fullName} has a new RV renewal request pending your approval.`,
        candidateId: employee.id,
        candidateName: employee.fullName,
        event: "RV_RENEWAL_SUBMITTED",
        redirectUrl: getRvRenewalRedirectUrl(firstStepWithRole.role.name),
        divisionCode: employee.divisionCode ?? undefined,
      });
    }

    return {
      eventId: event.id,
      approvalId: approval.id,
      totalSteps: template.steps.length,
    };
  }

  /** Returns RENEWAL events pending at the acting user's role, scoped to their division. */
  async getEventsForApproval(
    userId: string,
    userRole: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const skip = (page - 1) * limit;
    const search = params?.search?.trim();

    const where = {
      eventType: EmployeeEventType.RENEWAL,
      status: { in: [EventStatus.PENDING, EventStatus.IN_APPROVAL] },
      employee: {
        isDeleted: false,
        // An empty `in` matches nothing — a division role without a division sees no rows
        divisionCode:
          filteredProductCodes.length || DIVISION_SCOPED_ROLES.includes(userRole)
            ? { in: filteredProductCodes }
            : undefined,
        ...(filteredLobCodes.length ? { subdivisionCode: { in: filteredLobCodes } } : {}),
        ...(search
          ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" as const } },
              { employeeNo: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
              { nicOrPassport: { contains: search, mode: "insensitive" as const } },
              { divisionCode: { contains: search, mode: "insensitive" as const } },
            ],
          }
          : {})
      },
      approval: {
        status: ApprovalStatus.PENDING,
        pendingAt: { role: { name: userRole } },
      },
    };

    const [totalCount, events] = await Promise.all([
      prisma.employeeEvent.count({ where }),
      prisma.employeeEvent.findMany({
        where,
        skip,
        take: limit,
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeNo: true,
              divisionCode: true,
              subdivisionCode: true,
              contractEndDate: true,
              // RV extension only covers the employee's own visa, not dependants
              visaImmigration: {
                where: { relationWithCandidate: "SELF" },
                select: {
                  id: true,
                  relationWithCandidate: true,
                  residenceVisaNumber: true,
                  residenceVisaIssuedDate: true,
                  residenceVisaExpiryDate: true,
                  residenceVisaApplicationType: true,
                  residenceVisaValidityPeriod: true,
                  previousResidenceVisas: {
                    orderBy: { createdAt: "desc" },
                    take: 1,
                    select: {
                      id: true,
                      visaNumber: true,
                      issuedDate: true,
                      expiryDate: true,
                      createdAt: true,
                    },
                  },
                },
              },
            },
          },
          approval: {
            select: {
              id: true,
              currentStep: true,
              status: true,
              templateId: true,
              pendingAt: {
                select: {
                  id: true,
                  stepOrder: true,
                  role: { select: { name: true, displayName: true } },
                },
              },
              transactions: {
                orderBy: { actedAt: "asc" },
                select: {
                  id: true,
                  stepOrder: true,
                  action: true,
                  comment: true,
                  actedAt: true,
                  user: { select: { name: true, email: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return {
      events,
      pagination: {
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
        page,
        limit,
      },
    };
  }

  /** Returns all RENEWAL events for a division (for Division ER view). */
  async getRenewalEventsByDivision(
    userId: string,
    userRole: string,
    params?: { page?: number; limit?: number; search?: string },
  ) {
    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(userId);

    const filteredProductCodes = (productCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );
    const filteredLobCodes = (lobCodes ?? []).filter(
      (c): c is string => typeof c === "string" && c.length > 0,
    );

    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.min(100, Math.max(1, params?.limit ?? 10));
    const skip = (page - 1) * limit;
    const search = params?.search?.trim();

    const where = {
      eventType: EmployeeEventType.RENEWAL,
      employee: {
        isDeleted: false,
        // An empty `in` matches nothing — a division role without a division sees no rows
        divisionCode:
          filteredProductCodes.length || DIVISION_SCOPED_ROLES.includes(userRole)
            ? { in: filteredProductCodes }
            : undefined,
        ...(filteredLobCodes.length ? { subdivisionCode: { in: filteredLobCodes } } : {}),
        ...(search
          ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" as const } },
              { employeeNo: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
              { nicOrPassport: { contains: search, mode: "insensitive" as const } },
              { divisionCode: { contains: search, mode: "insensitive" as const } },
            ],
          }
          : {}),
      },
    };

    const [totalCount, events] = await Promise.all([
      prisma.employeeEvent.count({ where }),
      prisma.employeeEvent.findMany({
        where,
        skip,
        take: limit,
        include: {
          employee: {
            select: {
              id: true,
              fullName: true,
              employeeNo: true,
              divisionCode: true,
              subdivisionCode: true,
              contractEndDate: true,
              // RV extension only covers the employee's own visa, not dependants
              visaImmigration: {
                where: { relationWithCandidate: "SELF" },
                select: {
                  id: true,
                  relationWithCandidate: true,
                  residenceVisaNumber: true,
                  residenceVisaIssuedDate: true,
                  residenceVisaExpiryDate: true,
                  residenceVisaApplicationType: true,
                  residenceVisaValidityPeriod: true,
                  previousResidenceVisas: {
                    orderBy: { createdAt: "desc" },
                    take: 1,
                    select: {
                      id: true,
                      visaNumber: true,
                      issuedDate: true,
                      expiryDate: true,
                      createdAt: true,
                    },
                  },
                },
              },
            },
          },
          approval: {
            select: {
              id: true,
              currentStep: true,
              status: true,
              pendingAt: {
                select: {
                  stepOrder: true,
                  role: { select: { name: true, displayName: true } },
                },
              },
              transactions: {
                orderBy: { actedAt: "asc" },
                select: {
                  id: true,
                  stepOrder: true,
                  action: true,
                  comment: true,
                  actedAt: true,
                  user: { select: { name: true, email: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return {
      events,
      pagination: {
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
        page,
        limit,
      },
    };
  }

  /** Approve or reject a RENEWAL event.
   *  - APPROVE: advance to next step, or on final step push employee to PCEC RENEWAL batch.
   *  - REJECT: mark event/approval rejected so Division ER can resubmit. */
  async actOnRenewalApproval(
    eventId: string,
    action: "APPROVE" | "REJECT",
    actedByUserId: string,
    userRole: string,
    comment?: string,
  ) {
    const event = await prisma.employeeEvent.findUnique({
      where: { id: eventId },
      include: {
        employee: true,
        approval: {
          include: {
            pendingAt: { include: { role: true } },
            template: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
          },
        },
      },
    });

    if (!event) throw new ErrorHandler("Renewal event not found", 404);
    if (!event.approval) throw new ErrorHandler("No approval record found for this event", 404);

    const approval = event.approval;

    if (approval.pendingAt.role.name !== userRole) {
      throw new ErrorHandler("You are not authorised to act on this approval step", 403);
    }

    // Division-level steps: the approver must belong to the employee's own sub-division.
    if (DIVISION_SCOPED_ROLES.includes(userRole)) {
      await new HrisAccessService().assertCanAccessEmployee(
        { id: actedByUserId, role: userRole },
        event.employee,
        { scopedRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD] },
        "You are not authorised to act on this employee's renewal",
      );
    }

    if (approval.status !== "PENDING") {
      throw new ErrorHandler("This approval has already been resolved", 409);
    }

    const allSteps = approval.template.steps;
    const currentStepOrder = approval.currentStep;

    const txResult = await prisma.$transaction(async (tx) => {
      await tx.employeeApprovalTransaction.create({
        data: {
          approvalId: approval.id,
          stepOrder: currentStepOrder,
          userId: actedByUserId,
          action: action === "APPROVE" ? "APPROVED" : "REJECTED",
          actedBy: actedByUserId,
          comment: comment ?? null,
        },
      });

      if (action === "REJECT") {
        await tx.employeeApproval.update({
          where: { id: approval.id },
          data: { status: "REJECTED" },
        });
        await tx.employeeEvent.update({
          where: { id: eventId },
          data: { status: "REJECTED" },
        });

        // 🔔 Notify Division ER about the rejection
        await this.appNotificationService.notifyRole("DIVISION_ER", {
          title: "RV Renewal Request Rejected",
          message: `The RV renewal request for ${event.employee.fullName} has been rejected. Please review and resubmit if needed.`,
          candidateId: event.employee.id,
          candidateName: event.employee.fullName,
          event: "RV_RENEWAL_REJECTED",
          redirectUrl: `/division-er/rv-renewal`,
          divisionCode: event.employee.divisionCode ?? undefined,
        });

        return { fullyApproved: false, message: "Renewal request rejected." };
      }

      const nextStep = allSteps.find((s) => s.stepOrder > currentStepOrder);

      if (nextStep) {
        await tx.employeeApproval.update({
          where: { id: approval.id },
          data: {
            currentStep: nextStep.stepOrder,
            pendingAtId: nextStep.id,
            status: "PENDING",
          },
        });
        await tx.employeeEvent.update({
          where: { id: eventId },
          data: { status: "IN_APPROVAL" },
        });

        // 🔔 Notify next approval step's role
        const nextStepWithRole = await tx.approvalTemplateStep.findUnique({
          where: { id: nextStep.id },
          include: { role: true },
        });
        if (nextStepWithRole?.role) {
          const actingUser = await tx.user.findUnique({
            where: { id: actedByUserId },
            select: { name: true },
          });
          await this.appNotificationService.notifyRole(nextStepWithRole.role.name, {
            title: "RV Renewal Awaiting Your Approval",
            message: `${event.employee.fullName} RV renewal is pending your approval after being approved by ${actingUser?.name ?? "a reviewer"}.`,
            candidateId: event.employee.id,
            candidateName: event.employee.fullName,
            approverName: actingUser?.name ?? undefined,
            event: "RV_RENEWAL_NEXT_STEP",
            redirectUrl: getRvRenewalRedirectUrl(nextStepWithRole.role.name),
            divisionCode: event.employee.divisionCode ?? undefined,
          });
        }

        return { fullyApproved: false, message: `Approved. Moved to step ${nextStep.stepOrder}.` };
      }

      // Final step: mark approved and push to PCEC RENEWAL batch
      await tx.employeeApproval.update({
        where: { id: approval.id },
        data: { status: "APPROVED" },
      });
      await tx.employeeEvent.update({
        where: { id: eventId },
        data: { status: "APPROVED" },
      });

      // Find division
      const division = await tx.divisions.findFirst({
        where: { productCode: event.employee.divisionCode },
      });
      if (!division) throw new ErrorHandler("Division not found for PCEC batch assignment", 400);

      const subDivision = event.employee.subdivisionCode
        ? await tx.subDivisions.findFirst({ where: { lobCode: event.employee.subdivisionCode } })
        : null;

      // Find or create open RENEWAL PCEC batch for this division + subdivision (day-wise)
      const pcecBatch = await this.pcecService.findOrCreateEmployeePcecBatch(tx, {
        purpose: "RENEWAL",
        divisionId: division.id,
        subDivisionId: subDivision?.id,
      });

      await this.pcecService.addEmployeeToPcecBatch(tx, pcecBatch.id, event.employee.id);

      return {
        fullyApproved: true,
        message: "Fully approved. Employee has been added to the PCEC renewal batch.",
        pcecBatchId: pcecBatch.id,
        pcecRequestNo: pcecBatch.requestNo,
      };
    });

    // 🔔 Notify Visa Team Head that the renewal is fully approved and in the PCEC batch
    if (txResult.fullyApproved) {
      await this.appNotificationService.notifyRole(Role.VISA_TEAM_HEAD, {
        title: "Employee RV Renewal Approved",
        message: `${event.employee.fullName}'s RV renewal has been fully approved and added to PCEC renewal batch (${txResult.pcecRequestNo}).`,
        candidateId: event.employee.id,
        candidateName: event.employee.fullName,
        event: "RV_RENEWAL_FULLY_APPROVED",
        redirectUrl: `/visa/team-head/pcec`,
      });
    }

    return { success: true, ...txResult };
  }

  /**
   * Division ER submits RV extension requests for several employees at once. Each
   * goes through the same eligibility check and submission as a single request;
   * runs sequentially and one failure doesn't stop the rest.
   */
  async bulkSubmitExtendRvRequests(
    items: { employeeId: string; contractEndDate: string; contractYears: 1 | 2 | 3 | 4 }[],
    createdBy: string,
  ) {
    // Last entry wins if an employee is listed twice
    const byEmployee = new Map(items.map((i) => [i.employeeId, i]));
    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(createdBy);
    const inScope = new Set(
      await this.renewalEventRepository.findEmployeeIdsInScope(
        [...byEmployee.keys()],
        productCodes,
        lobCodes,
      ),
    );

    const results: Array<{ employeeId: string; success: boolean; message: string }> = [];
    for (const [employeeId, { contractEndDate, contractYears }] of byEmployee) {
      if (!inScope.has(employeeId)) {
        results.push({ employeeId, success: false, message: "Employee not found in your division" });
        continue;
      }
      try {
        await this.checkEligibility(employeeId, contractYears);
        await this.submitExtendRvRequest(employeeId, contractEndDate, createdBy, undefined, contractYears);
        results.push({ employeeId, success: true, message: "RV extension request submitted" });
      } catch (err) {
        if (!(err instanceof ErrorHandler)) {
          logger.error(`Bulk RV extension request failed for employee ${employeeId}`, err);
        }
        results.push({
          employeeId,
          success: false,
          message: err instanceof ErrorHandler ? err.message : "Failed to submit RV extension request",
        });
      }
    }

    const submittedCount = results.filter((r) => r.success).length;
    return { submittedCount, failedCount: results.length - submittedCount, results };
  }

  /**
   * Approves several renewal events, each through actOnRenewalApproval so every
   * step check, notification and PCEC batch assignment is the same as approving
   * one. Runs sequentially: final approvals find-or-create the open PCEC renewal
   * batch, which concurrent approvals could duplicate. One failure doesn't stop
   * the rest.
   */
  async bulkApproveRenewals(
    eventIds: string[],
    actedByUserId: string,
    userRole: string,
    comment?: string,
  ) {
    const ids = [...new Set(eventIds)];
    const { productCodes, lobCodes } =
      await this.divisionsRepository.getDivisionAndSubDivisionCodesByUserId(actedByUserId);
    const inScope = new Set(
      await this.renewalEventRepository.findRenewalEventIdsInScope(ids, productCodes, lobCodes),
    );

    const results: Array<{
      eventId: string;
      success: boolean;
      fullyApproved: boolean;
      message: string;
    }> = [];

    for (const eventId of ids) {
      if (!inScope.has(eventId)) {
        results.push({
          eventId,
          success: false,
          fullyApproved: false,
          message: "Renewal request not found in your division",
        });
        continue;
      }
      try {
        const res = await this.actOnRenewalApproval(eventId, "APPROVE", actedByUserId, userRole, comment);
        results.push({ eventId, success: true, fullyApproved: res.fullyApproved, message: res.message });
      } catch (err) {
        if (!(err instanceof ErrorHandler)) {
          logger.error(`Bulk RV renewal approval failed for event ${eventId}`, err);
        }
        results.push({
          eventId,
          success: false,
          fullyApproved: false,
          message: err instanceof ErrorHandler ? err.message : "Failed to approve renewal request",
        });
      }
    }

    const approvedCount = results.filter((r) => r.success).length;
    return {
      approvedCount,
      failedCount: results.length - approvedCount,
      fullyApprovedCount: results.filter((r) => r.fullyApproved).length,
      results,
    };
  }

  /** Reset a REJECTED renewal event back to PENDING step 1 so it goes through approval again. */
  async reapplyRenewalEvent(eventId: string, userId: string, userRole: string) {
    const event = await prisma.employeeEvent.findUnique({
      where: { id: eventId },
      include: {
        employee: { select: { id: true, email: true, subdivisionCode: true } },
        approval: {
          include: {
            template: { include: { steps: { orderBy: { stepOrder: "asc" } } } },
          },
        },
      },
    });

    if (!event) throw new ErrorHandler("Event not found", 404);
    // Only Division ER / Division Head of the employee's own sub-division may reopen it.
    await new HrisAccessService().assertCanAccessEmployee(
      { id: userId, role: userRole },
      event.employee,
      { scopedRoles: [Role.DIVISION_ER, Role.DIVISION_HEAD] },
      "You are not authorized to resubmit this renewal",
    );
    if (event.status !== "REJECTED") {
      throw new ErrorHandler("Only a rejected event can be resubmitted", 400);
    }
    if (!event.approval) throw new ErrorHandler("No approval record found", 404);

    const firstStep = event.approval.template.steps[0];
    if (!firstStep) throw new ErrorHandler("No approval steps configured", 400);

    await prisma.$transaction(async (tx) => {
      await tx.employeeApprovalTransaction.create({
        data: {
          approvalId: event.approval!.id,
          stepOrder: firstStep.stepOrder,
          userId,
          action: "RESUBMITTED",
          actedBy: userId,
          comment: "Resubmitted for approval",
        },
      });

      await tx.employeeApproval.update({
        where: { id: event.approval!.id },
        data: {
          currentStep: firstStep.stepOrder,
          pendingAtId: firstStep.id,
          status: "PENDING",
        },
      });

      await tx.employeeEvent.update({
        where: { id: eventId },
        data: { status: "PENDING" },
      });
    });

    // 🔔 Notify the first approval step's role about the resubmission
    const employee = await prisma.employee.findUnique({
      where: { id: event.employeeId },
      select: { id: true, fullName: true, divisionCode: true },
    });
    const firstStepWithRole = await prisma.approvalTemplateStep.findUnique({
      where: { id: firstStep.id },
      include: { role: true },
    });
    if (firstStepWithRole?.role && employee) {
      await this.appNotificationService.notifyRole(firstStepWithRole.role.name, {
        title: "RV Renewal Request Resubmitted",
        message: `${employee.fullName} RV renewal request has been resubmitted and is pending your approval.`,
        candidateId: employee.id,
        candidateName: employee.fullName,
        event: "RV_RENEWAL_RESUBMITTED",
        redirectUrl: getRvRenewalRedirectUrl(firstStepWithRole.role.name),
        divisionCode: employee.divisionCode ?? undefined,
      });
    }

    return { success: true, message: "Renewal request resubmitted for approval" };
  }
}
