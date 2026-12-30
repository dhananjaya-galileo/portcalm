import { Request, Response } from "express";
import { BaseController } from "../../../core/BaseController";
import { UserRequest } from "../../../types/express";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { ApprovalAction } from "../../../../prisma/generated/prisma/enums";
import { Role } from "../../../config/roles";
import { VisaTeamService } from "../services/visaTeam.service";
import { DivisionDashboardStatsService } from "../../onboarding/services/divisionDashboardStats.service";
import type { DivisionDashboardStatsQueryInput } from "../../onboarding/validators/divisionDashboardStats.schema";
import { BalancePeriodStatusInputEnum } from "../validators/balancePeriod.schema";
import { HcuService } from "../services/hcu.service";
import { DivisionService } from "../../onboarding/services/division.service";

export class VisaTeamController extends BaseController {
  private service = new VisaTeamService();
  private hcuService = new HcuService();
  private divisionService = new DivisionService();

  getCandidate = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;

    const candidate = await this.service.getReview(candidateId);

    return candidate;
  };

  /** GET Visa Team dashboard stats: day / month / year counts */
  getDashboardStats = async (req: Request, _res: Response) => {
    const data = await new DivisionDashboardStatsService().getVisaTeamDashboardStats(
      req.query as DivisionDashboardStatsQueryInput,
    );
    return { success: true, data };
  };

  getDashboardSummary = async (req: Request, res: Response) => {
    const summary = await this.service.getDashboardSummary();
    return { success: true, data: summary };
  };

  /** Clicked a Visa Team / Visa Team Head stat card: the records behind it
   *  (shared by the list and its Excel export). Other roles get none. */
  private getStatsCardIds = async (req: Request) => {
    const { role } = (req as UserRequest).user;
    const statsCard = req.query.statsCard as string | undefined;
    const statsDate = req.query.statsDate as string | undefined;
    if (!statsCard || !statsDate) return undefined;
    return new DivisionDashboardStatsService().getVisaRoleCardIds(
      role,
      statsCard,
      statsDate,
    );
  };

  getAllCandidates = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const status = req.query.status as ApprovalAction | undefined;

    if (
      status &&
      ![
        ApprovalAction.PENDING,
        ApprovalAction.APPROVED,
        ApprovalAction.REJECTED,
        ApprovalAction.RETURNED,
        ApprovalAction.CANCELLED,
        ApprovalAction.RESUBMITTED
      ].includes(status)
    ) {
      throw new ErrorHandler("Invalid status value", 400);
    }

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize as string) || 10));
    const pendingPoliceClearance = req.query.pendingPoliceClearance === "true";
    const search = (req.query.search as string | undefined)?.trim() || undefined;
    const divisionCode = (req.query.divisionCode as string | undefined) || undefined;
    const subdivisionCode = (req.query.subdivisionCode as string | undefined) || undefined;
    const nationality = (req.query.nationality as string | undefined) || undefined;
    const employmentType = (req.query.employmentType as string | undefined) || undefined;
    const stageFilter =
      (req.query.stageFilter as string | undefined) || undefined;

    // Created date range (day / month filter) — validated ISO date strings from the client.
    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    // Clicked a stat card: only the records behind it.
    const onlyIds = await this.getStatsCardIds(req);

    const result = await this.service.getAllCandidateForOnboarding(
      userId,
      role,
      status,
      page,
      pageSize,
      pendingPoliceClearance,
      { search, divisionCode, subdivisionCode, nationality, employmentType, createdFrom, createdTo, stageFilter, onlyIds },
    );

    return {
      success: true,
      data: result.data,
      pagination: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      },
    };
  };

  exportCandidatesExcel = async (req: Request, res: Response) => {
    const { id: userId, role } = (req as UserRequest).user;
    const status = req.query.status as ApprovalAction | undefined;

    const search = (req.query.search as string | undefined)?.trim() || undefined;
    const divisionCode = (req.query.divisionCode as string | undefined) || undefined;
    const subdivisionCode = (req.query.subdivisionCode as string | undefined) || undefined;
    const nationality = (req.query.nationality as string | undefined) || undefined;
    const employmentType = (req.query.employmentType as string | undefined) || undefined;
    const stageFilter = (req.query.stageFilter as string | undefined)?.trim() || undefined;
    const pendingPoliceClearance = req.query.pendingPoliceClearance === "true";

    const parseDateParam = (value: unknown): Date | undefined => {
      if (!value) return undefined;
      const date = new Date(String(value));
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const createdFrom = parseDateParam(req.query.createdFrom);
    const createdTo = parseDateParam(req.query.createdTo);

    // Export follows a clicked stat card, like the list.
    const onlyIds = await this.getStatsCardIds(req);

    const buffer = await this.service.exportCandidatesExcel(
      userId,
      role,
      status,
      pendingPoliceClearance,
      { search, divisionCode, subdivisionCode, nationality, employmentType, createdFrom, createdTo, stageFilter, onlyIds },
    );
    const date = new Date().toISOString().slice(0, 10);
    const statusLabel = status ? `-${status.toLowerCase()}` : "";
    const filename = `visa-team-applications${statusLabel}-${date}.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  };

  approve = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { comment } = req.body;
    const approvedBy = (req as UserRequest).user;

    if (!approvedBy) throw new ErrorHandler("User not found", 400);

    const result = await this.service.approve(candidateId, approvedBy, comment);

    return {
      success: true,
      message: "Candidate approved by Visa Team",
      data: result,
    };
  };

  updateAppointmentStatus = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const {
      healthCheckAppointment,
      healthCheckAppointmentTime,
      healthCheckResultStatus,
    } = req.body;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const data: Record<string, any> = {};
    if (healthCheckAppointment)
      data.healthCheckAppointment = new Date(healthCheckAppointment);
    if (healthCheckAppointmentTime)
      data.healthCheckAppointmentTime = healthCheckAppointmentTime;
    if (healthCheckResultStatus)
      data.healthCheckResultStatus = healthCheckResultStatus;

    if (Object.keys(data).length === 0) {
      throw new ErrorHandler("At least one field is required to update", 400);
    }

    const result = await this.service.updateAppointmentStatus(
      candidateId,
      data,
    );

    return {
      success: true,
      message: "Appointment status updated successfully",
      data: result,
    };
  };

  /**
   * Balance period (6-month RV, balance stamped after SIS clearance) is chosen
   * when the RV stamp is uploaded: Not Required unless sent, and ignored for a
   * payment-slip-only upload.
   */
  private parseBalancePeriodStatus(value: unknown, withRvStamp: boolean) {
    if (!withRvStamp) return undefined;
    if (value === undefined || value === "") return "NOT_REQUIRED" as const;
    const parsed = BalancePeriodStatusInputEnum.safeParse(value);
    if (!parsed.success) {
      throw new ErrorHandler("Balance period must be Required or Not Required", 400);
    }
    return parsed.data;
  }

  updateRvPayment = async (req: Request, res: Response) => {
    const {
      employeeId,
      residenceVisaApplicationType,
      residenceVisaIssuedDate,
      residenceVisaPaymentDate,
      residenceVisaValidityPeriod,
      residenceVisaExpiryDate,
      residenceVisaNumber,
      balancePeriodStatus,
    } = req.body;
    const { id: userId } = (req as UserRequest).user;

    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);

    const files = req.files as
      | { [fieldname: string]: Express.Multer.File[] }
      | undefined;
    const paymentSlip = files?.paymentSlip?.[0];
    const rvStamp = files?.rvStamp?.[0];

    if (!paymentSlip && !rvStamp) {
      throw new ErrorHandler(
        "At least one of payment slip or RV stamp file is required",
        400,
      );
    }
    const balancePeriod = this.parseBalancePeriodStatus(balancePeriodStatus, !!rvStamp);

    const data: Record<string, any> = {};
    if (residenceVisaApplicationType)
      data.residenceVisaApplicationType = residenceVisaApplicationType;
    if (residenceVisaIssuedDate)
      data.residenceVisaIssuedDate = new Date(residenceVisaIssuedDate);
    if (residenceVisaPaymentDate)
      data.residenceVisaPaymentDate = new Date(residenceVisaPaymentDate);
    if (residenceVisaValidityPeriod)
      data.residenceVisaValidityPeriod = residenceVisaValidityPeriod;
    if (residenceVisaExpiryDate)
      data.residenceVisaExpiryDate = new Date(residenceVisaExpiryDate);
    if (residenceVisaNumber) data.residenceVisaNumber = residenceVisaNumber;
    if (balancePeriod) data.balancePeriodStatus = balancePeriod;

    const result = await this.service.updateRvPayment(
      employeeId,
      data,
      paymentSlip,
      rvStamp,
      userId,
    );

    return {
      success: true,
      message: "Residence visa details and payment slip updated successfully",
      data: result,
    };
  };

  updateDependantRvPayment = async (req: Request, _res: Response) => {
    const { visaImmigrationId } = req.params;
    if (!visaImmigrationId)
      throw new ErrorHandler("Visa immigration ID is required", 400);

    const {
      residenceVisaApplicationType,
      residenceVisaIssuedDate,
      residenceVisaPaymentDate,
      residenceVisaValidityPeriod,
      residenceVisaExpiryDate,
      residenceVisaNumber,
      balancePeriodStatus,
    } = req.body;

    const files = req.files as
      | { [fieldname: string]: Express.Multer.File[] }
      | undefined;
    const paymentSlip = files?.paymentSlip?.[0];
    const rvStamp = files?.rvStamp?.[0];

    if (paymentSlip && !residenceVisaPaymentDate)
      throw new ErrorHandler("RV payment date is required", 400);

    if (!paymentSlip && !rvStamp) {
      throw new ErrorHandler(
        "At least one of payment slip or RV stamp file is required",
        400,
      );
    }
    const balancePeriod = this.parseBalancePeriodStatus(balancePeriodStatus, !!rvStamp);

    const data: Record<string, any> = {};
    if (residenceVisaApplicationType) data.residenceVisaApplicationType = residenceVisaApplicationType;
    if (residenceVisaIssuedDate) data.residenceVisaIssuedDate = new Date(residenceVisaIssuedDate);
    if (residenceVisaPaymentDate) data.residenceVisaPaymentDate = new Date(residenceVisaPaymentDate);
    if (residenceVisaValidityPeriod) data.residenceVisaValidityPeriod = residenceVisaValidityPeriod;
    if (residenceVisaExpiryDate) data.residenceVisaExpiryDate = new Date(residenceVisaExpiryDate);
    if (residenceVisaNumber) data.residenceVisaNumber = residenceVisaNumber;
    if (balancePeriod) data.balancePeriodStatus = balancePeriod;

    const result = await this.service.updateDependantRvPayment(
      visaImmigrationId,
      paymentSlip,
      rvStamp,
      data,
    );

    return {
      success: true,
      message: "Dependant RV payment documents updated successfully",
      data: result,
    };
  };

  updateEntryVisaPayment = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { entryVisaIssuedDate } = req.body;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!entryVisaIssuedDate)
      throw new ErrorHandler("Entry visa issued date is required", 400);
    if (!req.file) throw new ErrorHandler("Payment slip file is required", 400);

    const result = await this.service.updateEntryVisaPayment(
      candidateId,
      new Date(entryVisaIssuedDate),
      req.file,
    );

    return {
      success: true,
      message: "Entry visa issued date and payment slip updated successfully",
      data: result,
    };
  };

  updateEntryVisaReissuePayment = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { entryVisaReissuedDate } = req.body;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!entryVisaReissuedDate)
      throw new ErrorHandler("Entry visa reissued date is required", 400);
    if (!req.file) throw new ErrorHandler("Payment slip file is required", 400);

    const result = await this.service.updateEntryVisaReissuePayment(
      candidateId,
      new Date(entryVisaReissuedDate),
      req.file,
    );

    return {
      success: true,
      message: "Entry visa reissued date and payment slip updated successfully",
      data: result,
    };
  };

  updateLePayment = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { landingEndorsementIssuedDate } = req.body;
    const files = req.files as Record<string, Express.Multer.File[]>;
    const { id: userId } = (req as UserRequest).user;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!landingEndorsementIssuedDate)
      throw new ErrorHandler("LE issue date is required", 400);

    const paymentSlip = files?.paymentSlip?.[0];
    const leCoverLetter = files?.leCoverLetter?.[0];

    if (!paymentSlip)
      throw new ErrorHandler("Payment slip file is required", 400);

    const result = await this.service.updateLePayment(
      candidateId,
      new Date(landingEndorsementIssuedDate),
      paymentSlip,
      leCoverLetter,
      userId,
    );

    return {
      success: true,
      message: "LE issue date and payment slip updated successfully",
      data: result,
    };
  };

  updateDependantLePayment = async (req: Request, _res: Response) => {
    const { candidateId, visaImmigrationId } = req.params;
    const { landingEndorsementIssuedDate } = req.body;
    const file = req.file;
    const { id: userId } = (req as UserRequest).user;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!visaImmigrationId) throw new ErrorHandler("Visa immigration ID is required", 400);
    if (!landingEndorsementIssuedDate) throw new ErrorHandler("LE issue date is required", 400);
    if (!file) throw new ErrorHandler("Payment slip file is required", 400);

    const result = await this.service.updateDependantLePayment(
      candidateId,
      visaImmigrationId,
      new Date(landingEndorsementIssuedDate),
      file,
      userId,
    );

    return {
      success: true,
      message: "LE payment slip uploaded successfully",
      data: result,
    };
  };

  uploadLeCoverLetter = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const file = req.file;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!file) throw new ErrorHandler("LE cover letter file is required", 400);

    const result = await this.service.uploadLeCoverLetter(candidateId, file);

    return {
      success: true,
      message: "LE cover letter uploaded successfully",
      data: result,
    };
  };

  uploadDependantLeCoverLetter = async (req: Request, _res: Response) => {
    const { candidateId, visaImmigrationId } = req.params;
    const file = req.file;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!visaImmigrationId) throw new ErrorHandler("Visa immigration ID is required", 400);
    if (!file) throw new ErrorHandler("LE cover letter file is required", 400);

    const result = await this.service.uploadDependantLeCoverLetter(
      candidateId,
      visaImmigrationId,
      file,
    );

    return {
      success: true,
      message: "LE cover letter uploaded successfully",
      data: result,
    };
  };

  updateLeReissuePayment = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { landingEndorsementReissuedDate } = req.body;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!landingEndorsementReissuedDate)
      throw new ErrorHandler("LE reissue date is required", 400);
    if (!req.file) throw new ErrorHandler("Payment slip file is required", 400);

    const result = await this.service.updateLeReissuePayment(
      candidateId,
      new Date(landingEndorsementReissuedDate),
      req.file,
    );

    return {
      success: true,
      message: "LE reissue date and payment slip updated successfully",
      data: result,
    };
  };

  updateDependantHcuStatus = async (req: Request, _res: Response) => {
    const { visaImmigrationId } = req.params;
    if (!visaImmigrationId)
      throw new ErrorHandler("Visa immigration ID is required", 400);

    const { healthCheckResultStatus, batchType, healthCheckPassedDate } = req.body;
    if (!batchType) throw new ErrorHandler("Batch type is required", 400);
    const files = req.files as
      | { [fieldname: string]: Express.Multer.File[] }
      | undefined;

    const parsedPassedDate = healthCheckPassedDate ? new Date(healthCheckPassedDate) : undefined;

    const result = batchType === "EMPLOYEE"
      ? await this.hcuService.updateDependantHcuStatusForEmployee(
        visaImmigrationId,
        { healthCheckResultStatus, healthCheckPassedDate: parsedPassedDate },
        {
          passedReport: files?.passedReport,
          healthCheckReceipt: files?.healthCheckReceipt,
        },
      )
      : await this.hcuService.updateDependantHcuStatus(
        visaImmigrationId,
        { healthCheckResultStatus, healthCheckPassedDate: parsedPassedDate },
        {
          passedReport: files?.passedReport,
          healthCheckReceipt: files?.healthCheckReceipt,
        },
      );

    return {
      success: true,
      message: "Dependant HCU status updated successfully",
      data: result,
    };
  };

  updateHcuStatus = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { healthCheckResultStatus, batchType, healthCheckPassedDate } = req.body;
    const { id: userId } = (req as UserRequest).user;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const files = req.files as
      | { [fieldname: string]: Express.Multer.File[] }
      | undefined;

    const parsedPassedDate = healthCheckPassedDate ? new Date(healthCheckPassedDate) : undefined;

    const result = batchType === "EMPLOYEE" || batchType === "DEPENDANT"
      ? await this.hcuService.updateHcuStatusForEmployee(
        candidateId,
        { healthCheckResultStatus, healthCheckPassedDate: parsedPassedDate },
        {
          passedReport: files?.passedReport,
          healthCheckReceipt: files?.healthCheckReceipt,
        },
        userId,
      )
      : await this.hcuService.updateHcuStatus(
        candidateId,
        { healthCheckResultStatus, healthCheckPassedDate: parsedPassedDate },
        {
          passedReport: files?.passedReport,
          healthCheckReceipt: files?.healthCheckReceipt,
        },
        userId,
      );

    return {
      success: true,
      message: "HCU status updated successfully",
      data: result,
    };
  };

  updatePassportHandover = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const result = await this.hcuService.updatePassportHandover(candidateId);

    return {
      success: true,
      message: "Passport handover status updated successfully",
      data: result,
    };
  };

  markPassportCollected = async (req: Request, _res: Response) => {
    const { employeeId } = req.params;

    if (!employeeId) throw new ErrorHandler("Employee ID is required", 400);

    await this.service.markPassportCollected(employeeId);

    return {
      success: true,
      message: "Passport marked as collected successfully",
    };
  };

  markDependantPassportCollected = async (req: Request, _res: Response) => {
    const { visaImmigrationId } = req.params;

    if (!visaImmigrationId) throw new ErrorHandler("visaImmigrationId is required", 400);

    await this.service.markDependantPassportCollected(visaImmigrationId);

    return {
      success: true,
      message: "Dependant's passport marked as collected successfully",
    };
  };

  resetHcuAppointmentConfirm = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { batchType } = req.body;
    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);

    const result =
      await this.divisionService.resetHcuAppointmentConfirm(candidateId, batchType);

    return {
      success: true,
      message: "HCU appointment confirm reset to false",
      data: result,
    };
  };

  // getCandidatesForHcuAppointment = async (req: Request, res: Response) => {
  //   const candidates = await this.service.getCandidatesForHcuAppointment();

  //   return {
  //     success: true,
  //     data: candidates,
  //   };
  // };

  uploadHcuBookingDetails = async (req: Request, _res: Response) => {
    const { candidateId } = req.params;
    const { scope, bookedAppointmentTime } = req.body;
    const user = (req as UserRequest).user;

    if (!candidateId) throw new ErrorHandler("Candidate ID is required", 400);
    if (!req.file)
      throw new ErrorHandler("HCU booking document is required", 400);
    const slot =
      typeof bookedAppointmentTime === "string" ? bookedAppointmentTime : "";
    const requiresSlot =
      user?.role === Role.VISA_TEAM || user?.role === Role.VISA_TEAM_HEAD;
    if (requiresSlot && !slot.trim()) {
      throw new ErrorHandler(
        "Booked appointment time slot is required (must match a Division ER proposed time)",
        400,
      );
    }

    const result = await this.service.uploadHcuBookingDetails(
      candidateId,
      req.file,
      scope?.trim() || undefined,
      slot.trim() || undefined,
    );

    return {
      success: true,
      message: "HCU booking details uploaded successfully",
      data: result,
    };
  };
}
