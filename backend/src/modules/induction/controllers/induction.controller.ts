import { Request, Response } from "express";
import { inductionSetupService, ActorUser } from "../services/inductionSetup.service";
import { inductionSyncService } from "../services/inductionSync.service";
import { inductionWorkflowService } from "../services/inductionWorkflow.service";
import { inductionDashboardService } from "../services/inductionDashboard.service";
import { inductionReportService } from "../services/inductionReport.service";
import { processInductionRemindersAndSync } from "../../../jobs/inductionReminder.job";

function getActor(req: Request): ActorUser {
  const user = (req as any).user;
  return {
    id: user.id,
    role: user.role,
    name: user.name ?? null,
    email: user.email ?? null,
  };
}

export class InductionController {
  // ─── Setup & Config ──────────────────────────────────────────────────────────

  getSettings = async (_req: Request, res: Response) => {
    const data = await inductionSetupService.getSettings();
    res.json({ success: true, data });
  };

  updateSettings = async (req: Request, res: Response) => {
    const data = await inductionSetupService.updateSettings(req.body, getActor(req));
    res.json({ success: true, data });
  };

  listVenues = async (req: Request, res: Response) => {
    const includeInactive = req.query.includeInactive === "true";
    const data = await inductionSetupService.listVenues(includeInactive);
    res.json({ success: true, data });
  };

  createVenue = async (req: Request, res: Response) => {
    const data = await inductionSetupService.createVenue(req.body, getActor(req));
    res.status(201).json({ success: true, data });
  };

  updateVenue = async (req: Request, res: Response) => {
    const data = await inductionSetupService.updateVenue(String(req.params.id), req.body);
    res.json({ success: true, data });
  };

  deleteVenue = async (req: Request, res: Response) => {
    const data = await inductionSetupService.deleteVenue(String(req.params.id));
    res.json({ success: true, data });
  };

  listHolidays = async (_req: Request, res: Response) => {
    const data = await inductionSetupService.listHolidays();
    res.json({ success: true, data });
  };

  createHoliday = async (req: Request, res: Response) => {
    const data = await inductionSetupService.createHoliday(req.body, getActor(req));
    res.status(201).json({ success: true, data });
  };

  deleteHoliday = async (req: Request, res: Response) => {
    await inductionSetupService.deleteHoliday(String(req.params.id));
    res.json({ success: true, message: "Holiday removed" });
  };

  listBlockedDates = async (_req: Request, res: Response) => {
    const data = await inductionSetupService.listBlockedDates();
    res.json({ success: true, data });
  };

  blockDates = async (req: Request, res: Response) => {
    const data = await inductionSetupService.blockDates(req.body, getActor(req));
    res.json({ success: true, data });
  };

  unblockDate = async (req: Request, res: Response) => {
    await inductionSetupService.unblockDate(String(req.params.id));
    res.json({ success: true, message: "Date unblocked" });
  };

  listTemplates = async (_req: Request, res: Response) => {
    const data = await inductionSetupService.listTemplates();
    res.json({ success: true, data });
  };

  updateTemplate = async (req: Request, res: Response) => {
    const data = await inductionSetupService.updateTemplate(
      String(req.params.eventKey),
      req.body,
      getActor(req),
    );
    res.json({ success: true, data });
  };

