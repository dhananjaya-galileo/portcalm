import { BillingCategory } from "../../../../prisma/generated/prisma/client";
import { Role } from "../../../config/roles";
import { emailQueueService, type BillingReportApprovalEmailData } from "../../../services/queues/emailQueue.service";
import type { BillingReportEmailStage } from "../../../templates/billingReportApproval";
import { Logger } from "../../../utils/logger";
import { UserRepository } from "../../user/repositories/user.repository";
import { DivisionsRepository } from "../../user/repositories/divisions.repository";
import { BillingApprovalRepository } from "../repository/billingApproval.repository";
import { BillingPeriodRepository } from "../repository/billingPeriod.repository";
import { BillingReportVersionRepository } from "../repository/billingReportVersion.repository";
import { getRolesThatCanActOn, VERSION_APPROVER_ROLES } from "../config/billingApprovalRoles.config";
import {
  allVersionRows,
  describeAmendedFields,
  describeMissingRow,
  findMissingRows,
  type BillingMissingRow,
} from "../utils/billingReportVersion.util";

const logger = Logger.getInstance();

// Report types whose approval flow sends emails
const NOTIFIED_CATEGORIES: string[] = [
  BillingCategory.HRM,
  BillingCategory.ONB,
  BillingCategory.LEP,
  BillingCategory.RVP,
];

// Recipients of the "approved" email alongside the earlier approvers
const FINANCE_ROLES: string[] = [Role.FINANCE_HEAD, Role.FINANCE_TEAM];

// Step roles resolved to the report's own subdivision rather than every holder of the role
const DIVISION_SCOPED_ROLES: string[] = [Role.DIVISION_HEAD, Role.DIVISION_ER];

// Also receive the rejection email for visa reports
const VISA_REJECTION_ROLES: Record<string, string[]> = {
  [BillingCategory.LEP]: [Role.VISA_TEAM_HEAD],
  [BillingCategory.RVP]: [Role.VISA_TEAM_HEAD],
};

type FlowStep = { order: number; label?: string; allowedRoles: string[] };
type Contact = { id: string; email: string | null; name: string | null };
type NotifiedReport = {
  id: string;
  billingPeriodId: string;
  billingCategory: string;
  divisionCode: string;
  subdivisionCode: string;
  currentVersion: number;
};

const formatDateTime = (d: Date) =>
  d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Colombo",
  });

const formatDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Colombo" });

export class BillingApprovalNotificationService {
  private userRepo = new UserRepository();
  private divisionsRepo = new DivisionsRepository();
  private billingApprovalRepo = new BillingApprovalRepository();
  private billingPeriodRepo = new BillingPeriodRepository();
  private billingReportVersionRepo = new BillingReportVersionRepository();

