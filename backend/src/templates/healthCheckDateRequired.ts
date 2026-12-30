// templates/healthCheckDateRequired.ts

import { ENV } from "../config/env";

export const healthCheckDateRequiredTemplate = (
  employeeName: string,
): string => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Health Check Assessment Date Required</title>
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
        <p>Dear Team,</p>

        <p>
            Please update the date to schedule the health assessment for <strong>${employeeName}</strong>
            in the system at the earliest. This information is crucial for scheduling the health check
            and processing the residence visa.
        </p>

        <p>
            Once the assessment is successfully passed, please submit the following documents for further processing:
        </p>

        <ul>
            <li>RV Application Form</li>
            <li>3 passport size physical photographs in white background</li>
            <li>Health Checkup Proof</li>
            <li>Passport</li>
            <li>Police Clearance</li>
        </ul>

        <p>
            We require you to open an account for salary remittance once the health check assessment
            has been completed. Please select the bank of your preference from the available options:
        </p>

        <ul>
            <li>
                <strong>Sampath Bank</strong> – A bank representative will visit your office premises
                to assist with the account opening process.
            </li>
            <li>
                <strong>Other Banks</strong> (e.g., Commercial Bank, HSBC Bank, NDB Bank, etc.) –
                You will need to handle the account opening process on your end.
            </li>
        </ul>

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