  listSlots = async (req: Request, res: Response) => {
    const hasPagination = Boolean(req.query.page || req.query.limit);
    const data = await inductionSetupService.listSlots({
      dateFrom: req.query.dateFrom as string | undefined,
      dateTo: req.query.dateTo as string | undefined,
      includeInactive: req.query.includeInactive === "true",
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    if (hasPagination && !Array.isArray(data)) {
      res.json({ success: true, data: data.items, pagination: data.pagination });
      return;
    }
    res.json({ success: true, data });
  };

  createSlots = async (req: Request, res: Response) => {
    const data = await inductionSetupService.createSlots(req.body, getActor(req));
    res.status(201).json({ success: true, data });
  };

  updateSlot = async (req: Request, res: Response) => {
    const data = await inductionSetupService.updateSlot(String(req.params.id), req.body);
    res.json({ success: true, data });
  };

  deleteSlot = async (req: Request, res: Response) => {
    await inductionSetupService.deleteSlot(String(req.params.id));
    res.json({ success: true, message: "Slot deleted" });
  };

  // ─── Sync & Requests ─────────────────────────────────────────────────────────

  syncNow = async (_req: Request, res: Response) => {
    const data = await inductionSyncService.syncAllPendingInductions();
    res.json({ success: true, data });
  };

  runRemindersNow = async (_req: Request, res: Response) => {
    const data = await processInductionRemindersAndSync();
    res.json({ success: true, data });
  };

  listRequests = async (req: Request, res: Response) => {
    await inductionSyncService.syncIfStale().catch(() => undefined);
    const filters = {
      inductionType: req.query.inductionType as any,
      employeeStatus: req.query.employeeStatus as any,
      bookingStatus: req.query.bookingStatus as string | undefined,
      divisionCode: req.query.divisionCode as string | undefined,
      subdivisionCode: req.query.subdivisionCode as string | undefined,
      employeeType: req.query.employeeType as any,
      overdueOnly: req.query.overdueOnly === "true",
      search: req.query.search as string | undefined,
    };

    if (req.query.page || req.query.limit) {
      const result = await inductionWorkflowService.listRequestsPaginated(
        getActor(req),
        {
          ...filters,
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 20,
        },
      );
      res.json({
        success: true,
        data: result.items,
        pagination: result.pagination,
      });
      return;
    }

    const data = await inductionWorkflowService.listRequests(getActor(req), filters);
    res.json({ success: true, data });
  };

  manualCreateRequests = async (req: Request, res: Response) => {
    const data = await inductionSyncService.manualCreateRequests(req.body, getActor(req));
    res.status(201).json({ success: true, data });
  };

  getAvailableSlots = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.getAvailableSlotsForBooking(getActor(req), {
      dateFrom: req.query.dateFrom as string | undefined,
      dateTo: req.query.dateTo as string | undefined,
    });
    res.json({ success: true, data });
  };

  // ─── Booking, Review, Reassign, Cancellation ─────────────────────────────────

  submitBooking = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.submitBooking(req.body, getActor(req));
    res.status(201).json({ success: true, data });
  };

