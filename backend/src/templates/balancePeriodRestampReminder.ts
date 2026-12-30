// templates/balancePeriodRestampReminder.ts

import { ENV } from "../config/env";

export const balancePeriodRestampReminderTemplate = (
  employeeName: string,
  holderName: string,
  relation: string,
  rvExpiryDate: string,
  timeRemaining: string,
): string => {
  const isSelf = relation === "SELF";
  const holder = isSelf
    ? `<strong>${employeeName}</strong>`
    : `<strong>${holderName}</strong> (${relation.toLowerCase()} of <strong>${employeeName}</strong>)`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Urgent Reminder: Balance Period Restamping – ${timeRemaining} Remaining</title>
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
            ⚠️ Urgent Reminder: ${timeRemaining} Remaining
        </div>

        <p>Dear Team,</p>

        <p>
            The balance period restamping deadline for ${holder} is approaching.
        </p>

        <p>
            The current residence visa was issued for the initial 6-month period and expires on
            <strong>${rvExpiryDate}</strong>. Once the SIS clearance has been received, kindly hand over
            the passport to the Visa Team so the balance period can be restamped before this date.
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
