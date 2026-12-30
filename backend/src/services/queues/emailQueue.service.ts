// services/queues/email-queue.service.ts
import { Queue } from "bullmq";
import {
  queueConnection,
  queueDefaultJobOptions,
} from "../../config/queue.config";
import { ENV } from "../../config/env";
import { Logger } from "../../utils/logger";
import type { BillingReportApprovalTemplateData } from "../../templates/billingReportApproval";

const logger = Logger.getInstance();

export enum EmailJobType {
  ALLOWANCE_LETTER = "allowance-letter",
  PASSWORD_RESET = "password-reset",
  WELCOME_EMAIL = "welcome-email",
  VERIFICATION = "verification",
  OFFER_LETTER = "offer-letter",
  CONTRACT_SEND = "contract-send",
  PASSPORT_COLLECTION = "passport-collection",
  POLICE_CLEARANCE_OFFER_LETTER = "police-clearance-offer-letter",
  POLICE_CLEARANCE_REMINDER = "police-clearance-reminder",
  OFFER_ACCEPTANCE = "offer-acceptance",
  OFFER_REJECTION = "offer-rejection",
  EMPLOYEE_VISA_SUBMISSION = "employee-visa-submission",
  VISA_REVIEW_COMPLETED = "visa-review-completed",
  VISA_ADDITIONAL_INFO_REQUIRED = "visa-additional-info-required",
  PCEC_RECOMMENDATION_RECEIVED = "pcec-recommendation-received",
  LANDING_ENDORSEMENT_APPROVED = "landing-endorsement-approved",
  EMPLOYEE_ARRIVAL_DATE_REQUIRED = "employee-arrival-date-required",
  LANDING_VISA_REJECTED = "landing-visa-rejected",
  HEALTH_CHECK_DATE_REQUIRED = "health-check-date-required",
  HEALTH_CHECK_SCHEDULED = "health-check-scheduled",
  HEALTH_CHECK_ASSESSMENT_UPDATE = "health-check-assessment-update",
  HEALTH_CHECK_ASSESSMENT_FAILED = "health-check-assessment-failed",
  RESIDENCE_ENDORSEMENT_PENDING = "residence-endorsement-pending",
  RESIDENCE_VISA_PASSPORT_READY = "residence-visa-passport-ready",
  VISA_RENEWAL_REMINDER = "visa-renewal-reminder",
  BALANCE_PERIOD_RESTAMP_REMINDER = "balance-period-restamp-reminder",
  PASSPORT_VALIDITY_REMINDER = "passport-validity-reminder",
  EMPLOYEE_INFO_PENDING_PROCESSING = "employee-info-pending-processing",
  OFFER_LETTER_ISSUED = "offer-letter-issued",
  DOCUMENT_REMINDER = "document-reminder",
  SERVICE_LETTER = "service-letter",
  PAYROLL_CONFIRMATION_REMINDER = "payroll-confirmation-reminder",
  PAYROLL_CONFIRMATION_ESCALATION = "payroll-confirmation-escalation",
  REPORT_DELIVERY = "report-delivery",
  REVENUE_REPORT_EMAIL = "revenue-report-email",
  WORDPRESS_CREDENTIALS = "wordpress-credentials",
  OFFER_RESPONSE_REMINDER = "offer-response-reminder",
  OFFER_AUTO_WITHDRAWN = "offer-auto-withdrawn",
  UNAUTHORIZED_ABSENCE_NOTICE = "unauthorized-absence-notice",
  BILLING_REPORT_APPROVAL = "billing-report-approval",
  DAILY_ARRIVAL_LETTER = "daily-arrival-letter",
  ARRIVAL_CONFIRMATION_REMINDER = "arrival-confirmation-reminder",
  INDUCTION_NOTIFICATION = "induction-notification",
}

export interface OfferLetterEmailData {
  email: string;
  candidateName: string;
  position: string;
  startDate: string;
  attachmentBuffer: string;
  attachmentFilename: string;
  attachmentMimeType: string;
  cc?: string[];
}