  reviewBooking = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.reviewBooking(
      String(req.params.bookingId),
      req.body,
      getActor(req),
    );
    res.json({ success: true, data });
  };

  respondToReassignment = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.respondToReassignment(
      String(req.params.bookingId),
      req.body,
      getActor(req),
    );
    res.json({ success: true, data });
  };

  cancelOrReschedule = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.cancelOrReschedule(
      String(req.params.bookingId),
      req.body,
      getActor(req),
    );
    res.json({ success: true, data });
  };

  listPendingCancellations = async (_req: Request, res: Response) => {
    const data = await inductionWorkflowService.listPendingCancellationRequests();
    res.json({ success: true, data });
  };

  decideCancellation = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.decideCancellationRequest(
      String(req.params.id),
      req.body,
      getActor(req),
    );
    res.json({ success: true, data });
  };

  // ─── Follow-ups & Session Day ────────────────────────────────────────────────

  sendRequestToBook = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.sendRequestToBook(req.body, getActor(req));
    res.json({ success: true, data });
  };

  sendManualReminder = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.sendManualReminder(req.body, getActor(req));
    res.json({ success: true, data });
  };

  getSessionRoster = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.getSessionRoster(String(req.params.slotId));
    res.json({ success: true, data });
  };

  completeSession = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.completeSession(
      String(req.params.slotId),
      req.body,
      getActor(req),
    );
    res.json({ success: true, data });
  };

  // ─── Employee Acknowledgment ─────────────────────────────────────────────────

  getAcknowledgmentByToken = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.getAcknowledgmentByToken(
      String(req.params.token),
    );
    res.json({ success: true, data });
  };

  recordAcknowledgmentByToken = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.recordAcknowledgmentByToken(
      String(req.params.token),
    );
    res.json({ success: true, data });
  };

  recordAcknowledgment = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.recordAcknowledgment(
      String(req.params.requestId),
      getActor(req),
    );
    res.json({ success: true, data });
  };

  // ─── Audit, Dashboard & Reports ──────────────────────────────────────────────

  getAuditTrail = async (req: Request, res: Response) => {
    const data = await inductionWorkflowService.getAuditTrail(getActor(req), {
      requestId: req.query.requestId as string | undefined,
      auditPage: req.query.auditPage ? Number(req.query.auditPage) : undefined,
      auditLimit: req.query.auditLimit ? Number(req.query.auditLimit) : undefined,
      reminderPage: req.query.reminderPage ? Number(req.query.reminderPage) : undefined,
      reminderLimit: req.query.reminderLimit ? Number(req.query.reminderLimit) : undefined,
    });
    res.json({ success: true, data });
  };

  getDashboard = async (req: Request, res: Response) => {
    await inductionSyncService.syncIfStale().catch(() => undefined);
    const data = await inductionDashboardService.getDashboard(getActor(req), {
      period: req.query.period as any,
      dateFrom: req.query.dateFrom as string | undefined,
      dateTo: req.query.dateTo as string | undefined,
      divisionCode: req.query.divisionCode as string | undefined,
      subdivisionCode: req.query.subdivisionCode as string | undefined,
      employeeType: req.query.employeeType as any,
      inductionType: req.query.inductionType as any,
      coveragePage: req.query.coveragePage ? Number(req.query.coveragePage) : undefined,
      coverageLimit: req.query.coverageLimit ? Number(req.query.coverageLimit) : undefined,
      refresherBucket: req.query.refresherBucket as any,
      refresherPage: req.query.refresherPage ? Number(req.query.refresherPage) : undefined,
      refresherLimit: req.query.refresherLimit ? Number(req.query.refresherLimit) : undefined,
    });
    res.json({ success: true, data });
  };

  getDashboardCoverage = async (req: Request, res: Response) => {
    const data = await inductionDashboardService.getDashboardCoverage(getActor(req), {
      dateFrom: req.query.dateFrom as string | undefined,
      dateTo: req.query.dateTo as string | undefined,
      divisionCode: req.query.divisionCode as string | undefined,
      subdivisionCode: req.query.subdivisionCode as string | undefined,
      employeeType: req.query.employeeType as any,
      inductionType: req.query.inductionType as any,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.json({ success: true, data: data.items, pagination: data.pagination });
  };

  getUpcomingRefreshers = async (req: Request, res: Response) => {
    const data = await inductionDashboardService.getUpcomingRefreshers(getActor(req), {
      dateFrom: req.query.dateFrom as string | undefined,
      dateTo: req.query.dateTo as string | undefined,
      divisionCode: req.query.divisionCode as string | undefined,
      subdivisionCode: req.query.subdivisionCode as string | undefined,
      employeeType: req.query.employeeType as any,
      inductionType: req.query.inductionType as any,
      bucket: req.query.bucket as any,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.json({ success: true, data });
  };

  getDashboardDrilldown = async (req: Request, res: Response) => {
    const data = await inductionDashboardService.getDashboardDrilldown(getActor(req), {
      dateFrom: req.query.dateFrom as string | undefined,
      dateTo: req.query.dateTo as string | undefined,
      divisionCode: req.query.divisionCode as string | undefined,
      subdivisionCode: req.query.subdivisionCode as string | undefined,
      employeeType: req.query.employeeType as any,
      inductionType: req.query.inductionType as any,
      category: (req.query.category as any) || "COMPLETED",
      targetDivisionCode: req.query.targetDivisionCode as string | undefined,
      targetSubdivisionCode: req.query.targetSubdivisionCode as string | undefined,
      search: req.query.search as string | undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.json({ success: true, data: data.items, pagination: data.pagination });
  };

  exportStandardExcel = async (req: Request, res: Response) => {
    const { buffer, filename } = await inductionReportService.exportStandardExcel(
      getActor(req),
      {
        reportKind: req.query.reportKind as any,
        divisionCode: req.query.divisionCode as string | undefined,
        subdivisionCode: req.query.subdivisionCode as string | undefined,
        inductionType: req.query.inductionType as any,
        employeeType: req.query.employeeType as any,
        employeeStatus: req.query.employeeStatus as any,
        bookingStatus: req.query.bookingStatus as string | undefined,
        overdueOnly: req.query.overdueOnly === "true",
        dateFrom: req.query.dateFrom as string | undefined,
        dateTo: req.query.dateTo as string | undefined,
        search: req.query.search as string | undefined,
      },
    );
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  };

  getCustomReportCatalog = async (_req: Request, res: Response) => {
    const data = inductionReportService.getCustomReportCatalog();
    res.json({ success: true, data });
  };

  runCustomReport = async (req: Request, res: Response) => {
    const result = await inductionReportService.runCustomReport(getActor(req), req.body);
    if (result.format === "xlsx") {
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
      res.send(result.buffer);
      return;
    }
    if (result.format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
      res.send(result.buffer);
      return;
    }
    res.json({ success: true, data: result });
  };

  listSavedReports = async (req: Request, res: Response) => {
    const data = await inductionReportService.listSavedReports(getActor(req).id);
    res.json({ success: true, data });
  };

  saveCustomReport = async (req: Request, res: Response) => {
    const data = await inductionReportService.saveCustomReport(
      getActor(req).id,
      req.body,
    );
    res.status(201).json({ success: true, data });
  };

  deleteSavedReport = async (req: Request, res: Response) => {
    await inductionReportService.deleteSavedReport(
      getActor(req).id,
      String(req.params.id),
    );
    res.json({ success: true, message: "Saved report deleted" });
  };
}

export const inductionController = new InductionController();
