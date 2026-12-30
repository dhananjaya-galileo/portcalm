import axios, { AxiosError } from "axios";
import { randomInt } from "crypto";
import { ENV } from "../config/env";
import { Logger } from "../utils/logger";
import { formatAddress } from "../utils/address.util";
import { prisma } from "../lib/prisma";

const logger = Logger.getInstance();

/* -------------------------------------------------------------------------- */
/*                                   CONFIG                                   */
/* -------------------------------------------------------------------------- */

// Normalised base URL: trimmed, no trailing slash. There is deliberately NO
// fallback to a hardcoded site: silently falling back to the test site would
// create real users on the wrong WordPress instance.
const WP_URL = (ENV.WP_URL || "").trim().replace(/\/+$/, "");

// Parent LearnDash group under which subdivision groups are created.
const WP_GROUP_PARENT_ID = (() => {
  const n = Number(process.env.WP_GROUP_PARENT_ID ?? 3609);
  return Number.isFinite(n) && n > 0 ? n : 3609;
})();

// JWT tokens are cached to avoid a login on every call.
const TOKEN_TTL_MS = 30 * 60 * 1000;

// Cache of company names, used to skip company-level groups.
const COMPANY_NAMES_TTL_MS = 5 * 60 * 1000;

// Hard timeout for every WordPress request.
const WP_TIMEOUT_MS = 15000;

if (!WP_URL) {
  logger.error("[WP config] WP_URL is not set. WordPress sync is disabled until it is configured.");
} else {
  let pathname = "/";
  try {
    pathname = new URL(WP_URL).pathname;
  } catch {
    logger.error(`[WP config] WP_URL is not a valid URL: ${WP_URL}`);
  }
  if (pathname !== "/") {
    logger.warn(
      `[WP config] WP_URL contains a path (${pathname}). The JWT route is requested as WP_URL + /wp-json/jwt-auth/v1/token. Remove the path unless you really need it.`,
    );
  }
  logger.info("[WP config]", { baseURL: WP_URL, username: ENV.WP_USERNAME });
}

const wpClient = axios.create({
  baseURL: WP_URL,
  timeout: WP_TIMEOUT_MS,
  headers: {
    "User-Agent": "CALM-Backend/1.0",
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
});

function authHeader(token: string) {
  if (!token) {
    throw new Error("authHeader() called with an empty token");
  }
  const bearer = `Bearer ${token}`;
  return {
    Authorization: bearer,
    "X-Authorization": bearer,
    "X-HTTP-Authorization": bearer,
  };
}

/* -------------------------------------------------------------------------- */
/*                                   TYPES                                    */
/* -------------------------------------------------------------------------- */

export type GroupResult = "joined" | "skipped" | "failed" | "none";

export type CalmSyncResult = {
  user: any;
  isNewUser: boolean;
  steps: {
    group: GroupResult;
    courses: "ok" | "failed" | "none";
  };
  errors: string[];
};

/* -------------------------------------------------------------------------- */
/*                               VALUE HELPERS                                */
/* -------------------------------------------------------------------------- */

function pickFirstValue(candidate: any, keys: string[]) {
  for (const key of keys) {
    const value = candidate?.[key];
    if (value === undefined || value === null) continue;

    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
      continue;
    }

    if (value instanceof Date) {
      return value.toISOString().split("T")[0];
    }

    if (Array.isArray(value)) {
      const first = value.find((item) => item !== undefined && item !== null && item !== "");
      if (first !== undefined) return first;
      continue;
    }

    return String(value);
  }

  return "";
}

// SECURITY: only these two roles may ever be written to WordPress by this
// service. Privileged roles (administrator, editor, ...) can never be set
// from a payload.
const ALLOWED_WP_ROLES = new Set(["subscriber", "group_leader"]);

// Existing WP users with any of these roles are never modified by the sync.
const PROTECTED_WP_ROLES = new Set(["administrator", "editor", "author", "shop_manager"]);

function assertNotPrivilegedUser(user: any) {
  const roles: string[] = Array.isArray(user?.roles) ? user.roles : [];
  if (roles.some((r) => PROTECTED_WP_ROLES.has(String(r).toLowerCase()))) {
    throw new Error(
      `Refusing to modify WP user ${user?.id}: it has a privileged role (${roles.join(", ")})`,
    );
  }
}

// PortCALM's "division" field maps to CALM's "company" field. `company`/
// `companyName` are kept first as an explicit override.
const COMPANY_FIELD_PRIORITY = ["company", "companyName", "divisionCode", "division", "divisionName"];

function isPurelyNumeric(value: string): boolean {
  return /^\d+$/.test(value.trim());
}

// PortCALM's Division/Subdivision dropdowns store their value as
// "<code> — <name>" (an em/en dash separates the two).
const CODE_NAME_SEPARATOR = /\s*[—–]\s*/;

export function splitCodeAndName(raw: string): { code: string; name: string } {
  if (!raw) return { code: "", name: "" };
  const parts = raw.split(CODE_NAME_SEPARATOR);
  if (parts.length >= 2) {
    return { code: parts[0].trim(), name: parts.slice(1).join(" — ").trim() };
  }

  // Fallback: hyphen separator. Only split if the resulting name is not purely
  // numeric (e.g. "555A-mk(A)" -> code "555A", name "mk(A)").
  const hyphenParts = raw.split("-");
  if (hyphenParts.length >= 2) {
    const code = hyphenParts[0].trim();
    const name = hyphenParts.slice(1).join("-").trim();
    if (name && !isPurelyNumeric(name)) {
      return { code, name };
    }
  }

  return { code: raw.trim(), name: "" };
}

export function extractDisplayName(raw: string): string {
  if (!raw) return raw;
  const { code, name } = splitCodeAndName(raw);
  return name || code;
}

// Single source of truth for how a PortCALM "subdivision" is resolved.
//   PortCALM subdivision -> CALM "division" meta field + LearnDash group
//   PortCALM division    -> CALM "company" meta field
export async function resolveSubdivisionValue(candidate: any): Promise<string> {
  if (!candidate || typeof candidate !== "object") return "";

  // 1. Try to get subdivisionCode from candidate
  let subdivisionCode = candidate.subdivisionCode;
  if (!subdivisionCode) {
    for (const key of Object.keys(candidate)) {
      if (!/subdivision/i.test(key.replace(/_/g, ""))) continue;
      const raw = candidate[key];
      if (raw !== undefined && raw !== null) {
        const rawValue = typeof raw === "string" ? raw.trim() : String(raw);
        const { code } = splitCodeAndName(rawValue);
        if (code) {
          subdivisionCode = code;
          break;
        }
      }
    }
  }

  // 2. Look up the display name in the database
  if (subdivisionCode) {
    try {
      const sub = await prisma.subDivisions.findUnique({
        where: { lobCode: String(subdivisionCode) },
      });
      if (sub?.lobName) {
        return sub.lobName;
      }
    } catch (err: any) {
      logger.error("Error looking up subdivision in database:", { message: err?.message || String(err) });
    }
  }

  // 3. Fallback to scanning the payload
  const found: Array<{ key: string; value: string }> = [];
  for (const key of Object.keys(candidate)) {
    if (!/subdivision/i.test(key.replace(/_/g, ""))) continue;
    const raw = candidate[key];
    if (raw === undefined || raw === null) continue;
    const rawValue = typeof raw === "string" ? raw.trim() : String(raw);
    if (!rawValue) continue;
    const value = extractDisplayName(rawValue);
    if (!value) continue;
    found.push({ key, value });
  }

  let nameCandidates = found.filter((entry) => !isPurelyNumeric(entry.value));

  if (nameCandidates.length === 0) {
    const fallbacks = ["divisionName", "division"];
    const fallbackFound: Array<{ key: string; value: string }> = [];
    for (const key of fallbacks) {
      if (!(key in candidate)) continue;
      const raw = candidate[key];
      if (raw === undefined || raw === null) continue;
      const rawValue = typeof raw === "string" ? raw.trim() : String(raw);
      if (!rawValue) continue;
      const value = extractDisplayName(rawValue);
      if (!value) continue;
      fallbackFound.push({ key, value });
    }
    nameCandidates = fallbackFound.filter((entry) => !isPurelyNumeric(entry.value));
  }

  if (nameCandidates.length === 0) return "";

  const score = (entry: { key: string; value: string }): number => {
    const keyLower = entry.key.toLowerCase();
    const looksLikeName = keyLower.includes("name") || keyLower.includes("title");
    return looksLikeName ? 0 : 1;
  };

  nameCandidates.sort((a, b) => score(a) - score(b));
  return nameCandidates[0].value;
}

