import { mailerService } from "../../../services/mailer.service";
import { reportDeliveryEmailTemplate } from "../../../templates/reportDeliveryEmail";
import { ReportDeliveryEmailData } from "../../../services/queues/emailQueue.service";

export async function sendReportDeliveryEmail(
  data: ReportDeliveryEmailData,
): Promise<void> {
  await mailerService.sendMail({
    to: data.email,
    subject: `Scheduled Report: ${data.scheduleName}`,
    html: reportDeliveryEmailTemplate(data.scheduleName, data.reportNames),
    attachments: [
      {
        filename: data.attachmentFilename,
        content: Buffer.from(data.attachmentBuffer, "base64"),
        contentType: data.attachmentMimeType,
      },
    ],
  });
}
