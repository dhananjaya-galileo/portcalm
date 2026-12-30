// workers/email.worker.ts
import { Worker, Job } from "bullmq";
import { queueConnection } from "../config/queue.config";
import {
  EmailJobType,
  EmailJobData,
  PasswordResetEmailData,
  WelcomeEmailData,
  VerificationEmailData,
  OfferLetterEmailData,
  ContractSendEmailData,
  PassportCollectionEmailData,
  PoliceClearanceReminderEmailData,
  OfferAcceptanceEmailData,
  OfferRejectionEmailData,
  EmployeeVisaSubmissionEmailData,
  VisaReviewCompletedEmailData,
  VisaAdditionalInfoRequiredEmailData,
  PcecRecommendationReceivedEmailData,
  LandingEndorsementApprovedEmailData,
  EmployeeArrivalDateRequiredEmailData,
  LandingVisaRejectedEmailData,
  HealthCheckDateRequiredEmailData,
  HealthCheckScheduledEmailData,
  HealthCheckAssessmentUpdateEmailData,
  HealthCheckAssessmentFailedEmailData,
  ResidenceEndorsementPendingEmailData,
  ResidenceVisaPassportReadyEmailData,
  VisaRenewalReminderEmailData,
  PassportValidityReminderEmailData,
  BalancePeriodRestampReminderEmailData,
  EmployeeInfoPendingProcessingEmailData,
  OfferLetterIssuedEmailData,
  DocumentReminderEmailData,
  ServiceLetterEmailData,
  PayrollConfirmationReminderEmailData,
  PayrollConfirmationEscalationEmailData,
  ReportDeliveryEmailData,
  RevenueReportEmailData,
  WordPressCredentialsEmailData,
  OfferResponseReminderEmailData,
  OfferAutoWithdrawnEmailData,
  AllowanceLetterEmailData,
  UnauthorizedAbsenceNoticeEmailData,
  BillingReportApprovalEmailData,
  DailyArrivalLetterEmailData,
  ArrivalConfirmationReminderEmailData,
  InductionNotificationEmailData,
} from "../services/queues/emailQueue.service";
import { mailerService } from "../services/mailer.service";
import {
  isEmailJobExpired,
  recordExpiredEmail,
} from "../services/queues/emailExpiry.service";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();
import { passwordResetTemplate } from "../templates/passwordReset";
import { offerLetterEmailTemplate } from "../templates/offerLetterEmail";
import { contractSendTemplate } from "../templates/contractSend";
import { passportCollectionTemplate } from "../templates/passportCollection";
import { serviceLetterEmailTemplate } from "../templates/serviceLetter";
import { unauthorizedAbsenceNoticeEmailTemplate } from "../templates/unauthorizedAbsenceNotice";
// import { policeClearanceOfferLetterEmailTemplate } from "../templates/policeClearanceOfferLetterEmail";
import { policeClearanceReminderEmailTemplate } from "../templates/policeClearanceReminderEmail";
import { offerAcceptanceEmailTemplate } from "../templates/offerAcceptanceEmail";
import { offerRejectionEmailTemplate } from "../templates/offerRejectionEmail";
import { employeeVisaSubmissionTemplate } from "../templates/employeeVisaSubmission";
import { visaReviewCompletedTemplate } from "../templates/visaReviewCompleted";
import { visaAdditionalInfoRequiredTemplate } from "../templates/visaAdditionalInfoRequired";
import { pcecRecommendationReceivedTemplate } from "../templates/pcecRecommendationReceived";
import { landingEndorsementApprovedTemplate } from "../templates/landingEndorsementApproved";
import { employeeArrivalDateRequiredTemplate } from "../templates/employeeArrivalDateRequired";
import { landingVisaRejectedTemplate } from "../templates/landingVisaRejected";
import { healthCheckDateRequiredTemplate } from "../templates/healthCheckDateRequired";
import { healthCheckScheduledTemplate } from "../templates/healthCheckScheduled";
import { healthCheckAssessmentUpdateTemplate } from "../templates/healthCheckAssessmentUpdate";
import { healthCheckAssessmentFailedTemplate } from "../templates/healthCheckAssessmentFailed";
import { residenceEndorsementPendingTemplate } from "../templates/residenceEndorsementPending";
import { residenceVisaPassportReadyTemplate } from "../templates/residenceVisaPassportReady";
import { visaRenewalReminderTemplate } from "../templates/visaRenewalReminder";
import { passportValidityReminderTemplate } from "../templates/passportValidityReminder";
import { balancePeriodRestampReminderTemplate } from "../templates/balancePeriodRestampReminder";
import { employeeInfoPendingProcessingTemplate } from "../templates/employeeInfoPendingProcessing";
import { offerLetterIssuedTemplate } from "../templates/offerLetterIssued";
import { documentReminderEmailTemplate } from "../templates/documentReminderEmail";
import { payrollConfirmationReminderTemplate } from "../templates/payrollConfirmationReminder";
import { payrollConfirmationEscalationTemplate } from "../templates/payrollConfirmationEscalation";
import { billingReportApprovalSubject, billingReportApprovalTemplate } from "../templates/billingReportApproval";
import { sendReportDeliveryEmail } from "../modules/adminReports/services/reportEmailSender.service";
import { reportDeliveryService } from "../modules/adminReports/services/reportDelivery.service";
import {
  markRevenueReportEmailFailed,
  sendRevenueReportEmail,
} from "../modules/revenueReportEmail/services/revenueReportEmailSender.service";
import { wordPressCredentialsTemplate } from "../templates/wordPressCredentials";
import { offerResponseReminderEmailTemplate } from "../templates/offerResponseReminderEmail";
import { offerAutoWithdrawnEmailTemplate } from "../templates/offerAutoWithdrawnEmail";

