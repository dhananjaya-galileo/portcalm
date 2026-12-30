import { ENV } from "../config/env";

/**
 * REVIEW   — next approver is a reviewer (e.g. Payroll Head after the Analyst submits)
 * DIVISION — next approver is the Division Head
 * FINAL    — next approver holds the last step (General Manager)
 * APPROVED — the report is fully approved (sent to Finance + earlier approvers)
 * REJECTED — an approver rejected the report (sent to the first step, plus Visa Team Head for LEP/RVP)
 * VERSION_APPROVAL_REQUIRED — a new version dropped employees and was sent for higher approval (the exclusion request)
 * VERSION_APPROVED / VERSION_REJECTED — the higher authority's decision (sent to the first step)
 * NEW_VERSION — a regenerated version reached the Division Head's step
 */
export type BillingReportEmailStage =
  | "REVIEW"
  | "DIVISION"
  | "FINAL"
  | "APPROVED"
  | "REJECTED"
  | "VERSION_APPROVAL_REQUIRED"
  | "VERSION_APPROVED"
  | "VERSION_REJECTED"
  | "NEW_VERSION";

export interface BillingReportApprovalTemplateData {
  stage: BillingReportEmailStage;
  recipientName: string;
  reportType: string;
  monthYear: string;
  version: string;
  actorName: string;
  actedAt: string;
  /** REVIEW only: the actor generated/submitted the report (first step) rather than reviewing it */
  isSubmission?: boolean;
  /** REJECTED only: the flow step the report was rejected at */
  stageLabel?: string;
  /** REJECTED / VERSION_*: the reason given. NEW_VERSION: the earlier rejection reason */
  reason?: string;
  /** REJECTED only: the version a regenerated report becomes */
  nextVersion?: string;
  /** VERSION_*: people in the previous version but not this one, as "Name (EMP No)" */
  missingEmployees?: string[];
  /** VERSION_*: the same people, names only, for the subject */
  employeeNames?: string[];
  /** NEW_VERSION only */
  rejectedOn?: string;
  amendedFields?: string[];
  exclusions?: string[];
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const billingReportApprovalSubject = (d: BillingReportApprovalTemplateData): string => {
  const report = `${d.reportType} billing report ${d.monthYear} ${d.version}`;
  const names = (d.employeeNames ?? []).join(", ");
  switch (d.stage) {
    case "REVIEW":
      return `[Action required] ${report} awaiting your review`;
    case "DIVISION":
      return `[Action required] ${report} awaiting Division approval`;
    case "FINAL":
      return `[Action required] ${report} awaiting final approval`;
    case "APPROVED":
      return `${report} approved`;
    case "REJECTED":
      return `${report} rejected`;
    case "VERSION_APPROVAL_REQUIRED":
      return `[Action required] Billing exclusion request for ${names}, ${d.reportType} ${d.monthYear}`;
    case "VERSION_APPROVED":
      return `Billing exclusion request for ${names} approved`;
    case "VERSION_REJECTED":
      return `Billing exclusion request for ${names} rejected`;
    case "NEW_VERSION":
      return `[Action required] ${report} awaiting your approval`;
  }
};

export const billingReportApprovalTemplate = (d: BillingReportApprovalTemplateData): string => {
  const reportType = escapeHtml(d.reportType);
  const monthYear = escapeHtml(d.monthYear);
  const version = escapeHtml(d.version);
  const actor = escapeHtml(d.actorName);
  const actedAt = escapeHtml(d.actedAt);
  const employees = escapeHtml((d.missingEmployees ?? []).join(", "));
  const intro = `The <strong>${reportType}</strong> billing report for <strong>${monthYear}</strong> (${version})`;

  let body: string;
  switch (d.stage) {
    case "REVIEW":
      body = `
        <p>${intro} was ${d.isSubmission ? "generated and submitted" : "reviewed and approved"} by <strong>${actor}</strong> on ${actedAt}.</p>
        <p>Please log in to PortCALM to review the report and approve or reject it. If you reject it, a reason is required.</p>`;
      break;
    case "DIVISION":
      body = `
        <p>${intro} was reviewed and approved by <strong>${actor}</strong> on ${actedAt}.</p>
        <p>Please log in to PortCALM to approve or reject the report for your division. If you reject it, a reason is required.</p>`;
      break;
    case "FINAL":
      body = `
        <p>${intro} was approved by <strong>${actor}</strong> on ${actedAt}.</p>
        <p>Please log in to PortCALM to give final approval or to reject the report. If you reject it, a reason is required.</p>`;
      break;
    case "APPROVED":
      body = `
        <p>${intro} received final approval from <strong>${actor}</strong> on ${actedAt}.</p>
        <p>The report and supporting documents are now available for Finance processing.</p>`;
      break;
    case "REJECTED":
      body = `
        <p>${intro} was rejected by <strong>${actor}</strong> at the <strong>${escapeHtml(d.stageLabel ?? "")}</strong> stage on ${actedAt}.</p>
        <p><strong>Reason:</strong> ${escapeHtml(d.reason ?? "")}</p>
        <p>Please confirm the issue, amend the required fields in the source data, and regenerate the report as ${escapeHtml(d.nextVersion ?? "")}. You can also request the exclusion of an employee from the billing, if needed.</p>`;
      break;
    case "VERSION_APPROVAL_REQUIRED":
      body = `
        <p><strong>${actor}</strong> has requested that <strong>${employees}</strong> be excluded from the <strong>${reportType}</strong> billing report for <strong>${monthYear}</strong>.</p>
        <p><strong>Reason:</strong> ${escapeHtml(d.reason ?? "")}</p>
        <p>Please log in to PortCALM to approve or reject the request. The employee stays in the billing until the request is approved.</p>`;
      break;
    case "VERSION_APPROVED":
      body = `
        <p>Your request to exclude <strong>${employees}</strong> from the <strong>${reportType}</strong> billing report for <strong>${monthYear}</strong> was approved by <strong>${actor}</strong> on ${actedAt}.</p>
        <p>The employee will be left out of the regenerated version.</p>`;
      break;
    case "VERSION_REJECTED":
      body = `
        <p>Your request to exclude <strong>${employees}</strong> from the <strong>${reportType}</strong> billing report for <strong>${monthYear}</strong> was rejected by <strong>${actor}</strong> on ${actedAt}.</p>
        <p>The employee stays in the billing. <strong>Reason:</strong> ${escapeHtml(d.reason ?? "")}</p>`;
      break;
    case "NEW_VERSION":
      body = `
        <p>The <strong>${reportType}</strong> billing report for <strong>${monthYear}</strong> was regenerated as <strong>${version}</strong> after it was rejected on ${escapeHtml(d.rejectedOn ?? "")}.</p>
        <p><strong>Amended fields:</strong> ${escapeHtml(d.amendedFields?.length ? d.amendedFields.join(", ") : "None")}</p>
        <p><strong>Exclusions:</strong> ${escapeHtml(d.exclusions?.length ? d.exclusions.join(", ") : "None")}</p>
        <p><strong>Earlier rejection reason:</strong> ${escapeHtml(d.reason ?? "")}</p>
        <p>Please log in to PortCALM to compare it with the earlier version and approve or reject it. If you reject it, a reason is required.</p>`;
      break;
  }

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(billingReportApprovalSubject(d))}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .content { background-color: #f9f9f9; padding: 30px; border: 1px solid #ddd; border-radius: 5px; }
        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; }
    </style>
</head>
<body>
    <div class="content">
        <p>Dear ${escapeHtml(d.recipientName)},</p>
        ${body}
        <p>Thank you.</p>
    </div>
    <div class="footer">
        <table cellpadding="0" cellspacing="0" border="0">
            <tr>
                <td style="padding-right: 20px; vertical-align: middle;">
                    <img src="${ENV.LOGO_URL}" alt="Port City BPO" width="130" style="display: block;" />
                </td>
                <td style="vertical-align: middle; font-size: 13px; color: #555; line-height: 1.5;">
                    <strong>Office: Port City BPO (Pvt) Ltd</strong><br>
                    2nd Floor, Aitken Spence Tower 2, No 315,<br>
                    Vauxhall Street Colombo 02, 00200 Sri Lanka.
                </td>
            </tr>
        </table>
    </div>
</body>
</html>
  `;
};