  /**
   * Emails whoever acts next after an approval: the next step's approvers, or —
   * once the last step approves — Finance plus every earlier approver.
   */
  async notifyApproved(params: {
    report: NotifiedReport;
    steps: FlowStep[];
    currentStep: FlowStep;
    nextStep: FlowStep | null;
    actorId: string;
    actorName: string;
    actedAt: Date;
  }) {
    const { report, steps, currentStep, nextStep, actorId, actorName, actedAt } = params;
    if (!NOTIFIED_CATEGORIES.includes(report.billingCategory)) return;

    const [period, subdivision] = await Promise.all([
      this.billingPeriodRepo.findById(report.billingPeriodId),
      report.subdivisionCode ? this.divisionsRepo.getSubDivisionApproverContacts(report.subdivisionCode) : null,
    ]);

    let stage: BillingReportEmailStage;
    let recipients: Contact[];
    let newVersionDetails: Awaited<ReturnType<BillingApprovalNotificationService["loadNewVersionDetails"]>> = null;
    if (nextStep) {
      const roles = getRolesThatCanActOn(nextStep.allowedRoles, report.billingCategory);
      const isLastStep = nextStep.order === steps[steps.length - 1].order;
      stage = isLastStep
        ? "FINAL"
        : roles.some((r) => DIVISION_SCOPED_ROLES.includes(r)) ? "DIVISION" : "REVIEW";
      recipients = await this.resolveStepRecipients(roles, subdivision);
      if (roles.includes(Role.DIVISION_HEAD)) {
        newVersionDetails = await this.loadNewVersionDetails(report);
        if (newVersionDetails) stage = "NEW_VERSION";
      }
    } else {
      stage = "APPROVED";
      const approvals = await this.billingApprovalRepo.findByReportId(report.id);
      const earlierApproverIds: string[] = approvals
        .filter((a: any) => a.action === "APPROVED" && !a.isVersionApproval && a.approvedById !== actorId)
        .map((a: any) => a.approvedById as string);
      const [finance, earlierApprovers] = await Promise.all([
        this.userRepo.findActiveNamedContactsByRoles(FINANCE_ROLES),
        this.userRepo.findActiveNamedContactsByIds([...new Set(earlierApproverIds)]),
      ]);
      recipients = [...finance, ...earlierApprovers];
    }

    const scope = subdivision?.lobName || report.subdivisionCode || report.divisionCode;
    const base = {
      stage,
      reportType: `${report.billingCategory} – ${scope}`,
      monthYear: period?.billingMonth ?? "",
      version: `V${report.currentVersion}`,
      actorName,
      actedAt: stage === "APPROVED" ? formatDate(actedAt) : formatDateTime(actedAt),
      isSubmission: currentStep.order === steps[0].order,
      ...newVersionDetails,
    };

    await this.sendToRecipients(report.id, base, recipients);
  }

  /** Emails the first step's role (plus Visa Team Head for LEP/RVP) that a report was rejected. */
  async notifyRejected(params: {
    report: NotifiedReport;
    firstStep: FlowStep;
    stageLabel: string;
    nextVersion: number;
    reason: string;
    actorName: string;
    actedAt: Date;
  }) {
    const { report, firstStep, stageLabel, nextVersion, reason, actorName, actedAt } = params;
    if (!NOTIFIED_CATEGORIES.includes(report.billingCategory)) return;

    const context = await this.loadReportContext(report);
    const recipients = await this.userRepo.findActiveNamedContactsByRoles(
      [...firstStep.allowedRoles, ...(VISA_REJECTION_ROLES[report.billingCategory] ?? [])].filter((r) => r !== Role.SUPER_ADMIN),
    );
    await this.sendToRecipients(
      report.id,
      {
        ...context,
        stage: "REJECTED",
        actorName,
        actedAt: formatDateTime(actedAt),
        stageLabel,
        reason,
        nextVersion: `V${nextVersion}`,
      },
      recipients,
    );
  }

  /** Emails the higher authority that a version missing an employee was sent for approval. */
  async notifyVersionApprovalRequested(params: {
    report: NotifiedReport;
    missing: BillingMissingRow[];
    reason: string;
    actorName: string;
    actedAt: Date;
  }) {
    const { report, missing, reason, actorName, actedAt } = params;
    const context = await this.loadReportContext(report);
    const recipients = await this.userRepo.findActiveNamedContactsByRoles(VERSION_APPROVER_ROLES[report.billingCategory] ?? []);
    await this.sendToRecipients(
      report.id,
      {
        ...context,
        stage: "VERSION_APPROVAL_REQUIRED",
        actorName,
        actedAt: formatDateTime(actedAt),
        reason,
        missingEmployees: missing.map(describeMissingRow),
        employeeNames: missing.map((m) => m.name),
      },
      recipients,
    );
  }

