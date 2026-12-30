import { S3Client } from "@aws-sdk/client-s3";
import { ENV } from "./env";

export const s3Client = new S3Client({
  region: ENV.AWS_REGION,
  credentials: {
    accessKeyId: ENV.AWS_ACCESS_KEY_ID,
    secretAccessKey: ENV.AWS_SECRET_ACCESS_KEY,
  },
  maxAttempts: 3,
  requestHandler: {
    requestTimeout: 30_000,   // 30 s per attempt
    connectionTimeout: 5_000, // 5 s to establish the TCP connection
  },
});
