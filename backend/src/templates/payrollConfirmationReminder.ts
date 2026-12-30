import { ENV } from "../config/env";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const payrollConfirmationReminderTemplate = (
  employeeName: string,
  employeeNo: string,
  month: number,
  year: number,
): string => {
  const monthName = MONTH_NAMES[month - 1] ?? month;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Payslip Acknowledgement Reminder</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #1565c0; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
        .content { background-color: #f9f9f9; padding: 30px; border: 1px solid #ddd; border-radius: 0 0 5px 5px; }
        .highlight { background-color: #fff3cd; padding: 15px; border-left: 4px solid #ffc107; margin: 20px 0; border-radius: 0 4px 4px 0; }
        .action-box { background-color: #e3f2fd; padding: 15px; border-left: 4px solid #1565c0; margin: 20px 0; border-radius: 0 4px 4px 0; }
        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Payslip Acknowledgement Reminder</h1>
    </div>
    <div class="content">
        <h2>Dear ${employeeName},</h2>

        <p>This is a reminder that your payslip for <strong>${monthName} ${year}</strong> (Employee No: <strong>${employeeNo}</strong>) has been processed and your salary has been disbursed.</p>

        <div class="highlight">
            <strong>Action Required:</strong> Please log in to the employee portal and confirm receipt of your salary and payslip at your earliest convenience.
        </div>

        <div class="action-box">
            <p><strong>How to confirm:</strong></p>
            <ol>
                <li>Log in to the HR portal</li>
                <li>Navigate to <strong>My Payslips</strong></li>
                <li>Locate the <strong>${monthName} ${year}</strong> payslip</li>
                <li>Click <strong>Confirm</strong> to acknowledge receipt</li>
            </ol>
        </div>

        <p>If you have not received your salary or notice any discrepancies, please raise a payroll exception through the portal or contact your HRBP immediately.</p>

        <p>Best regards,<br><strong>Payroll Department</strong></p>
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