// Same as resolveSubdivisionValue, but returns undefined when the payload has
// no subdivision-ish field at all, so updates don't blank an existing value.
async function resolveSubdivisionValueForUpdate(candidate: any): Promise<string | undefined> {
  const hasSubdivisionField = Object.keys(candidate || {}).some(
    (key) =>
      /subdivision/i.test(key.replace(/_/g, "")) ||
      key === "division" ||
      key === "divisionName",
  );
  if (!hasSubdivisionField) return undefined;
  const value = await resolveSubdivisionValue(candidate);
  return value || undefined;
}

function isSupervisorFlag(candidate: any): boolean {
  return (
    candidate?.isSupervisor === true ||
    candidate?.isSupervisor === "true" ||
    candidate?.is_supervisor === true ||
    candidate?.is_supervisor === "true"
  );
}

// SECURITY: the role is derived server-side only. Any role/roles/wp_role
// field in the payload is ignored, so a caller can never request a
// privileged role. PortCALM "supervisor" -> CALM "group_leader".
function normalizeRole(candidate: any): "subscriber" | "group_leader" {
  return isSupervisorFlag(candidate) ? "group_leader" : "subscriber";
}

function buildWordPressUserProfile(candidate: any) {
  const firstName = pickFirstValue(candidate, ["first_name", "firstName", "calledName", "givenName", "fullName", "name"]);
  const lastName = pickFirstValue(candidate, ["last_name", "lastName", "surname", "familyName"]);
  const fullName = pickFirstValue(candidate, ["full_name", "fullName", "display_name", "displayName", "name"]);
  const fallbackName = [firstName, lastName].filter(Boolean).join(" ").trim();
  const displayName = fullName || fallbackName || pickFirstValue(candidate, ["nickname", "username", "email"]) || "User";
  const nickname = pickFirstValue(candidate, ["nickname", "username", "display_name", "displayName", "name", "fullName", "calledName"]) || displayName;

  return {
    first_name: firstName,
    last_name: lastName,
    name: displayName,
    nickname,
    display_name: displayName,
  };
}

function pickFirstValueForUpdate(candidate: any, keys: string[]) {
  for (const key of keys) {
    if (!(key in candidate)) continue;
    const value = candidate?.[key];
    if (value === undefined || value === null) continue;

    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
      continue;
    }

    if (value instanceof Date) {
      return value.toISOString().split("T")[0];
    }

    if (Array.isArray(value)) {
      const first = value.find((item) => item !== undefined && item !== null && item !== "");
      if (first !== undefined) return first;
      continue;
    }

    return String(value);
  }

  return undefined;
}

function buildWordPressUserProfileUpdate(candidate: any) {
  const profile: Record<string, any> = {};

  const firstName = pickFirstValueForUpdate(candidate, ["first_name", "firstName", "calledName", "givenName", "fullName", "name"]);
  const lastName = pickFirstValueForUpdate(candidate, ["last_name", "lastName", "surname", "familyName"]);
  const fullName = pickFirstValueForUpdate(candidate, ["full_name", "fullName", "display_name", "displayName", "name"]);
  const nickname = pickFirstValueForUpdate(candidate, ["nickname", "username", "display_name", "displayName", "name", "fullName", "calledName"]);

  if (firstName !== undefined) profile.first_name = firstName;
  if (lastName !== undefined) profile.last_name = lastName;
  if (fullName !== undefined) profile.name = fullName;
  if (nickname !== undefined) profile.nickname = nickname;
  if (fullName !== undefined) profile.display_name = fullName;

  return profile;
}

function isPassportFlag(candidate: any): boolean {
  return candidate?.isPassport === true || candidate?.isPassport === "true";
}

// Normalizes expat/local into a clean "Expat" / "Local" label.
function normalizeExpatLocal(candidate: any): string {
  const raw = pickFirstValue(candidate, ["expat_local", "expatLocal"]);
  const rawLower = typeof raw === "string" ? raw.trim().toLowerCase() : "";

  if (rawLower === "expat" || rawLower === "expatriate") return "Expat";
  if (rawLower === "local") return "Local";
  if (rawLower === "true") return "Expat";
  if (rawLower === "false") return "Local";

  if ("isExpat" in candidate || "is_expat" in candidate) {
    const isExpatRaw = pickFirstValue(candidate, ["isExpat", "is_expat"]);
    return isExpatRaw === true || isExpatRaw === "true" ? "Expat" : "Local";
  }

  return "Local";
}

function normalizeExpatLocalForUpdate(candidate: any): string | undefined {
  const hasField =
    "expat_local" in candidate ||
    "expatLocal" in candidate ||
    "isExpat" in candidate ||
    "is_expat" in candidate;

  if (!hasField) return undefined;
  return normalizeExpatLocal(candidate);
}

