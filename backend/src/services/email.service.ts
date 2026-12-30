import { mailerService } from "./mailer.service";
import { ENV } from "../config/env";

export async function sendCredentials(
  email: string,
  username: string,
  password: string,
  loginUrl: string
) {
  await mailerService.sendMail({
    to: email,
    subject: "CALM Learning Module Access Details",
    html: `
      <div style="font-family: Arial, sans-serif; background-color: #f4f4f4; padding: 20px;">
        
        <div style="max-width: 600px; margin: auto; background: #ffffff; padding: 30px; border-radius: 8px;">
          
          <h2 style="color: #333;">Welcome to Our Platform</h2>
          
          <p style="color: #555;">Hello,</p>
          
          <p style="color: #555;">
            Your account has been successfully created. Please find your login credentials below:
          </p>

          <div style="background: #f9f9f9; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>Email:</strong> ${email}</p>
            <p style="margin: 5px 0;"><strong>Password:</strong> ${password}</p>
          </div>

          <p style="color: #555;">
            Click the button below to access your account:
          </p>

          <div style="text-align: center; margin: 25px 0;">
            <a href="${loginUrl}" 
               style="background-color: #007bff; color: #ffffff; padding: 12px 20px; 
                      text-decoration: none; border-radius: 5px; display: inline-block;">
              Login to Your Account
            </a>
          </div>

          <p style="color: #777; font-size: 14px;">
            For security reasons, please change your password after your first login.
          </p>

          <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;" />

          <!-- Footer Section -->
          <div class="footer" style="margin-top: 20px;">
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

          <p style="font-size: 12px; color: #999; margin-top: 20px;">
            © ${new Date().getFullYear()} Your Company. All rights reserved.
          </p>

        </div>
      </div>
    `,
  });
}