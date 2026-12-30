/**
 * Shared aggregation for the Client Service stage reports: search, stage
 * totals, per-sub-division breakdown, stage-narrowed list and pagination.
 * Callers build the rows (scope already applied); totals and the
 * sub-division table honour search, `stage` only narrows the listed rows.
 */

export interface StageReportRow {
  id: string;
  name: string;
  employeeNo: string | null;
  passportNumber: string | null;
  /** Unset on reports without a person per row (e.g. division-level items). */
  nationality?: string | null;
  divisionCode: string | null;
  divisionName: string;
  subDivisionCode: string;
  subDivisionName: string;
  stages: string[];
  agingDays: number | null;
  link: { kind: "candidate" | "employee"; id: string } | null;
}

export interface StageReportQuery {
  page: number;
  limit: number;
  search?: string;
  stage?: string;
}

export function buildStageReport<R extends StageReportRow>(
  rows: R[],
  stageKeys: readonly string[],
  query: StageReportQuery,
  options: {
    paginate?: boolean;
    /** Extra text to match on besides name / employee no / passport. */
    searchText?: (row: R) => (string | null | undefined)[];
    sort?: (a: R, b: R) => number;
  } = {},
) {
  const { paginate = true } = options;
  const search = query.search?.trim().toLowerCase();

  const filtered = search
    ? rows.filter((r) =>
        [r.name, r.employeeNo, r.passportNumber, ...(options.searchText?.(r) ?? [])].some((v) =>
          v?.toLowerCase().includes(search),
        ),
      )
    : rows;

  const emptyCounts = () => Object.fromEntries(stageKeys.map((k) => [k, 0])) as Record<string, number>;
  const totals = emptyCounts();
  const bySubDivision = new Map<
    string,
    {
      divisionName: string;
      divisionCode: string;
      subDivisionName: string;
      subDivisionCode: string;
      total: number;
      counts: Record<string, number>;
    }
  >();

  for (const r of filtered) {
    const entry = bySubDivision.get(r.subDivisionCode) ?? {
      divisionName: r.divisionName,
      divisionCode: r.divisionCode ?? "",
      subDivisionName: r.subDivisionName,
      subDivisionCode: r.subDivisionCode,
      total: 0,
      counts: emptyCounts(),
    };
    entry.total += 1;
    for (const s of r.stages) {
      if (s in totals) {
        totals[s] += 1;
        entry.counts[s] += 1;
      }
    }
    bySubDivision.set(r.subDivisionCode, entry);
  }

  const stage = query.stage && stageKeys.includes(query.stage) ? query.stage : undefined;
  const listed = (stage ? filtered.filter((r) => r.stages.includes(stage)) : filtered).sort(
    options.sort ??
      ((a, b) => (b.agingDays ?? -1) - (a.agingDays ?? -1) || a.name.localeCompare(b.name)),
  );

  const base = {
    generatedAt: new Date(),
    totalItems: filtered.length,
    totals,
    subDivisions: [...bySubDivision.values()].sort((a, b) =>
      a.subDivisionName.localeCompare(b.subDivisionName),
    ),
  };

  if (!paginate) return { ...base, rows: listed };

  const total = listed.length;
  const totalPages = Math.max(1, Math.ceil(total / query.limit));
  const page = Math.min(query.page, totalPages);
  return {
    ...base,
    rows: listed.slice((page - 1) * query.limit, page * query.limit),
    pagination: { page, limit: query.limit, total, totalPages },
  };
}
