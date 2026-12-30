import { BaseService } from "../../../core/BaseService";
import { Prisma } from "../../../../prisma/generated/prisma/client";
import { generateReportTablesExcel } from "../../onboarding/utils/reportTableExcel";
import { generateReportTablesPdf, PdfTable } from "../../onboarding/utils/reportTablePdf";
import { CustomReportRepository } from "../repositories/customReport.repository";
import { CustomReportDataService } from "./customReportData.service";
import {
  CUSTOM_REPORT_CATALOG,
  CustomReportColumn,
  CustomReportDataset,
  CustomReportRow,
  findColumn,
  getDatasetMeta,
} from "../utils/customReportCatalog";
import { toCsv } from "../utils/csv";
import {
  CustomReportConfig,
  CustomReportExportBody,
  CustomReportRunBody,
  SavedCustomReportBody,
} from "../validators/customReport.schema";

/** Label used for empty values in filter options and group headings. */
export const BLANK_LABEL = "(Blank)";

/**
 * A dataset is rebuilt from several reports, so the builder's back-to-back
 * calls (options → run → page 2 → export) reuse one build for a short while.
 */
const CACHE_TTL_MS = 60 * 1000;
const cache = new Map<string, { at: number; rows: CustomReportRow[] }>();

type SortDir = "asc" | "desc";

function compareValues(a: CustomReportRow[string], b: CustomReportRow[string], kind: CustomReportColumn["kind"]) {
  // Blanks always last, whatever the direction.
  if (a === null || a === undefined || a === "") return b === null || b === undefined || b === "" ? 0 : 1;
  if (b === null || b === undefined || b === "") return -1;
  if (kind === "number") return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { sensitivity: "base", numeric: true });
}

/**
 * HR Data Analyst Custom Report Builder: runs a report configuration
 * (columns, filters, group-by, sort) over live data, exports it, and keeps
 * each analyst's own saved configurations.
 */
export class CustomReportService extends BaseService {
  private repo = new CustomReportRepository();
  private data = new CustomReportDataService();

  // ------------------------------------------------------------ Catalog

  /** Datasets and their columns, for the builder. */
  getCatalog() {
    return Object.values(CUSTOM_REPORT_CATALOG);
  }

