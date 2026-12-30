import { prisma } from "../lib/prisma";

/** Who a stored file belongs to. Ids are the primary key of the named table. */
export type DocumentOwner =
  | { kind: "candidate"; id: string }
  | { kind: "employee"; id: string }
  | { kind: "central"; id: string }
  | { kind: "user"; id: string }
  | { kind: "shared" };

export interface DocumentSubject {
  /** Lower-cased login/work emails of the person the file is about. */
  emails: string[];
  divisionCode?: string;
  subdivisionCode?: string;
  /** Employee.id of the person, when they have an employee record. */
  employeeRowId?: string;
  /** Extra subdivision codes visible while an internal transfer exists. */
  transferSubdivisionCodes: string[];
}

// ---------------------------------------------------------------------------
// Key path parsing (pure, no database)
// ---------------------------------------------------------------------------

export type PathHint =
  | { type: "candidate"; id: string }
  | { type: "employee-or-candidate"; id: string }
  | { type: "visa-immigration"; id: string }
  | { type: "central"; id: string }
  | { type: "user"; id: string }
  | { type: "draft"; id: string }
  | { type: "die"; id: string }
  | { type: "shared" };

const CANDIDATE_SUFFIXES = new Set(["candidates", "candidate", "visa-approvals"]);
const EMPLOYEE_SUFFIXES = new Set(["employees", "RV-REQUEST"]);
const VISA_IMMIGRATION_SUFFIXES = new Set([
  "visa-immigration",
  "candidate-visa-immigration",
  "employee-visa-immigration",
]);
const DIE_SUFFIXES = new Set(["DIE", "DIE_DEPENDANT"]);
const SHARED_SUFFIXES = new Set([
  "PCEC",
  "le-batch",
  "arrival_letters",
  "fx",
  "TR",
  "visa-cancellations",
]);
// Key written as <candidateId>/<TYPE>/... (arguments swapped in visaTeam.service)
const SWAPPED_SECOND_SEGMENTS = new Set([
  "ENTRY_VISA_PAYMENT_SLIP",
  "ENTRY_VISA_REISSUE_PAYMENT_SLIP",
  "REISSUE_PAYMENT_SLIP",
]);

/**
 * Read `<suffix>/<entityId>/<file>` from one key spelling. The caller passes
 * every variant (with and without the bucket prefix); a variant whose first
 * segment is not a known suffix returns null.
 */
export function parseKeyPath(key: string): PathHint | null {
  const parts = key.split("/").filter((p) => p.length > 0);
  if (parts.length < 2) return null;
  const [first, second] = parts;

  if (SWAPPED_SECOND_SEGMENTS.has(second)) {
    return { type: "candidate", id: first };
  }
  if (CANDIDATE_SUFFIXES.has(first)) return { type: "candidate", id: second };
  if (EMPLOYEE_SUFFIXES.has(first)) {
    return { type: "employee-or-candidate", id: second };
  }
  if (VISA_IMMIGRATION_SUFFIXES.has(first)) {
    return { type: "visa-immigration", id: second };
  }
  if (first === "central-employees") return { type: "central", id: second };
  if (first === "user") return { type: "user", id: second };
  if (first === "onboarding-drafts") return { type: "draft", id: second };
  if (DIE_SUFFIXES.has(first)) return { type: "die", id: second };
  if (SHARED_SUFFIXES.has(first)) return { type: "shared" };
  return null;
}

// ---------------------------------------------------------------------------
// Database lookups
// ---------------------------------------------------------------------------

