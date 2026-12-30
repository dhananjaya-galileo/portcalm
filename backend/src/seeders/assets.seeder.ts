import {
  PutObjectCommand,
  PutBucketPolicyCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { readFileSync } from "fs";
import path from "path";
import { s3Client } from "../config/s3.config";
import { ENV } from "../config/env";
import { BaseSeeder } from "./BaseSeeders";

const LOGO_KEY = "sonar/assets/PortCityBpo.png";

export class AssetsSeeder implements BaseSeeder {
  name = "AssetsSeeder";
  order = 0;

  async run(): Promise<void> {
    const bucket = ENV.AWS_BUCKET_NAME;
    const region = ENV.AWS_REGION;

    if (!bucket || !region) {
      console.warn(
        "⚠️ AssetsSeeder skipped because AWS_BUCKET_NAME or AWS_REGION is not configured.",
      );
      return;
    }

    // Skip if already uploaded
    let exists = false;
    try {
      exists = await this.logoExistsInS3(bucket);
    } catch (err: any) {
      console.warn(
        "⚠️ AssetsSeeder could not check existing logo in S3. Skipping asset upload.",
        err?.message || err,
      );
      return;
    }

    if (exists) {
      console.log("  ℹ️  Logo already in S3, skipping upload.");
      return;
    }

    try {
      // Ensure sonar/assets/* is publicly readable
      await this.applyBucketPolicy(bucket);

      // Upload the logo
      const filePath = path.join(__dirname, "../../public/PortCityBpo.png");
      const body = readFileSync(filePath);

      await s3Client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: LOGO_KEY,
          Body: body,
          ContentType: "image/png",
          ContentDisposition: "inline",
        }),
      );

      const url = `https://${bucket}.s3.${region}.amazonaws.com/${LOGO_KEY}`;
      console.log(`  ✅ Logo uploaded to S3: ${url}`);
    } catch (err: any) {
      console.warn(
        "⚠️ AssetsSeeder failed to upload logo to S3. This is non-fatal.",
        err?.message || err,
      );
    }
  }

  private async logoExistsInS3(bucket: string): Promise<boolean> {
    try {
      await s3Client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: LOGO_KEY }),
      );
      return true;
    } catch {
      return false;
    }
  }

  private async applyBucketPolicy(bucket: string): Promise<void> {
    const policy = {
      Version: "2012-10-17",
      Statement: [
        {
          Sid: "PublicReadForAssets",
          Effect: "Allow",
          Principal: "*",
          Action: "s3:GetObject",
          Resource: `arn:aws:s3:::${bucket}/sonar/assets/*`,
        },
      ],
    };

    await s3Client.send(
      new PutBucketPolicyCommand({
        Bucket: bucket,
        Policy: JSON.stringify(policy),
      }),
    );
  }
}
