export type ReportListQuery = {
  page?: number;
  limit?: number;
  search?: string;
  /** When true, return all matching rows (used for exports). */
  all?: boolean;
};

export type PaginatedReportResult<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export function applyReportSearch<T extends Record<string, unknown>>(
  rows: T[],
  search?: string,
): T[] {
  const term = search?.trim().toLowerCase();
  if (!term) return rows;
  return rows.filter((row) =>
    Object.values(row).some((v) =>
      String(v ?? "")
        .toLowerCase()
        .includes(term),
    ),
  );
}

export function paginateReportRows<T>(
  rows: T[],
  query?: ReportListQuery,
): PaginatedReportResult<T> {
  const total = rows.length;

  if (query?.all) {
    return {
      items: rows,
      total,
      page: 1,
      limit: total,
      totalPages: 1,
    };
  }

  const page = query?.page && query.page > 0 ? query.page : 1;
  const limit =
    query?.limit && query.limit > 0 ? Math.min(query.limit, 100) : 10;
  const totalPages = total > 0 ? Math.ceil(total / limit) : 1;
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;

  return {
    items: rows.slice(start, start + limit),
    total,
    page: safePage,
    limit,
    totalPages,
  };
}

export async function buildPaginatedReport<T extends Record<string, unknown>>(
  fetchRows: () => Promise<T[]>,
  query?: ReportListQuery,
): Promise<PaginatedReportResult<T>> {
  const rows = await fetchRows();
  const filtered = applyReportSearch(rows, query?.search);
  return paginateReportRows(filtered, query);
}

export function parseReportListQuery(
  query: Record<string, unknown>,
): ReportListQuery {
  const pageRaw = query.page ? Number(query.page) : 1;
  const limitRaw = query.limit ? Number(query.limit) : 10;
  const all =
    query.all === "true" ||
    query.all === true ||
    query.exportAll === "true" ||
    query.exportAll === true;

  return {
    page: Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1,
    limit: Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : 10,
    search:
      typeof query.search === "string" && query.search.trim()
        ? query.search.trim()
        : undefined,
    all,
  };
}
