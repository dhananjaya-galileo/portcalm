import {
  syncWordPressUser,
  syncUserStatusToCALM,
  CalmSyncResult,
} from "./wordpress.service";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

const INACTIVE_STATUSES = new Set([
  "inactive",
  "resigned",
  "terminated",
  "discontinued",
]);

/**
 * Thin wrapper over wordpress.service. Courses, groups and role come from
 * syncWordPressUser (course matrix + subdivision group). Do not add course or
 * group lists here.
 *
 * Returns the sync result so the caller can email credentials when
 * result.isNewUser is true. Returns null after offboarding.
 */
export async function syncCandidate(candidate: any): Promise<CalmSyncResult | null> {
  const email = candidate?.email;
  if (!email) throw new Error("Email is required to sync a CALM user");

  const status = String(
    candidate.employment_status ?? candidate.employmentStatus ?? candidate.status ?? "",
  )
    .trim()
    .toLowerCase();

  if (INACTIVE_STATUSES.has(status)) {
    await syncUserStatusToCALM(email, "inactive");
    return null;
  }

  const result = await syncWordPressUser(candidate);
  if (result.errors.length > 0) {
    logger.warn("syncCandidate finished with problems", { errors: result.errors });
  }
  return result;
}