  /** Distinct values (with counts) of every filterable column of a dataset. */
  async getFilterOptions(userId: string, dataset: CustomReportDataset) {
    const rows = await this.loadRows(userId, dataset);
    const meta = getDatasetMeta(dataset);
    const options: Record<string, { value: string; count: number }[]> = {};
    for (const column of meta.columns.filter((c) => c.categorical)) {
      const counts = new Map<string, number>();
      for (const row of rows) {
        const value = this.categoryOf(row[column.key]);
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
      options[column.key] = [...counts.entries()]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) =>
          a.value === BLANK_LABEL ? 1 : b.value === BLANK_LABEL ? -1 : a.value.localeCompare(b.value),
        );
    }
    return { dataset, totalRows: rows.length, options };
  }

  // ---------------------------------------------------------------- Run

  async run(userId: string, body: CustomReportRunBody) {
    const result = await this.build(userId, body.config);
    const total = result.rows.length;
    const totalPages = Math.max(1, Math.ceil(total / body.limit));
    const page = Math.min(body.page, totalPages);

    return {
      generatedAt: new Date(),
      dataset: body.config.dataset,
      columns: result.columns,
      groupBy: result.groupColumn ? { key: result.groupColumn.key, label: result.groupColumn.label } : null,
      groups: result.groups,
      rows: result.rows
        .slice((page - 1) * body.limit, page * body.limit)
        .map((row) => this.project(row, result.columns, result.groupColumn)),
      pagination: { page, limit: body.limit, total, totalPages },
    };
  }

  // ------------------------------------------------------------- Export

  async export(userId: string, body: CustomReportExportBody) {
    const result = await this.build(userId, body.config);
    const meta = getDatasetMeta(body.config.dataset);
    const title = body.title?.trim() || `Custom Report – ${meta.label}`;
    const { columns, groupColumn } = result;

    // A grouped export leads with the group column so rows read under it.
    const exportColumns =
      groupColumn && !columns.some((c) => c.key === groupColumn.key) ? [groupColumn, ...columns] : columns;
    const cells = (row: CustomReportRow) =>
      exportColumns.map((c) => {
        const v = row[c.key];
        return v === null || v === undefined ? "" : v;
      });

    if (body.format === "csv") {
      return { buffer: toCsv(exportColumns.map((c) => c.label), result.rows.map(cells)), title };
    }

    const tables: PdfTable[] = [];
    if (groupColumn) {
      tables.push({
        title: `By ${groupColumn.label}`,
        columns: [
          { header: groupColumn.label, width: 3 },
          { header: "Count", width: 1 },
        ],
        rows: result.groups.map((g) => [g.value, g.count]),
      });
    }
    tables.push({
      title: "Report",
      columns: exportColumns.map((c) => ({ header: c.label, width: this.columnWidth(c) })),
      rows: result.rows.map(cells),
    });

    const buffer =
      body.format === "xlsx"
        ? await generateReportTablesExcel(tables)
        : await generateReportTablesPdf(
            title,
            `${result.rows.length} rows · generated ${new Date().toISOString().slice(0, 10)}`,
            tables,
          );
    return { buffer, title };
  }

  // ------------------------------------------------------ Saved reports

  async listSaved(userId: string) {
    return this.repo.findSavedReports(userId);
  }

  async getSaved(userId: string, id: string) {
    return this.ensureExists(await this.repo.findSavedReport(userId, id), "REPORT_NOT_FOUND");
  }

  async createSaved(userId: string, body: SavedCustomReportBody) {
    this.validateConfig(body.config);
    if (await this.repo.findSavedReportByName(userId, body.name)) {
      this.throwError("You already have a report with this name", 409);
    }
    return this.repo.createSavedReport({
      userId,
      name: body.name,
      dataset: body.config.dataset,
      config: body.config as Prisma.InputJsonValue,
    });
  }

  async updateSaved(userId: string, id: string, body: SavedCustomReportBody) {
    await this.getSaved(userId, id);
    this.validateConfig(body.config);
    const sameName = await this.repo.findSavedReportByName(userId, body.name);
    if (sameName && sameName.id !== id) {
      this.throwError("You already have a report with this name", 409);
    }
    return this.repo.updateSavedReport(id, {
      name: body.name,
      dataset: body.config.dataset,
      config: body.config as Prisma.InputJsonValue,
    });
  }

  async deleteSaved(userId: string, id: string) {
    await this.getSaved(userId, id);
    await this.repo.deleteSavedReport(id);
  }

  // ------------------------------------------------------------ Internals

  private async loadRows(userId: string, dataset: CustomReportDataset) {
    const key = `${userId}:${dataset}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.rows;

    const rows = await this.data.collect(userId, dataset);
    cache.set(key, { at: Date.now(), rows });
    // Drop expired entries so the cache can't grow without bound.
    for (const [k, v] of cache) if (Date.now() - v.at >= CACHE_TTL_MS) cache.delete(k);
    return rows;
  }

  /** Every key in a configuration must exist in its dataset's catalog. */
  private validateConfig(config: CustomReportConfig) {
    const { dataset } = config;
    const unknown = (key: string) => this.throwError(`Unknown column "${key}"`, 400);

    for (const key of config.columns) if (!findColumn(dataset, key)) unknown(key);
    for (const key of Object.keys(config.filters?.values ?? {})) {
      const column = findColumn(dataset, key);
      if (!column) unknown(key);
      else if (!column.categorical) this.throwError(`"${column.label}" can't be used as a filter`, 400);
    }
    if (config.groupBy) {
      const column = findColumn(dataset, config.groupBy);
      if (!column) unknown(config.groupBy);
      else if (!column.categorical) this.throwError(`"${column.label}" can't be used to group`, 400);
    }
    if (config.sort && !findColumn(dataset, config.sort.field)) unknown(config.sort.field);
    const { dateFrom, dateTo } = config.filters ?? {};
    if (dateFrom && dateTo && dateFrom > dateTo) this.throwError("Date From is after Date To", 400);
  }

  private categoryOf(value: CustomReportRow[string]) {
    return value === null || value === undefined || value === "" ? BLANK_LABEL : String(value);
  }

  /** Filter → sort (inside groups) → group counts. Rows stay unpaginated. */
  private async build(userId: string, config: CustomReportConfig) {
    this.validateConfig(config);
    const meta = getDatasetMeta(config.dataset);
    const columns = config.columns.map((key) => findColumn(config.dataset, key)!);
    const groupColumn = config.groupBy ? findColumn(config.dataset, config.groupBy)! : null;

    let rows = await this.loadRows(userId, config.dataset);
    const filters = config.filters ?? {};

    for (const [key, values] of Object.entries(filters.values ?? {})) {
      if (!values.length) continue;
      const allowed = new Set(values);
      rows = rows.filter((r) => allowed.has(this.categoryOf(r[key])));
    }

    if (filters.dateFrom || filters.dateTo) {
      rows = rows.filter((r) => {
        const d = r[meta.dateColumn];
        if (typeof d !== "string") return false;
        return (!filters.dateFrom || d >= filters.dateFrom) && (!filters.dateTo || d <= filters.dateTo);
      });
    }

    const search = filters.search?.trim().toLowerCase();
    if (search) {
      rows = rows.filter((r) =>
        [r.name, r.employeeNo, r.passportNumber, r.nationality].some((v) =>
          String(v ?? "").toLowerCase().includes(search),
        ),
      );
    }

    const sort: { field: string; direction: SortDir } =
      config.sort ??
      (config.dataset === "WORK_ITEMS"
        ? { field: "agingDays", direction: "desc" }
        : { field: "name", direction: "asc" });
    const sortColumn = findColumn(config.dataset, sort.field)!;
    const dir = sort.direction === "desc" ? -1 : 1;

    rows = [...rows].sort((a, b) => {
      if (groupColumn) {
        const g = compareValues(a[groupColumn.key], b[groupColumn.key], groupColumn.kind);
        if (g !== 0) return g;
      }
      const av = a[sortColumn.key];
      const bv = b[sortColumn.key];
      const blankA = av === null || av === undefined || av === "";
      const blankB = bv === null || bv === undefined || bv === "";
      if (blankA || blankB) return compareValues(av, bv, sortColumn.kind);
      return dir * compareValues(av, bv, sortColumn.kind);
    });

    const groups: { value: string; count: number }[] = [];
    if (groupColumn) {
      const counts = new Map<string, number>();
      for (const r of rows) {
        const value = this.categoryOf(r[groupColumn.key]);
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
      groups.push(...[...counts.entries()].map(([value, count]) => ({ value, count })));
    }

    return {
      columns: columns.map(({ key, label, kind }) => ({ key, label, kind })),
      groupColumn: groupColumn ? { key: groupColumn.key, label: groupColumn.label, kind: groupColumn.kind } : null,
      groups,
      rows,
    };
  }

  /** Only the chosen columns (plus the group value) leave the server. */
  private project(
    row: CustomReportRow,
    columns: { key: string }[],
    groupColumn: { key: string } | null,
  ): CustomReportRow {
    const out: CustomReportRow = {};
    for (const c of columns) out[c.key] = row[c.key] ?? null;
    if (groupColumn) out.__group = this.categoryOf(row[groupColumn.key]);
    return out;
  }

  private columnWidth(column: { key: string; kind: CustomReportColumn["kind"] }) {
    if (column.key === "name") return 2.2;
    if (column.key === "remark") return 3;
    if (column.kind === "number") return 0.9;
    if (column.kind === "date") return 1.1;
    return 1.5;
  }
}