async function buildUserMeta(candidate: any) {
  const rawStatus = pickFirstValue(candidate, ["Status", "status", "employment_status", "employmentStatus"]);
  const activeCarderVal = pickFirstValue(candidate, ["activeCarder", "active_carder", "isActive", "is_active"]);
  const inactiveStatusValues = new Set(["inactive", "resigned", "terminated", "discontinued", "rejected", "cancelled", "false"]);
  const activeStatusValues = new Set(["active", "approved", "confirmed", "probation", "pip"]);

  const rawStatusLower = typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : "";

  const isCandidate = "positionAppliedFor" in candidate && !("employmentStatus" in candidate);

  let isInactive = false;
  if (isCandidate) {
    if (rawStatusLower && inactiveStatusValues.has(rawStatusLower)) {
      isInactive = true;
    } else {
      isInactive = false;
    }
  } else {
    if (activeCarderVal === false || activeCarderVal === "false") {
      isInactive = true;
    } else if (rawStatusLower && inactiveStatusValues.has(rawStatusLower)) {
      isInactive = true;
    } else if (rawStatusLower && activeStatusValues.has(rawStatusLower)) {
      isInactive = false;
    }
  }

  const normalizedStatus = isInactive ? "Inactive" : "Approved";

  const nicOrPassportValue = pickFirstValue(candidate, ["nicOrPassport"]);
  const passportFromCombined = isPassportFlag(candidate) ? nicOrPassportValue : "";
  const nicFromCombined = !isPassportFlag(candidate) ? nicOrPassportValue : "";

  return {
    Status: normalizedStatus,
    employee_number: pickFirstValue(candidate, ["employee_number", "employeeNumber", "employeeNo"]),
    employment_status: normalizedStatus,
    passport_no: pickFirstValue(candidate, ["passport_no", "passport_number", "passportNumber"]) || passportFromCombined,
    passport_exp: pickFirstValue(candidate, ["passport_exp", "passport_expiry", "passportExpiry"]),
    nationality: pickFirstValue(candidate, ["nationality"]),
    expat_local: normalizeExpatLocal(candidate),
    visa_issue_date: pickFirstValue(candidate, ["visa_issue_date", "visaIssueDate"]),
    visa_exp: pickFirstValue(candidate, ["visa_exp", "visaExpiry", "visa_expiry"]),
    nic_no: pickFirstValue(candidate, ["nic_no", "nicNumber"]) || nicFromCombined,
    date_of_birth: pickFirstValue(candidate, ["date_of_birth", "dob", "dateOfBirth"]),
    mobile_no: pickFirstValue(candidate, ["mobile_no", "mobile", "contactNumber", "phone"]),
    gender: pickFirstValue(candidate, ["gender"]),
    company: extractDisplayName(pickFirstValue(candidate, COMPANY_FIELD_PRIORITY)),
    division: await resolveSubdivisionValue(candidate),
    designation: pickFirstValue(candidate, ["designation", "designationTitle"]),
    home_address: formatAddress(pickFirstValue(candidate, ["home_address", "homeAddress", "residentialAddress"])),
    perm_address: formatAddress(pickFirstValue(candidate, ["perm_address", "permAddress", "permanentAddress", "permanent_address"])),
    office_address: pickFirstValue(candidate, ["office_address", "officeAddress", "workLocation"]),
    emergency_contact_email: pickFirstValue(candidate, ["emergency_contact_email", "emergencyEmail", "emergency_email"]),
    emergency_contact_phone: pickFirstValue(candidate, ["emergency_contact_phone", "emergencyPhone", "emergency_mobile_no", "emergencyMobileNo"]),
    emergency_contact_who: pickFirstValue(candidate, ["emergency_contact_who", "emergencyRelation", "emergency_relationship", "emergencyRelationship"]),
    join_date: pickFirstValue(candidate, ["join_date", "joining_date", "joiningDate", "commencementDate"]),
    resign_date: pickFirstValue(candidate, ["resign_date", "resignDate", "contractEndDate"]),
  };
}

async function buildUserMetaUpdate(candidate: any) {
  const meta: Record<string, any> = {};

  const rawStatus = pickFirstValueForUpdate(candidate, ["Status", "status"]);
  const activeCarderVal = pickFirstValueForUpdate(candidate, ["activeCarder", "active_carder", "isActive", "is_active"]);
  const empStatusVal = pickFirstValueForUpdate(candidate, ["employment_status", "employmentStatus"]);

  const inactiveValues = new Set(["inactive", "resigned", "terminated", "discontinued", "rejected", "cancelled", "false"]);
  const activeValues = new Set(["active", "approved", "confirmed", "probation", "pip"]);

  const rawStatusLower = typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : "";
  const empStatusLower = typeof empStatusVal === "string" ? empStatusVal.trim().toLowerCase() : "";

  const isCandidate = "positionAppliedFor" in candidate && !("employmentStatus" in candidate);

  let isInactive = false;
  if (isCandidate) {
    if (rawStatus !== undefined && inactiveValues.has(rawStatusLower)) {
      isInactive = true;
    } else if (empStatusVal !== undefined && inactiveValues.has(empStatusLower)) {
      isInactive = true;
    } else {
      isInactive = false;
    }
  } else {
    if (activeCarderVal !== undefined && (activeCarderVal === false || activeCarderVal === "false")) {
      isInactive = true;
    } else if (rawStatus !== undefined && inactiveValues.has(rawStatusLower)) {
      isInactive = true;
    } else if (rawStatus !== undefined && activeValues.has(rawStatusLower)) {
      isInactive = false;
    } else if (empStatusVal !== undefined && inactiveValues.has(empStatusLower)) {
      isInactive = true;
    } else if (empStatusVal !== undefined && activeValues.has(empStatusLower)) {
      isInactive = false;
    }
  }

  const hasStatusUpdate = rawStatus !== undefined || activeCarderVal !== undefined || empStatusVal !== undefined;

  if (hasStatusUpdate) {
    const status = isInactive ? "Inactive" : "Approved";
    meta.Status = status;
    meta.employment_status = status;
    meta.account_status = isInactive ? "inactive" : "approved";
  }

  const fields: Record<string, string[]> = {
    employee_number: ["employee_number", "employeeNumber", "employeeNo"],
    passport_no: ["passport_no", "passport_number", "passportNumber"],
    passport_exp: ["passport_exp", "passport_expiry", "passportExpiry"],
    nationality: ["nationality"],
    visa_issue_date: ["visa_issue_date", "visaIssueDate"],
    visa_exp: ["visa_exp", "visaExpiry", "visa_expiry"],
    nic_no: ["nic_no", "nicNumber"],
    date_of_birth: ["date_of_birth", "dob", "dateOfBirth"],
    mobile_no: ["mobile_no", "mobile", "contactNumber", "phone"],
    gender: ["gender"],
    designation: ["designation", "designationTitle"],
    home_address: ["home_address", "homeAddress", "residentialAddress"],
    perm_address: ["perm_address", "permAddress", "permanentAddress", "permanent_address"],
    office_address: ["office_address", "officeAddress", "workLocation"],
    emergency_contact_email: ["emergency_contact_email", "emergencyEmail", "emergency_email"],
    emergency_contact_phone: ["emergency_contact_phone", "emergencyPhone", "emergency_mobile_no", "emergencyMobileNo"],
    emergency_contact_who: ["emergency_contact_who", "emergencyRelation", "emergency_relationship", "emergencyRelationship"],
    join_date: ["join_date", "joining_date", "joiningDate", "commencementDate"],
    resign_date: ["resign_date", "resignDate", "contractEndDate"],
  };

  for (const [field, keys] of Object.entries(fields)) {
    const value = pickFirstValueForUpdate(candidate, keys);
    if (value !== undefined) {
      meta[field] = value;
    }
  }

  const subdivisionValue = await resolveSubdivisionValueForUpdate(candidate);
  if (subdivisionValue !== undefined) {
    meta.division = subdivisionValue;
  }

  const companyValueRaw = pickFirstValueForUpdate(candidate, COMPANY_FIELD_PRIORITY);
  if (companyValueRaw !== undefined) {
    meta.company = extractDisplayName(companyValueRaw);
  }

  if ("nicOrPassport" in candidate) {
    const value = pickFirstValueForUpdate(candidate, ["nicOrPassport"]);
    if (value !== undefined) {
      if (isPassportFlag(candidate)) {
        meta.passport_no = value;
      } else {
        meta.nic_no = value;
      }
    }
  }

  const expatLocal = normalizeExpatLocalForUpdate(candidate);
  if (expatLocal !== undefined) {
    meta.expat_local = expatLocal;
  }

  return meta;
}

