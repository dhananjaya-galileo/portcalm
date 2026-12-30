// templates/visaRenewalReminder.ts

import { ENV } from "../config/env";

export const visaRenewalReminderTemplate = (
  employeeName: string,
  weeksRemaining: number,
): string => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Urgent Reminder: Visa Renewal Submission – ${weeksRemaining} Weeks Remaining</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 650px;
            margin: 0 auto;
            padding: 20px;
        }
        .content {
            padding: 10px 0;
        }
        .urgent-banner {
            background-color: #fff3cd;
            border-left: 4px solid #e6a817;
            padding: 10px 16px;
            margin-bottom: 16px;
            font-weight: bold;
            color: #856404;
        }
        a {
            color: #333;
        }
        .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #ddd;
        }
    </style>
</head>
<body>
    <div class="content">
        <div class="urgent-banner">
            ⚠️ Urgent Reminder: ${weeksRemaining} Weeks Remaining
        </div>

        <p>Dear Team,</p>

        <p>
            The residence visa renewal deadline for <strong>${employeeName}</strong> is approaching.
        </p>

        <p>
            A health check is required, which must be completed on or before the endorsement expires.
            Kindly provide a preferred date so we can schedule the health check at the earliest convenience.
        </p>

        <p>
            Please ensure that all necessary documents are submitted as soon as possible to avoid delays.
        </p>

        <p>
            Best Regards,<br>
            <strong>Port City BPO (Pvt) Ltd</strong><br>
            <a href="http://www.portcitybpo.lk">www.portcitybpo.lk</a>
        </p>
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
