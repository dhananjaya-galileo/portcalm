import { PutObjectCommand, PutBucketPolicyCommand } from "@aws-sdk/client-s3";
import { readFileSync } from "fs";
import path from "path";
import "dotenv/config";
import { s3Client } from "../config/s3.config";

const BUCKET = process.env.AWS_BUCKET_NAME!;
const REGION = process.env.AWS_REGION!;
const KEY = "sonar/assets/PortCityBpo.png";

async function uploadLogo() {
  // Step 1: Add bucket policy to allow public read for sonar/assets/*
  const policy = {
    Version: "2012-10-17",
    Statement: [
      {
        Sid: "PublicReadForAssets",
        Effect: "Allow",
        Principal: "*",
        Action: "s3:GetObject",
        Resource: `arn:aws:s3:::${BUCKET}/sonar/assets/*`,
      },
    ],
  };

  const policyCommand = new PutBucketPolicyCommand({
    Bucket: BUCKET,
    Policy: JSON.stringify(policy),
  });

  await s3Client.send(policyCommand);
  console.log("✅ Bucket policy applied for sonar/assets/*");

  // Step 2: Upload the logo file
  const filePath = path.join(__dirname, "../../public/PortCityBpo.png");
  const body = readFileSync(filePath);

  const uploadCommand = new PutObjectCommand({
    Bucket: BUCKET,
    Key: KEY,
    Body: body,
    ContentType: "image/png",
    ContentDisposition: "inline",
  });

  await s3Client.send(uploadCommand);

  const url = `https://${BUCKET}.s3.${REGION}.amazonaws.com/${KEY}`;
  console.log("✅ Logo uploaded successfully!");
  console.log("🔗 Public URL:", url);
}

uploadLogo().catch((err) => {
  console.error("❌ Failed:", err.message);
  // process.exit(1);
});