// Import other templates as needed

class EmailWorker {
  private worker: Worker;

  constructor() {
    this.worker = new Worker(
      "emails",
      async (job: Job<EmailJobData>) => {
        // Drop emails that sat in the queue past their useful life (see emailExpiry.service).
        // Returning (not throwing) completes the job, so BullMQ does not retry it.
        // A revenue report job has several recipients instead of one email
        // A revenue report or arrival letter job has several recipients instead of one email
        const to =
          "email" in job.data
            ? job.data.email
            : "emails" in job.data
              ? `${job.data.emails.length} recipient(s): ${job.data.emails.join(", ")}`
              : "to" in job.data
                ? Array.isArray(job.data.to)
                  ? `${job.data.to.length} recipient(s): ${job.data.to.join(", ")}`
                  : job.data.to
                : "unknown";

        if (isEmailJobExpired(job)) {
          const ageMinutes = Math.round((Date.now() - job.timestamp) / 60000);
          logger.warn(
            `Email job expired, not sent: ${job.name} (ID: ${job.id}) → ${to} — queued ${ageMinutes} min ago`,
          );
          await recordExpiredEmail(job.name);
          await this.markExpiredReportDelivery(job);
          return { status: "expired" };
        }

        logger.info(`Processing email job: ${job.name} (ID: ${job.id}) → ${to}`);


        try {
          await this.processEmailJob(job);
          logger.info(`Email job completed: ${job.name} (ID: ${job.id}) → ${to}`);
        } catch (error) {
          logger.error(`Email job failed: ${job.name} (ID: ${job.id}) → ${to}`, error);

          throw error; // Re-throw to trigger retry
        }
      },
      {
        connection: queueConnection,
        concurrency: 5, // Process 5 emails concurrently
        limiter: {
          max: 10, // Max 10 jobs
          duration: 1000, // Per second (rate limiting)
        },
      },
    );

    this.setupEventListeners();
  }

