// templates/passwordReset.ts

import { ENV } from "../config/env";

export const passwordResetTemplate = (userName: string, resetLink: string) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Password Reset</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      background-color: #f4f4f7;
      margin: 0;
      padding: 0;
    }
    .container {
      width: 100%;
      max-width: 600px;
      margin: 40px auto;
      background-color: #ffffff;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 4px 10px rgba(0,0,0,0.1);
    }
    h1 {
      color: #333333;
      font-size: 24px;
    }
    p {
      color: #555555;
      font-size: 16px;
      line-height: 1.5;
    }
    a.button {
      display: inline-block;
      padding: 12px 24px;
      margin-top: 20px;
      background-color: #2A9D8F;
      color: #ffffff;
      text-decoration: none;
      border-radius: 5px;
      font-weight: bold;
    }
    a.button:hover {
      background-color: #21867a;
    }
    .footer {
      margin-top: 30px;
      font-size: 12px;
      color: #888888;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Password Reset Request</h1>
    <p>Hi ${userName || "there"},</p>
    <p>We received a request to reset your password. Click the button below to reset it:</p>
    <a href="${resetLink}" class="button">Reset Password</a>
    <p>If you did not request a password reset, you can safely ignore this email.</p>
    <div class="footer">
      <p>&copy; ${new Date().getFullYear()} Your Company. All rights reserved.</p>
    </div>
  </div>

  <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; max-width: 600px; margin-left: auto; margin-right: auto;">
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