/* -------------------------------------------------------------------------- */
/*                         PAGINATION HELPER (WP REST)                        */
/* -------------------------------------------------------------------------- */

// WP REST returns 10 items per page by default. Always request 100 and follow
// X-WP-TotalPages so lists are never silently truncated.
async function getAllPages(token: string, baseUrl: string, maxPages = 20): Promise<any[]> {
  const out: any[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const sep = baseUrl.includes("?") ? "&" : "?";
    const res = await wpClient.get(`${baseUrl}${sep}per_page=100&page=${page}`, {
      headers: authHeader(token),
    });
    if (Array.isArray(res.data)) out.push(...res.data);
    totalPages = Number(res.headers?.["x-wp-totalpages"] ?? 1) || 1;
    page++;
  } while (page <= totalPages && page <= maxPages);
  return out;
}

/* -------------------------------------------------------------------------- */
/*                               WORDPRESS CALLS                              */
/* -------------------------------------------------------------------------- */

async function updateWordPressUser(token: string, userId: string | number, payload: Record<string, any>) {
  try {
    return await wpClient.put(`/wp-json/wp/v2/users/${userId}`, payload, { headers: authHeader(token) });
  } catch (err: any) {
    const status = err.response?.status;
    if (status === 400 || status === 404 || status === 405) {
      return await wpClient.post(`/wp-json/wp/v2/users/${userId}`, payload, { headers: authHeader(token) });
    }
    throw err;
  }
}

let cachedToken: { value: string; expiresAt: number } | null = null;

/**
 * Returns a JWT for the configured WordPress account (cached). Pass
 * `forceRefresh = true` to bypass the cache. Retries only on 500/502/503; a
 * 403 normally means wrong credentials and is NOT retried (lockout plugins).
 */
export async function getToken(retries = 2, forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value;
  }

  if (!WP_URL) {
    throw new Error("WordPress URL (WP_URL) is not set in environment config.");
  }

  if (!ENV.WP_USERNAME || !ENV.WP_PASSWORD) {
    logger.error("❌ WP credentials missing from ENV:", {
      WP_URL,
      WP_USERNAME_present: !!ENV.WP_USERNAME,
      WP_PASSWORD_present: !!ENV.WP_PASSWORD,
    });
    throw new Error(
      "WordPress credentials (WP_USERNAME / WP_PASSWORD) are not set in environment config.",
    );
  }

  let lastErr: any;

  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    try {
      logger.info(`Getting JWT token (attempt ${attempt}/${retries + 1}) from ${WP_URL}`);

      const res = await wpClient.post("/wp-json/jwt-auth/v1/token", {
        username: ENV.WP_USERNAME,
        password: ENV.WP_PASSWORD,
      });

      // NOTE: never log res.data. It contains the live admin JWT.
      if (!res.data?.token) {
        throw new Error("WordPress returned 200 but no token field was present");
      }

      cachedToken = { value: res.data.token, expiresAt: Date.now() + TOKEN_TTL_MS };
      return res.data.token;
    } catch (err: any) {
      lastErr = err;
      cachedToken = null;

      logger.error(`❌ WP getToken failed (attempt ${attempt}):`, {
        status: err.response?.status,
        code: err.response?.data?.code,
        message: err.response?.data?.message ?? err.message,
        url: `${WP_URL}/wp-json/jwt-auth/v1/token`,
        username: ENV.WP_USERNAME,
      });

      const status = err.response?.status;
      const isRetryable = status === 500 || status === 502 || status === 503;
      if (!isRetryable || attempt === retries + 1) break;

      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }

  const status = lastErr?.response?.status;
  const code = lastErr?.response?.data?.code;
  const sanitized = new Error(
    `WordPress JWT login failed${status ? ` (HTTP ${status}${code ? ` ${code}` : ""})` : ""}: ${lastErr?.response?.data?.message ?? lastErr?.message ?? "unknown error"}`,
  );
  (sanitized as any).status = status;
  (sanitized as any).code = code;
  throw sanitized;
}

