import { ENV } from "../config/env";

export const serviceLetterEmailTemplate = (
  employeeName: string,
  companyName: string,
  hrContact: string
): { subject: string; html: string } => {
  return {
    subject: "Issuance of Service Letter",
    html: `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Issuance of Service Letter</title>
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
            border-left: 4px solid #0d9488;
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
            We are pleased to inform you that your <strong>Service Letter</strong> has been prepared as per your request. 
            Please find the attached document for your reference.
        </p>

        <p>
            This letter serves as an official confirmation of your tenure and details of your employment with 
            <strong>${companyName}</strong>.
        </p>

        <p>
            Should you have any questions or require further clarification, please feel free to reach out to the HR department at 
            <strong>${hrContact}</strong>.
        </p>

        <p>
            We wish you continued success in your professional journey.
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