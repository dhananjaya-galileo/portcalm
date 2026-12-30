// templates/passportCollection.ts
import { ENV } from "../config/env";

export function passportCollectionTemplate(
  candidateName: string,
  companyName: string,
): string {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
      <h2 style="color: #1a202c;">Passport Collection Notice</h2>
      <p>Dear ${candidateName},</p>
      <p>We are pleased to inform you that your residence visa process has been completed and your <strong>passport is now ready for collection</strong>.</p>
      <p>Please visit the HR department at your earliest convenience to collect your passport. Kindly bring a valid form of identification when you come to collect it.</p>
      <p>If you have any questions or need to arrange an alternative collection time, please contact the HR team.</p>
      <p style="margin-top: 24px;">Best regards,<br/><strong>${companyName} – HR Team</strong></p>
      <hr style="margin-top: 32px; border: none; border-top: 1px solid #e2e8f0;" />
      <p style="font-size: 12px; color: #a0aec0;">This is an automated email. Please do not reply directly to this message.</p>
      <div class="footer" style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd;">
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
    </div>
  `;
}