/** Cryptographically secure 16-character password containing all character classes. */
export function generatePassword() {
  const length = 16;
  const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const lowercase = "abcdefghijklmnopqrstuvwxyz";
  const numbers = "0123456789";
  const symbols = "!@#$%^&*()_+-=";
  const allChars = uppercase + lowercase + numbers + symbols;
  const pick = (set: string) => set[randomInt(set.length)];

  const chars = [pick(uppercase), pick(lowercase), pick(numbers), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(allChars));
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export async function getUserByEmail(token: string, email: string) {
  const url = `/wp-json/wp/v2/users?search=${encodeURIComponent(email)}&context=edit`;
  try {
    const res = await wpClient.get(url, { headers: authHeader(token) });

    const match = res.data.find(
      (u: any) => typeof u.email === "string" && u.email.toLowerCase() === email.toLowerCase(),
    );

    if (!match && res.data.length > 0 && res.data.every((u: any) => u.email === undefined)) {
      logger.error(
        `⚠️ WP users search for "${email}" returned ${res.data.length} result(s) but none included an 'email' field. ` +
        `This usually means the WP_USERNAME account lacks 'edit_users' capability.`,
      );
    }

    return match || null;
  } catch (err: any) {
    logWpError("getUserByEmail", err, `${WP_URL}${url}`);
    throw err;
  }
}

export async function createUser(
  token: string,
  candidate: any,
  password: string,
  username: string,
) {
  try {
    const role = normalizeRole(candidate);
    const metaFields = await buildUserMeta(candidate);
    const profile = buildWordPressUserProfile(candidate);
    const flatMetaFields = Object.fromEntries(
      Object.entries(metaFields).map(([key, value]) => [key, value ?? ""]),
    );

    const res = await wpClient.post(
      "/wp-json/wp/v2/users",
      {
        username,
        email: candidate.email,
        password,
        ...profile,
        ...flatMetaFields,
        role,
        roles: [role],
        meta: metaFields,
        acf: metaFields,
        meta_input: metaFields,
      },
      { headers: authHeader(token) },
    );
    return res.data;
  } catch (err: any) {
    logWpError("createUser", err, `${WP_URL}/wp-json/wp/v2/users`);
    throw err;
  }
}

export async function updateUsername(
  token: string,
  userId: string | number,
  newUsername: string,
) {
  try {
    const res = await wpClient.post(
      `/wp-json/calm/v1/users/${userId}/username`,
      { username: newUsername },
      { headers: authHeader(token) },
    );
    return res.data;
  } catch (err: any) {
    logWpError(
      "updateUsername",
      err,
      `${WP_URL}/wp-json/calm/v1/users/${userId}/username`,
    );
    throw err;
  }
}

/**
 * @deprecated BLUNT assign. Re-posting a course the user is already enrolled
 * in can reset their progress. Use assignMissingCourses() instead. This is
 * still exported only so older callers keep compiling; remove the export once
 * wordpress.controller.ts / sync-wordpress.service.ts stop using it.
 */
export async function assignCourses(token: string, userId: string | number, courses: number[]) {
  try {
    await wpClient.post(
      `/wp-json/ldlms/v2/users/${userId}/courses`,
      { course_ids: courses },
      { headers: authHeader(token) },
    );
  } catch (err: any) {
    logWpError("assignCourses", err, `${WP_URL}/wp-json/ldlms/v2/users/${userId}/courses`);
    throw err;
  }
}

// Returns the LearnDash course IDs a user is currently enrolled in
// (all pages, not just the first 10).
export async function getUserEnrolledCourseIds(token: string, userId: string | number): Promise<number[]> {
  const url = `/wp-json/ldlms/v2/users/${userId}/courses`;
  try {
    const data = await getAllPages(token, url);
    return data
      .map((item: any) => item?.id ?? item?.ID ?? item?.course_id ?? item)
      .filter((id: any) => typeof id === "number" || (typeof id === "string" && id.trim() !== ""))
      .map((id: any) => Number(id))
      .filter((id: number) => !Number.isNaN(id));
  } catch (err: any) {
    logWpError("getUserEnrolledCourseIds", err, `${WP_URL}${url}`);
    throw err;
  }
}

// Enrolls a user only in the courses they are NOT already enrolled in, so
// existing progress is never reset.
export async function assignMissingCourses(token: string, userId: string | number, courseIds: number[]) {
  if (!courseIds.length) return;

  const alreadyEnrolled = await getUserEnrolledCourseIds(token, userId);
  const enrolledSet = new Set(alreadyEnrolled);
  const missing = courseIds.filter((id) => !enrolledSet.has(id));

  if (missing.length === 0) {
    logger.info(`ℹ️ WP user ${userId} already enrolled in all target course(s). Skipping re-assign to preserve progress`);
    return;
  }

  await assignCourses(token, userId, missing);
  logger.info(`✅ Assigned ${missing.length} missing course(s) to WP user ${userId} (left ${alreadyEnrolled.length} existing enrollment(s) untouched)`);
}

function extractGroupTitle(group: any): string {
  if (typeof group?.title === "string") return group.title;
  if (typeof group?.title?.rendered === "string") return group.title.rendered;
  if (typeof group?.name === "string") return group.name;
  return "";
}

export async function getGroupByName(token: string, division: string) {
  const url = `/wp-json/wp/v2/groups?search=${encodeURIComponent(division)}`;
  try {
    const results = await getAllPages(token, url);
    if (results.length === 0) return null;

    // WP's `search` param is a partial match. Only accept an exact
    // (case-insensitive, spacing-insensitive) title match.
    const target = division.trim().toLowerCase().replace(/\s+/g, "");
    const exactMatch = results.find(
      (group: any) =>
        extractGroupTitle(group).trim().toLowerCase().replace(/\s+/g, "") === target,
    );
    if (!exactMatch) {
      logger.warn(`⚠️ getGroupByName: WP search for "${division}" returned ${results.length} result(s) but none matched exactly. Treating as not found. Candidates: [${results.map((g: any) => extractGroupTitle(g)).join(", ")}]`);
    }
    return exactMatch || null;
  } catch (err: any) {
    logWpError("getGroupByName", err, `${WP_URL}${url}`);
    throw err;
  }
}

export async function createGroup(token: string, division: string) {
  try {
    const res = await wpClient.post(
      "/wp-json/wp/v2/groups",
      { title: division, status: "publish", parent: WP_GROUP_PARENT_ID },
      { headers: authHeader(token) },
    );
    return res.data;
  } catch (err: any) {
    logWpError("createGroup", err, `${WP_URL}/wp-json/wp/v2/groups`);
    throw err;
  }
}

export async function getOrCreateGroup(token: string, division: string) {
  let group = await getGroupByName(token, division);
  if (!group) {
    group = await createGroup(token, division);
  }
  return group.id;
}

let companyNamesCache: { names: Set<string>; expiresAt: number } | null = null;

async function getCompanyNameSet(): Promise<Set<string>> {
  if (companyNamesCache && companyNamesCache.expiresAt > Date.now()) {
    return companyNamesCache.names;
  }
  const divisions = await prisma.divisions.findMany({ select: { companyName: true } });
  const names = new Set(
    divisions.map((d) => d.companyName.trim().toLowerCase().replace(/\s+/g, "")),
  );
  companyNamesCache = { names, expiresAt: Date.now() + COMPANY_NAMES_TTL_MS };
  return names;
}

/**
 * Plain assign: adds the user to the LearnDash group. It no longer silently
 * skips anything. The "no company-level groups" rule lives in
 * syncSubdivisionGroupForUser, BEFORE a group is created.
 */
export async function assignGroup(token: string, groupId: string | number, userId: string | number) {
  try {
    await wpClient.post(
      `/wp-json/ldlms/v2/groups/${groupId}/users`,
      { user_ids: [userId] },
      { headers: authHeader(token) },
    );
  } catch (err: any) {
    logWpError("assignGroup", err, `${WP_URL}/wp-json/ldlms/v2/groups/${groupId}/users`);
    throw err;
  }
}

// Fetches the LearnDash groups a user currently belongs to (all pages).
export async function getUserGroups(token: string, userId: string | number) {
  const url = `/wp-json/ldlms/v2/users/${userId}/groups`;
  try {
    return await getAllPages(token, url);
  } catch (err: any) {
    logWpError("getUserGroups", err, `${WP_URL}${url}`);
    throw err;
  }
}

export async function removeUserFromGroup(token: string, groupId: string | number, userId: string | number) {
  try {
    await wpClient.delete(`/wp-json/ldlms/v2/groups/${groupId}/users`, {
      data: { user_ids: [userId] },
      headers: authHeader(token),
    });
  } catch (err: any) {
    logWpError("removeUserFromGroup", err, `${WP_URL}/wp-json/ldlms/v2/groups/${groupId}/users`);
    throw err;
  }
}

// Removes a user from every LearnDash group (used on resign).
export async function removeUserFromAllGroups(token: string, userId: string | number) {
  const groups = await getUserGroups(token, userId);
  for (const group of groups) {
    const groupId = group?.id ?? group?.ID;
    if (!groupId) continue;
    try {
      await removeUserFromGroup(token, groupId, userId);
      logger.info(`✅ Removed WP user ${userId} from group ${groupId}`);
    } catch (err: any) {
      logger.error(`⚠️ Failed to remove WP user ${userId} from group ${groupId}:`, { message: err?.message || err });
    }
  }
}

const SAVED_GROUPS_META_KEY = "calm_saved_group_ids";

// Snapshots a user's current group IDs into WP user meta before resign.
// THROWS on failure so the caller can abort the resign instead of losing
// the user's group memberships.
export async function saveUserGroupSnapshot(token: string, userId: string | number, groupIds: Array<string | number>) {
  if (!groupIds.length) return;
  const value = JSON.stringify(groupIds);
  const payload = {
    meta: { [SAVED_GROUPS_META_KEY]: value },
    acf: { [SAVED_GROUPS_META_KEY]: value },
    meta_input: { [SAVED_GROUPS_META_KEY]: value },
  };
  await updateWordPressUser(token, userId, payload);
  logger.info(`✅ Saved group snapshot for WP user ${userId}: [${groupIds.join(", ")}]`);
}

// Restores previously-saved group memberships. Returns how many groups were
// restored (0 when no snapshot exists).
//
// CAVEAT: depends on calm_saved_group_ids being exposed via the WP REST API
// (register_rest_field / ACF-to-REST on the WordPress side).
export async function restoreUserGroupSnapshot(token: string, userId: string | number, userRecord?: any): Promise<number> {
  let raw = userRecord?.meta?.[SAVED_GROUPS_META_KEY] ?? userRecord?.acf?.[SAVED_GROUPS_META_KEY];

  if (raw === undefined) {
    try {
      const res = await wpClient.get(`/wp-json/wp/v2/users/${userId}?context=edit`, { headers: authHeader(token) });
      raw = res.data?.meta?.[SAVED_GROUPS_META_KEY] ?? res.data?.acf?.[SAVED_GROUPS_META_KEY];
    } catch (err: any) {
      logWpError("restoreUserGroupSnapshot", err, `${WP_URL}/wp-json/wp/v2/users/${userId}`);
    }
  }

  if (!raw) {
    logger.warn(`⚠️ No saved group snapshot found for WP user ${userId}. Verify ${SAVED_GROUPS_META_KEY} is exposed via the WP REST API.`);
    return 0;
  }

  let groupIds: Array<string | number> = [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) groupIds = parsed;
  } catch {
    logger.error(`⚠️ Could not parse saved group snapshot for WP user ${userId}`);
    return 0;
  }

  let restored = 0;
  for (const groupId of groupIds) {
    try {
      await assignGroup(token, groupId, userId);
      restored++;
      logger.info(`✅ Restored WP user ${userId} to group ${groupId}`);
    } catch (err: any) {
      logger.error(`⚠️ Failed to restore WP user ${userId} to group ${groupId}:`, { message: err?.message || err });
    }
  }
  return restored;
}

