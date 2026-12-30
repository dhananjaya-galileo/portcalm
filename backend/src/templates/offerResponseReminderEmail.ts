// templates/offerResponseReminderEmail.ts

import { ENV } from "../config/env";

export const offerResponseReminderEmailTemplate = (
  candidateName: string,
  offerLink: string,
): string => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Offer Letter Response Reminder</title>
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
        ul {
            padding-left: 20px;
        }
        li {
            margin-bottom: 6px;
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
        <p>Dear ${candidateName},</p>

        <p>
            This is a gentle reminder to review and respond to your offer letter issued through our PortCalm system.
        </p>

        <p>
            Kindly take a moment to complete your response at your earliest convenience using the link below:
        </p>

        <p>
            <a href="${offerLink}">Access Offer Letter</a>
        </p>

        <p><strong>Important Details:</strong></p>
        <ul>
            <li>Please review and confirm your offer</li>
            <li>You may Accept or Request Changes through the system</li>
            <li>Kindly respond within the stipulated timeframe to avoid automatic withdrawal of the offer</li>
        </ul>

        <p><strong>Response Deadline:</strong></p>
        <p>
            Please ensure your response is submitted within 3 working days from the date of offer issuance.
        </p>

        <p>If you have already responded, please disregard this message.</p>

        <p>For any assistance, feel free to contact the HR team.</p>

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
