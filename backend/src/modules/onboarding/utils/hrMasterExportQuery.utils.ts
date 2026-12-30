import { Request } from "express";

function parseActiveCarder(value?: string | boolean) {
  if (value === false || value === "false") return false;
  if (value === true || value === "true") return true;
  return undefined;
}

function parseIsExpat(value?: string | boolean) {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return undefined;
}

function normalizeFilter(value?: string) {
  if (!value || value === "all") return undefined;
  return value;
}

export function parseDateRangeQuery(req: Request) {
  const fromDate =
    (req.query.fromDate as string | undefined) ||
    (req.query.from as string | undefined);
  const toDate =
    (req.query.toDate as string | undefined) ||
    (req.query.to as string | undefined);

  return {
    fromDate: fromDate?.trim() || undefined,
    toDate: toDate?.trim() || undefined,
  };
}

function parseDateRangeBody(body: Record<string, unknown>) {
  const fromDate = (body.fromDate ?? body.from) as string | undefined;
  const toDate = (body.toDate ?? body.to) as string | undefined;

  return {
    fromDate: fromDate?.trim() || undefined,
    toDate: toDate?.trim() || undefined,
  };
}

function parseStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value
    .map((item) => String(item).trim())
    .filter(Boolean);
  return items.length ? items : undefined;
}

function parseNumberArray(value: unknown): number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value
    .map((item) => Number(item))
    .filter((n) => !Number.isNaN(n));
  return items.length ? items : undefined;
}

function parseDateField(
  value?: string,
): "commencementDate" | "updatedAt" | undefined {
  if (value === "updatedAt" || value === "commencementDate") {
    return value;
  }
  return undefined;
}

// Export endpoints accept filters (including ID lists) via a POST body
// instead of a GET query string, since candidate/employee ID lists can be
// large enough to exceed URL length limits (e.g. nginx 414).
export function parseEmployeeExportQuery(req: Request) {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const dateRange = parseDateRangeBody(body);
  return {
    search: (body.search as string | undefined)?.trim() || undefined,
    divisionCode: normalizeFilter(body.divisionCode as string | undefined),
    subDivisionCode: normalizeFilter(
      body.subDivisionCode as string | undefined,
    ),
    employmentStatus: normalizeFilter(
      body.employmentStatus as string | undefined,
    ),
    department: normalizeFilter(body.department as string | undefined),
    designation: normalizeFilter(body.designation as string | undefined),
    activeCarder: parseActiveCarder(body.activeCarder as string | boolean | undefined),
    isExpat: parseIsExpat(body.isExpat as string | boolean | undefined),
    fromDate: dateRange.fromDate,
    toDate: dateRange.toDate,
    dateField: parseDateField(body.dateField as string | undefined),
    employeeNos: parseStringArray(body.employeeNos),
    employeeIds: parseStringArray(body.employeeIds),
  };
}

export function parseJoinedExportQuery(req: Request) {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const dateRange = parseDateRangeBody(body);
  return {
    search: (body.search as string | undefined)?.trim() || undefined,
    divisionCode: body.divisionCode as string | undefined,
    subDivisionCode: body.subDivisionCode as string | undefined,
    employmentType: body.employmentType as string | undefined,
    candidateType: body.candidateType as string | undefined,
    fromDate: dateRange.fromDate,
    toDate: dateRange.toDate,
    candidateIds: parseStringArray(body.candidateIds),
  };
}

export function parseCandidateExportQuery(req: Request) {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const stepOrders = parseNumberArray(body.stepOrders);

  const candidateTypeRaw = body.candidateType as string | undefined;
  let candidateType: "LOCAL" | "EXPAT" | undefined;
  if (candidateTypeRaw === "LOCAL" || candidateTypeRaw === "EXPAT") {
    candidateType = candidateTypeRaw;
  }

  const dateRange = parseDateRangeBody(body);

  return {
    search: (body.search as string | undefined)?.trim() || undefined,
    divisionCode: normalizeFilter(body.divisionCode as string | undefined),
    subDivisionCode: normalizeFilter(
      body.subDivisionCode as string | undefined,
    ),
    candidateType,
    status: normalizeFilter(body.status as string | undefined),
    commencementDate: body.commencementDate as string | undefined,
    fromDate: dateRange.fromDate,
    toDate: dateRange.toDate,
    stepOrders,
    currentRole: body.currentRole as string | undefined,
    excludeStatus: body.excludeStatus as string | undefined,
    offerLetterStatus: normalizeFilter(
      body.offerLetterStatus as string | undefined,
    ),
    onboardingStatus: normalizeFilter(
      body.onboardingStatus as string | undefined,
    ),
    // Local / Expat onboarding exports: replace "Status of Employee" with
    // separate "Offer Letter Status" and "Onboarding Status" columns.
    splitStatusColumns: body.splitStatusColumns === true,
    createdFrom: (body.createdFrom as string | undefined)?.trim() || undefined,
    createdTo: (body.createdTo as string | undefined)?.trim() || undefined,
    workLocation: body.workLocation as string | undefined,
    slaFilter: body.slaFilter as string | undefined,
    sheetName: body.sheetName as string | undefined,
    filenamePrefix: body.filenamePrefix as string | undefined,
    employeeNos: parseStringArray(body.employeeNos),
    candidateIds: parseStringArray(body.candidateIds),
  };
}

export function sendHrMasterExcel(
  res: import("express").Response,
  buffer: Buffer,
  filename: string,
) {
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(buffer);
}