// Resolves the LearnDash SUBDIVISION group and puts the user in it.
//
// Rules:
//  - company-level names are never turned into groups ("skipped", visible in
//    the result and the logs, checked BEFORE createGroup)
//  - removeStale=true makes membership match the subdivision exactly
//    (used on normal sync); removeStale=false only ADDS (used on reactivate
//    so it doesn't undo the restored snapshot).
async function syncSubdivisionGroupForUser(
  token: string,
  userId: string | number,
  division: string,
  email: string,
  removeStale = true,
): Promise<GroupResult> {
  if (!division) {
    logger.warn(`⚠️ No usable (non-numeric) subdivision name found for ${email}. Skipping group assignment.`);
    return "none";
  }

  try {
    const companyNames = await getCompanyNameSet();
    if (companyNames.has(division.trim().toLowerCase().replace(/\s+/g, ""))) {
      logger.warn(`⚠️ "${division}" is a company name, not a subdivision. No group created/joined for ${email}. Check that the subdivision is set on the record.`);
      return "skipped";
    }

    let targetGroup = await getGroupByName(token, division);

    if (!targetGroup) {
      logger.info(`ℹ️ Group "${division}" not found in CALM. Creating under parent group ${WP_GROUP_PARENT_ID}...`);
      targetGroup = await createGroup(token, division);
    }

    if (!targetGroup) {
      logger.warn(`⚠️ Failed to find or create LearnDash group "${division}" for ${email}.`);
      return "failed";
    }

    const targetGroupId = targetGroup.id ?? targetGroup.ID;

    if (removeStale) {
      const currentGroups = await getUserGroups(token, userId);
      const staleGroups = currentGroups.filter((g: any) => {
        const gid = g?.id ?? g?.ID;
        return gid !== undefined && gid !== null && Number(gid) !== Number(targetGroupId);
      });
      for (const staleGroup of staleGroups) {
        const staleId = staleGroup?.id ?? staleGroup?.ID;
        try {
          await removeUserFromGroup(token, staleId, userId);
          logger.info(`✅ WP user ${userId} removed from stale group ${staleId} (${extractGroupTitle(staleGroup)})`);
        } catch (err: any) {
          logger.error(`⚠️ Failed to remove WP user ${userId} from stale group ${staleId}:`, { message: err?.message || err });
        }
      }
    }

    await assignGroup(token, targetGroupId, userId);
    logger.info(`✅ WP user ${userId} assigned to group ${targetGroupId} (${division})`);
    return "joined";
  } catch (err: any) {
    logger.error(`⚠️ Group assignment failed for WP user ${userId}:`, { message: err?.message || err });
    return "failed";
  }
}

// Updates meta/profile/role and keeps the subdivision group in sync.
// Returns the group result so callers can report it.
export async function updateUserMeta(
  token: string,
  userId: string | number,
  candidate: any,
  options: { skipGroup?: boolean } = {},
): Promise<GroupResult> {
  const metaFields = await buildUserMetaUpdate(candidate);
  const profile = buildWordPressUserProfileUpdate(candidate);
  const hasRoleField = candidate?.isSupervisor !== undefined || candidate?.is_supervisor !== undefined;
  const role = hasRoleField ? normalizeRole(candidate) : undefined;

  let groupResult: GroupResult = "none";

  try {
    const payload: Record<string, any> = {
      ...profile,
    };

    if (Object.keys(metaFields).length > 0) {
      Object.assign(payload, metaFields);
      payload.meta = metaFields;
      payload.acf = metaFields;
      payload.meta_input = metaFields;
    }

    if (role) {
      payload.role = role;
      payload.roles = [role];
    }

    if (Object.keys(payload).length > 0) {
      await updateWordPressUser(token, userId, payload);
    }

    if (metaFields.division !== undefined && !options.skipGroup) {
      const email = pickFirstValue(candidate, ["email", "userEmail"]) || String(userId);
      groupResult = await syncSubdivisionGroupForUser(token, userId, metaFields.division, email);
    }
  } catch (err: any) {
    logWpError("updateUserMeta", err, `${WP_URL}/wp-json/wp/v2/users/${userId}`);
    throw err;
  }

  return groupResult;
}

/**
 * Creates or updates the WordPress user for a candidate/employee, then
 * assigns the matrix courses.
 *
 * - `isNewUser` tells callers whether to email credentials (the password is
 *   only applied when the user is CREATED).
 * - Returns a structured result: step failures are reported in `steps` /
 *   `errors` instead of only being logged. Callers should record
 *   FAILED/PARTIAL when `errors.length > 0`.
 * - The admin token is NOT returned.
 */
export type SyncWordPressUserOptions = {
  /**
   * Update profile/meta only: no subdivision group and no course assignment.
   * Use for people who are being (or already are) deactivated, so the profile
   * sync can never re-add groups/courses that the offboarding just removed.
   */
  skipGroupsAndCourses?: boolean;
};

