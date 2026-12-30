import {
  PIPStatus,
} from "../../../../prisma/generated/prisma/enums";
import { prisma } from "../../../lib/prisma";
import { AppNotificationService } from "../../onboarding/services/onboarding.notification.service";
import { PIPRepository } from "../repository/pip.repository";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

export class PIPService {
  private repository = new PIPRepository();
  private appNotificationService = new AppNotificationService();

  async createPIP(
    supervisorId: string,
    body: {
      employeeId?: string;
      reviewId?: string;
      behavioralIssueId?: string;
      reason?: string;
      durationDays: number;
      performanceGaps?: string;
      objectives?: string;
      goals?: string;
      successCriteria?: string;
      supportingResources?: string;
    },
  ) {
    if (!body.durationDays || body.durationDays <= 0) {
      throw new ErrorHandler("Valid PIP durationDays is required", 400);
    }

    let employeeId = "";
    let reviewId = body.reviewId;
    const behavioralIssueId = body.behavioralIssueId;

    // If reviewId is 'new', it means we are creating a PIP without an existing performance review (e.g. from HR Ops)
    if (reviewId === "new") {
      reviewId = undefined;
    }

    if (reviewId) {
      const review = await this.repository.findReviewById(reviewId);
      if (!review) throw new ErrorHandler("Review not found", 404);
      employeeId = review.employeeId;

      const evaluationOutcome = (review.evaluationData as any)?.outcome;
      const isProbationExtended = evaluationOutcome?.probationStatus === "EXTENDED";
      const isDiscontinued = evaluationOutcome?.probationStatus === "DISCONTINUED";

      if (!review.isDivisionApproved) {
        throw new ErrorHandler("Review must be approved by Division Head before initiating PIP", 400);
      }

      if (isDiscontinued) {
        throw new ErrorHandler("Probation not confirmed. Employee must be discontinued instead of PIP.", 400);
      }

      if (review.rating >= 3 && !isProbationExtended) {
        throw new ErrorHandler("Employee rating qualifies for confirmation. PIP cannot be initiated.", 400);
      }

      const employee = await this.repository.findEmployeeById(employeeId);
      if (!employee) throw new ErrorHandler("Employee not found", 404);

      if (!employee.commencementDate || !employee.probationPeriod) {
        throw new ErrorHandler("Employee probation data is incomplete", 400);
      }

      const probationEndDate = new Date(employee.commencementDate);
      probationEndDate.setDate(
        probationEndDate.getDate() + Number(employee.probationPeriod),
      );

      if (!isProbationExtended && new Date() < probationEndDate) {
        throw new ErrorHandler(`Probation not completed. Ends on ${probationEndDate.toDateString()}`, 400);
      }
    } else if (behavioralIssueId) {
      const behavioralIssue = await prisma.behavioralIssue.findUnique({ where: { id: behavioralIssueId } });
      if (!behavioralIssue) throw new ErrorHandler("Behavioral issue not found", 404);
      employeeId = behavioralIssue.employeeId;
    } else if (body.employeeId) {
      employeeId = body.employeeId;
    } else {
      throw new ErrorHandler("Either reviewId, behavioralIssueId, or employeeId must be provided", 400);
    }

    const employee = await this.repository.findEmployeeById(employeeId);
    if (!employee) throw new ErrorHandler("Employee not found", 404);

    const activePip = await this.repository.findActivePIPByEmployeeId(employee.id);
    if (activePip) throw new ErrorHandler("Employee already has an active PIP", 409);

    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(startDate.getDate() + body.durationDays);

    const pip = await this.repository.createPIP({
      employeeId: employee.id,
      supervisorId,
      reviewId,
      behavioralIssueId,
      reason: body.reason ?? "Performance Improvement Plan",
      startDate,
      endDate,
      durationDays: body.durationDays,
      performanceGaps: body.performanceGaps,
      objectives: body.objectives,
      goals: body.goals,
      successCriteria: body.successCriteria,
      supportingResources: body.supportingResources,
    });

    const supervisor = await this.repository.findSupervisorById(supervisorId);

    await this.appNotificationService.notifyPipInitiated(
      pip as any,
      employee.fullName,
      supervisor?.fullName || "Supervisor",
      (employee as any).divisionCode || undefined,
    );

    return {
      success: true,
      message: "PIP created and stakeholders notified",
      data: pip,
    };
  }

