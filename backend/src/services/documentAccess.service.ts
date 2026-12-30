import { Role } from "../config/roles";
import { DOCUMENT_TYPES } from "../config/documentTypes.config";
import {
  findOwnerByKeys,
  findSubject,
  isSupervisorOf,
} from "../repositories/documentOwner.repository";
import { DivisionsRepository } from "../modules/user/repositories/divisions.repository";
import { HrbpDataRepository } from "../modules/onboarding/repositories/hrbpData.repository";

/** Candidate and employee: own files only (plus supervisor view of PERFORMANCE_*). */
const SELF_ONLY = new Set<string>([Role.CANDIDATE, Role.EMPLOYEE]);
/** Scoped by the user's division assignments. */
const DIVISION = new Set<string>([
  Role.DIVISION_ER,
  Role.DIVISION_HEAD,
  Role.DIVISION_PAYROLL_APPROVER,
]);
/** Scoped by the user's HRBP / client-service sub-division assignments. */
const ASSIGNED = new Set<string>([
  Role.HRBP,
  Role.HRBP_HEAD,
  Role.CLIENT_SERVICE_HEAD,
  Role.CLIENT_SERVICE_TEAM,
]);

const PERFORMANCE_TYPES = new Set<string>(
  Object.entries(DOCUMENT_TYPES)
    .filter(([name]) => name.startsWith("PERFORMANCE"))
    .map(([, value]) => value as string),
);

export interface DocumentAccessUser {
  id: string;
  email: string;
  role: Role | string;
}

export interface OwnerDecision {
  allowed: boolean;
  /** Short machine-readable reason, safe to log (no keys, no personal data). */
  reason: string;
}

const allow = (reason: string): OwnerDecision => ({ allowed: true, reason });
const deny = (reason: string): OwnerDecision => ({ allowed: false, reason });

/**
 * Decide whether the user may open the file(s) identified by `keys`, after the
 * document TYPE check has already passed. Organisation-wide roles pass
 * unchanged; every other role is limited to its own record or scope.
 */
export async function canAccessOwner(
  user: DocumentAccessUser,
  keys: string[],
  docType: string,
): Promise<OwnerDecision> {
  if (user.role === Role.SUPER_ADMIN) return allow("super-admin");

  const owner = await findOwnerByKeys(keys);
  if (!owner) return deny("owner-not-found");

  if (owner.kind === "user" && owner.id === user.id) return allow("own-user-file");

  const subject = owner.kind === "shared" ? null : await findSubject(owner);
  const myEmail = (user.email || "").trim().toLowerCase();
  if (myEmail && subject?.emails.includes(myEmail)) return allow("own-record");

  const role = String(user.role);

  if (SELF_ONLY.has(role)) {
    if (
      role === Role.EMPLOYEE &&
      subject?.employeeRowId &&
      PERFORMANCE_TYPES.has(docType) &&
      (await isSupervisorOf(user.id, subject.employeeRowId))
    ) {
      return allow("supervisor-performance");
    }
    return deny("self-only");
  }

  if (!DIVISION.has(role) && !ASSIGNED.has(role)) {
    return allow("organisation-wide-role");
  }

  if (!subject?.divisionCode) return deny(owner.kind === "shared" ? "shared-file" : "no-division");

  const scope = DIVISION.has(role)
    ? await new DivisionsRepository().getDivisionAndSubDivisionCodesByUserId(user.id)
    : await new HrbpDataRepository().getDivisionAndSubDivisionCodesByUserId(user.id);

  const inScope = subject.subdivisionCode
    ? scope.lobCodes.includes(subject.subdivisionCode)
    : scope.productCodes.includes(subject.divisionCode);
  if (inScope) return allow("in-scope");

  // Internal transfer: both the sending and the receiving side may see the file.
  if (subject.transferSubdivisionCodes.some((c) => scope.lobCodes.includes(c))) {
    return allow("in-scope-transfer");
  }
  return deny("out-of-scope");
}
