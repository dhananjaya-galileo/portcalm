import { AsyncLocalStorage } from "async_hooks";

/**
 * Per-request flag for read-only, all-divisions report requests (HRBP
 * dashboard reports).
 *
 * Kept separate from `requestContext` (which the audit hooks use) on purpose:
 * this store only answers "should division scope cover every division?".
 * It is set by `allDivisionsReportScope` middleware and read by the division
 * scope resolvers. Outside such a request the store is empty and scope is
 * resolved exactly as before.
 */
type ReportScopeStore = { allDivisions: true };

export const reportScopeContext = new AsyncLocalStorage<ReportScopeStore>();

/** True when the current request is a read-only, all-divisions report request. */
export function isAllDivisionsReportRequest(): boolean {
  return reportScopeContext.getStore()?.allDivisions === true;
}