async function ownerFromPath(keys: string[]): Promise<DocumentOwner | null> {
  for (const key of keys) {
    const hint = parseKeyPath(key);
    if (!hint) continue;

    switch (hint.type) {
      case "shared":
        return { kind: "shared" };
      case "candidate": {
        const c = await prisma.candidate.findUnique({
          where: { id: hint.id },
          select: { id: true },
        });
        if (c) return { kind: "candidate", id: c.id };
        break;
      }
      case "employee-or-candidate":
      case "die": {
        const e = await prisma.employee.findUnique({
          where: { id: hint.id },
          select: { id: true },
        });
        if (e) return { kind: "employee", id: e.id };
        const c = await prisma.candidate.findUnique({
          where: { id: hint.id },
          select: { id: true },
        });
        if (c) return { kind: "candidate", id: c.id };
        if (hint.type === "die") return { kind: "shared" }; // batch id
        break;
      }
      case "visa-immigration": {
        const cv = await prisma.candidateVisaImmigration.findUnique({
          where: { id: hint.id },
          select: { candidateId: true },
        });
        if (cv) return { kind: "candidate", id: cv.candidateId };
        const ev = await prisma.employeeVisaImmigration.findUnique({
          where: { id: hint.id },
          select: { employeeId: true },
        });
        if (ev) return { kind: "employee", id: ev.employeeId };
        const c = await prisma.candidate.findUnique({
          where: { id: hint.id },
          select: { id: true },
        });
        if (c) return { kind: "candidate", id: c.id };
        break;
      }
      case "central": {
        const ce = await prisma.centralEmployee.findUnique({
          where: { id: hint.id },
          select: { id: true },
        });
        if (ce) return { kind: "central", id: ce.id };
        break;
      }
      case "user": {
        const u = await prisma.user.findUnique({
          where: { id: hint.id },
          select: { id: true },
        });
        if (u) return { kind: "user", id: u.id };
        break;
      }
      case "draft": {
        const d = await prisma.candidateOnboardingDraft.findUnique({
          where: { id: hint.id },
          select: { userId: true },
        });
        if (d) return { kind: "user", id: d.userId };
        break;
      }
    }
  }
  return null;
}

/** Resolve the owner of a file: database rows first, key path second. */
export async function findOwnerByKeys(
  keys: string[],
): Promise<DocumentOwner | null> {
  if (keys.length === 0) return null;
  const inKeys = { in: keys };

  const cd = await prisma.candidateDocument.findFirst({
    where: { fileKey: inKeys },
    select: {
      candidateId: true,
      visaImmigration: { select: { candidateId: true } },
    },
  });
  const cid = cd?.candidateId ?? cd?.visaImmigration?.candidateId;
  if (cid) return { kind: "candidate", id: cid };

  const ed = await prisma.employeeDocument.findFirst({
    where: { fileKey: inKeys },
    select: { employeeId: true },
  });
  if (ed) return { kind: "employee", id: ed.employeeId };

  const ce = await prisma.centralEmployeeDocument.findFirst({
    where: { fileKey: inKeys },
    select: { employeeId: true },
  });
  if (ce) return { kind: "central", id: ce.employeeId };

  const ud = await prisma.userDocument.findFirst({
    where: { fileKey: inKeys },
    select: { userId: true },
  });
  if (ud) return { kind: "user", id: ud.userId };

  const dd = await prisma.candidateOnboardingDraftDocument.findFirst({
    where: { fileKey: inKeys },
    select: { draft: { select: { userId: true } } },
  });
  if (dd) return { kind: "user", id: dd.draft.userId };

  // HR letter tables, each carries employeeId
  const sel = { select: { employeeId: true } } as const;
  const hr =
    (await prisma.officialLetterRequest.findFirst({ where: { fileKey: inKeys }, ...sel })) ??
    (await prisma.transferRequest.findFirst({ where: { letterFileKey: inKeys }, ...sel })) ??
    (await prisma.employeeResignation.findFirst({ where: { resignationFileKey: inKeys }, ...sel })) ??
    (await prisma.confirmationChangeLog.findFirst({
      where: { OR: [{ documentFileKey: inKeys }, { signedDocumentFileKey: inKeys }] },
      ...sel,
    })) ??
    (await prisma.contractAllowanceLetter.findFirst({
      where: { OR: [{ documentFileKey: inKeys }, { signedDocumentFileKey: inKeys }] },
      ...sel,
    })) ??
    (await prisma.employeeDiscontinuation.findFirst({
      where: {
        OR: [
          { serviceLetterFileKey: inKeys },
          { serviceLetterPdfFileKey: inKeys },
          { signedServiceLetterFileKey: inKeys },
        ],
      },
      ...sel,
    })) ??
    (await prisma.unauthorizedAbsenceCase.findFirst({
      where: {
        OR: [
          { firstNoticeDocumentKey: inKeys },
          { finalNoticeDocumentKey: inKeys },
          { terminationDocumentKey: inKeys },
        ],
      },
      ...sel,
    })) ??
    (await prisma.behavioralIssue.findFirst({
      where: {
        OR: [
          { documentFileKey: inKeys },
          { signedDocumentFileKey: inKeys },
          { evidenceKeys: { hasSome: keys } },
        ],
      },
      ...sel,
    }));
  if (hr) return { kind: "employee", id: hr.employeeId };

  const restamp = await prisma.candidateRestampRequest.findFirst({
    where: { documentFileKey: inKeys },
    select: { visaImmigration: { select: { candidateId: true } } },
  });
  if (restamp) return { kind: "candidate", id: restamp.visaImmigration.candidateId };
  const eRestamp = await prisma.employeeRestampRequest.findFirst({
    where: { documentFileKey: inKeys },
    select: { visaImmigration: { select: { employeeId: true } } },
  });
  if (eRestamp) return { kind: "employee", id: eRestamp.visaImmigration.employeeId };

  return ownerFromPath(keys);
}

