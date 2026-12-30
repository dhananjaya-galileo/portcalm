import "dotenv/config";
import { mailSuppressionService } from "../modules/mailResilience/services/mailSuppression.service";

async function main() {
  console.log("Starting Brevo suppression backfill...");
  const result = await mailSuppressionService.backfillFromBrevo();
  console.log(
    `✅ Backfill complete: ${result.pagesProcessed} pages, ${result.upserted} rows upserted`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Backfill failed:", err.message);
  process.exit(1);
});