export interface AllowanceLetterEmailData {
  email: string;
  employeeName: string;
  attachmentBuffer: string;
  attachmentFilename: string;
  attachmentMimeType: string;
}

export interface PasswordResetEmailData {
  email: string;
  userName: string;
  resetLink: string;
}

export interface WelcomeEmailData {
  email: string;
  userName: string;
}

export interface VerificationEmailData {
  email: string;
  userName: string;
  verificationLink: string;
}

export interface ContractSendEmailData {
  email: string;
  recipientName: string;
  companyName: string;
  contractType: string; // e.g. "Full-Time", "Part-Time", "Freelance"
  startDate: string;
  endDate?: string; // optional for permanent contracts
  attachmentBuffer: string;
  attachmentFilename: string;
  attachmentMimeType: string;
}

export interface PoliceClearanceOfferLetterEmailData {
  email: string;
  candidateName: string;
  position: string;
  attachmentBuffer: string;
  attachmentFilename: string;
  attachmentMimeType: string;
}

export interface PassportCollectionEmailData {
  email: string;
  candidateName: string;
  companyName: string;
}

export interface PoliceClearanceReminderEmailData {
  email: string;
  candidateName: string;
  position: string;
  daysRemaining: number;
}

export interface OfferResponseReminderEmailData {
  email: string;
  candidateName: string;
  offerLink: string;
}

export interface OfferAutoWithdrawnEmailData {
  email: string;
  candidateName: string;
}

export interface OfferAcceptanceEmailData {
  email: string | string[];
  candidateName: string;
}

export interface OfferRejectionEmailData {
  email: string | string[];
  candidateName: string;
}

export interface EmployeeVisaSubmissionEmailData {
  email: string | string[];
  employeeName: string;
  cc?: string[];
}

export interface VisaReviewCompletedEmailData {
  email: string | string[];
  employeeName: string;
}

export interface VisaAdditionalInfoRequiredEmailData {
  email: string | string[];
  employeeName: string;
}

export interface PcecRecommendationReceivedEmailData {
  email: string | string[];
  employeeName: string;
}

export interface LandingEndorsementApprovedEmailData {
  email: string;
  employeeName: string;
  calmLink: string;
}

export interface EmployeeArrivalDateRequiredEmailData {
  email: string | string[];
  employeeName: string;
  cc?: string | string[];
}

export interface LandingVisaRejectedEmailData {
  email: string | string[];
  employeeName: string;
}

export interface HealthCheckDateRequiredEmailData {
  email: string | string[];
  employeeName: string;
}

export interface HealthCheckScheduledEmailData {
  email: string | string[];
  employeeName: string;
  date: string;
}

export interface HealthCheckAssessmentUpdateEmailData {
  email: string | string[];
  employeeName: string;
}

export interface HealthCheckAssessmentFailedEmailData {
  email: string | string[];
  employeeName: string;
}

export interface ResidenceEndorsementPendingEmailData {
  email: string | string[];
  employeeName: string;
}

export interface ResidenceVisaPassportReadyEmailData {
  email: string | string[];
  employeeName: string;
}

export interface VisaRenewalReminderEmailData {
  email: string | string[];
  employeeName: string;
  weeksRemaining: number;
}

export interface PassportValidityReminderEmailData {
  email: string | string[];
  employeeName: string;
  passportNumber: string;
  passportExpiryDate: string;
  requiredMonths: number;
  weeksRemaining: number;
}

export interface BalancePeriodRestampReminderEmailData {
  email: string | string[];
  employeeName: string;
  /** The visa holder: the employee, or their dependant */
  holderName: string;
  relation: string;
  rvExpiryDate: string;
  /** "3 Months" | "6 Weeks" | "4 Weeks" */
  timeRemaining: string;
}

export interface EmployeeInfoPendingProcessingEmailData {
  email: string | string[];
  employeeName: string;
}

export interface DocumentReminderEmailData {
  email: string;
  candidateName: string;
  position: string;
  daysRemaining: number;
  missingDocuments: string[];
}