export async function syncWordPressUser(
  candidate: any,
  previousEmail?: string,
  options: SyncWordPressUserOptions = {},
): Promise<CalmSyncResult> {
  const email = pickFirstValue(candidate, ["email", "userEmail"]);
  if (!email) {
    throw new Error("Email is required to sync a WordPress user");
  }

  // Log only field names, never values (PII).
  try {
    logger.info(`ℹ️ PortCALM payload fields for ${email}: ${Object.keys(candidate || {}).join(", ")}`);
  } catch {
    // never let logging break the sync
  }

  const errors: string[] = [];
  const token = await getToken();

  const lookupEmail = previousEmail && previousEmail !== email ? previousEmail : email;
  let user = await getUserByEmail(token, lookupEmail);
  let isNewUser = !user;

  if (user) {
    assertNotPrivilegedUser(user);
  }

  if (!user) {
    const password = candidate.password || generatePassword();
    const username = candidate.username || email.split("@")[0].replace(/\+/g, "_") + randomInt(100000);
    try {
      user = await createUser(token, candidate, password, username);
    } catch (err: any) {
      // Two syncs racing (offer accept + mark joined): the other one created
      // the user first. Re-fetch and continue as an update.
      const code = err?.response?.data?.code;
      if (code === "existing_user_email") {
        user = await getUserByEmail(token, email);
        isNewUser = false;
        if (!user) throw err;
        assertNotPrivilegedUser(user);
      } else {
        throw err;
      }
    }
  } else if (previousEmail && previousEmail !== email) {
    try {
      await updateWordPressUser(token, user.id, { email });
      logger.info(`✅ WP user ${user.id} email changed: ${previousEmail} -> ${email}`);
    } catch (err: any) {
      logger.error(`⚠️ Email update failed for WP user ${user.id}:`, { message: err?.message || err });
      errors.push(`email update failed: ${err?.message || err}`);
    }
  }

  // Meta + subdivision group (the group is synced inside updateUserMeta).
  const group = await updateUserMeta(token, user.id, candidate, { skipGroup: !!options.skipGroupsAndCourses });
  if (group === "failed") errors.push("group assignment failed");

  // Courses: matrix only, never overwrites progress.
  let courses: "ok" | "failed" | "none" = "none";
  try {
    const courseIds = options.skipGroupsAndCourses ? [] : getCourseIdsForCandidate(candidate);
    if (options.skipGroupsAndCourses) {
      logger.info(`ℹ️ Skipping group/course sync for ${email} (inactive).`);
    } else if (courseIds.length > 0) {
      await assignMissingCourses(token, user.id, courseIds);
      courses = "ok";
    } else {
      logger.warn(`⚠️ No course IDs configured for ${email}. Check getCourseIdsForCandidate() mapping`);
    }
  } catch (err: any) {
    courses = "failed";
    errors.push(`course assignment failed: ${err?.message || err}`);
    logger.error(`⚠️ Course assignment failed for WP user ${user.id}:`, { message: err?.message || err });
  }

  if (errors.length > 0) {
    logger.warn(`⚠️ WordPress sync ${isNewUser ? "created" : "updated"} user for ${email} (WP id=${user.id}) with ${errors.length} problem(s)`, { errors });
  } else {
    logger.info(`✅ WordPress sync ${isNewUser ? "created" : "updated"} user for ${email} (WP user id=${user.id})`);
  }

  return { user, isNewUser, steps: { group, courses }, errors };
}

/**
 * Updates an EXISTING CALM user's meta/group. Never creates a user, never
 * assigns a password, never sends credentials. Use this for form saves.
 */
export async function syncExistingWordPressUser(candidate: any) {
  const email = pickFirstValue(candidate, ["email", "userEmail"]);
  if (!email) return null;

  const token = await getToken();
  const user = await getUserByEmail(token, email);
  if (!user) return null;

  assertNotPrivilegedUser(user);
  await updateUserMeta(token, user.id, candidate);
  return user;
}

/**
 * Course Access Matrix v1509.01: THE single source of truth. Import this
 * everywhere; do not keep other course lists.
 *
 *  Local : 2871 Induction, 5956 Remuneration, 2869 PSH, 4216 Anti-Bribery
 *          (+6042 NDA for group 5375, +3180 HR Ops for group leaders)
 *  Expat : the local set + 6002, 5780, 5732, 3027
 */
export function getCourseIdsForCandidate(candidate: any): number[] {
  const isExpat = normalizeExpatLocal(candidate) === "Expat";

  // Group 5375 check. Values can be "5375" or "5375 — Name", so compare the code part.
  const divCode = splitCodeAndName(String(pickFirstValue(candidate, ["divisionCode", "division"]))).code;
  const subDivCode = splitCodeAndName(String(pickFirstValue(candidate, ["subdivisionCode", "subdivision"]))).code;
  const isGroup5375 = divCode === "5375" || subDivCode === "5375";

  // Group leader: derived from the supervisor flag or an existing group_leader role.
  let isGroupLeader = isSupervisorFlag(candidate);
  if (!isGroupLeader && Array.isArray(candidate?.roles)) {
    isGroupLeader = candidate.roles.some((r: any) => {
      const n = String(r).trim().toLowerCase();
      return n === "group_leader" || n === "group-leader";
    });
  }

  const courses: number[] = [];

  courses.push(2871); // Port City BPO Induction

  if (isExpat) {
    courses.push(6002); // EPF/ETF Claim Submission
    courses.push(5956); // Remuneration payments
    courses.push(5780); // EPF & ETF Process Guide (expat only)
    courses.push(5732); // Airport Arrival Guide
    courses.push(2869); // Prevention of Sexual Harassment
    courses.push(4216); // Anti-Bribery and Anti-Corruption
    courses.push(3027); // Pre-Arrival and Essential Information
  } else {
    courses.push(5956); // Remuneration payments
    courses.push(2869); // Prevention of Sexual Harassment
    courses.push(4216); // Anti-Bribery and Anti-Corruption
  }

  if (isGroup5375) {
    courses.push(6042); // NDA Agreement
  }
  if (isGroupLeader) {
    courses.push(3180); // HR Operations and Procedures
  }

  return courses;
}

export async function updateWordPressEmail(oldEmail: string, newEmail: string): Promise<void> {
  const token = await getToken();
  const user = await getUserByEmail(token, oldEmail);
  if (!user) {
    throw new Error(`CALM email update failed: no CALM/WP user found for ${oldEmail}`);
  }
  assertNotPrivilegedUser(user);
  await updateWordPressUser(token, user.id, { email: newEmail });
  logger.info(`✅ WP user ${user.id} email updated: ${oldEmail} → ${newEmail}`);
}

export async function resignUser(token: string, userId: string | number) {
  try {
    const res = await wpClient.post(
      `/wp-json/calm/v1/users/${userId}/resign`,
      {},
      { headers: authHeader(token) },
    );
    return res.data;
  } catch (err: any) {
    logWpError("resignUser", err, `${WP_URL}/wp-json/calm/v1/users/${userId}/resign`);
    throw err;
  }
}

export async function rejoinUser(token: string, userId: string | number) {
  try {
    const res = await wpClient.post(
      `/wp-json/calm/v1/users/${userId}/rejoin`,
      {},
      { headers: authHeader(token) },
    );
    return res.data;
  } catch (err: any) {
    logWpError("rejoinUser", err, `${WP_URL}/wp-json/calm/v1/users/${userId}/rejoin`);
    throw err;
  }
}

// Builds the input for getCourseIdsForCandidate from OUR database (not from
// the WP user record, which keeps custom fields under user.meta and would
// default every expat to "Local"). Returns null when expat/local cannot be
// determined, so we skip assigning rather than assign the wrong courses.
async function loadCourseInputByEmail(email: string, wpUser: any): Promise<any | null> {
  let db: any = null;
  try {
    db =
      (await (prisma as any).employee.findFirst({ where: { email } })) ??
      (await (prisma as any).candidate.findFirst({ where: { email } }));
  } catch (err: any) {
    logger.error(`⚠️ Could not load DB record for ${email}:`, { message: err?.message || err });
  }

  const input: any = { ...(db ?? {}), roles: Array.isArray(wpUser?.roles) ? wpUser.roles : [] };

  if (!("isExpat" in input) && !("expat_local" in input)) {
    const fromMeta = wpUser?.meta?.expat_local || wpUser?.acf?.expat_local;
    if (!fromMeta) return null;
    input.expat_local = fromMeta;
  }

  return input;
}

