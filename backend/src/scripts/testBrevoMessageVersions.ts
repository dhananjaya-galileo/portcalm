import "dotenv/config";
import { BrevoClient } from "@getbrevo/brevo";

/**
 * Standalone live test for the messageVersions change in BrevoMailerService — sends one
 * real API call with each given address as its own isolated version, so you can confirm
 * each recipient only sees their own address (not the others) in the email they receive.
 * Bypasses EMAIL_SIMULATE_LOCALLY on purpose: this script's only job is to hit the real API.
 *
 * Usage: npx ts-node src/scripts/testBrevoMessageVersions.ts you@example.com colleague@example.com
 */
async function main() {
  const recipients = process.argv.slice(2);
  if (recipients.length < 2) {
    console.error("Usage: ts-node src/scripts/testBrevoMessageVersions.ts <email1> <email2> [...more]");
    process.exit(1);
  }

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    console.error("❌ BREVO_API_KEY is missing from .env");
    process.exit(1);
  }

  const brevo = new BrevoClient({ apiKey, timeoutInSeconds: 30, maxRetries: 1 });

  console.log(`Sending to ${recipients.length} recipients via a single messageVersions call...`);
  console.log(recipients.map((r) => `  - ${r}`).join("\n"));

  const result = await brevo.transactionalEmails.sendTransacEmail({
    sender: {
      email: process.env.BREVO_SENDER_EMAIL!,
      name: process.env.BREVO_SENDER_NAME,
    },
    subject: "Sonar — messageVersions test",
    htmlContent:
      "<p>This is a test of Brevo's messageVersions batch send.</p>" +
      "<p>You should only see <strong>your own</strong> email address in the To: field — " +
      "not any other recipient's.</p>",
    messageVersions: recipients.map((email) => ({ to: [{ email }] })),
  });

  console.log("✅ Sent. Response:", JSON.stringify(result, null, 2));
  console.log("\nNow check each inbox's To: header to confirm no recipient sees another's address.");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Test send failed:", err);
  process.exit(1);
});
