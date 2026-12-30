import { ENV } from "../config/env";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const payrollConfirmationEscalationTemplate = (
  recipientName: string,
  employeeName: string,
  employeeNo: string,
  month: number,
  year: number,
  daysPending: number,
): string => {
  const monthName = MONTH_NAMES[month - 1] ?? month;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Escalation: Payslip Not Acknowledged</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #b71c1c; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
        .content { background-color: #f9f9f9; padding: 30px; border: 1px solid #ddd; border-radius: 0 0 5px 5px; }
        .alert-box { background-color: #ffebee; padding: 15px; border-left: 4px solid #b71c1c; margin: 20px 0; border-radius: 0 4px 4px 0; }
        .detail-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        .detail-table td { padding: 8px 12px; border-bottom: 1px solid #e0e0e0; }
        .detail-table td:first-child { font-weight: bold; color: #555; width: 40%; }
        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Escalation: Payslip Not Acknowledged</h1>
    </div>
    <div class="content">
        <h2>Dear ${recipientName},</h2>

        <p>This is an escalation alert. The following employee has <strong>not acknowledged</strong> their payslip for <strong>${monthName} ${year}</strong> despite reminders sent over the past <strong>${daysPending} day(s)</strong>.</p>

        <div class="alert-box">
            <strong>Immediate attention required.</strong> Please follow up with the employee or raise a payroll exception if salary was not received.
        </div>

        <table class="detail-table">
            <tr><td>Employee Name</td><td>${employeeName}</td></tr>
            <tr><td>Employee No</td><td>${employeeNo}</td></tr>
            <tr><td>Payroll Period</td><td>${monthName} ${year}</td></tr>
            <tr><td>Days Pending</td><td>${daysPending} day(s)</td></tr>
        </table>

        <p><strong>Next Steps:</strong></p>
        <ul>
            <li>Contact the employee directly to verify salary receipt</li>
            <li>If there is a discrepancy, raise a Payroll Exception in the HR portal</li>
            <li>If the employee is unresponsive, escalate to the relevant department head</li>
        </ul>

        <p>Best regards,<br><strong>Payroll Department (Automated Alert)</strong></p>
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