  /** Emails the first step's role with the higher authority's decision. */
  async notifyVersionDecision(params: {
    report: NotifiedReport;
    firstStep: FlowStep;
    missing: BillingMissingRow[];
    approved: boolean;
    reason?: string;
    actorName: string;
    actedAt: Date;
  }) {
    const { report, firstStep, missing, approved, reason, actorName, actedAt } = params;
    const context = await this.loadReportContext(report);
    const recipients = await this.userRepo.findActiveNamedContactsByRoles(
      firstStep.allowedRoles.filter((r) => r !== Role.SUPER_ADMIN),
    );
    await this.sendToRecipients(
      report.id,
      {
        ...context,
        stage: approved ? "VERSION_APPROVED" : "VERSION_REJECTED",
        actorName,
        actedAt: formatDateTime(actedAt),
        reason,
        missingEmployees: missing.map(describeMissingRow),
        employeeNames: missing.map((m) => m.name),
      },
      recipients,
    );
  }

  // Set only when the current version was regenerated after the latest flow rejection —
  // a rejected version resubmitted unchanged goes out as the normal Division email.
  private async loadNewVersionDetails(report: NotifiedReport) {
    const approvals: any[] = await this.billingApprovalRepo.findByReportId(report.id);
    const rejection = approvals.filter((a) => a.action === "REJECTED" && !a.isVersionApproval).pop();
    if (!rejection || rejection.version >= report.currentVersion) return null;

    const [rejected, current] = await Promise.all([
      this.billingReportVersionRepo.find(report.id, rejection.version),
      this.billingReportVersionRepo.find(report.id, report.currentVersion),
    ]);
    if (!rejected || !current) return null;

    const rejectedRows = allVersionRows(rejected);
    const currentRows = allVersionRows(current);
    return {
      rejectedOn: formatDate(rejection.approvedAt),
      reason: (rejection.notes as string | null) ?? "",
      amendedFields: describeAmendedFields(rejectedRows, currentRows, report.billingCategory),
      exclusions: findMissingRows(rejectedRows, currentRows).map(describeMissingRow),
    };
  }

  private async loadReportContext(report: NotifiedReport) {
    const [period, subdivision] = await Promise.all([
      this.billingPeriodRepo.findById(report.billingPeriodId),
      report.subdivisionCode ? this.divisionsRepo.getSubDivisionApproverContacts(report.subdivisionCode) : null,
    ]);
    const scope = subdivision?.lobName || report.subdivisionCode || report.divisionCode;
    return {
      reportType: `${report.billingCategory} – ${scope}`,
      monthYear: period?.billingMonth ?? "",
      version: `V${report.currentVersion}`,
    };
  }

  private async sendToRecipients(
    reportId: string,
    base: Omit<BillingReportApprovalEmailData, "email" | "recipientName">,
    recipients: Contact[],
  ) {
    const seen = new Set<string>();
    for (const r of recipients) {
      const email = r.email?.trim().toLowerCase();
      if (!email || seen.has(email)) continue;
      seen.add(email);
      await emailQueueService.queueBillingReportApproval({
        ...base,
        email: r.email!,
        recipientName: r.name || r.email!,
      });
    }

    if (seen.size === 0) {
      logger.warn(`[BillingApprovalNotification] No recipients for report ${reportId} (stage=${base.stage})`);
    }
  }

  private async resolveStepRecipients(
    roles: string[],
    subdivision: Awaited<ReturnType<DivisionsRepository["getSubDivisionApproverContacts"]>>,
  ): Promise<Contact[]> {
    const scoped: Contact[] = [];
    const isActiveUser = (u: any): u is Contact & { isActive: boolean; isDeleted: boolean } =>
      !!u && u.isActive && !u.isDeleted;
    if (roles.includes(Role.DIVISION_HEAD) && isActiveUser(subdivision?.divisionHead)) scoped.push(subdivision!.divisionHead!);
    if (roles.includes(Role.DIVISION_ER) && isActiveUser(subdivision?.divisionEr)) scoped.push(subdivision!.divisionEr!);

    const companyWide = await this.userRepo.findActiveNamedContactsByRoles(
      roles.filter((r) => !DIVISION_SCOPED_ROLES.includes(r) && r !== Role.SUPER_ADMIN),
    );
    return [...scoped, ...companyWide];
  }
}
