// templates/landingEndorsementApproved.ts

import { ENV } from "../config/env";

export const landingEndorsementApprovedTemplate = (
  employeeName: string,
  calmLink: string,
): string => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Landing Endorsement Approved – Next Steps</title>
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
        <p>Dear ${employeeName},</p>

        <p>
            We are pleased to inform you that the landing endorsement has been issued.
            Please note that it must be <strong>validated within 30 days</strong> from the date of issuance.
        </p>

        <p>
            You are required to undergo a <strong>health check upon arrival</strong>, which must be completed
            on or before the endorsement expires. Kindly provide your preferred date so we can schedule
            the health check at your earliest convenience.
        </p>

        <p>
            We also request you to complete our pre-assessment, which will provide you with an overview
            of Port City BPO and the country.
        </p>

        <p>
            <strong>Link:</strong> <a href="${calmLink}">CALM – Compliance And Learning Management</a>
        </p>

        <p>
            The employment contract and the landing endorsement are available in the system to download.
            To proceed, please ensure that your <strong>arrival date is updated</strong> in our system.
        </p>

        <p>Should you have any questions, feel free to reach out.</p>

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
