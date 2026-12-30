import toast from "react-hot-toast";
import type { BulkApprovalResult } from "@/api/executives";

/**
 * Shows the outcome of a batched bulk approval as toasts.
 * `nameById` maps candidate id → display name so failures can name the candidate.
 */
export function showBulkApprovalSummary(
  result: BulkApprovalResult,
  nameById: Map<string, string>,
) {
  const { approved, skipped, failed, error } = result;

  if (approved.length > 0) {
    toast.success(`${approved.length} candidate(s) approved successfully`);
  }

  if (skipped.length > 0) {
    toast(`${skipped.length} candidate(s) were already approved and were skipped`, {
      icon: "⏭️",
    });
  }

  if (failed.length > 0) {
    const lines = failed
      .slice(0, 3)
      .map((f) => `${nameById.get(f.candidateId) ?? "Candidate"}: ${f.reason}`);
    if (failed.length > 3) lines.push(`…and ${failed.length - 3} more`);
    toast.error(`${failed.length} candidate(s) could not be approved\n${lines.join("\n")}`, {
      duration: 8000,
    });
  }

  if (error) {
    toast.error(error, { duration: 8000 });
  }

  if (!error && approved.length + skipped.length + failed.length === 0) {
    toast.error("No candidates were processed");
  }
}