export interface OfferLetterIssuedEmailData {
  email: string | string[];
  candidateName: string;
  attachmentBuffer: string;
  attachmentFilename: string;
  attachmentMimeType: string;
  cc?: string[];
}

export interface ServiceLetterEmailData {
  email: string;
  employeeName: string;
  companyName: string;
  hrContact: string;
  attachmentBuffer: string;
  attachmentFilename: string;
  attachmentMimeType: string;
  cc?: string;
}

export interface UnauthorizedAbsenceNoticeEmailData {
  email: string;
  employeeName: string;
  stage: string; // "First Notice" | "Final Warning Notice"
  companyName: string;
  hrContact: string;
  attachmentBuffer: string;
  attachmentFilename: string;
  attachmentMimeType: string;
  cc?: string;
}

export interface PayrollConfirmationReminderEmailData {
  email: string;
  employeeName: string;
  employeeNo: string;
  month: number;
  year: number;
}

export interface PayrollConfirmationEscalationEmailData {
  email: string;
  recipientName: string;
  employeeName: string;
  employeeNo: string;
  month: number;
  year: number;
  daysPending: number;
}

export interface ReportDeliveryEmailData {
  email: string;
  scheduleName: string;
  reportNames: string;
  attachmentBuffer: string;
  attachmentFilename: string;
  attachmentMimeType: string;
  runId?: string;
}

// One email to all revenue report stakeholders (the mailer sends it as BCC)
export interface RevenueReportEmailData {
  runId: string;
  emails: string[];
  subject: string;
  html: string;
  attachments: { filename: string; contentBase64: string; contentType: string }[];
}
export interface WordPressCredentialsEmailData {
  email: string;
  username: string;
  password: string;
  loginUrl: string;
}

export interface BillingReportApprovalEmailData extends BillingReportApprovalTemplateData {
  email: string;
}

export interface DailyArrivalLetterEmailData {
  arrivalLetterId: string;
  to: string[];
  cc: string[];
  subject: string;
  html: string;
  text?: string;
  attachmentFilename: string;
  attachmentBufferBase64: string;
}

export interface ArrivalConfirmationReminderEmailData {
  to: string[];
  subject: string;
  html: string;
  text?: string;
  isOverdue?: boolean;
}

export type EmailJobData =
  | PasswordResetEmailData
  | WelcomeEmailData
  | VerificationEmailData
  | OfferLetterEmailData
  | ContractSendEmailData
  | PassportCollectionEmailData
  | PoliceClearanceOfferLetterEmailData
  | PoliceClearanceReminderEmailData
  | OfferAcceptanceEmailData
  | OfferRejectionEmailData
  | EmployeeVisaSubmissionEmailData
  | VisaReviewCompletedEmailData
  | VisaAdditionalInfoRequiredEmailData
  | PcecRecommendationReceivedEmailData
  | LandingEndorsementApprovedEmailData
  | EmployeeArrivalDateRequiredEmailData
  | LandingVisaRejectedEmailData
  | HealthCheckDateRequiredEmailData
  | HealthCheckScheduledEmailData
  | HealthCheckAssessmentUpdateEmailData
  | HealthCheckAssessmentFailedEmailData
  | ResidenceEndorsementPendingEmailData
  | ResidenceVisaPassportReadyEmailData
  | VisaRenewalReminderEmailData
  | PassportValidityReminderEmailData
  | BalancePeriodRestampReminderEmailData
  | EmployeeInfoPendingProcessingEmailData
  | OfferLetterIssuedEmailData
  | DocumentReminderEmailData
  | ServiceLetterEmailData
  | UnauthorizedAbsenceNoticeEmailData
  | PayrollConfirmationReminderEmailData
  | PayrollConfirmationEscalationEmailData
  | ReportDeliveryEmailData
  | RevenueReportEmailData
  | WordPressCredentialsEmailData
  | OfferResponseReminderEmailData
  | OfferAutoWithdrawnEmailData
  | AllowanceLetterEmailData
  | BillingReportApprovalEmailData
  | DailyArrivalLetterEmailData
  | ArrivalConfirmationReminderEmailData
  | InductionNotificationEmailData;