const lower = (v: string | null | undefined): string[] =>
  v ? [v.trim().toLowerCase()] : [];

/** Load what the access decision needs about the person who owns a file. */
export async function findSubject(
  owner: DocumentOwner,
): Promise<DocumentSubject | null> {
  switch (owner.kind) {
    case "shared":
      return null;
    case "user": {
      const u = await prisma.user.findUnique({
        where: { id: owner.id },
        select: { email: true },
      });
      return u
        ? { emails: lower(u.email), transferSubdivisionCodes: [] }
        : null;
    }
    case "central": {
      const c = await prisma.centralEmployee.findUnique({
        where: { id: owner.id },
        select: { email: true, workEmail: true },
      });
      return c
        ? {
            emails: [...lower(c.email), ...lower(c.workEmail)],
            transferSubdivisionCodes: [],
          }
        : null;
    }
    case "candidate": {
      const c = await prisma.candidate.findUnique({
        where: { id: owner.id },
        select: {
          email: true,
          workEmail: true,
          divisionCode: true,
          subdivisionCode: true,
          employees: {
            select: {
              id: true,
              email: true,
              workEmail: true,
              divisionCode: true,
              subdivisionCode: true,
            },
          },
        },
      });
      if (!c) return null;
      const emp = c.employees;
      return {
        emails: [
          ...lower(c.email),
          ...lower(c.workEmail),
          ...lower(emp?.email),
          ...lower(emp?.workEmail),
        ],
        // The employee record is the live one once the candidate has joined.
        divisionCode: emp?.divisionCode ?? c.divisionCode,
        subdivisionCode: emp ? emp.subdivisionCode ?? undefined : c.subdivisionCode ?? undefined,
        employeeRowId: emp?.id,
        transferSubdivisionCodes: emp ? await transferCodes(emp.id) : [],
      };
    }
    case "employee": {
      const e = await prisma.employee.findUnique({
        where: { id: owner.id },
        select: {
          id: true,
          email: true,
          workEmail: true,
          divisionCode: true,
          subdivisionCode: true,
          candidate: { select: { email: true, workEmail: true } },
        },
      });
      if (!e) return null;
      return {
        emails: [
          ...lower(e.email),
          ...lower(e.workEmail),
          ...lower(e.candidate?.email),
          ...lower(e.candidate?.workEmail),
        ],
        divisionCode: e.divisionCode,
        subdivisionCode: e.subdivisionCode ?? undefined,
        employeeRowId: e.id,
        transferSubdivisionCodes: await transferCodes(e.id),
      };
    }
  }
}

async function transferCodes(employeeId: string): Promise<string[]> {
  const rows = await prisma.transferRequest.findMany({
    where: { employeeId },
    select: { fromSubdivisionCode: true, toSubdivisionCode: true },
  });
  return [
    ...new Set(rows.flatMap((r) => [r.fromSubdivisionCode, r.toSubdivisionCode])),
  ].filter(Boolean);
}

/** True when the user is mapped as supervisor of the employee row. */
export async function isSupervisorOf(
  userId: string,
  employeeRowId: string,
): Promise<boolean> {
  const n = await prisma.supervisorMapping.count({
    where: { supervisorId: userId, subordinateId: employeeRowId },
  });
  return n > 0;
}
