// templates/offerLetterEmail.ts

import { ENV } from "../config/env";

export const offerLetterEmailTemplate = (
    candidateName: string,
    _position: string,
    startDate: string,
): string => {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Offer Letter</title>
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
            <strong>Congratulations!!</strong><br>
            We are pleased to offer you employment at Port City BPO.<br>
            Please find attached the offer of employment with the relevant details. Kindly request your decision
            regarding the offer within three working days of receiving the offer letter.
        </p>

        <p>If you accept the offer letter, please sign the offer letter in a PDF format and revert to us.</p>

        <p>
            Should you accept this offer, we will be in contact with you to submit the below-mentioned documents
            by <strong>${startDate}</strong>.
        </p>

        <p><strong>Required Documents</strong></p>
        <ul>
            <li>Signed Offer Letter</li>
            <li>National Identity Card</li>
            <li>Birth Certificate</li>
            <li>Education Certificate: GCE O/L, GCE A/L certificates &amp; other educational certificates</li>
            <li>Police Report</li>
            <li>Gramasevaka Report</li>
        </ul>

        <p>
            If you are unable to provide the Police Report and Gramasevaka report, please share the rest of the documents.<br>
            You may share the Police Report and Gramasevaka report as and when you receive them.
        </p>

        <p>Please reach out to us if there are any clarifications / assistance required.</p>

        <p>We look forward to welcoming you as the newest member to the Port City BPO Family!</p>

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
