import { ENV } from "../config/env";

export const policeClearanceReminderEmailTemplate = (
  candidateName: string,
  position: string,
  daysRemaining: number,
): string => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Police Clearance Reminder</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
        }
        .header {
            background-color: #e65100;
            color: white;
            padding: 20px;
            text-align: center;
            border-radius: 5px 5px 0 0;
        }
        .content {
            background-color: #f9f9f9;
            padding: 30px;
            border: 1px solid #ddd;
            border-radius: 0 0 5px 5px;
        }
        .highlight {
            background-color: #fff3cd;
            padding: 15px;
            border-left: 4px solid #ffc107;
            margin: 20px 0;
        }
        .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #ddd;
            font-size: 12px;
            color: #666;
            text-align: center;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>Police Clearance Certificate Reminder</h1>
    </div>

    <div class="content">
        <h2>Dear ${candidateName},</h2>

        <p>We are writing to remind you that your <strong>Police Clearance Certificate</strong> is still pending for the position of <strong>${position}</strong>.</p>

        <div class="highlight">
            <p><strong>Important:</strong> You have <strong>${daysRemaining} day(s)</strong> remaining to upload your Police Clearance Certificate. Please upload it at your earliest convenience to avoid any delays in your onboarding process.</p>
        </div>

        <p><strong>Next Steps:</strong></p>
        <ol>
            <li>Obtain your Police Clearance Certificate (if you haven't already)</li>
            <li>Upload it through the portal as soon as possible</li>
        </ol>

        <p>If you have any questions or need assistance, please don't hesitate to reach out to our HR team.</p>

        <p>Best regards,<br>
        <strong>Human Resources Department</strong></p>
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
