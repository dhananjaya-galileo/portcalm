// templates/residenceVisaPassportReady.ts

import { ENV } from "../config/env";

export const residenceVisaPassportReadyTemplate = (
  employeeName: string,
): string => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Residence Visa Processed – Passport Ready for Collection</title>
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
        .details-block {
            margin: 16px 0;
            padding: 14px 18px;
            background-color: #f9f9f9;
            border-left: 3px solid #ccc;
        }
        .details-block p {
            margin: 6px 0;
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
        <p>Dear Team,</p>

        <p>
            The residence visa for <strong>${employeeName}</strong> has been successfully processed,
            and the passport is now ready for collection.
        </p>

        <div class="details-block">
            <p>
                📍 <strong>Collection Location:</strong><br>
                Port City BPO (Pvt) Ltd<br>
                7th Floor, Aitken Spence Tower 2,<br>
                No 315, Vauxhall Street Colombo 02, 00200 Sri Lanka.
            </p>
            <p>🕒 <strong>Timings:</strong> SLST 8.30 AM – 5.30 PM</p>
        </div>

        <p>Please ensure the passport is collected at the earliest convenience.</p>

        <p>Welcome to Port City BPO!</p>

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