export async function syncUserStatusToCALM(
  email: string,
  status: "active" | "inactive",
) {
  const token = await getToken();
  const user = await getUserByEmail(token, email);

  if (!user) {
    throw new Error(`CALM sync failed: no user found with email ${email}`);
  }

  assertNotPrivilegedUser(user);

  try {
    if (status === "inactive") {
      logger.info(`Offboarding user ${email}...`);

      // Snapshot + strip group membership before resigning so rejoin can
      // restore the FULL set of groups. If the snapshot cannot be saved we
      // ABORT the resign (the error propagates) rather than lose memberships.
      const currentGroups = await getUserGroups(token, user.id);
      const currentGroupIds = currentGroups
        .map((g: any) => g?.id ?? g?.ID)
        .filter((id: any) => id !== undefined && id !== null);
      await saveUserGroupSnapshot(token, user.id, currentGroupIds);
      await removeUserFromAllGroups(token, user.id);

      // offboardUser() runs BEFORE the Status write so our explicit
      // "Inactive" value is the last thing touching these fields.
      const result = await offboardUser(token, user.id);
      logger.info(`✅ Offboard completed for ${email} (WP user id=${user.id})`);

      try {
        const writeRes = await updateWordPressUser(token, user.id, {
          meta: { Status: "Inactive", employment_status: "Inactive" },
          acf: { Status: "Inactive", employment_status: "Inactive" },
          meta_input: { Status: "Inactive", employment_status: "Inactive" },
        });
        logger.info(`ℹ️ Status write response for WP user ${user.id}: Status=${JSON.stringify(writeRes?.data?.meta?.Status)} employment_status=${JSON.stringify(writeRes?.data?.meta?.employment_status)}`);
      } catch (err: any) {
        logger.error(`⚠️ Failed to set Inactive status meta for WP user ${user.id}:`, { message: err?.message || err });
      }

      return result;
    }

    // Keep group_leader if the user already has it.
    const existingRoles: string[] = Array.isArray(user.roles) ? user.roles : [];
    const reactivatedRoles = existingRoles.includes("group_leader")
      ? ["group_leader"]
      : ["subscriber"];

    // NOTE: direct role/meta patch (instead of rejoinUser()) until the real
    // CALM rejoin endpoint path is confirmed.
    const res = await wpClient.post(
      `/wp-json/wp/v2/users/${user.id}`,
      {
        roles: reactivatedRoles,
        meta: {
          account_status: "approved",
          Status: "Approved",
          employment_status: "Approved",
        },
        acf: {
          Status: "Approved",
          employment_status: "Approved",
        },
        meta_input: {
          Status: "Approved",
          employment_status: "Approved",
        },
      },
      {
        headers: authHeader(token),
      },
    );

    logger.info(`User ${email} activated successfully.`);

    // 0) Remove stale inactive-markers left by an earlier deactivation (best effort).
    await clearStaleInactiveMeta(token, user.id);

    // 1) Restore the previous groups from the snapshot.
    let restored = 0;
    try {
      restored = await restoreUserGroupSnapshot(token, user.id, user);
    } catch (err: any) {
      logger.error(`⚠️ Failed to restore group snapshot for WP user ${user.id}:`, { message: err?.message || err });
    }

    // 2) Make sure the subdivision group is present too. ADD only
    //    (removeStale=false) so it does not undo the snapshot restore.
    try {
      const freshUserRes = await wpClient.get(`/wp-json/wp/v2/users/${user.id}?context=edit`, { headers: authHeader(token) });
      const freshUser = freshUserRes.data;
      const divisionFromMeta = freshUser?.meta?.division || freshUser?.acf?.division || "";
      if (divisionFromMeta) {
        await syncSubdivisionGroupForUser(token, user.id, divisionFromMeta, email, false);
      } else if (restored === 0) {
        logger.warn(`⚠️ No snapshot and no "division" meta for WP user ${user.id} while reactivating ${email}. The user may have no group.`);
      }
    } catch (err: any) {
      logger.error(`⚠️ Fallback subdivision-group sync failed for WP user ${user.id} on reactivate:`, { message: err?.message || err });
    }

    // 3) Courses from OUR database (not the WP record), missing ones only.
    try {
      const input = await loadCourseInputByEmail(email, user);
      if (!input) {
        logger.warn(`⚠️ Cannot determine expat/local for ${email}. Skipping course re-assignment instead of guessing.`);
      } else {
        const courseIds = getCourseIdsForCandidate(input);
        await assignMissingCourses(token, user.id, courseIds);
      }
    } catch (err: any) {
      logger.error(`⚠️ Course re-assignment failed for WP user ${user.id}:`, { message: err?.message || err });
    }

    return res.data;
  } catch (err: any) {
    logWpError(
      "syncUserStatusToCALM",
      err,
      `${WP_URL}/wp-json/wp/v2/users/${user.id}`,
    );
    throw err;
  }
}

// Asks CALM to clear leftovers of a previous deactivation (stale
// um_membership_status / user_status). Needs the CALM-side route
// POST /calm/v1/users/{id}/clear-inactive-meta (see docs/calm-snippet-changes.md).
// Until that route exists CALM answers 404 and this is a quiet no-op.
export async function clearStaleInactiveMeta(token: string, userId: string | number): Promise<void> {
  try {
    await wpClient.post(`/wp-json/calm/v1/users/${userId}/clear-inactive-meta`, {}, { headers: authHeader(token) });
  } catch (err: any) {
    if (err?.response?.status === 404) {
      logger.info(`ℹ️ CALM has no clear-inactive-meta route yet; skipped for WP user ${userId}.`);
      return;
    }
    logger.warn(`⚠️ clear-inactive-meta failed for WP user ${userId}:`, { status: err?.response?.status, message: err?.message });
  }
}

// Older generic offboarding endpoint, used by syncUserStatusToCALM above.
export async function offboardUser(token: string, userId: string | number) {
  try {
    const res = await wpClient.post(
      `/wp-json/calm/v1/users/${userId}/offboard`,
      {},
      { headers: authHeader(token) },
    );
    return res.data;
  } catch (err: any) {
    logWpError("offboardUser", err, `${WP_URL}/wp-json/calm/v1/users/${userId}/offboard`);
    throw err;
  }
}

function logWpError(fnName: string, err: AxiosError | any, url: string) {
  // Never log the whole Axios error: err.config.data carries the request body.
  logger.error(`❌ ${fnName} failed:`, {
    status: err.response?.status,
    data: err.response?.data,
    url,
  });

  const code = err.response?.data?.code;
  if (code === "jwt_auth_invalid_token" || code === "jwt_auth_bad_auth_header") {
    cachedToken = null;
  }

  if (code === "jwt_auth_bad_config") {
    logger.error(
      "⚠️  jwt_auth_bad_config on an authenticated call usually means the " +
      "Authorization header is being stripped server-side (Apache/Nginx/WAF). " +
      `Test with: curl -H "Authorization: Bearer <token>" ${url}`,
    );
  }
}