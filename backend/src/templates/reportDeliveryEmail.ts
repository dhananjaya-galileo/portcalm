import { ENV } from "../config/env";

export const reportDeliveryEmailTemplate = (
  scheduleName: string,
  reportNames: string,
): string => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Scheduled Report Delivery</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #1565c0; color: white; padding: 20px; text-align: center; border-radius: 5px 5px 0 0; }
        .content { background-color: #f9f9f9; padding: 30px; border: 1px solid #ddd; border-radius: 0 0 5px 5px; }
        .info-box { background-color: #e3f2fd; padding: 15px; border-left: 4px solid #1565c0; margin: 20px 0; border-radius: 0 4px 4px 0; }
        .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; font-size: 12px; color: #666; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Scheduled Report</h1>
    </div>
    <div class="content">
        <p>Hello,</p>
        <p>Your scheduled report <strong>${scheduleName}</strong> has been generated and is attached to this email.</p>
        <div class="info-box">
            <p><strong>Reports included:</strong> ${reportNames}</p>
            <p><strong>Generated at:</strong> ${new Date().toLocaleString()}</p>
        </div>
        <p>Please find the Excel attachment containing the report data.</p>
        <p>Best regards,<br><strong>Sonar Admin Reports</strong></p>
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