  async reviewPIP(
    pipId: string,
    body: {
      improved: boolean;
      notes?: string;
      rating?: number;
      remarks?: string;
      reviewPeriod?: string;
    },
  ) {
    const pip = await this.repository.findPIPById(pipId);

    if (!pip) throw new ErrorHandler("PIP not found", 404);

    if (!pip.isEmployeeAcknowledged) {
      throw new ErrorHandler("Employee must acknowledge the PIP before supervisor review", 400);
    }

    if (pip.status !== PIPStatus.ACTIVE && pip.status !== PIPStatus.EXTENDED) {
      throw new ErrorHandler("Only ACTIVE or EXTENDED PIP can be reviewed", 400);
    }

    const today = new Date();
    const pipEndDate = new Date(pip.endDate);

    if (today < pipEndDate) {
      throw new ErrorHandler(`PIP period not completed. Ends on ${pipEndDate.toDateString()}`, 400);
    }

    const result = await this.repository.updatePIPReviewOutcome(pipId, body);

    await this.appNotificationService.notifyPipOutcome(
      pip as any,
      body.improved ? "SUCCESS" : "FAILED",
      body.notes
    );

    return {
      success: true,
      message: body.improved ? "PIP completed successfully." : "PIP unsuccessful.",
      data: (result as any).data || result,
    };
  }

  async getPipById(pipId: string) {
    return this.repository.findPIPById(pipId);
  }

  async extendPIP(pipId: string, body: { extendDays: number }) {
    const pip = await this.repository.findPIPById(pipId);
    if (!pip) throw new ErrorHandler("PIP not found", 404);

    if (
      !(
        [PIPStatus.ACTIVE, PIPStatus.EXTENDED, PIPStatus.FAILED] as PIPStatus[]
      ).includes(pip.status)
    ) {
      throw new ErrorHandler("Only ACTIVE, EXTENDED or FAILED PIP can be extended", 400);
    }

    if (!body.extendDays || body.extendDays <= 0) {
      throw new ErrorHandler("extendDays must be greater than 0", 400);
    }

    const newEndDate = new Date(pip.endDate);
    newEndDate.setDate(newEndDate.getDate() + body.extendDays);

    const updated = await this.repository.updatePIP(pipId, {
      endDate: newEndDate,
      durationDays: pip.durationDays + body.extendDays,
      status: PIPStatus.EXTENDED,
    });

    await this.appNotificationService.notifyPipOutcome(updated as any, "EXTENDED");
    return updated;
  }

  async getPendingEmployeePIPs(user: any) {
    const employee = await this.repository.findEmployeeBasicMinimal(user.email);

    if (!employee) throw new ErrorHandler("Employee not found", 404);

    return this.repository.findPendingEmployeePIPs(employee.id);
  }

  async employeeAcknowledgePIP(
    pipId: string,
    user: any,
    body: { comment?: string },
  ) {
    const employee = await this.repository.findEmployeeBasicMinimal(user.email);

    if (!employee) throw new ErrorHandler("Employee not found", 404);

    return this.repository.acknowledgeEmployeePIP(pipId, employee.id, body?.comment);
  }

  async updateProgress(pipId: string, note: string) {
    const pip = await this.repository.findPIPById(pipId);
    if (!pip) throw new ErrorHandler("PIP not found", 404);

    const progressUpdates = (pip.progressUpdates as any[]) || [];
    progressUpdates.push({
      date: new Date(),
      note,
    });

    return this.repository.updatePIP(pipId, { progressUpdates });
  }

  async addMidPointReview(pipId: string, notes: string) {
    const pip = await this.repository.findPIPById(pipId);
    if (!pip) throw new ErrorHandler("PIP not found", 404);

    return this.repository.updatePIP(pipId, {
      midPointReviewNotes: notes,
      midPointReviewDate: new Date(),
    });
  }

  async divisionApprovePip(pipId: string, comment?: string) {
    const pip = await this.repository.findPIPById(pipId);
    if (!pip) throw new ErrorHandler("PIP not found", 404);

    if (pip.status !== PIPStatus.SUCCESS && pip.status !== PIPStatus.FAILED) {
      throw new ErrorHandler("Only completed PIPs (SUCCESS or FAILED) can be approved by division", 400);
    }

    if (pip.isDivisionApproved) throw new ErrorHandler("PIP already approved by division", 409);

    return this.repository.updatePIP(pipId, {
      isDivisionApproved: true,
      divisionApprovedAt: new Date(),
      divisionComment: comment,
    });
  }

  async getApprovedPIPs(params: { page?: number; limit?: number; search?: string }) {
    if (params.page != null || params.limit != null || params.search) {
      return this.repository.findApprovedPIPsPaginated({
        page: params.page ?? 1,
        limit: params.limit ?? 10,
        search: params.search,
      });
    }
    const data = await this.repository.findApprovedPIPsPaginated({ page: 1, limit: 1000 });
    return { data: data.data, pagination: null };
  }
}