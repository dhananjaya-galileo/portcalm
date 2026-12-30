import { SESv2Client } from "@aws-sdk/client-sesv2";
import { ENV } from "./env";

// Used only for ops alerts, so they still go out when Brevo is down.
export const sesClient = new SESv2Client({
  region: ENV.AWS_REGION,
  credentials: {
    accessKeyId: ENV.AWS_ACCESS_KEY_ID,
    secretAccessKey: ENV.AWS_SECRET_ACCESS_KEY,
  },
  maxAttempts: 3,
});