  private async processEmailJob(job: Job<EmailJobData>) {
    switch (job.name) {
      case EmailJobType.PASSWORD_RESET:
        await this.sendPasswordResetEmail(job.data as PasswordResetEmailData);
        break;

      case EmailJobType.WELCOME_EMAIL:
        await this.sendWelcomeEmail(job.data as WelcomeEmailData);
        break;

      case EmailJobType.VERIFICATION:
        await this.sendVerificationEmail(job.data as VerificationEmailData);
        break;

      case EmailJobType.OFFER_LETTER:
        await this.sendOfferLetterEmail(job.data as OfferLetterEmailData);
        break;

      case EmailJobType.CONTRACT_SEND:
        await this.sendContractEmail(job.data as ContractSendEmailData);
        break;

      // case EmailJobType.POLICE_CLEARANCE_OFFER_LETTER:
      //   await this.sendPoliceClearanceOfferLetterEmail(
      //     job.data as PoliceClearanceOfferLetterEmailData,
      //   );
      //   break;

      case EmailJobType.POLICE_CLEARANCE_REMINDER:
        await this.sendPoliceClearanceReminderEmail(
          job.data as PoliceClearanceReminderEmailData,
        );
        break;

      case EmailJobType.DOCUMENT_REMINDER:
        await this.sendDocumentReminderEmail(
          job.data as DocumentReminderEmailData,
        );
        break;

      case EmailJobType.PASSPORT_COLLECTION:
        await this.sendPassportCollectionEmail(
          job.data as PassportCollectionEmailData,
        );
        break;

      case EmailJobType.OFFER_ACCEPTANCE:
        await this.sendOfferAcceptanceEmail(
          job.data as OfferAcceptanceEmailData,
        );
        break;

      case EmailJobType.OFFER_REJECTION:
        await this.sendOfferRejectionEmail(job.data as OfferRejectionEmailData);
        break;

      case EmailJobType.OFFER_RESPONSE_REMINDER:
        await this.sendOfferResponseReminderEmail(
          job.data as OfferResponseReminderEmailData,
        );
        break;

      case EmailJobType.OFFER_AUTO_WITHDRAWN:
        await this.sendOfferAutoWithdrawnEmail(
          job.data as OfferAutoWithdrawnEmailData,
        );
        break;

      case EmailJobType.EMPLOYEE_VISA_SUBMISSION:
        await this.sendEmployeeVisaSubmissionEmail(
          job.data as EmployeeVisaSubmissionEmailData,
        );
        break;

      case EmailJobType.VISA_REVIEW_COMPLETED:
        await this.sendVisaReviewCompletedEmail(
          job.data as VisaReviewCompletedEmailData,
        );
        break;

      case EmailJobType.VISA_ADDITIONAL_INFO_REQUIRED:
        await this.sendVisaAdditionalInfoRequiredEmail(
          job.data as VisaAdditionalInfoRequiredEmailData,
        );
        break;

      case EmailJobType.PCEC_RECOMMENDATION_RECEIVED:
        await this.sendPcecRecommendationReceivedEmail(
          job.data as PcecRecommendationReceivedEmailData,
        );
        break;

      case EmailJobType.LANDING_ENDORSEMENT_APPROVED:
        await this.sendLandingEndorsementApprovedEmail(
          job.data as LandingEndorsementApprovedEmailData,
        );
        break;

      case EmailJobType.EMPLOYEE_ARRIVAL_DATE_REQUIRED:
        await this.sendEmployeeArrivalDateRequiredEmail(
          job.data as EmployeeArrivalDateRequiredEmailData,
        );
        break;

      case EmailJobType.LANDING_VISA_REJECTED:
        await this.sendLandingVisaRejectedEmail(
          job.data as LandingVisaRejectedEmailData,
        );
        break;

      case EmailJobType.HEALTH_CHECK_DATE_REQUIRED:
        await this.sendHealthCheckDateRequiredEmail(
          job.data as HealthCheckDateRequiredEmailData,
        );
        break;

      case EmailJobType.HEALTH_CHECK_SCHEDULED:
        await this.sendHealthCheckScheduledEmail(
          job.data as HealthCheckScheduledEmailData,
        );
        break;

      case EmailJobType.HEALTH_CHECK_ASSESSMENT_UPDATE:
        await this.sendHealthCheckAssessmentUpdateEmail(
          job.data as HealthCheckAssessmentUpdateEmailData,
        );
        break;

      case EmailJobType.HEALTH_CHECK_ASSESSMENT_FAILED:
        await this.sendHealthCheckAssessmentFailedEmail(
          job.data as HealthCheckAssessmentFailedEmailData,
        );
        break;

      case EmailJobType.RESIDENCE_ENDORSEMENT_PENDING:
        await this.sendResidenceEndorsementPendingEmail(
          job.data as ResidenceEndorsementPendingEmailData,
        );
        break;

      case EmailJobType.RESIDENCE_VISA_PASSPORT_READY:
        await this.sendResidenceVisaPassportReadyEmail(
          job.data as ResidenceVisaPassportReadyEmailData,
        );
        break;

      case EmailJobType.VISA_RENEWAL_REMINDER:
        await this.sendVisaRenewalReminderEmail(
          job.data as VisaRenewalReminderEmailData,
        );
        break;

      case EmailJobType.PASSPORT_VALIDITY_REMINDER:
        await this.sendPassportValidityReminderEmail(
          job.data as PassportValidityReminderEmailData,
        );
        break;

      case EmailJobType.BALANCE_PERIOD_RESTAMP_REMINDER:
        await this.sendBalancePeriodRestampReminderEmail(
          job.data as BalancePeriodRestampReminderEmailData,
        );
        break;

      case EmailJobType.EMPLOYEE_INFO_PENDING_PROCESSING:
        await this.sendEmployeeInfoPendingProcessingEmail(
          job.data as EmployeeInfoPendingProcessingEmailData,
        );
        break;

      case EmailJobType.OFFER_LETTER_ISSUED:
        await this.sendOfferLetterIssuedEmail(
          job.data as OfferLetterIssuedEmailData,
        );
        break;

      case EmailJobType.SERVICE_LETTER:
        await this.sendServiceLetterEmail(job.data as ServiceLetterEmailData);
        break;

      case EmailJobType.ALLOWANCE_LETTER:
        await this.sendAllowanceLetterEmail(job.data as AllowanceLetterEmailData);
        break;

      case EmailJobType.UNAUTHORIZED_ABSENCE_NOTICE:
        // NOTE: never actually queued today — UnauthorizedAbsenceService has the
        // only queueUnauthorizedAbsenceNotice() call commented out. This case
        // exists so the handler is ready once that call site is re-enabled.
        await this.sendUnauthorizedAbsenceNoticeEmail(
          job.data as UnauthorizedAbsenceNoticeEmailData,
        );
        break;

      case EmailJobType.PAYROLL_CONFIRMATION_REMINDER:
        await this.sendPayrollConfirmationReminderEmail(
          job.data as PayrollConfirmationReminderEmailData,
        );
        break;

      case EmailJobType.PAYROLL_CONFIRMATION_ESCALATION:
        await this.sendPayrollConfirmationEscalationEmail(
          job.data as PayrollConfirmationEscalationEmailData,
        );
        break;

      case EmailJobType.BILLING_REPORT_APPROVAL:
        await this.sendBillingReportApprovalEmail(
          job.data as BillingReportApprovalEmailData,
        );
        break;

      case EmailJobType.REPORT_DELIVERY:
        await this.sendReportDeliveryEmail(job.data as ReportDeliveryEmailData);
        break;

      case EmailJobType.REVENUE_REPORT_EMAIL:
        await sendRevenueReportEmail(job.data as RevenueReportEmailData);
        break;

      case EmailJobType.WORDPRESS_CREDENTIALS:
        await this.sendWordPressCredentialsEmail(
          job.data as WordPressCredentialsEmailData,
        );
        break;

            case EmailJobType.DAILY_ARRIVAL_LETTER:
        await this.sendDailyArrivalLetterEmail(
          job.data as DailyArrivalLetterEmailData,
        );
        break;

      case EmailJobType.ARRIVAL_CONFIRMATION_REMINDER:
        await this.sendArrivalConfirmationReminderEmail(
          job.data as ArrivalConfirmationReminderEmailData,
        );
        break;

      case EmailJobType.INDUCTION_NOTIFICATION:
        await this.sendInductionNotificationEmail(
          job.data as InductionNotificationEmailData,
        );
        break;

      default:
        throw new Error(`Unknown email job type: ${job.name}`);
    }
  }

