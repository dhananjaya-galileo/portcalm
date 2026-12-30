import { ENV } from "../config/env";

export const unauthorizedAbsenceNoticeEmailTemplate = (
  employeeName: string,
  stage: string,
  companyName: string,
  hrContact: string,
): { subject: string; html: string } => {
  return {
    subject: `${stage}: Unauthorized Absence`,
    html: `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${stage}</title>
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
        .info-section {
            background-color: #f8f9fa;
            border-left: 4px solid #b91c1c;
            padding: 15px;
            margin: 20px 0;
        }
        a {
            color: #333;
            text-decoration: none;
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
            This is to formally notify you regarding your continued unauthorized absence from duty.
            Please find the attached <strong>${stage}</strong> for your reference and immediate action.
        </p>

        <div class="info-section">
            <p>
                You are required to report to work or contact your Division immediately.
                Failure to respond may result in further disciplinary action, including termination
                of employment, as detailed in the attached letter.
            </p>
        </div>

        <p>
            Should you have any questions, please contact the HR department at
            <strong>${hrContact}</strong>.
        </p>

        <p>
            Regards,<br>
            <strong>Human Resources Department</strong><br>
            <strong>${companyName}</strong>
        </p>
    </div>

    <div class="footer">
        <table cellpadding="0" cellspacing="0" border="0">
            <tr>
                <td style="padding-right: 20px; vertical-align: middle;">
                    <img src="${ENV.LOGO_URL}" alt="${companyName}" width="130" style="display: block;" />
                </td>
                <td style="vertical-align: middle; font-size: 13px; color: #555; line-height: 1.5;">
                    <strong>Office: ${companyName}</strong>
                </td>
            </tr>
        </table>
    </div>
</body>
</html>
    `,
  };
};