export interface InductionNotificationEmailData {
  to: string | string[];
  cc?: string[];
  subject: string;
  html: string;
  isCron?: boolean;
  dedupeKey?: string;
}

class EmailQueueService {
  private queue: Queue;

  constructor() {
    this.queue = new Queue("emails", {
      connection: queueConnection,
      defaultJobOptions: queueDefaultJobOptions,
    });

    // Log queue events
    this.queue.on("error", (err) => {
      console.error("Email queue error:", err);
    });
  }

  /**
   * Cron-triggered reminder emails are suppressed outside production
   * (NODE_ENV=development/uat, the latter covering QA and UAT deploys)
   * so scheduled jobs don't spam real candidate/employee inboxes during testing.
   */
  private skipCronEmail(jobType: EmailJobType): boolean {
    if (ENV.isProduction || ENV.EMAIL_SIMULATE_LOCALLY) return false;
    logger.info(
      `Skipping "${jobType}" cron email in non-production environment (NODE_ENV=${ENV.NODE_ENV})`,
    );
    return true;
  }

  /**
   * Job ID for cron reminders: one per type + recipient + subject + day.
   * BullMQ ignores add() when a job with the same ID already exists, so a cron run that
   * fires twice on the same day (two API processes, a restart near 9 AM) queues the
   * reminder once. The date is part of the ID so tomorrow's run is never blocked by
   * today's completed or failed job (kept for 24h / 7 days by queueDefaultJobOptions).
   * BullMQ rejects custom IDs containing ":", so it is replaced.
   */
  private dailyJobId(
    jobType: EmailJobType,
    recipient: string | string[],
    subject?: string,
  ): string {
    const to = (Array.isArray(recipient) ? [...recipient].sort().join(",") : recipient)
      .trim()
      .toLowerCase();
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }); // YYYY-MM-DD
    return [jobType, to, subject, day].filter(Boolean).join("|").replace(/:/g, "_");
  }

  /**
   * Queue a contract send email
   */
  async queueContractSend(data: ContractSendEmailData) {
    return await this.queue.add(EmailJobType.CONTRACT_SEND, data, {
      priority: 1, // High priority — legal document
      attempts: 5, // Retry up to 5 times for critical emails
    });
  }

  /**
   * Queue an allowance letter email
   */
  async queueAllowanceLetter(data: AllowanceLetterEmailData) {
    return await this.queue.add(EmailJobType.ALLOWANCE_LETTER, data, {
      priority: 1,
      attempts: 5,
    });
  }

  /**
   * Queue a password reset email
   */
  async queuePasswordReset(data: PasswordResetEmailData, priority?: number) {
    return await this.queue.add(EmailJobType.PASSWORD_RESET, data, {
      priority: priority || 1, // Higher priority for password resets
    });
  }

  async queueOfferLetter(data: OfferLetterEmailData) {
    return await this.queue.add(EmailJobType.OFFER_LETTER, data, {
      priority: 1,
      attempts: 5,
    });
  }

  /**
   * Queue an offer acceptance notification email
   */
  async queueOfferAcceptance(data: OfferAcceptanceEmailData) {
    return await this.queue.add(EmailJobType.OFFER_ACCEPTANCE, data, {
      priority: 1,
      attempts: 5,
    });
  }

  /**
   * Queue an offer rejection notification email
   */
  async queueOfferRejection(data: OfferRejectionEmailData) {
    return await this.queue.add(EmailJobType.OFFER_REJECTION, data, {
      priority: 1,
      attempts: 5,
    });
  }


  /**
   * Queue a document reminder email (NIC, Birth Certificate, Education Certs, etc.)
   */
  async queueDocumentReminder(data: DocumentReminderEmailData) {
    if (this.skipCronEmail(EmailJobType.DOCUMENT_REMINDER)) return;
    return await this.queue.add(EmailJobType.DOCUMENT_REMINDER, data, {
      priority: 2,
      attempts: 3,
      jobId: this.dailyJobId(EmailJobType.DOCUMENT_REMINDER, data.email),
    });
  }

  /**
   * Queue a police clearance reminder email
   */
  async queuePoliceClearanceReminder(data: PoliceClearanceReminderEmailData) {
    if (this.skipCronEmail(EmailJobType.POLICE_CLEARANCE_REMINDER)) return;
    return await this.queue.add(EmailJobType.POLICE_CLEARANCE_REMINDER, data, {
      priority: 2,
      attempts: 3,
      jobId: this.dailyJobId(EmailJobType.POLICE_CLEARANCE_REMINDER, data.email, data.position),
    });
  }

  /**
   * Queue an offer letter response reminder email (2nd working day)
   */
  async queueOfferResponseReminder(data: OfferResponseReminderEmailData) {
    if (this.skipCronEmail(EmailJobType.OFFER_RESPONSE_REMINDER)) return;
    return await this.queue.add(EmailJobType.OFFER_RESPONSE_REMINDER, data, {
      priority: 2,
      attempts: 3,
      jobId: this.dailyJobId(EmailJobType.OFFER_RESPONSE_REMINDER, data.email),
    });
  }

  /**
   * Queue an offer auto-withdrawal notification email (3 working days, no response)
   */
  async queueOfferAutoWithdrawn(data: OfferAutoWithdrawnEmailData) {
    if (this.skipCronEmail(EmailJobType.OFFER_AUTO_WITHDRAWN)) return;
    return await this.queue.add(EmailJobType.OFFER_AUTO_WITHDRAWN, data, {
      priority: 2,
      attempts: 3,
      jobId: this.dailyJobId(EmailJobType.OFFER_AUTO_WITHDRAWN, data.email),
    });
  }

  /**
   * Queue a passport collection notification email
   */
  async queuePassportCollection(data: PassportCollectionEmailData) {
    return await this.queue.add(EmailJobType.PASSPORT_COLLECTION, data, {
      priority: 2,
    });
  }

  /**
   * Queue a health check assessment date required notification email
   */
  async queueHealthCheckDateRequired(data: HealthCheckDateRequiredEmailData) {
    return await this.queue.add(EmailJobType.HEALTH_CHECK_DATE_REQUIRED, data, {
      priority: 2,
      attempts: 3,
    });
  }

  /**
   * Queue a health check scheduled notification email
   */
  async queueHealthCheckScheduled(data: HealthCheckScheduledEmailData) {
    return await this.queue.add(EmailJobType.HEALTH_CHECK_SCHEDULED, data, {
      priority: 2,
      attempts: 3,
    });
  }

  /**
   * Queue a health check assessment update notification email
   */
  async queueHealthCheckAssessmentUpdate(
    data: HealthCheckAssessmentUpdateEmailData,
  ) {
    return await this.queue.add(
      EmailJobType.HEALTH_CHECK_ASSESSMENT_UPDATE,
      data,
      {
        priority: 2,
        attempts: 3,
      },
    );
  }

  /**
   * Queue a health check assessment failed notification email
   */
  async queueHealthCheckAssessmentFailed(
    data: HealthCheckAssessmentFailedEmailData,
  ) {
    return await this.queue.add(
      EmailJobType.HEALTH_CHECK_ASSESSMENT_FAILED,
      data,
      {
        priority: 2,
        attempts: 3,
      },
    );
  }

  /**
   * Queue a residence endorsement pending notification email
   */
  async queueResidenceEndorsementPending(
    data: ResidenceEndorsementPendingEmailData,
  ) {
    return await this.queue.add(
      EmailJobType.RESIDENCE_ENDORSEMENT_PENDING,
      data,
      {
        priority: 2,
        attempts: 3,
      },
    );
  }

  /**
   * Queue a residence visa passport ready notification email
   */
  async queueResidenceVisaPassportReady(
    data: ResidenceVisaPassportReadyEmailData,
  ) {
    return await this.queue.add(
      EmailJobType.RESIDENCE_VISA_PASSPORT_READY,
      data,
      {
        priority: 1,
        attempts: 5,
      },
    );
  }

  /**
   * Queue a visa renewal reminder notification email
   */
  async queueVisaRenewalReminder(data: VisaRenewalReminderEmailData) {
    if (this.skipCronEmail(EmailJobType.VISA_RENEWAL_REMINDER)) return;
    return await this.queue.add(EmailJobType.VISA_RENEWAL_REMINDER, data, {
      priority: 1,
      attempts: 5,
      jobId: this.dailyJobId(
        EmailJobType.VISA_RENEWAL_REMINDER,
        data.email,
        `${data.employeeName}-w${data.weeksRemaining}`,
      ),
    });
  }

  async queuePassportValidityReminder(data: PassportValidityReminderEmailData) {
    if (this.skipCronEmail(EmailJobType.PASSPORT_VALIDITY_REMINDER)) return;
    return await this.queue.add(EmailJobType.PASSPORT_VALIDITY_REMINDER, data, {
      priority: 1,
      attempts: 5,
      jobId: this.dailyJobId(
        EmailJobType.PASSPORT_VALIDITY_REMINDER,
        data.email,
        `${data.passportNumber}-w${data.weeksRemaining}`,
      ),
    });
  }

  async queueBalancePeriodRestampReminder(data: BalancePeriodRestampReminderEmailData) {
    if (this.skipCronEmail(EmailJobType.BALANCE_PERIOD_RESTAMP_REMINDER)) return;
    return await this.queue.add(EmailJobType.BALANCE_PERIOD_RESTAMP_REMINDER, data, {
      priority: 1,
      attempts: 5,
    });
  }

  /**
   * Queue an employee info pending processing notification email
   */
  async queueEmployeeInfoPendingProcessing(
    data: EmployeeInfoPendingProcessingEmailData,
  ) {
    return await this.queue.add(
      EmailJobType.EMPLOYEE_INFO_PENDING_PROCESSING,
      data,
      {
        priority: 2,
        attempts: 3,
      },
    );
  }

  /**
   * Queue an offer letter issued notification email
   */
  async queueOfferLetterIssued(data: OfferLetterIssuedEmailData) {
    return await this.queue.add(EmailJobType.OFFER_LETTER_ISSUED, data, {
      priority: 1,
      attempts: 5,
    });
  }

  /**
   * Queue a landing visa rejected notification email
   */
  async queueLandingVisaRejected(data: LandingVisaRejectedEmailData) {
    return await this.queue.add(EmailJobType.LANDING_VISA_REJECTED, data, {
      priority: 1,
      attempts: 5,
    });
  }

  /**
   * Queue an employee arrival date required notification email
   */
  async queueEmployeeArrivalDateRequired(
    data: EmployeeArrivalDateRequiredEmailData,
  ) {
    if (this.skipCronEmail(EmailJobType.EMPLOYEE_ARRIVAL_DATE_REQUIRED)) return;
    return await this.queue.add(
      EmailJobType.EMPLOYEE_ARRIVAL_DATE_REQUIRED,
      data,
      {
        priority: 2,
        attempts: 3,
        jobId: this.dailyJobId(
          EmailJobType.EMPLOYEE_ARRIVAL_DATE_REQUIRED,
          data.email,
          data.employeeName,
        ),
      },
    );
  }

  /**
   * Queue a landing endorsement approved email
   */
  async queueLandingEndorsementApproved(
    data: LandingEndorsementApprovedEmailData,
  ) {
    return await this.queue.add(
      EmailJobType.LANDING_ENDORSEMENT_APPROVED,
      data,
      {
        priority: 1,
        attempts: 5,
      },
    );
  }

  /**
   * Queue a PCEC recommendation received notification email
   */
  async queuePcecRecommendationReceived(
    data: PcecRecommendationReceivedEmailData,
  ) {
    return await this.queue.add(
      EmailJobType.PCEC_RECOMMENDATION_RECEIVED,
      data,
      {
        priority: 2,
        attempts: 3,
      },
    );
  }

  /**
   * Queue a visa additional info required notification email
   */
  async queueVisaAdditionalInfoRequired(
    data: VisaAdditionalInfoRequiredEmailData,
  ) {
    return await this.queue.add(
      EmailJobType.VISA_ADDITIONAL_INFO_REQUIRED,
      data,
      {
        priority: 2,
        attempts: 3,
      },
    );
  }

  /**
   * Queue a visa review completed notification email
   */
  async queueVisaReviewCompleted(data: VisaReviewCompletedEmailData) {
    return await this.queue.add(EmailJobType.VISA_REVIEW_COMPLETED, data, {
      priority: 2,
      attempts: 3,
    });
  }

  /**
   * Queue an employee visa submission notification email
   */
  async queueEmployeeVisaSubmission(data: EmployeeVisaSubmissionEmailData) {
    return await this.queue.add(EmailJobType.EMPLOYEE_VISA_SUBMISSION, data, {
      priority: 2,
      attempts: 3,
    });
  }

  /**
   * Queue a welcome email
   */
  async queueWelcomeEmail(data: WelcomeEmailData) {
    return await this.queue.add(EmailJobType.WELCOME_EMAIL, data, {
      priority: 5, // Lower priority
    });
  }

  /**
   * Queue a verification email
   */
  async queueVerificationEmail(data: VerificationEmailData) {
    return await this.queue.add(EmailJobType.VERIFICATION, data, {
      priority: 2, // Medium-high priority
    });
  }

  /**
   * Get queue stats
   */
  async getStats() {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      this.queue.getWaitingCount(),
      this.queue.getActiveCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
      this.queue.getDelayedCount(),
    ]);

    return {
      waiting,
      active,
      completed,
      failed,
      delayed,
    };
  }

  /**
   * Pause the queue
   */
  async pause() {
    await this.queue.pause();
  }

  /**
   * Resume the queue
   */
  async resume() {
    await this.queue.resume();
  }

  /**
   * Close the queue connection
   */
  async close() {
    await this.queue.close();
  }

  /**
   * Queue a WordPress credentials email
   */
  async queueWordPressCredentials(data: WordPressCredentialsEmailData) {
    return await this.queue.add(EmailJobType.WORDPRESS_CREDENTIALS, data, {
      priority: 1,
      attempts: 5,
    });
  }

  /**
   * Queue a service letter email
   */
  async queueServiceLetter(data: ServiceLetterEmailData) {
    return await this.queue.add(EmailJobType.SERVICE_LETTER, data, {
      priority: 1, // High priority
      attempts: 5,
    });
  }

  /**
   * Queue an unauthorized absence notice email (First Notice / Final Warning Notice).
   * NOTE: the only call site (UnauthorizedAbsenceService.approveNoticeLetter) has this
   * commented out — real email dispatch is intentionally disabled until signed off.
   */
  async queueUnauthorizedAbsenceNotice(data: UnauthorizedAbsenceNoticeEmailData) {
    return await this.queue.add(EmailJobType.UNAUTHORIZED_ABSENCE_NOTICE, data, {
      priority: 1,
      attempts: 5,
    });
  }

  /**
   * Queue a payroll confirmation reminder email (cron-triggered)
   */
  async queuePayrollConfirmationReminder(
    data: PayrollConfirmationReminderEmailData,
  ) {
    if (this.skipCronEmail(EmailJobType.PAYROLL_CONFIRMATION_REMINDER)) return;
    return await this.queue.add(EmailJobType.PAYROLL_CONFIRMATION_REMINDER, data, {
      priority: 3,
      attempts: 3,
      jobId: this.dailyJobId(
        EmailJobType.PAYROLL_CONFIRMATION_REMINDER,
        data.email,
        `${data.month}-${data.year}`,
      ),
    });
  }

  /**
   * Queue a payroll confirmation escalation email (cron-triggered)
   */
  async queuePayrollConfirmationEscalation(
    data: PayrollConfirmationEscalationEmailData,
  ) {
    if (this.skipCronEmail(EmailJobType.PAYROLL_CONFIRMATION_ESCALATION)) return;
    return await this.queue.add(EmailJobType.PAYROLL_CONFIRMATION_ESCALATION, data, {
      priority: 2,
      attempts: 3,
      jobId: this.dailyJobId(
        EmailJobType.PAYROLL_CONFIRMATION_ESCALATION,
        data.email,
        `${data.employeeNo}-${data.month}-${data.year}`,
      ),
    });
  }

  /**
   * Queue a billing report approval-flow notification (next approver / final approval)
   */
  async queueBillingReportApproval(data: BillingReportApprovalEmailData) {
    return await this.queue.add(EmailJobType.BILLING_REPORT_APPROVAL, data, {
      priority: 2,
      attempts: 3,
    });
  }

  async queueReportDelivery(data: ReportDeliveryEmailData) {
    return await this.queue.add(EmailJobType.REPORT_DELIVERY, data, {
      priority: 3,
      attempts: 5,
    });
  }

  /**
   * Every email job is added with a priority, and BullMQ keeps prioritized jobs in their
   * own state — getWaitingCount() does not include them. Count both, plus connected
   * workers, so a stopped worker or a growing backlog is visible.
   */
  async queueRevenueReportEmail(data: RevenueReportEmailData) {
    return await this.queue.add(EmailJobType.REVENUE_REPORT_EMAIL, data, {
      priority: 3,
      attempts: 3,
      backoff: { type: "exponential", delay: 60_000 },
    });
  }

  async queueDailyArrivalLetter(data: DailyArrivalLetterEmailData) {
    return await this.queue.add(EmailJobType.DAILY_ARRIVAL_LETTER, data, {
      priority: 1, // High priority official letter
      attempts: 5,
      backoff: { type: "exponential", delay: 60_000 },
    });
  }

  async queueArrivalConfirmationReminder(data: ArrivalConfirmationReminderEmailData) {
    if (this.skipCronEmail(EmailJobType.ARRIVAL_CONFIRMATION_REMINDER)) return;
    return await this.queue.add(EmailJobType.ARRIVAL_CONFIRMATION_REMINDER, data, {
      priority: 2,
      attempts: 3,
    });
  }
  /**
   * Queue an induction flow email (booking updates, reminders, escalations, acknowledgment links)
   */
  async queueInductionNotification(data: InductionNotificationEmailData) {
    if (data.isCron && this.skipCronEmail(EmailJobType.INDUCTION_NOTIFICATION)) {
      return { skipped: true as const };
    }
    return await this.queue.add(EmailJobType.INDUCTION_NOTIFICATION, data, {
      priority: 2,
      attempts: 4,
      ...(data.isCron
        ? {
          jobId: this.dailyJobId(
            EmailJobType.INDUCTION_NOTIFICATION,
            data.to,
            data.dedupeKey || data.subject,
          ),
        }
        : {}),
    });
  }

  async getQueueStats() {
    const [counts, workers] = await Promise.all([
      this.queue.getJobCounts("waiting", "prioritized", "active", "failed", "delayed"),
      this.queue.getWorkersCount().catch(() => null), // CLIENT LIST can be disabled on managed Redis
    ]);
    return {
      waiting: counts.waiting ?? 0,
      prioritized: counts.prioritized ?? 0,
      active: counts.active ?? 0,
      failed: counts.failed ?? 0,
      delayed: counts.delayed ?? 0,
      workers,
    };
  }

  /** Jobs that failed for good (all retries used) since `sinceMs`, newest first. */
  async getRecentFailures(sinceMs: number, scanLimit = 200) {
    const jobs = await this.queue.getFailed(0, scanLimit - 1);
    return jobs
      .filter((job) => (job.finishedOn ?? 0) >= sinceMs)
      .map((job) => ({ name: job.name, failedReason: job.failedReason ?? null }));
  }

  async getRecentFailedReportDeliveryJobs(limit = 5) {
    const jobs = await this.queue.getFailed(0, limit - 1);
    return jobs
      .filter((job) => job.name === EmailJobType.REPORT_DELIVERY)
      .map((job) => ({
        id: String(job.id),
        failedReason: job.failedReason ?? null,
        finishedOn: job.finishedOn ?? null,
      }));
  }
}

// Export singleton instance
export const emailQueueService = new EmailQueueService();
export default emailQueueService;