  private async sendContractEmail(data: ContractSendEmailData) {
    logger.info(`Processing contract email: recipient=${data.email} filename=${data.attachmentFilename}`);

    // Convert base64 back to buffer
    const pdfBuffer = Buffer.from(data.attachmentBuffer, "base64");

    // Verify it's a valid PDF (should start with %PDF)
    const pdfHeader = pdfBuffer.slice(0, 4).toString();

    if (pdfHeader !== "%PDF") {
      logger.error(`Invalid PDF buffer for contract email: header=${pdfHeader}`);
      throw new Error("Invalid PDF buffer");
    }

    await mailerService.sendMail({
      to: data.email,
      subject: `Your ${data.contractType} Contract - ${data.companyName}`,
      html: contractSendTemplate(
        data.recipientName,
        data.companyName,
        data.contractType,
        data.startDate,
        data.endDate,
      ),
      attachments: [
        {
          filename: data.attachmentFilename,
          content: Buffer.from(data.attachmentBuffer, "base64"),
          contentType: data.attachmentMimeType,
        },
      ],
    });
  }


  private async sendOfferLetterEmail(data: OfferLetterEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Offer Letter Issued: Action Required",
      html: offerLetterEmailTemplate(data.candidateName, data.position, data.startDate),
      attachments: [
        {
          filename: data.attachmentFilename,
          content: Buffer.from(data.attachmentBuffer, "base64"),
          contentType: data.attachmentMimeType,
        },
      ],
    });
  }

  private async sendOfferRejectionEmail(data: OfferRejectionEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Offer Acceptance Status – Rejected",
      html: offerRejectionEmailTemplate(data.candidateName),
    });
  }

  private async sendOfferAcceptanceEmail(data: OfferAcceptanceEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Offer Acceptance Status – Accepted",
      html: offerAcceptanceEmailTemplate(data.candidateName),
    });
  }

  private async sendOfferResponseReminderEmail(
    data: OfferResponseReminderEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Reminder: Action Required – Offer Letter Response Pending",
      html: offerResponseReminderEmailTemplate(data.candidateName, data.offerLink),
    });
  }

  private async sendOfferAutoWithdrawnEmail(data: OfferAutoWithdrawnEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Offer Letter Status – Withdrawal Due to No Response",
      html: offerAutoWithdrawnEmailTemplate(data.candidateName),
    });
  }

  // private async sendPoliceClearanceOfferLetterEmail(
  //   data: PoliceClearanceOfferLetterEmailData,
  // ) {
  //   await mailerService.sendMail({
  //     to: data.email,
  //     subject: `Offer Letter & Police Clearance Required - ${data.position}`,
  //     html: policeClearanceOfferLetterEmailTemplate(
  //       data.candidateName,
  //       data.position,
  //     ),
  //     attachments: [
  //       {
  //         filename: data.attachmentFilename,
  //         content: Buffer.from(data.attachmentBuffer, "base64"),
  //         contentType: data.attachmentMimeType,
  //       },
  //     ],
  //   });
  // }

  private async sendPoliceClearanceReminderEmail(
    data: PoliceClearanceReminderEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: `Reminder: Police Clearance Certificate Pending - ${data.position}`,
      html: policeClearanceReminderEmailTemplate(
        data.candidateName,
        data.position,
        data.daysRemaining,
      ),
    });
  }

  private async sendDocumentReminderEmail(data: DocumentReminderEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: `Reminder: Pending Documents Required - ${data.position}`,
      html: documentReminderEmailTemplate(
        data.candidateName,
        data.position,
        data.daysRemaining,
        data.missingDocuments,
      ),
    });
  }

  private async sendPassportCollectionEmail(data: PassportCollectionEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: `Passport Ready for Collection - ${data.companyName}`,
      html: passportCollectionTemplate(data.candidateName, data.companyName),
    });
  }

  private async sendOfferLetterIssuedEmail(data: OfferLetterIssuedEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Offer Letter Issued - Assigned for further handling",
      html: offerLetterIssuedTemplate(data.candidateName),
      attachments: [
        {
          filename: data.attachmentFilename,
          content: Buffer.from(data.attachmentBuffer, "base64"),
          contentType: data.attachmentMimeType
        }
      ],
    });
  }

  private async sendEmployeeInfoPendingProcessingEmail(
    data: EmployeeInfoPendingProcessingEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject:
        "Employee Information Submitted – Pending for further Processing",
      html: employeeInfoPendingProcessingTemplate(data.employeeName),
    });
  }

  private async sendVisaRenewalReminderEmail(
    data: VisaRenewalReminderEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: `Urgent Reminder: Visa Renewal Submission – ${data.weeksRemaining} Weeks Remaining`,
      html: visaRenewalReminderTemplate(data.employeeName, data.weeksRemaining),
    });
  }

  private async sendPassportValidityReminderEmail(
    data: PassportValidityReminderEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: `Reminder: Passport Validity – ${data.weeksRemaining} Weeks Remaining – ${data.employeeName}`,
      html: passportValidityReminderTemplate(
        data.employeeName,
        data.passportNumber,
        data.passportExpiryDate,
        data.requiredMonths,
        data.weeksRemaining,
      ),
    });
  }

  private async sendBalancePeriodRestampReminderEmail(
    data: BalancePeriodRestampReminderEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: `Urgent Reminder: Balance Period Restamping – ${data.timeRemaining} Remaining`,
      html: balancePeriodRestampReminderTemplate(
        data.employeeName,
        data.holderName,
        data.relation,
        data.rvExpiryDate,
        data.timeRemaining,
      ),
    });
  }

  private async sendResidenceVisaPassportReadyEmail(
    data: ResidenceVisaPassportReadyEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Residence Visa Processed – Passport Ready for Collection",
      html: residenceVisaPassportReadyTemplate(data.employeeName),
    });
  }

  private async sendResidenceEndorsementPendingEmail(
    data: ResidenceEndorsementPendingEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Application Submitted – Awaiting Residence Endorsement",
      html: residenceEndorsementPendingTemplate(data.employeeName),
    });
  }

  private async sendHealthCheckAssessmentUpdateEmail(
    data: HealthCheckAssessmentUpdateEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Health Check Assessment Update",
      html: healthCheckAssessmentUpdateTemplate(data.employeeName),
    });
  }

  private async sendHealthCheckAssessmentFailedEmail(
    data: HealthCheckAssessmentFailedEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Health Check Assessment Update",
      html: healthCheckAssessmentFailedTemplate(data.employeeName),
    });
  }

  private async sendHealthCheckScheduledEmail(
    data: HealthCheckScheduledEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Health Check Scheduled – Residence Visa Processing",
      html: healthCheckScheduledTemplate(data.employeeName, data.date),
    });
  }

  private async sendHealthCheckDateRequiredEmail(
    data: HealthCheckDateRequiredEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Health Check Assessment Date Required",
      html: healthCheckDateRequiredTemplate(data.employeeName),
    });
  }

  private async sendLandingVisaRejectedEmail(
    data: LandingVisaRejectedEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Landing Visa Rejected – Next Steps",
      html: landingVisaRejectedTemplate(data.employeeName),
    });
  }

  private async sendEmployeeArrivalDateRequiredEmail(
    data: EmployeeArrivalDateRequiredEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Employee Arrival Date Required",
      html: employeeArrivalDateRequiredTemplate(data.employeeName),
      cc: data.cc,
    });
  }

  private async sendLandingEndorsementApprovedEmail(
    data: LandingEndorsementApprovedEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Landing Endorsement Approved – Next Steps",
      html: landingEndorsementApprovedTemplate(
        data.employeeName,
        data.calmLink,
      ),
    });
  }

  private async sendPcecRecommendationReceivedEmail(
    data: PcecRecommendationReceivedEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject:
        "Port City Economic Commission Recommendation Received – Awaiting Landing Endorsement",
      html: pcecRecommendationReceivedTemplate(data.employeeName),
    });
  }

  private async sendVisaAdditionalInfoRequiredEmail(
    data: VisaAdditionalInfoRequiredEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Visa Team Review – Additional Information Required",
      html: visaAdditionalInfoRequiredTemplate(data.employeeName),
    });
  }

  private async sendVisaReviewCompletedEmail(
    data: VisaReviewCompletedEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject:
        "Visa Review Completed – Awaiting Port City Economic Commission Recommendation",
      html: visaReviewCompletedTemplate(data.employeeName),
    });
  }

  private async sendEmployeeVisaSubmissionEmail(
    data: EmployeeVisaSubmissionEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Employee Information Submitted – Pending Visa Processing",
      html: employeeVisaSubmissionTemplate(data.employeeName),
      cc: data.cc,
    });
  }

  private async sendPasswordResetEmail(data: PasswordResetEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Password Reset Request",
      html: passwordResetTemplate(data.userName, data.resetLink),
    });
  }

  private async sendWelcomeEmail(data: WelcomeEmailData) {
    // Implement your welcome email template
    await mailerService.sendMail({
      to: data.email,
      subject: "Welcome!",
      html: `<h1>Welcome ${data.userName}!</h1>`,
    });
  }

  private async sendVerificationEmail(data: VerificationEmailData) {
    // Implement your verification email template
    await mailerService.sendMail({
      to: data.email,
      subject: "Verify Your Email",
      html: `<h1>Hi ${data.userName}, please verify your email</h1>
       <a href="${data.verificationLink}">Verify Email</a>`,
    });
  }

  private async sendServiceLetterEmail(data: ServiceLetterEmailData) {
    const tpl = serviceLetterEmailTemplate(
      data.employeeName,
      data.companyName,
      data.hrContact,
    );
    await mailerService.sendMail({
      to: data.email,
      subject: tpl.subject,
      html: tpl.html,
      cc: data.cc,
      attachments: [
        {
          filename: data.attachmentFilename,
          content: Buffer.from(data.attachmentBuffer, "base64"),
          contentType: data.attachmentMimeType,
        },
      ],
    });
  }

  private async sendAllowanceLetterEmail(data: AllowanceLetterEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: "Your Allowance Letter is Ready",
      html: `<p>Dear ${data.employeeName},</p><p>Please find attached your Confirmation of Allowance Entitlement letter.</p>`,
      attachments: [
        {
          filename: data.attachmentFilename,
          content: Buffer.from(data.attachmentBuffer, "base64"),
          contentType: data.attachmentMimeType,
        },
      ],
    });
  }

  private async sendUnauthorizedAbsenceNoticeEmail(
    data: UnauthorizedAbsenceNoticeEmailData,
  ) {
    const tpl = unauthorizedAbsenceNoticeEmailTemplate(
      data.employeeName,
      data.stage,
      data.companyName,
      data.hrContact,
    );
    await mailerService.sendMail({
      to: data.email,
      subject: tpl.subject,
      html: tpl.html,
      cc: data.cc,
      attachments: [
        {
          filename: data.attachmentFilename,
          content: Buffer.from(data.attachmentBuffer, "base64"),
          contentType: data.attachmentMimeType,
        },
      ],
    });
  }

  private async sendPayrollConfirmationReminderEmail(
    data: PayrollConfirmationReminderEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: `Reminder: Please Acknowledge Your Payslip – ${data.month}/${data.year}`,
      html: payrollConfirmationReminderTemplate(
        data.employeeName,
        data.employeeNo,
        data.month,
        data.year,
      ),
    });
  }


  private async sendPayrollConfirmationEscalationEmail(
    data: PayrollConfirmationEscalationEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: `Escalation: Payslip Unacknowledged – ${data.employeeName} (${data.month}/${data.year})`,
      html: payrollConfirmationEscalationTemplate(
        data.recipientName,
        data.employeeName,
        data.employeeNo,
        data.month,
        data.year,
        data.daysPending,
      ),
    });
  }

  private async sendBillingReportApprovalEmail(
    data: BillingReportApprovalEmailData,
  ) {
    await mailerService.sendMail({
      to: data.email,
      subject: billingReportApprovalSubject(data),
      html: billingReportApprovalTemplate(data),
    });
  }

  private async sendReportDeliveryEmail(data: ReportDeliveryEmailData) {
    await sendReportDeliveryEmail(data);

    if (data.runId) {
      await reportDeliveryService.markRecipientDeliveryOutcome(
        data.runId,
        data.email,
        "SENT",
      );
    }
  }
  private async sendWordPressCredentialsEmail(data: WordPressCredentialsEmailData) {
    await mailerService.sendMail({
      to: data.email,
      subject: "CALM Learning Module Access Details",
      html: wordPressCredentialsTemplate(data.email, data.password, data.loginUrl),
    });
  }

  /** Keeps report run status accurate when a report email expires instead of sending. */
  private async sendInductionNotificationEmail(data: InductionNotificationEmailData) {
    await mailerService.sendMail({
      to: data.to,
      cc: data.cc,
      subject: data.subject,
      html: data.html,
    });
  }

  /** Keeps report run status accurate when a report email expires instead of sending. */
  private async markExpiredReportDelivery(job: Job<EmailJobData>) {
    if (job.name !== EmailJobType.REPORT_DELIVERY) return;
    const data = job.data as ReportDeliveryEmailData;
    if (!data.runId) return;

    await reportDeliveryService
      .markRecipientDeliveryOutcome(data.runId, data.email, "FAILED", "Expired in queue before sending")
      .catch((err) => logger.error("Failed to mark expired report delivery", err));
  }

  private async sendDailyArrivalLetterEmail(data: DailyArrivalLetterEmailData) {
    logger.info(
      `Processing Daily Arrival Letter email: letterId=${data.arrivalLetterId} to=${data.to.join(", ")} cc=${data.cc.join(", ")}`,
    );
    await mailerService.sendMail({
      to: data.to,
      cc: data.cc,
      subject: data.subject,
      html: data.html,
      text: data.text,
      attachments: [
        {
          filename: data.attachmentFilename,
          content: Buffer.from(data.attachmentBufferBase64, "base64"),
          contentType: "application/pdf",
        },
      ],
    });
  }

  private async sendArrivalConfirmationReminderEmail(
    data: ArrivalConfirmationReminderEmailData,
  ) {
    logger.info(
      `Processing Arrival Confirmation Reminder email: to=${data.to.join(", ")} overdue=${Boolean(data.isOverdue)}`,
    );
    await mailerService.sendMail({
      to: data.to,
      subject: data.subject,
      html: data.html,
      text: data.text,
    });
  }

  private setupEventListeners() {
    this.worker.on("completed", (job) => {
      logger.info(`Job ${job.id} completed successfully`);
    });

    this.worker.on("failed", (job, err) => {
      logger.error(`Job ${job?.id} failed with error: ${err.message}`);

      if (job?.name === EmailJobType.REVENUE_REPORT_EMAIL) {
        if (job.attemptsMade < (job.opts.attempts ?? 1)) return;
        void markRevenueReportEmailFailed((job.data as RevenueReportEmailData).runId, err.message);
        return;
      }

      if (job?.name !== EmailJobType.REPORT_DELIVERY) return;

      const data = job.data as ReportDeliveryEmailData;
      if (!data.runId) return;

      const maxAttempts = job.opts.attempts ?? 1;
      if (job.attemptsMade < maxAttempts) return;

      void reportDeliveryService
        .markRecipientDeliveryOutcome(
          data.runId,
          data.email,
          "FAILED",
          err.message,
        )
        .catch((updateErr) => {
          logger.error("Failed to update report delivery run status", updateErr);
        });
    });

    this.worker.on("error", (err) => {
      logger.error("Worker error", err);
    });

    this.worker.on("stalled", (jobId) => {
      logger.warn(`Job ${jobId} stalled`);
    });
  }

  async close() {
    await this.worker.close();
  }
}

// Create and export worker instance
export const emailWorker = new EmailWorker();

// Graceful shutdown
process.on("SIGTERM", async () => {
  logger.info("SIGTERM received, closing email worker...");
  await emailWorker.close();
  process.exit(0);
});

process.on("SIGINT", async () => {
  logger.info("SIGINT received, closing email worker...");
  await emailWorker.close();
  process.exit(0);
});
