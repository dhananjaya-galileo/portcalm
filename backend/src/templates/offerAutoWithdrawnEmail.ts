// templates/offerAutoWithdrawnEmail.ts

import { ENV } from "../config/env";

export const offerAutoWithdrawnEmailTemplate = (candidateName: string): string => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Offer Letter Status – Withdrawal Due to No Response</title>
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
        <p>Dear ${candidateName},</p>

        <p>We hope this message finds you well.</p>

        <p>
            We would like to inform you that we did not receive a response to our previous communications regarding
            your offer letter within the stipulated timeframe.
        </p>

        <p>
            As per the recruitment process timeline, and in the absence of confirmation or communication from your
            end after 3 working days, we will proceed to withdraw your application from the current hiring process.
        </p>

        <p>
            Should you still be interested in future opportunities with us, we encourage you to apply again when
            suitable roles are available.
        </p>

        <p>We appreciate your interest in our organization and wish you all the best in your career journey.</p>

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
